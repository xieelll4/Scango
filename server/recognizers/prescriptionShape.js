/**
 * The one prescription shape every recognizer must return.
 *
 * This is what makes the AI engine swappable: Gemini today, a self-hosted model
 * (e.g. Qwen2.5-VL) later. Each engine only has to turn its raw answer into
 * this shape with normalizePrescription(). Everything after it (drug matching,
 * dose checks, the review screen, logging, evaluation) only knows this shape.
 *
 * A recognizer is any object like:
 *   {
 *     provider: 'gemini',
 *     model: 'gemini-3.5-flash',
 *     recognize(images) -> Promise<{ prescription, processing }>
 *   }
 * where images = [{ data: Buffer, mediaType: 'image/jpeg' }, ...] are the pages
 * of ONE prescription, in order.
 */

const MEDICATION_FIELDS = ['drugName', 'rawText', 'strength', 'dosageForm', 'frequency', 'duration', 'quantity'];
const CONFIDENCE_LEVELS = ['high', 'medium', 'low'];
const MAX_TEXT = 300;
const MAX_MEDICATIONS = 20;

/** An error with a code and HTTP status the server can pass to the app as is. */
class RecognitionError extends Error {
  constructor(code, message, status = 502, { retryAfterMs = null } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const text = (value) => (typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : '');

/**
 * Cleans a model's answer into the shared shape. We never trust model output
 * blindly: wrong types become "", unknown confidence becomes "low", and an
 * empty drug name always counts as uncertain.
 */
function normalizePrescription(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RecognitionError('INVALID_MODEL_OUTPUT', 'The AI returned an unexpected shape.');
  }
  const medications = (Array.isArray(raw.medications) ? raw.medications : [])
    .filter((med) => med && typeof med === 'object')
    .slice(0, MAX_MEDICATIONS)
    .map((med) => {
      const out = {};
      for (const field of MEDICATION_FIELDS) out[field] = text(med[field]);

      const uncertain = new Set(
        (Array.isArray(med.uncertainParts) ? med.uncertainParts : []).filter((part) => MEDICATION_FIELDS.includes(part))
      );
      let confidence = CONFIDENCE_LEVELS.includes(med.confidence) ? med.confidence : 'low';
      // No drug name read = we cannot be confident about this line, whatever the model says.
      if (!out.drugName) {
        uncertain.add('drugName');
        confidence = 'low';
      }
      out.confidence = confidence;
      out.uncertainParts = MEDICATION_FIELDS.filter((field) => uncertain.has(field));
      return out;
    })
    // Drop lines where the model read nothing at all.
    .filter((med) => MEDICATION_FIELDS.some((field) => med[field]));

  return {
    patientName: text(raw.patientName),
    doctorName: text(raw.doctorName),
    date: text(raw.date),
    notes: text(raw.notes),
    medications,
  };
}

const CONFIDENCE_TO_PERCENT = { high: 90, medium: 60, low: 30 };

/**
 * Turns the new prescription shape into the older one-medication "version 1"
 * fields, so the app's current screen keeps working with Gemini until it moves
 * to /api/scan. Returns the raw input for claudeExtractor.toContract().
 */
function toVersion1Raw(prescription) {
  const first = prescription.medications[0] || {};
  const uncertain = new Set(first.uncertainParts || []);
  const percent = CONFIDENCE_TO_PERCENT[first.confidence] ?? 30;
  const medField = (key) => ({ value: first[key] || '', confidence: uncertain.has(key) ? 30 : percent });
  const docField = (value) => ({ value: value || '', confidence: value ? 70 : 0 });

  const warnings = [...uncertain]
    .filter((key) => ['drugName', 'strength', 'dosageForm', 'frequency', 'quantity'].includes(key))
    .map((field) => ({ code: 'unreadable_field', field }));
  if (prescription.medications.length > 1) warnings.push({ code: 'inconsistent_format', field: 'drugName' });

  return {
    fields: {
      patientName: docField(prescription.patientName),
      drugName: medField('drugName'),
      strength: medField('strength'),
      dosageForm: medField('dosageForm'),
      frequency: medField('frequency'),
      quantity: medField('quantity'),
      prescriber: docField(prescription.doctorName),
      date: docField(prescription.date),
    },
    warnings,
  };
}

module.exports = {
  MEDICATION_FIELDS,
  CONFIDENCE_LEVELS,
  RecognitionError,
  normalizePrescription,
  toVersion1Raw,
};
