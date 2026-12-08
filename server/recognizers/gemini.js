/**
 * Reads a prescription photo with Google Gemini (official @google/genai SDK).
 *
 * Settings come from server/.env, never from the app:
 *   GEMINI_API_KEY   required
 *   GEMINI_MODEL     default gemini-3.5-flash-lite (fast, and a much larger free daily allowance)
 *   GEMINI_FALLBACK_MODEL  default gemini-3.5-flash; used when the main model is out
 *                    of today's quota or keeps failing. Set it to "" to turn it off.
 *   GEMINI_THINKING_LEVEL  default MINIMAL (fastest; a stalled "thinking" reply was the
 *                    usual cause of timeouts). Set it to "" for the model's own default.
 *   GEMINI_TEMPERATURE  default 0 (see the note in .env.example)
 */
const { GoogleGenAI, ApiError, Type } = require('@google/genai');
const { withRetry } = require('./retry');
const { MEDICATION_FIELDS, RecognitionError, normalizePrescription } = require('./prescriptionShape');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash';
// One stuck attempt is cut off after this, so there is time left to retry.
const ATTEMPT_TIMEOUT_MS = 30_000;

// ---- What we ask Gemini to return -------------------------------------------
// "Structured output": Gemini must answer with JSON matching this schema, so we
// never have to dig fields out of free text. Every field is required, so an
// unreadable field comes back as "" rather than being silently left out.
const str = (description) => ({ type: Type.STRING, description });

const MEDICATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    drugName: str('Best reading of the drug name, generic first; brand in parentheses if written. "" if unreadable.'),
    rawText: str('The drug name letters exactly as written, even if misspelled. Use ? for letters you cannot see.'),
    strength: str('Amount and unit as written, e.g. "500 mg". "" if not written.'),
    dosageForm: str('tablet, capsule, syrup, suspension, drops, cream ... "" if not written.'),
    frequency: str('How often, as written, e.g. "1 tab TID" or "isang beses sa isang araw". "" if not written.'),
    duration: str('For how long, as written, e.g. "x 7 days". "" if not written.'),
    quantity: str('Amount to dispense, as written, e.g. "#21" or "30 tabs". "" if not written.'),
    confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'], description: 'How sure you are about this line.' },
    uncertainParts: {
      type: Type.ARRAY,
      items: { type: Type.STRING, enum: MEDICATION_FIELDS },
      description: 'Every field you could not read clearly or had to guess.',
    },
  },
  required: [...MEDICATION_FIELDS, 'confidence', 'uncertainParts'],
  // Gemini writes properties in this order; reading rawText before drugName
  // makes it look at the letters first and interpret them second.
  propertyOrdering: ['rawText', 'drugName', 'strength', 'dosageForm', 'frequency', 'duration', 'quantity', 'confidence', 'uncertainParts'],
};

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    patientName: str('Patient name as written, or "".'),
    doctorName: str('Prescribing doctor name as written, or "".'),
    date: str('Prescription date as written, or "".'),
    medications: { type: Type.ARRAY, items: MEDICATION_SCHEMA },
    notes: str('Other instructions written by the doctor (e.g. "after meals", follow-up date), or "". Not your own comments.'),
  },
  required: ['patientName', 'doctorName', 'date', 'medications', 'notes'],
  propertyOrdering: ['patientName', 'doctorName', 'date', 'medications', 'notes'],
};

// ---- The instructions -------------------------------------------------------
// The most important rule is "never invent": a blank field is safe (the user
// sees it is missing); a made-up dose is dangerous (it looks real).
const SYSTEM_PROMPT = `You read photos of handwritten medical prescriptions from the Philippines. The handwriting may be very messy. A person checks every value you return before it is used.

Rules:
1. Read every medication line, in order. Several photos are pages of the same prescription.
2. Use medical context to interpret unclear handwriting: real drug names, usual strengths, and abbreviations such as OD, qd, bid, tid, qid, q4h, q6h, q8h, prn, hs, ac, pc, po, # (quantity). Philippine prescriptions usually give the generic name, often with a brand name in parentheses. Directions may be in English, Filipino/Tagalog or a mix.
3. rawText: copy the letters of the drug name exactly as they appear on the page, even if misspelled or incomplete. Put ? for a letter you cannot make out.
4. drugName: your best reading of the intended medicine. Only give a name the handwriting actually supports.
5. NEVER invent information. If a field is not written, or you cannot read it, return "" for it. Do not fill in a usual dose, frequency, duration or quantity that is not written on the page.
6. Copy strength, frequency, duration and quantity as written, keeping abbreviations. Do not convert or explain them.
7. confidence: "high" only if every written part of the line is clearly legible; "medium" if you used context to work out some letters; "low" if you are guessing at any part of the drug name or strength. Put every field you are unsure about, or could not read, in uncertainParts.
8. If the image is not a prescription, or nothing is readable, return an empty medications list.
Do not give medical advice or comments.`;

