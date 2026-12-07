#!/usr/bin/env node
/**
 * Accuracy test for prescription text reading.
 *
 *   node server/eval/run-eval.js <cases-folder> [--dry-run] [--yes] [--out report.csv] [--concurrency 2]
 *
 * A case is either a folder (page images + expected.json) or a pair of files
 * with the same name (rx01.jpg + rx01.json). expected.json holds the correct
 * value for each field, e.g. { "patientName": "Juan Dela Cruz", "strength": "500 mg" }.
 * Fields left out are not scored.
 *
 * Without --yes nothing is sent: it lists what would be sent and stops, because
 * a real run calls the Claude API and is billed. --dry-run scores a stub reader
 * instead, to check your case files and the report.
 */
const fs = require('node:fs');
const path = require('node:path');
const { sniffImageType } = require('../index');
const { FIELD_KEYS } = require('../claudeExtractor');

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

function parseArgs(argv) {
  const args = { dir: null, yes: false, dryRun: false, out: null, concurrency: 2 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--yes') args.yes = true;
    else if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--out') args.out = argv[(i += 1)];
    else if (arg === '--concurrency') args.concurrency = Math.max(1, Math.min(4, Number(argv[(i += 1)]) || 2));
    else if (!args.dir) args.dir = arg;
  }
  return args;
}

/** Finds cases in a folder. */
function loadCases(dir) {
  const cases = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const files = fs.readdirSync(full).sort();
      const pages = files.filter((name) => IMAGE_EXT.test(name)).map((name) => path.join(full, name));
      const expectedFile = path.join(full, 'expected.json');
      if (pages.length && fs.existsSync(expectedFile)) cases.push({ id: entry.name, pages, expectedFile });
    } else if (IMAGE_EXT.test(entry.name)) {
      const expectedFile = full.replace(IMAGE_EXT, '.json');
      if (fs.existsSync(expectedFile)) cases.push({ id: entry.name.replace(IMAGE_EXT, ''), pages: [full], expectedFile });
    }
  }
  return cases.map((item) => {
    const expected = JSON.parse(fs.readFileSync(item.expectedFile, 'utf8'));
    const unknown = Object.keys(expected).filter((key) => !FIELD_KEYS.includes(key));
    if (unknown.length) throw new Error(`${item.expectedFile}: unknown fields ${unknown.join(', ')}. Use: ${FIELD_KEYS.join(', ')}`);
    return { ...item, expected };
  });
}

/** Lower case, no punctuation, "500mg" = "500 mg", one space between words. */
function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)\s*(mg|mcg|g|ml|iu|%)\b/g, '$1 $2')
    .replace(/[^\p{L}\p{N}%/.\s]/gu, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCase(expected, result) {
  return Object.entries(expected).map(([field, want]) => {
    const got = result?.fields?.[field]?.value ?? '';
    return {
      field,
      expected: String(want ?? ''),
      got,
      confidence: result?.fields?.[field]?.confidence ?? 0,
      correct: normalize(want) === normalize(got),
    };
  });
}

function readPages(pages) {
  return pages.map((file) => {
    const data = fs.readFileSync(file);
    const mediaType = sniffImageType(data);
    if (!mediaType) throw new Error(`${file} is not a JPEG, PNG or WebP image.`);
    return { data, mediaType };
  });
}

/** A stand-in reader for --dry-run: right answers, with every fifth case's drug misspelt. */
function stubExtractor(cases) {
  const byPages = new Map(cases.map((item, index) => [item.pages.join('|'), { item, index }]));
  return {
    model: 'dry-run-stub',
    async extract(images) {
      const { item, index } = byPages.get(images.files) || {};
      const fields = Object.fromEntries(FIELD_KEYS.map((key) => [key, { value: item?.expected[key] || '', confidence: 92 }]));
      if (index % 5 === 4 && fields.drugName.value) fields.drugName = { value: `${fields.drugName.value}x`, confidence: 61 };
      return { fields, processing: { model: 'dry-run-stub' } };
    },
  };
}

async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await worker(items[index], index);
      }
    })
  );
  return results;
}

