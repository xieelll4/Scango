import { getDrugs } from '../data/drugRegistry';
import { findDrug } from '../utils/safetyChecks';
import { findOfficialMedicine, getOfficialMedicineNames } from '../data/phMedicines';

/**
 * Two ways to fill in a prescription without an AI server:
 * - processPrescription(uri): demo mode. The image is not read; a sample
 *   prescription is returned and clearly labelled as demo data.
 * - processPrescription(null, { rawText }): real reading of text the
 *   pharmacist pasted (for example copied with iPhone Live Text). It runs on
 *   the device and nothing is uploaded.
 * Camera photos are read on the phone by onDeviceOcr.js, and the text it
 * finds goes through parsePrescriptionText below.
 */

/** Today on the phone's own calendar (toISOString would give the UTC date). */
function todayLocal() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const DEMO_TEMPLATES = [
  {
    patientName: { value: 'Maria Santos', confidence: 98 },
    drugName: { value: 'Amoxicillin', confidence: 93 },
    strength: { value: '500 mg', confidence: 95 },
    dosageForm: { value: 'Capsule', confidence: 89 },
    frequency: { value: '3 times daily', confidence: 84 },
    quantity: { value: '21', confidence: 78 },
    prescriber: { value: 'Dr. A. Reyes', confidence: 92 },
    date: { value: todayLocal(), confidence: 96 },
  },
  {
    patientName: { value: 'Carlos Mendoza', confidence: 95 },
    drugName: { value: 'Ibuprofen', confidence: 90 },
    strength: { value: '400 mg', confidence: 94 },
    dosageForm: { value: 'Tablet', confidence: 91 },
    frequency: { value: 'Every 8 hours with food', confidence: 81 },
    quantity: { value: '15', confidence: 79 },
    prescriber: { value: 'Dr. L. Villanueva', confidence: 90 },
    date: { value: todayLocal(), confidence: 95 },
  },
  {
    patientName: { value: 'Elena Cruz', confidence: 96 },
    drugName: { value: 'Metformin', confidence: 92 },
    strength: { value: '500 mg', confidence: 96 },
    dosageForm: { value: 'Tablet', confidence: 93 },
    frequency: { value: 'Twice daily with meals', confidence: 86 },
    quantity: { value: '60', confidence: 82 },
    prescriber: { value: 'Dr. R. Bautista', confidence: 88 },
    date: { value: todayLocal(), confidence: 94 },
  },
];

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function findDrugReference(drugName) {
  return findDrug(drugName);
}

// Latin shorthand used on prescriptions, spelled out.
const SIG_ABBREVIATIONS = [
  [/^(?:od|qd)$/i, () => 'Once daily'],
  [/^bid$/i, () => 'Twice daily'],
  [/^tid$/i, () => 'Three times daily'],
  [/^qid$/i, () => 'Four times daily'],
  [/^hs$/i, () => 'At bedtime'],
  [/^prn$/i, () => 'As needed'],
  [/^q(\d+)h$/i, (hours) => `Every ${hours} hours`],
];

/** "BID" → "Twice daily (BID)"; anything longer is kept as written. */
export function expandFrequency(value) {
  const text = String(value || '').trim();
  for (const [pattern, spell] of SIG_ABBREVIATIONS) {
    const match = text.match(pattern);
    if (match) return `${spell(match[1])} (${text.toUpperCase()})`;
  }
  return text;
}

// Header lines that look like a name but are the clinic or its address.
const NOT_A_PERSON =
  /\b(?:clinic|hospital|cent(?:er|re)|medical|health|pharmacy|laborator\w*|diagnostics?|street|avenue|road|city|province|barangay|tel|phone)\b/i;

/** The first line that is just two or three capitalised words, e.g. "Maria Santos". */
function nameOnlyLine(text) {
  const line = text
    .split(/\n/)
    .map((value) => value.trim())
    .find((value) => /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}$/.test(value) && !NOT_A_PERSON.test(value));
  return line || '';
}