// ---- Turning Gemini errors into clear messages --------------------------------

/** Gemini puts the real error as JSON in the message, e.g. {"error":{"code":429,"details":[...]}}. */
function errorBody(error) {
  try {
    return JSON.parse(error.message)?.error || null;
  } catch {
    return null;
  }
}

/** On 429, Gemini says how long to wait: details[].retryDelay = "37s". */
function retryAfterMs(error) {
  const details = errorBody(error)?.details;
  if (!Array.isArray(details)) return null;
  for (const detail of details) {
    const match = /^(\d+(?:\.\d+)?)s$/.exec(detail?.retryDelay || '');
    if (match) return Math.ceil(Number(match[1]) * 1000);
  }
  return null;
}

/** A per-DAY quota will not reset by waiting a few seconds, so retrying is pointless. */
function isDailyQuota(error) {
  return /PerDay/i.test(JSON.stringify(errorBody(error)?.details || ''));
}

const RETRYABLE_STATUS = new Set([429, 500, 503, 504]);

function isRetryable(error) {
  if (error instanceof RecognitionError) return error.code === 'AI_TIMEOUT';
  if (!(error instanceof ApiError)) return false;
  if (error.status === 429 && isDailyQuota(error)) return false;
  return RETRYABLE_STATUS.has(error.status);
}

/**
 * Worth trying the other model: today's quota for this model is used up, the
 * model is unavailable, or it kept stalling or erroring on Google's side.
 */
function shouldFallBack(error) {
  const code = toRecognitionError(error).code;
  return ['AI_DAILY_LIMIT', 'AI_MODEL_NOT_FOUND', 'AI_TIMEOUT', 'AI_PROVIDER_UNAVAILABLE', 'AI_RATE_LIMITED'].includes(code);
}