const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const pct = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '—');

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.dir) {
    process.stderr.write('Usage: node server/eval/run-eval.js <cases-folder> [--dry-run] [--yes] [--out report.csv]\n');
    process.exit(1);
  }
  const cases = loadCases(path.resolve(args.dir));
  if (!cases.length) {
    process.stderr.write('No cases found. Each case needs page images plus expected.json (or rx01.jpg + rx01.json).\n');
    process.exit(1);
  }
  const pageCount = cases.reduce((sum, item) => sum + item.pages.length, 0);

  if (!args.dryRun && !args.yes) {
    process.stdout.write(
      `Found ${cases.length} cases (${pageCount} images).\n` +
        `A real run sends each image to the Claude API (${process.env.AI_MODEL || 'claude-opus-5-5'}) and is billed to your account.\n` +
        'Run again with --yes to go ahead, or --dry-run to test the files without calling the API.\n'
    );
    process.exit(2);
  }

  let extractor;
  if (args.dryRun) {
    extractor = stubExtractor(cases);
  } else {
    const { createClaudeExtractor } = require('../claudeExtractor');
    extractor = createClaudeExtractor();
  }

  process.stdout.write(`Reading ${cases.length} cases with ${extractor.model}…\n`);
  const started = Date.now();
  const outcomes = await runPool(cases, args.concurrency, async (item) => {
    const begin = Date.now();
    try {
      const images = readPages(item.pages);
      images.files = item.pages.join('|');
      const result = await extractor.extract(images);
      const scores = scoreCase(item.expected, result);
      const right = scores.filter((score) => score.correct).length;
      process.stdout.write(`  ${item.id}: ${right}/${scores.length} fields\n`);
      return { item, scores, seconds: (Date.now() - begin) / 1000, model: result?.processing?.model };
    } catch (error) {
      process.stdout.write(`  ${item.id}: ERROR ${error.code || ''} ${error.message}\n`);
      return { item, scores: scoreCase(item.expected, null), error: error.message, seconds: (Date.now() - begin) / 1000 };
    }
  });

  // Per-field accuracy, and whether confidence tells right from wrong.
  const perField = new Map();
  let high = { right: 0, total: 0 };
  let low = { right: 0, total: 0 };
  for (const outcome of outcomes) {
    for (const score of outcome.scores) {
      const entry = perField.get(score.field) || { right: 0, total: 0 };
      entry.total += 1;
      if (score.correct) entry.right += 1;
      perField.set(score.field, entry);
      const bucket = score.confidence >= 80 ? high : low;
      bucket.total += 1;
      if (score.correct) bucket.right += 1;
    }
  }
  const all = [...perField.values()].reduce((sum, entry) => ({ right: sum.right + entry.right, total: sum.total + entry.total }), { right: 0, total: 0 });
  const perfect = outcomes.filter((outcome) => outcome.scores.every((score) => score.correct)).length;
  const errors = outcomes.filter((outcome) => outcome.error).length;

  process.stdout.write('\nField accuracy\n');
  for (const key of FIELD_KEYS) {
    const entry = perField.get(key);
    if (entry) process.stdout.write(`  ${key.padEnd(12)} ${pct(entry.right, entry.total).padStart(7)}  (${entry.right}/${entry.total})\n`);
  }
  process.stdout.write(
    `\nAll fields            ${pct(all.right, all.total)}  (${all.right}/${all.total})\n` +
      `Prescriptions fully right  ${perfect}/${cases.length}\n` +
      `Confidence ≥ 80: ${pct(high.right, high.total)} right (${high.total} fields) · below 80: ${pct(low.right, low.total)} right (${low.total} fields)\n` +
      (errors ? `Errors: ${errors}\n` : '') +
      `Time: ${((Date.now() - started) / 1000).toFixed(1)} s\n`
  );

  const out = args.out || path.join(path.resolve(args.dir), `eval-report-${new Date().toISOString().slice(0, 10)}.csv`);
  const rows = [['case', 'field', 'expected', 'got', 'correct', 'confidence', 'seconds', 'model', 'error']];
  for (const outcome of outcomes) {
    for (const score of outcome.scores) {
      rows.push([outcome.item.id, score.field, score.expected, score.got, score.correct ? 'yes' : 'no', score.confidence, outcome.seconds.toFixed(1), outcome.model || '', outcome.error || '']);
    }
  }
  fs.writeFileSync(out, rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n');
  process.stdout.write(`Report: ${out}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}

module.exports = { normalize, scoreCase, loadCases };
