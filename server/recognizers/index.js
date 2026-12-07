/**
 * Picks the handwriting-recognition engine from AI_PROVIDER in server/.env.
 *
 * To add an engine later (e.g. a self-hosted Qwen2.5-VL):
 *   1. write recognizers/qwen.js exporting createQwenRecognizer(), whose
 *      recognize(images) returns { prescription: normalizePrescription(raw), processing }
 *   2. add it to RECOGNIZERS below
 *   3. set AI_PROVIDER=qwen
 * Nothing else in the server or the app has to change.
 */
const RECOGNIZERS = {
  gemini: () => require('./gemini').createGeminiRecognizer(),
};

/** Returns the configured recognizer, or null when reading is switched off. */
function loadRecognizer(provider = process.env.AI_PROVIDER) {
  const name = String(provider || '').trim().toLowerCase();
  return RECOGNIZERS[name] ? RECOGNIZERS[name]() : null;
}

/**
 * Privacy: on the Gemini free tier, Google may use what you send (including
 * prescription photos) to improve its products, and people may review it.
 * Real patient data needs the paid tier (GEMINI_PAID_TIER=true, set only once
 * billing is on for the Google project) or a self-hosted model.
 */
function dataUseWarning(provider = process.env.AI_PROVIDER, paidTier = process.env.GEMINI_PAID_TIER) {
  if (String(provider || '').trim().toLowerCase() !== 'gemini') return null;
  if (String(paidTier || '').trim().toLowerCase() === 'true') return null;
  return 'Gemini FREE tier: Google may use uploaded images to improve its products. Do not send real patient prescriptions. For production, turn on billing (paid tier) and set GEMINI_PAID_TIER=true, or use a self-hosted model.';
}

module.exports = { loadRecognizer, dataUseWarning, RECOGNIZERS };