/** Converts any failure into a RecognitionError with a message the app can show. */
function toRecognitionError(error) {
  if (error instanceof RecognitionError) return error;
  if (error instanceof ApiError) {
    const body = errorBody(error);
    const reason = JSON.stringify(body?.details || '') + (body?.message || '');
    if (error.status !== 429) {
      // Google's reason, for the server log. It never contains the API key or the image.
      console.error(`[gemini] ${error.status}: ${String(body?.message || error.message).slice(0, 300)}`);
    }
    if (/location is not supported|not available in your country|FAILED_PRECONDITION/i.test(reason)) {
      return new RecognitionError(
        'AI_REGION_NOT_SUPPORTED',
        'Google does not allow the free Gemini tier from this server\'s location. Turn on billing for the key, or move the server to another region.',
        503
      );
    }
    if (error.status === 401 || error.status === 403 || /API_KEY_INVALID|API key not valid|API key expired/i.test(reason)) {
      return new RecognitionError('AI_PROVIDER_AUTH', 'The server\'s Gemini API key was rejected. Check GEMINI_API_KEY in the server settings (server/.env, or Environment on Render).', 503);
    }
    if (error.status === 429) {
      return isDailyQuota(error)
        ? new RecognitionError('AI_DAILY_LIMIT', 'Today\'s free Gemini limit has been used up. Try again tomorrow, or switch to the paid tier.', 429, { retryAfterMs: 3_600_000 })
        : new RecognitionError('AI_RATE_LIMITED', 'The reading service is busy. Wait a minute and try again.', 429, { retryAfterMs: error.retryAfterMs ?? 60_000 });
    }
    if (error.status === 404) {
      return new RecognitionError('AI_MODEL_NOT_FOUND', 'The Gemini model in GEMINI_MODEL does not exist or is not available to this key.', 503);
    }
    if (error.status === 400) {
      const detail = String(body?.message || '').replace(/[^\w\s.,:;'()/-]/g, '').slice(0, 160);
      return new RecognitionError('AI_BAD_REQUEST', `The reading service could not use this image. Try another photo.${detail ? ` (Google: ${detail})` : ''}`, 422);
    }
    if (error.status >= 500) {
      return new RecognitionError('AI_PROVIDER_UNAVAILABLE', 'The reading service is having problems. Try again in a few minutes.', 503);
    }
  }
  return new RecognitionError('AI_PROVIDER_UNREACHABLE', 'Could not reach the reading service. Check the server\'s internet connection.', 502);
}

// Finish reasons that mean Gemini refused or was blocked, rather than finished.
const DECLINED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT']);

// ---- The recognizer -----------------------------------------------------------

/**
 * @param {object} [options]  all optional; tests pass a fake `client`
 */
function createGeminiRecognizer({
  client,
  apiKey = process.env.GEMINI_API_KEY,
  model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim(),
  temperature = Number(process.env.GEMINI_TEMPERATURE ?? 0),
  fallbackModel = (process.env.GEMINI_FALLBACK_MODEL ?? (client ? '' : DEFAULT_FALLBACK_MODEL)).trim(),
  thinkingLevel = (process.env.GEMINI_THINKING_LEVEL ?? (client ? '' : 'MINIMAL')).trim().toUpperCase(),
  budgetMs = 100_000, // the app waits 120 s for the scan; leave room for the upload
  retry = {},
} = {}) {
  if (!client && !apiKey) {
    throw new Error('GEMINI_API_KEY is not set. Put it in server/.env (see server/.env.example).');
  }
  const ai = client || new GoogleGenAI({ apiKey });

  async function callGemini(images, remainingMs, modelName) {
    const parts = [];
    images.forEach((image, index) => {
      if (images.length > 1) parts.push({ text: `Page ${index + 1} of ${images.length}:` });
      parts.push({ inlineData: { mimeType: image.mediaType, data: image.data.toString('base64') } });
    });
    parts.push({ text: 'Read this prescription.' });

    // Our own timeout for this one attempt, so a stuck request can be retried.
    const signal = AbortSignal.timeout(Math.max(5000, Math.min(remainingMs, ATTEMPT_TIMEOUT_MS)));
    let response;
    try {
      response = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature, // 0 = the same image gives the same answer, no "creativity"
          maxOutputTokens: 8192, // stops a runaway answer
          abortSignal: signal,
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });
    } catch (error) {
      if (signal.aborted) throw new RecognitionError('AI_TIMEOUT', 'The reading service took too long to answer. Try again.', 504);
      throw error;
    }

    if (response.promptFeedback?.blockReason) {
      throw new RecognitionError('AI_DECLINED', 'The reading service declined this image. Try a clearer photo of the prescription only.', 422);
    }
    const finish = response.candidates?.[0]?.finishReason;
    if (DECLINED.has(finish)) {
      throw new RecognitionError('AI_DECLINED', 'The reading service declined this image. Try a clearer photo of the prescription only.', 422);
    }
    if (finish === 'MAX_TOKENS') {
      throw new RecognitionError('AI_TRUNCATED', 'The answer was cut off. Try photographing fewer pages at a time.', 502);
    }
    try {
      return JSON.parse(response.text || '');
    } catch {
      throw new RecognitionError('INVALID_MODEL_OUTPUT', 'The reading service returned an answer we could not use. Try again.', 502);
    }
  }

  /** @param {{ data: Buffer, mediaType: string }[]} images */
  async function recognize(images) {
    const pages = Array.isArray(images) ? images : [images];
    const startedAt = Date.now();
    const attempt = (modelName, budget) =>
      withRetry(({ remainingMs }) => callGemini(pages, remainingMs, modelName), {
        isRetryable,
        retryAfterMs,
        budgetMs: budget,
        ...retry,
      });
    let outcome;
    let usedModel = model;
    try {
      try {
        outcome = await attempt(model, budgetMs);
      } catch (error) {
        const left = budgetMs - (Date.now() - startedAt);
        if (!fallbackModel || fallbackModel === model || !shouldFallBack(error) || left < 10_000) throw error;
        console.warn(`[gemini] ${model} failed (${toRecognitionError(error).code}); trying ${fallbackModel}`);
        usedModel = fallbackModel;
        outcome = await attempt(fallbackModel, left);
      }
    } catch (error) {
      const mapped = toRecognitionError(error);
      if (error.retryAfterMs != null && mapped.status === 429) mapped.retryAfterMs = error.retryAfterMs;
      mapped.attempts = error.attempts;
      throw mapped;
    }
    return {
      prescription: normalizePrescription(outcome.value),
      processing: {
        provider: 'gemini',
        model: usedModel,
        attempts: outcome.attempts,
        completedAt: new Date().toISOString(),
      },
    };
  }

  return { provider: 'gemini', model, recognize };
}

module.exports = { createGeminiRecognizer, RESPONSE_SCHEMA, SYSTEM_PROMPT, retryAfterMs, isRetryable, toRecognitionError };
