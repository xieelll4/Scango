/**
 * Reads a prescription photo with Claude and returns the app's version-1
 * analysis contract (see server/README.md).
 *
 * Credentials never live in this file or in the app: the Anthropic client
 * reads ANTHROPIC_API_KEY, or a profile saved by `ant auth login`.
 */
const Anthropic = require('@anthropic-ai/sdk').default;

const FIELD_KEYS = [
  'patientName',
  'drugName',
  'strength',
  'dosageForm',
  'frequency',
  'quantity',
  'prescriber',
  'date',
];
const WARNING_CODES = ['missing_field', 'unreadable_field', 'inconsistent_format'];
const DEFAULT_MODEL = 'claude-opus-5-5';
const MAX_VALUE_LENGTH = 300;

const fieldSchema = {
  type: 'object',
  properties: {
    value: { type: 'string' },
    confidence: { type: 'integer' },
  },
  required: ['value', 'confidence'],
  additionalProperties: false,
};

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    fields: {
      type: 'object',
      properties: Object.fromEntries(FIELD_KEYS.map((key) => [key, fieldSchema])),
      required: FIELD_KEYS,
      additionalProperties: false,
    },
    warnings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code: { type: 'string', enum: WARNING_CODES },
          field: { type: 'string', enum: FIELD_KEYS },
        },
        required: ['code', 'field'],
        additionalProperties: false,
      },
    },
  },
  required: ['fields', 'warnings'],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `You transcribe prescription photos for a pharmacist, who checks every value before anything is saved.

Copy what is written; do not correct, complete or guess. If a field is not on the page, return an empty value with confidence 0 and a "missing_field" warning. If it is there but hard to read, give your best reading, a low confidence, and an "unreadable_field" warning. If it is readable but looks malformed (for example a strength with no unit, or an impossible date), add an "inconsistent_format" warning.

Fields:
- patientName: the patient's name as written.
- drugName: the medicine name as written (brand or generic).
- strength: amount and unit, e.g. "500 mg".
- dosageForm: e.g. tablet, capsule, syrup, cream.
- frequency: the directions as written, e.g. "1 tab three times a day".
- quantity: the amount to dispense, e.g. "30 tablets".
- prescriber: the prescribing doctor's name.
- date: the prescription date as written.

You may get several photos: they are pages of the same prescription, in order. Read them together.

If the prescription lists several medicines, use the first one and add an "inconsistent_format" warning on drugName.

confidence is 0-100: how sure you are that the value matches what is written on the page. Do not give dose advice, interaction checks or any recommendation.`;

class ExtractionError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function clampConfidence(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Checks Claude's output and shapes it into the contract the app validates. */
function toContract(raw, model, provider = 'anthropic') {
  if (!raw || typeof raw !== 'object' || !raw.fields || typeof raw.fields !== 'object') {
    throw new ExtractionError('INVALID_MODEL_OUTPUT', 'The model returned an unexpected shape.');
  }
  const fields = {};
  for (const key of FIELD_KEYS) {
    const field = raw.fields[key];
    const value = typeof field?.value === 'string' ? field.value.trim().slice(0, MAX_VALUE_LENGTH) : '';
    fields[key] = { value, confidence: value ? clampConfidence(field?.confidence) : 0 };
  }

  const seen = new Set();
  const warnings = [];
  const addWarning = (code, field) => {
    const id = `${code}:${field}`;
    if (seen.has(id) || !WARNING_CODES.includes(code) || !FIELD_KEYS.includes(field)) return;
    seen.add(id);
    warnings.push({ code, field });
  };
  for (const warning of Array.isArray(raw.warnings) ? raw.warnings : []) {
    addWarning(warning?.code, warning?.field);
  }
  // Every empty field gets a warning, even if the model forgot to add one.
  for (const key of FIELD_KEYS) {
    if (!fields[key].value) addWarning('missing_field', key);
  }

  return {
    schemaVersion: 1,
    status: 'completed',
    fields,
    warnings: warnings.slice(0, 20),
    processing: {
      provider,
      model: String(model).slice(0, 80),
      completedAt: new Date().toISOString(),
    },
  };
}

function createClaudeExtractor({ client, model = process.env.AI_MODEL || DEFAULT_MODEL } = {}) {
  const anthropic =
    client ||
    new Anthropic({
      timeout: 50_000, // ms; the app waits 60 s in total
      maxRetries: 1,
    });

  /**
   * @param {{ data: Buffer, mediaType: string }[]} images the pages of one prescription, in order
   */
  async function extract(images) {
    const pages = Array.isArray(images) ? images : [images];
    const content = [];
    pages.forEach((image, index) => {
      if (pages.length > 1) content.push({ type: 'text', text: `Page ${index + 1} of ${pages.length}:` });
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: image.mediaType, data: image.data.toString('base64') },
      });
    });
    content.push({ type: 'text', text: 'Transcribe this prescription into the fields.' });

    let response;
    try {
      response = await anthropic.beta.messages.create({
        model,
        max_tokens: 4000,
        // Copying text off a page is a simple task: low effort keeps it fast.
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: OUTPUT_SCHEMA },
        },
        // If a safety classifier declines, retry on Anthropic's recommended model.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content,
          },
        ],
      });
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
        throw new ExtractionError('AI_PROVIDER_AUTH', 'The Anthropic credentials were rejected.', 503);
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new ExtractionError('AI_RATE_LIMITED', 'Too many requests to the AI provider. Try again shortly.', 429);
      }
      if (error instanceof Anthropic.BadRequestError) {
        throw new ExtractionError('AI_BAD_REQUEST', 'The AI provider could not read this image.', 422);
      }
      if (error instanceof Anthropic.APIConnectionTimeoutError) {
        throw new ExtractionError('AI_TIMEOUT', 'The AI provider took too long to answer.', 504);
      }
      if (error instanceof Anthropic.APIError) {
        throw new ExtractionError('AI_PROVIDER_ERROR', 'The AI provider returned an error.', 502);
      }
      throw error;
    }

    if (response.stop_reason === 'refusal') {
      throw new ExtractionError('AI_DECLINED', 'The AI provider declined to read this image.', 422);
    }
    if (response.stop_reason === 'max_tokens') {
      throw new ExtractionError('AI_TRUNCATED', 'The AI answer was cut off.', 502);
    }
    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ExtractionError('INVALID_MODEL_OUTPUT', 'The model did not return valid JSON.');
    }
    return toContract(parsed, response.model || model);
  }

  return { extract, model };
}

module.exports = { createClaudeExtractor, toContract, ExtractionError, FIELD_KEYS, OUTPUT_SCHEMA };
