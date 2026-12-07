/**
 * Prescription safety checks against the sample reference list.
 *
 * These are prompts for the pharmacist, not clinical decisions: every result
 * says what was compared so it can be checked by hand.
 */
import { getDrugs } from '../data/drugRegistry';

const DAY_MS = 24 * 60 * 60 * 1000;
const DUPLICATE_WINDOW_DAYS = 30;
const INTERACTION_WINDOW_DAYS = 90;

const norm = (value) => String(value || '').trim().toLowerCase();

/** Finds a drug by generic name, brand name or alias anywhere in the text. */
export function findDrug(name) {
  const text = norm(name);
  if (!text) return null;
  return (
    getDrugs().find((drug) =>
      [drug.genericName, drug.brandName, ...(drug.aliases || [])]
        .filter(Boolean)
        .some((candidate) => {
          const value = norm(candidate);
          return text.includes(value) || (text.length >= 4 && value.startsWith(text));
        })
    ) || null
  );
}

/** "500 mg" → 500, "1 g" → 1000, "250mcg" → 0.25. Returns null when unclear. */
export function parseStrengthMg(text) {
  const match = /(\d+(?:[.,]\d+)?)\s*(mg|g|mcg|µg|ug)\b/i.exec(String(text || ''));
  if (!match) return null;
  const amount = Number(match[1].replace(',', '.'));
  const unit = match[2].toLowerCase();
  if (unit === 'g') return amount * 1000;
  if (unit === 'mcg' || unit === 'µg' || unit === 'ug') return amount / 1000;
  return amount;
}

