/**
 * Every medicine on one prescription, as read by the AI (/api/scan) and then
 * checked by the user.
 *
 * A record keeps:
 *   extracted   - the older one-medicine fields (patient, prescriber, date and
 *                 the FIRST medicine), so history, search, safety checks and
 *                 older screens keep working;
 *   medications - every medicine, each confirmed by the user one by one.
 * The first medicine is kept the same in both places (see syncFirstMedicine).
 */
import { getDrugs } from '../data/drugRegistry';
import { getOfficialMedicineNames } from '../data/phMedicines';

/** The editable parts of one medicine, in display order (drug name is shown as the card title). */
export const MED_FIELDS = [
  { key: 'strength', label: 'Strength' },
  { key: 'dosageForm', label: 'Form' },
  { key: 'frequency', label: 'How often' },
  { key: 'duration', label: 'How long' },
  { key: 'quantity', label: 'Quantity' },
];
export const MED_FIELD_KEYS = ['drugName', ...MED_FIELDS.map((field) => field.key)];
export const medFieldLabel = (key) => (key === 'drugName' ? 'Medicine name' : MED_FIELDS.find((f) => f.key === key)?.label || key);

/** Prescription-level fields shown in "Extracted details" when the medicines have their own cards. */
export const DOCUMENT_FIELD_KEYS = ['patientName', 'prescriber', 'date'];

/** Fields that exist both in a medicine and in the older one-medicine fields. */
const SHARED_KEYS = ['drugName', 'strength', 'dosageForm', 'frequency', 'quantity'];

const CONFIDENCE_PERCENT = { high: 90, medium: 60, low: 30 };

/** New medicines from a scan: nothing is confirmed yet, whatever the AI's confidence. */
export function medicationsFromScan(prescription) {
  return (prescription?.medications || []).map((med, index) => ({
    id: `med_${index + 1}`,
    drugName: med.drugName || '',
    rawText: med.rawText || '',
    strength: med.strength || '',
    dosageForm: med.dosageForm || '',
    frequency: med.frequency || '',
    duration: med.duration || '',
    quantity: med.quantity || '',
    confidence: med.confidence || 'low',
    uncertainParts: Array.isArray(med.uncertainParts) ? med.uncertainParts : [],
    edited: {},
    confirmed: false,
  }));
}

/** The older one-medicine fields from a scan: document fields + the first medicine. */
export function fieldsFromScan(prescription, medications = medicationsFromScan(prescription)) {
  const first = medications[0];
  const percent = (med, key) => {
    if (!med || !med[key]) return 0;
    return med.uncertainParts.includes(key) ? 30 : CONFIDENCE_PERCENT[med.confidence] ?? 30;
  };
  const docField = (value) => ({ value: value || '', confidence: value ? 75 : 0, edited: false });
  const fields = {
    patientName: docField(prescription?.patientName),
    prescriber: docField(prescription?.doctorName),
    date: docField(prescription?.date),
  };
  for (const key of SHARED_KEYS) fields[key] = { value: first?.[key] || '', confidence: percent(first, key), edited: false };
  return fields;
}

/** Copies the first medicine into the older fields after it changes. */
export function syncFirstMedicine(fields, medications) {
  const first = medications?.[0];
  if (!fields || !first) return fields;
  const next = { ...fields };
  for (const key of SHARED_KEYS) {
    if ((next[key]?.value ?? '') !== first[key]) {
      next[key] = { ...(next[key] || {}), value: first[key], edited: true, confidence: 100 };
    }
  }
  return next;
}

/** Copies an edit of the older fields (e.g. from "Correct first issue") into the first medicine. */
export function syncFieldIntoFirstMedicine(medications, key, value) {
  if (!medications?.length || !SHARED_KEYS.includes(key)) return medications;
  return medications.map((med, index) =>
    index === 0 ? { ...med, [key]: value, edited: { ...med.edited, [key]: true }, confirmed: false } : med
  );
}

/** Returns a new list with one medicine field changed. Any change un-confirms that medicine. */
export function editMedication(medications, index, key, value) {
  return medications.map((med, i) =>
    i === index ? { ...med, [key]: value, edited: { ...med.edited, [key]: true }, confirmed: false } : med
  );
}

export function setMedicationConfirmed(medications, index, confirmed) {
  return medications.map((med, i) => (i === index ? { ...med, confirmed } : med));
}

export const allMedicationsConfirmed = (medications) => medications.length > 0 && medications.every((med) => med.confirmed);
export const confirmedCount = (medications) => medications.filter((med) => med.confirmed).length;

/** A field the user should look at: the AI was unsure, or it is blank, and the user has not edited it. */
export function needsAttention(med, key) {
  if (med.edited?.[key]) return false;
  if (key === 'drugName' && !med.drugName.trim()) return true;
  return med.uncertainParts.includes(key);
}

/** How many medicines have something to look at (unsure fields, low confidence or an unknown name). */
export function medicationsNeedingAttention(medications) {
  return medications.filter(
    (med) =>
      !med.confirmed &&
      (med.confidence === 'low' || MED_FIELD_KEYS.some((key) => needsAttention(med, key)) || !isKnownMedicine(med.drugName))
  ).length;
}

const norm = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Is this name in the reviewed reference list or the official DOH/FDA lists?
 * "Amoxicillin (Amoxil)" is checked as "Amoxicillin" and as "Amoxil".
 * @returns {null | 'reference' | 'official'}
 */
export function knownMedicineSource(name) {
  const value = norm(name);
  if (!value) return null;
  const candidates = new Set([value, norm(value.replace(/\(.*?\)/g, ''))]);
  for (const inside of value.matchAll(/\(([^)]+)\)/g)) candidates.add(norm(inside[1]));
  for (const drug of getDrugs()) {
    const names = [drug.genericName, drug.brandName, ...(drug.aliases || [])].map(norm);
    if (names.some((n) => n && candidates.has(n))) return 'reference';
  }
  if (getOfficialMedicineNames().some((entry) => candidates.has(norm(entry.name)))) return 'official';
  return null;
}
export const isKnownMedicine = (name) => Boolean(knownMedicineSource(name));

/** The one-medicine fields for one medicine, so the existing safety checks can run on each. */
export function medicationAsFields(med, fields) {
  const fieldsForMed = { ...fields };
  for (const key of SHARED_KEYS) fieldsForMed[key] = { value: med[key] || '', confidence: 100, edited: true };
  return fieldsForMed;
}
