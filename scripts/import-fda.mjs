/**
 * Builds the FDA Philippines medicine-name list from the registered drug
 * products export.
 *
 * 1. In your browser open https://verification.fda.gov.ph/ALL_DrugProductslist.php
 *    and use its export option (CSV, or Excel then "Save As > CSV" in Excel).
 * 2. Run:  node scripts/import-fda.mjs path/to/export.csv
 *
 * Writes src/data/phMedicines/fda-registered.json: one entry per generic name
 * with its brand names, used by the app's reader to recognise medicines.
 *
 * Columns are found by name, so small differences in the export are fine. It
 * needs a "Generic Name" column; "Brand Name" is used when present. If they are
 * not found, it prints the headers it saw so the names can be added below.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'phMedicines', 'fda-registered.json');
const MAX_BRANDS_PER_GENERIC = 60; // keeps the app small; the commonest are kept first

// Possible header names (lower case, spaces collapsed) for each column we use.
const COLUMNS = {
  generic: ['generic name', 'generic', 'genericname', 'active ingredient', 'active ingredients'],
  brand: ['brand name', 'brand', 'brandname', 'product name', 'trade name'],
  classification: ['classification', 'drug classification', 'product classification'],
};

/** A small CSV reader: handles quoted fields, "" inside quotes, and commas or tabs. */
function parseCsv(text) {
  const delimiter = text.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

const norm = (text) => String(text || '').replace(/^﻿/, '').trim().toLowerCase().replace(/\s+/g, ' ');
const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/** "PARACETAMOL" -> "Paracetamol"; keeps short all-caps parts such as "HCl" readable enough. */
function titleCase(text) {
  const value = tidy(text);
  if (value !== value.toUpperCase()) return value; // already mixed case
  return value.toLowerCase().replace(/(^|[\s+/(-])([a-z])/g, (_, sep, letter) => sep + letter.toUpperCase());
}

function main(file) {
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  // The header is the first row that has a generic-name column.
  const headerIndex = rows.findIndex((row) => row.some((cell) => COLUMNS.generic.includes(norm(cell))));
  if (headerIndex === -1) {
    console.error('Could not find a "Generic Name" column. Headers seen in the first rows:');
    rows.slice(0, 3).forEach((row) => console.error('  ' + row.map((cell) => JSON.stringify(tidy(cell))).join(', ')));
    console.error('Add the right header name to COLUMNS in scripts/import-fda.mjs and run again.');
    process.exit(1);
  }
  const header = rows[headerIndex].map(norm);
  const col = (names) => header.findIndex((cell) => names.includes(cell));
  const g = col(COLUMNS.generic);
  const b = col(COLUMNS.brand);
  const c = col(COLUMNS.classification);
  console.log(`Columns: generic=${JSON.stringify(rows[headerIndex][g])}` +
    (b >= 0 ? `, brand=${JSON.stringify(rows[headerIndex][b])}` : ', no brand column') +
    (c >= 0 ? `, classification=${JSON.stringify(rows[headerIndex][c])}` : ''));

  const byGeneric = new Map();
  let used = 0;
  for (const row of rows.slice(headerIndex + 1)) {
    const generic = titleCase(row[g]);
    if (generic.length < 3) continue;
    // Skip veterinary products if the export includes them.
    if (c >= 0 && /veterinary/i.test(row[c] || '')) continue;
    used += 1;
    const key = generic.toLowerCase();
    if (!byGeneric.has(key)) byGeneric.set(key, { genericName: generic, brands: new Map() });
    const brand = b >= 0 ? tidy(row[b]) : '';
    if (brand && brand.toLowerCase() !== key) {
      const brands = byGeneric.get(key).brands;
      brands.set(brand.toLowerCase(), { name: titleCase(brand), n: (brands.get(brand.toLowerCase())?.n || 0) + 1 });
    }
  }

  const medicines = [...byGeneric.values()]
    .map((entry) => ({
      genericName: entry.genericName,
      brandNames: [...entry.brands.values()].sort((x, y) => y.n - x.n).slice(0, MAX_BRANDS_PER_GENERIC).map((x) => x.name),
    }))
    .sort((x, y) => x.genericName.localeCompare(y.genericName));

  const data = {
    source: 'Food and Drug Administration Philippines - registered drug products (verification portal export)',
    sourceUrl: 'https://verification.fda.gov.ph/ALL_DrugProductslist.php',
    importedAt: new Date().toISOString().slice(0, 10),
    note: 'Generic and brand names for recognising medicines only. Not dosing advice. Registration status changes: check the FDA portal.',
    count: medicines.length,
    medicines,
  };
  fs.writeFileSync(OUT, JSON.stringify(data, null, 1));
  const brandCount = medicines.reduce((sum, m) => sum + m.brandNames.length, 0);
  console.log(`Read ${used} products -> ${medicines.length} generic names, ${brandCount} brand names.`);
  console.log(`Wrote ${OUT}`);
}

if (process.argv.length !== 3) {
  console.log('Usage: node scripts/import-fda.mjs path/to/fda-export.csv');
  process.exit(1);
}
main(process.argv[2]);
