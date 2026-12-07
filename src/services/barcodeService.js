/**
 * Medicine box barcodes the pharmacy has linked to a drug and strength.
 *
 * There is no public barcode-to-drug database to rely on, so the app learns:
 * the first time a box is scanned, the pharmacist confirms what it is. After
 * that, every scan of the same barcode is checked against the prescription.
 */
import { readJson, writeJson } from './secureStorage';
import { findDrug, parseStrengthMg } from '../utils/safetyChecks';
import { recordField } from '../utils/patients';

const KEY = '@prescription_reader:barcodes';

const norm = (value) => String(value || '').trim().toLowerCase();
export const cleanCode = (value) => String(value || '').replace(/\s+/g, '').slice(0, 64);

async function getLinks() {
  const stored = await readJson(KEY);
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

export async function linkBarcode(code, { drugName, strength, by }) {
  const links = await getLinks();
  links[cleanCode(code)] = {
    drugName: String(drugName || '').trim(),
    strength: String(strength || '').trim(),
    linkedBy: by,
    linkedAt: new Date().toISOString(),
  };
  await writeJson(KEY, links);
  return links[cleanCode(code)];
}

export async function countLinks() {
  return Object.keys(await getLinks()).length;
}

/**
 * Compares a scanned box with a prescription record.
 * @returns {Promise<{ status: 'match'|'drug-mismatch'|'strength-mismatch'|'unknown', link: object|null }>}
 */
export async function checkBarcode(code, record) {
  const link = (await getLinks())[cleanCode(code)] || null;
  if (!link) return { status: 'unknown', link: null };

  const prescribedName = recordField(record, 'drugName');
  const prescribedDrug = findDrug(prescribedName);
  const boxDrug = findDrug(link.drugName);
  const sameDrug =
    prescribedDrug && boxDrug ? prescribedDrug.id === boxDrug.id : norm(prescribedName) === norm(link.drugName);
  if (!sameDrug) return { status: 'drug-mismatch', link };

  const prescribedMg = parseStrengthMg(recordField(record, 'strength'));
  const boxMg = parseStrengthMg(link.strength);
  if (prescribedMg !== null && boxMg !== null && Math.abs(prescribedMg - boxMg) > 0.001) {
    return { status: 'strength-mismatch', link };
  }
  return { status: 'match', link };
}