/** Letters to change, add or drop to turn a into b, stopping once past max. */
function editDistance(a, b, max) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowBest = i;
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowBest = Math.min(rowBest, current[j]);
    }
    if (rowBest > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

/**
 * A medicine whose name is a letter or two off a word in the text, as when
 * handwriting is misread ("Amoxicilin", "Losarten"). Only used when no name
 * matched exactly, and its score marks it for checking.
 */
function closeDrugMatch(text, drugs) {
  const words = new Set(text.toLowerCase().match(/[a-z]{5,}/g) || []);
  let best = null;
  drugs.forEach((drug) => {
    [drug.genericName, drug.brandName].forEach((name) => {
      const target = String(name || '').toLowerCase().split(/[^a-z]/)[0];
      if (target.length < 5) return;
      const allowed = target.length >= 8 ? 2 : 1;
      words.forEach((word) => {
        if (Math.abs(word.length - target.length) > allowed) return;
        const distance = editDistance(word, target, allowed);
        if (distance <= allowed && (!best || distance < best.distance)) best = { drug, distance };
      });
    });
  });
  return best?.drug || null;
}

function matchLine(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return '';
}

/**
 * Fills in the prescription fields from text. options.source labels where the
 * text came from ('pasted_text' or 'device_ocr'); options.ocrConfidence (0–100)
 * lowers every score when the photo was hard to read.
 */
export function parsePrescriptionText(rawText, options = {}) {
  const text = String(rawText || '').trim();
  if (!text) throw new Error('Prescription text is empty.');

  // 1. The reviewed reference list (it has dose and interaction data).
  const drugs = getDrugs();
  const exactDrug = drugs.find(
    (drug) =>
      text.toLowerCase().includes(drug.genericName.toLowerCase()) ||
      (drug.brandName && text.toLowerCase().includes(drug.brandName.toLowerCase()))
  );
  // 2. Official DOH/FDA names written out in full (recognition only).
  const official = exactDrug ? null : findOfficialMedicine(text);
  // 3. A name one or two letters off (misread handwriting), from either list.
  const officialAsDrugs = getOfficialMedicineNames().map((entry) => ({ genericName: entry.genericName, brandName: entry.name }));
  const matchedDrug =
    exactDrug || (official ? { genericName: official.genericName } : closeDrugMatch(text, [...drugs, ...officialAsDrugs]));

  // Empty when not found, so the review screen asks the pharmacist to fill it in.
  const patientName =
    matchLine(text, [
      // Stops at a wide gap or the next label on the same line ("Age: 45").
      /(?:patient(?:'?s)?(?:\s*name)?|pt|name)\s*[:\-]\s*([^\n,;\t]+?)(?=\s{2,}|\s+(?:age|sex|gender|address|date)\b|[\n,;\t]|$)/i,
    ]) || nameOnlyLine(text);

  const drugName =
    matchedDrug?.genericName ||
    matchLine(text, [/(?:rx|drug|medication|med)\s*[:\-]\s*([A-Za-z0-9\s\-]+?)(?:\s+\d|\n|,|$)/i]);

  // Strength, form and directions come only from the text: a guess from the
  // drug list could put the wrong dose on the label.
  const strength = matchLine(text, [/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu)\b|\d+(?:\.\d+)?\s*%)/i]);

  const writtenForm = matchLine(text, [
    /\b(capsule|tablet|caplet|syrup|suspension|cream|ointment|drops|inhaler|solution)s?\b/i,
    /\b(caps?|tabs?)\b\.?/i,
  ]);
  const dosageForm = /^caps?$/i.test(writtenForm) ? 'capsule' : /^tabs?$/i.test(writtenForm) ? 'tablet' : writtenForm;

  const frequency = expandFrequency(
    matchLine(text, [
      /(?:sig|take|directions?|freq(?:uency)?)\s*[:\-]?\s*([^\n]+)/i,
      /\b((?:once|twice|three|\d+\s*times?)\s+(?:daily|a day|per day)(?:[^\n,.]*))/i,
      /\b(every\s+\d+(?:-\d+)?\s*hours?[^\n,.]*)/i,
      /\b(q\d+h|bid|tid|qid|od|qd|hs|prn)\b/i,
    ])
  );

  const quantity = matchLine(text, [
    /(?:qty|quantity|#)\s*[:\-]?\s*(\d+)/i,
    /\bdisp(?:ense)?\s*[:#]?\s*(\d+)/i,
  ]);

  const prescriber = matchLine(text, [
    /(?:prescriber|doctor|physician|md)\s*[:\-]\s*([^\n,;]+)/i,
    /\b(Dr\.?\s+[A-Z][A-Za-z.\s]{1,28})/i,
  ]);

  const writtenDate = matchLine(text, [
    /\b(\d{4}-\d{2}-\d{2})\b/,
    /\b(\d{1,2}\/\d{1,2}\/\d{2,4})\b/,
    /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})\b/i,
  ]);
  // No date on the slip: assume today, but mark it for checking.
  const date = writtenDate || todayLocal();

  // High when the text said it, low (shown as "to verify") when it didn't.
  // A blurry photo lowers the high scores too, so more fields get checked.
  const quality =
    typeof options.ocrConfidence === 'number' ? Math.min(1, Math.max(0.6, options.ocrConfidence / 90)) : 1;
  const score = (val, high, low) => (val ? Math.round(high * quality) : low);

  const fields = {
    patientName: { value: patientName, confidence: score(patientName, 94, 58), edited: false },
    drugName: { value: drugName, confidence: score(drugName, exactDrug ? 96 : official ? 90 : 78, 55), edited: false },
    strength: { value: strength, confidence: score(strength, 95, 62), edited: false },
    dosageForm: {
      value: dosageForm ? dosageForm.charAt(0).toUpperCase() + dosageForm.slice(1) : '',
      confidence: score(dosageForm, 91, 68),
      edited: false,
    },
    frequency: { value: frequency, confidence: score(frequency, 88, 65), edited: false },
    quantity: { value: quantity, confidence: score(quantity, 92, 60), edited: false },
    prescriber: { value: prescriber, confidence: score(prescriber, 90, 64), edited: false },
    date: { value: date, confidence: score(writtenDate, 95, 60), edited: false },
  };

  return buildResult(fields, { sourceText: text, isDemo: false, source: options.source || 'pasted_text' });
}

function buildResult(fields, extra = {}) {
  const confidenceScores = {};
  Object.entries(fields).forEach(([key, field]) => {
    confidenceScores[key] = field.confidence;
  });

  const overallConfidence = Math.round(
    Object.values(confidenceScores).reduce((sum, value) => sum + value, 0) /
      Object.keys(confidenceScores).length
  );

  return {
    fields,
    confidenceScores,
    overallConfidence,
    extractedFields: Object.keys(fields).length,
    processedAt: new Date().toISOString(),
    patientName: fields.patientName.value,
    drugName: fields.drugName.value,
    dosage: fields.strength.value,
    frequency: fields.frequency.value,
    ...extra,
  };
}

export const ocrService = {
  parsePrescriptionText,
  findDrugReference,

  async processPrescription(uri, options = {}) {
    if (options.rawText) {
      await delay(350);
      return parsePrescriptionText(options.rawText);
    }
    if (!uri) throw new Error('No prescription image was provided.');
    await delay(900);

    const seedSource = String(options.fileName || uri);
    const hash = seedSource.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const template = DEMO_TEMPLATES[hash % DEMO_TEMPLATES.length];

    const fields = {};
    Object.entries(template).forEach(([key, field]) => {
      fields[key] = { value: field.value, confidence: field.confidence, edited: false };
    });

    return buildResult(fields, {
      sourceImageUri: uri,
      isDemo: true,
      duration: '7 days',
    });
  },

  async processPrescriptionWithProvider() {
    throw new Error('No AI provider is configured. Use the explicit-consent backend integration when available.');
  },
};

export default ocrService;