/** Doses per day from directions such as "TID", "twice daily", "every 8 hours". */
export function parseDosesPerDay(text) {
  const value = norm(text);
  if (!value) return null;
  const every = /(?:every|q)\s*(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/.exec(value);
  if (every) {
    const hours = Number(every[1]);
    return hours > 0 ? Math.max(1, Math.floor(24 / hours)) : null;
  }
  const times = /(\d+)\s*(?:x|times)\s*(?:a|per|\/)?\s*(?:day|daily)/.exec(value);
  if (times) return Number(times[1]);
  if (/\b(qid|four times)\b/.test(value)) return 4;
  if (/\b(tid|thrice|three times)\b/.test(value)) return 3;
  if (/\b(bid|twice|two times)\b/.test(value)) return 2;
  if (/\b(od|qd|once|daily|at bedtime|hs|every morning|every night)\b/.test(value)) return 1;
  return null;
}

/** Units taken per dose from "2 tabs", "1 capsule"; defaults to 1. */
export function parseUnitsPerDose(text) {
  const match = /(\d+(?:\.\d+)?)\s*(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules|pc|pcs)\b/.exec(norm(text));
  return match ? Number(match[1]) : 1;
}

export function patientKey(name) {
  return norm(name)
    .replace(/^(mr|mrs|ms|miss|dr)\.?\s+/, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const fieldValue = (fields, key) => {
  const entry = fields?.[key];
  return typeof entry === 'object' && entry !== null ? String(entry.value ?? '') : String(entry ?? '');
};

const recordDrugName = (record) => fieldValue(record?.extracted, 'drugName') || record?.drugName || '';
const recordTime = (record) => {
  const time = Date.parse(record?.confirmedAt || record?.createdAt || record?.date || '');
  return Number.isNaN(time) ? null : time;
};
const shortDate = (time) =>
  new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const interacts = (a, b) =>
  a.interactsWith.includes(norm(b.genericName)) || b.interactsWith.includes(norm(a.genericName));

/**
 * @param {{
 *   fields: Record<string, {value: string}>,
 *   patientRecords?: object[],   // other saved records for the same patient
 *   allergies?: string[],        // the patient's recorded allergies
 *   currentId?: string,
 *   now?: number,
 * }} input
 * @returns {{ drug: object|null, results: {id: string, level: 'high'|'medium'|'info', title: string, detail: string}[] }}
 */
export function runSafetyChecks({ fields, patientRecords = [], allergies = [], currentId, now = Date.now() }) {
  const results = [];
  const drugName = fieldValue(fields, 'drugName');
  const drug = findDrug(drugName);

  if (!drugName.trim()) {
    return { drug: null, results };
  }
  if (!drug) {
    results.push({
      id: 'unknown-drug',
      level: 'info',
      title: 'Not in the reference list',
      detail: `"${drugName}" isn't in the ${getDrugs().length}-medicine reference list, so dose and interaction checks were skipped. Check it manually.`,
    });
    return { drug: null, results };
  }

  // Allergy against the patient's recorded allergies.
  const allergyHits = allergies.filter((allergy) => {
    const value = norm(allergy);
    return (
      value &&
      (drug.allergyGroups.some((group) => value.includes(group) || group.includes(value)) ||
        norm(drug.genericName).includes(value) ||
        value.includes(norm(drug.genericName)))
    );
  });
  if (allergyHits.length) {
    results.push({
      id: 'allergy',
      level: 'high',
      title: 'Recorded allergy',
      detail: `The patient has a recorded allergy to ${allergyHits.join(', ')}. ${drug.genericName} belongs to that group.`,
    });
  }

  // Daily dose against the usual adult maximum.
  const strengthMg = parseStrengthMg(fieldValue(fields, 'strength'));
  const frequencyText = fieldValue(fields, 'frequency');
  const doses = parseDosesPerDay(frequencyText);
  if (drug.maxDailyMg && strengthMg && doses) {
    const daily = strengthMg * parseUnitsPerDose(frequencyText) * doses;
    if (daily > drug.maxDailyMg) {
      results.push({
        id: 'max-dose',
        level: 'high',
        title: 'Above the usual daily maximum',
        detail: `${daily.toLocaleString()} mg a day from "${frequencyText}" is more than the usual adult maximum of ${drug.maxDailyMg.toLocaleString()} mg for ${drug.genericName}.`,
      });
    }
  }

  // Strength that isn't a listed product strength.
  const strengthText = fieldValue(fields, 'strength');
  if (strengthMg && drug.strengths.length) {
    const listed = drug.strengths.map(parseStrengthMg).filter((value) => value !== null);
    if (listed.length && !listed.some((value) => Math.abs(value - strengthMg) < 0.001)) {
      results.push({
        id: 'strength',
        level: 'medium',
        title: 'Unusual strength',
        detail: `${strengthText} isn't a listed strength of ${drug.genericName} (${drug.strengths.join(', ')}).`,
      });
    }
  }

  // Duplicates and interactions with the patient's other recent medicines.
  const others = patientRecords.filter((record) => record?.id !== currentId);
  const duplicates = [];
  const interactions = new Map();
  for (const record of others) {
    const time = recordTime(record);
    if (time === null) continue;
    const age = now - time;
    const other = findDrug(recordDrugName(record));
    if (!other) continue;
    if (other.id === drug.id && age <= DUPLICATE_WINDOW_DAYS * DAY_MS) duplicates.push(time);
    if (other.id !== drug.id && age <= INTERACTION_WINDOW_DAYS * DAY_MS && interacts(drug, other)) {
      if (!interactions.has(other.id)) interactions.set(other.id, { other, time });
    }
  }
  if (duplicates.length) {
    results.push({
      id: 'duplicate',
      level: 'medium',
      title: 'Possible duplicate',
      detail: `${drug.genericName} was also recorded for this patient on ${duplicates.map(shortDate).join(', ')}.`,
    });
  }
  for (const { other, time } of interactions.values()) {
    const note = [...drug.interactions, ...other.interactions].find((text) =>
      norm(text).includes(norm(other.genericName)) || norm(text).includes(norm(drug.genericName))
    );
    results.push({
      id: `interaction-${other.id}`,
      level: 'high',
      title: `Interaction with ${other.genericName}`,
      detail: `${other.genericName} was recorded for this patient on ${shortDate(time)}.${note ? ` ${note}.` : ''}`,
    });
  }

  const order = { high: 0, medium: 1, info: 2 };
  results.sort((a, b) => order[a.level] - order[b.level]);
  return { drug, results };
}
