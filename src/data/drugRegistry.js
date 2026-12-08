/**
 * The drug reference used by the safety checks and the Drugs screen.
 *
 * Starts as the built-in sample list. A pharmacy can import its own reviewed
 * formulary (JSON or CSV); it is validated, stored on the device and used
 * instead of the sample list until reset.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAMPLE_DRUGS } from './sampleDrugs';

const STORAGE_KEY = '@prescription_reader:formulary';
export const FORMULARY_FORMAT = 'prescription-reader-formulary';
const MAX_DRUGS = 5000;
const LIST_FIELDS = ['strengths', 'dosageForms', 'commonDosages', 'interactions', 'allergies', 'interactsWith', 'allergyGroups', 'aliases'];
export const CSV_COLUMNS = [
  'genericName',
  'brandName',
  'category',
  'strengths',
  'dosageForms',
  'commonDosages',
  'maxDailyMg',
  'interactsWith',
  'allergyGroups',
  'aliases',
  'interactions',
  'allergies',
];

let custom = null; // { name, reviewedBy, reviewedAt, importedAt, drugs }
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener(getSource()));

export function getDrugs() {
  return custom ? custom.drugs : SAMPLE_DRUGS;
}

export function getSource() {
  return custom
    ? {
        kind: 'custom',
        name: custom.name,
        reviewedBy: custom.reviewedBy,
        reviewedAt: custom.reviewedAt,
        importedAt: custom.importedAt,
        count: custom.drugs.length,
      }
    : { kind: 'sample', name: 'Sample reference list', count: SAMPLE_DRUGS.length };
}

const lower = (value) => String(value || '').trim().toLowerCase();
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Is `name` written in `text` as a whole word? ("cetirizine" is not in "levocetirizine"; digits may follow: "amoxicillin500mg".) */
function containsName(text, name) {
  return new RegExp(`(^|[^a-z])${escapeRegExp(name)}(?![a-z])`).test(text);
}

/**
 * The reference medicine that best matches a written name or line of text.
 * Every name of a medicine found in the text adds its length to that
 * medicine's score, so the most specific one wins: "Esomeprazole" is not
 * Omeprazole, and "Amoxicillin + Clavulanic acid" is Co-Amoxiclav, not
 * Amoxicillin. Ties go to the earlier entry (single medicines come before
 * combinations). With allowPrefix, a partly typed name ("amox") also counts.
 */
export function bestDrugMatch(text, drugs = getDrugs(), { allowPrefix = false } = {}) {
  const value = lower(text);
  if (!value) return null;
  let best = null;
  let bestScore = 0;
  for (const drug of drugs) {
    const names = [...new Set([drug.genericName, drug.brandName, ...(drug.aliases || [])].map(lower).filter(Boolean))];
    let written = 0; // names written out in full
    let typed = 0; // a partly typed name, used only when nothing matched in full
    for (const name of names) {
      if (containsName(value, name)) written += name.length;
      else if (allowPrefix && value.length >= 4 && name.startsWith(value)) typed = value.length;
    }
    const score = written || typed;
    if (score > bestScore) {
      best = drug;
      bestScore = score;
    }
  }
  return best;
}

export function getCategories() {
  const seen = [...new Set(getDrugs().map((drug) => drug.category).filter(Boolean))].sort();
  return ['All', ...seen];
}

export function subscribeDrugs(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const list = (value) =>
  (Array.isArray(value) ? value : String(value ?? '').split('|'))
    .map((item) => text(item))
    .filter(Boolean)
    .slice(0, 50);

/** Checks one drug entry and returns it cleaned, or throws with the reason. */
function cleanDrug(raw, index) {
  const genericName = text(raw?.genericName, 120);
  if (!genericName) throw new Error(`Row ${index + 1}: genericName is required.`);
  const max = raw?.maxDailyMg === '' || raw?.maxDailyMg == null ? null : Number(raw.maxDailyMg);
  if (max !== null && (!Number.isFinite(max) || max <= 0 || max > 100000)) {
    throw new Error(`Row ${index + 1} (${genericName}): maxDailyMg must be a positive number in mg.`);
  }
  const drug = {
    id: `f${index + 1}`,
    genericName,
    brandName: text(raw.brandName, 120),
    category: text(raw.category, 60) || 'Other',
    maxDailyMg: max,
  };
  for (const field of LIST_FIELDS) drug[field] = list(raw[field]);
  drug.interactsWith = drug.interactsWith.map((name) => name.toLowerCase());
  drug.allergyGroups = drug.allergyGroups.map((name) => name.toLowerCase());
  drug.aliases = drug.aliases.map((name) => name.toLowerCase());
  return drug;
}

/** Minimal CSV reader: quoted fields, commas and newlines inside quotes. */
function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('The CSV needs a header row and at least one drug.');
  const header = rows[0].map((cell) => cell.trim());
  if (!header.includes('genericName')) throw new Error('The CSV header must include genericName.');
  return rows.slice(1).map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ''])));
}

/**
 * Parses a formulary file (JSON or CSV text) without saving it.
 * @returns {{ name: string, reviewedBy: string, reviewedAt: string, drugs: object[] }}
 */
export function parseFormulary(source, fileName = '') {
  const trimmed = String(source || '').trim();
  let meta = {};
  let rows;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) rows = parsed;
    else {
      if (parsed.format && parsed.format !== FORMULARY_FORMAT) throw new Error('This JSON file is not a formulary.');
      rows = parsed.drugs;
      meta = parsed;
    }
  } else {
    rows = parseCsv(trimmed);
  }
  if (!Array.isArray(rows) || !rows.length) throw new Error('No drugs were found in the file.');
  if (rows.length > MAX_DRUGS) throw new Error(`A formulary can hold up to ${MAX_DRUGS} drugs.`);
  return {
    name: text(meta.name, 80) || text(fileName.replace(/\.(json|csv)$/i, ''), 80) || 'Imported formulary',
    reviewedBy: text(meta.reviewedBy, 80),
    reviewedAt: text(meta.reviewedAt, 40),
    drugs: rows.map(cleanDrug),
  };
}

export async function importFormulary(parsed) {
  custom = { ...parsed, importedAt: new Date().toISOString() };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
  emit();
  return getSource();
}

export async function resetFormulary() {
  custom = null;
  await AsyncStorage.removeItem(STORAGE_KEY);
  emit();
}

export async function loadFormulary() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const stored = raw ? JSON.parse(raw) : null;
    custom = stored && Array.isArray(stored.drugs) && stored.drugs.length ? stored : null;
  } catch {
    custom = null;
  }
  emit();
  return getSource();
}

/** The current list as a CSV, to use as a template or to review. */
export function formularyToCsv(drugs = getDrugs()) {
  const cell = (value) => {
    const textValue = Array.isArray(value) ? value.join('|') : value ?? '';
    return /[",\n]/.test(String(textValue)) ? `"${String(textValue).replace(/"/g, '""')}"` : String(textValue);
  };
  return [CSV_COLUMNS.join(','), ...drugs.map((drug) => CSV_COLUMNS.map((column) => cell(drug[column])).join(','))].join('\n');
}
