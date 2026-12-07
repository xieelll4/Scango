/**
 * Official Philippine medicine names, used to RECOGNISE a medicine in the
 * text read from a prescription. Not dose or safety data: the safety checks
 * still use the reviewed reference list in drugRegistry.js.
 *
 * - DOH: Philippine National Formulary, Essential Medicines List
 *        (built by scripts/import-pnf.py)
 * - FDA: registered drug products, generic + brand names
 *        (built by scripts/import-fda.mjs; empty until you import it)
 */
import doh from './doh-pnf.json';
import fda from './fda-registered.json';

const MIN_LENGTH = 4; // shorter names match too many ordinary words

/**
 * One entry per name the reader should look for.
 * { name: what was matched, genericName: what to show, source: 'DOH PNF' | 'FDA' }
 */
function buildNames() {
  const names = [];
  const seen = new Set();
  const add = (name, genericName, source) => {
    const clean = String(name || '').trim();
    const key = clean.toLowerCase();
    if (clean.length < MIN_LENGTH || seen.has(key)) return;
    seen.add(key);
    names.push({ name: clean, genericName: genericName || clean, source });
  };
  for (const med of doh.medicines || []) {
    add(med.name, med.name, 'DOH PNF');
    for (const alias of med.aliases || []) add(alias, med.name, 'DOH PNF');
  }
  for (const med of fda.medicines || []) {
    add(med.genericName, med.genericName, 'FDA');
    for (const brand of med.brandNames || []) add(brand, med.genericName, 'FDA');
  }
  return names;
}

let cached = null;
export function getOfficialMedicineNames() {
  if (!cached) cached = buildNames();
  return cached;
}

export function getOfficialSources() {
  return [
    { id: 'doh', label: 'DOH Philippine National Formulary', count: doh.count || 0, importedAt: doh.importedAt, sourceUrl: doh.sourceUrl },
    { id: 'fda', label: 'FDA Philippines registered drugs', count: fda.count || 0, importedAt: fda.importedAt, sourceUrl: fda.sourceUrl },
  ];
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Finds the first official medicine name written in the text, as a whole word
 * (so "Zinc" does not match inside another word). When two names start at the
 * same place, the longer wins ("Isoniazid + Rifampicin" over "Isoniazid").
 */
export function findOfficialMedicine(text) {
  const haystack = String(text || '');
  let best = null;
  for (const entry of getOfficialMedicineNames()) {
    const match = new RegExp(`(^|[^A-Za-z])${escape(entry.name)}(?![A-Za-z])`, 'i').exec(haystack);
    if (!match) continue;
    const index = match.index + match[1].length;
    if (!best || index < best.index || (index === best.index && entry.name.length > best.entry.name.length)) {
      best = { entry, index };
    }
  }
  return best ? best.entry : null;
}
