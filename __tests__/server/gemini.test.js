/**
 * Stage 1 tests: the Gemini recognizer and POST /api/scan.
 * A fake Gemini client stands in for Google, so these run offline and free.
 */
const http = require('node:http');
const { ApiError } = require('@google/genai');
const { createGeminiRecognizer } = require('../../server/recognizers/gemini');
const { normalizePrescription, toVersion1Raw } = require('../../server/recognizers/prescriptionShape');
const { withRetry } = require('../../server/recognizers/retry');
const { dataUseWarning } = require('../../server/recognizers');
const { createServer } = require('../../server/index');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PAGE = { data: PNG, mediaType: 'image/png' };

const GOOD_ANSWER = {
  patientName: 'Juan Dela Cruz',
  doctorName: 'Dr. M. Santos',
  date: '12/01/2026',
  notes: 'after meals',
  medications: [
    {
      rawText: 'Amoxicilin',
      drugName: 'Amoxicillin',
      strength: '500 mg',
      dosageForm: 'capsule',
      frequency: 'TID',
      duration: 'x 7 days',
      quantity: '#21',
      confidence: 'high',
      uncertainParts: [],
    },
  ],
};

/** A fake client: each call takes the next item; Errors are thrown, objects are answered. */
function fakeClient(script) {
  const calls = [];
  return {
    calls,
    models: {
      async generateContent(request) {
        calls.push(request);
        const next = script[Math.min(calls.length - 1, script.length - 1)];
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
}

const answer = (json, finishReason = 'STOP') => ({ text: JSON.stringify(json), candidates: [{ finishReason }] });
const apiError = (status, body) => new ApiError({ status, message: JSON.stringify({ error: body }) });
const noWait = { wait: async () => {}, random: () => 0 };

describe('Gemini recognizer', () => {
  test('sends the image with JSON schema and temperature 0, returns the shared shape', async () => {
    const client = fakeClient([answer(GOOD_ANSWER)]);
    const recognizer = createGeminiRecognizer({ client, model: 'test-model', temperature: 0 });
    const { prescription, processing } = await recognizer.recognize([PAGE]);

    const request = client.calls[0];
    expect(request.model).toBe('test-model');
    expect(request.config.responseMimeType).toBe('application/json');
    expect(request.config.responseSchema.required).toContain('medications');
    expect(request.config.temperature).toBe(0);
    expect(request.config.systemInstruction).toMatch(/NEVER invent/);
    expect(request.contents[0].parts[0].inlineData).toEqual({ mimeType: 'image/png', data: PNG.toString('base64') });

    expect(prescription.medications[0]).toMatchObject({ drugName: 'Amoxicillin', rawText: 'Amoxicilin', confidence: 'high' });
    expect(processing).toMatchObject({ provider: 'gemini', model: 'test-model', attempts: 1 });
  });

  test('retries a 429 and waits at least as long as Gemini asks', async () => {
    const waits = [];
    const busy = apiError(429, { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ retryDelay: '3s' }] });
    const client = fakeClient([busy, answer(GOOD_ANSWER)]);
    const recognizer = createGeminiRecognizer({ client, retry: { ...noWait, wait: async (ms) => waits.push(ms) } });
    const { processing } = await recognizer.recognize([PAGE]);
    expect(processing.attempts).toBe(2);
    expect(waits[0]).toBeGreaterThanOrEqual(3000);
  });

  test('does not retry a used-up daily quota, and says so clearly', async () => {
    const daily = apiError(429, { code: 429, details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] });
    const client = fakeClient([daily]);
    const recognizer = createGeminiRecognizer({ client, retry: noWait });
    await expect(recognizer.recognize([PAGE])).rejects.toMatchObject({ code: 'AI_DAILY_LIMIT', status: 429 });
    expect(client.calls).toHaveLength(1);
  });

  test('gives up after the retries and reports rate limiting', async () => {
    const busy = apiError(429, { code: 429, details: [] });
    const client = fakeClient([busy]);
    const recognizer = createGeminiRecognizer({ client, retry: { ...noWait, maxRetries: 2 } });
    await expect(recognizer.recognize([PAGE])).rejects.toMatchObject({ code: 'AI_RATE_LIMITED', status: 429 });
    expect(client.calls).toHaveLength(3);
  });

  test('a bad API key is not retried and points to server/.env', async () => {
    const client = fakeClient([apiError(400, { code: 400, message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] })]);
    const recognizer = createGeminiRecognizer({ client, retry: noWait });
    await expect(recognizer.recognize([PAGE])).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH', message: expect.stringMatching(/server\/\.env/) });
    expect(client.calls).toHaveLength(1);
  });

  test('a blocked answer becomes AI_DECLINED, broken JSON becomes INVALID_MODEL_OUTPUT', async () => {
    const blocked = createGeminiRecognizer({ client: fakeClient([{ text: '', candidates: [{ finishReason: 'SAFETY' }] }]), retry: noWait });
    await expect(blocked.recognize([PAGE])).rejects.toMatchObject({ code: 'AI_DECLINED', status: 422 });
    const broken = createGeminiRecognizer({ client: fakeClient([{ text: '{not json', candidates: [{ finishReason: 'STOP' }] }]), retry: noWait });
    await expect(broken.recognize([PAGE])).rejects.toMatchObject({ code: 'INVALID_MODEL_OUTPUT' });
  });

  test('refuses to start without an API key', () => {
    expect(() => createGeminiRecognizer({ apiKey: '' })).toThrow(/GEMINI_API_KEY/);
  });
});

describe('normalizePrescription (never trust model output)', () => {
  test('bad types become "", unknown confidence becomes low, missing drug name is uncertain', () => {
    const result = normalizePrescription({
      patientName: 42,
      medications: [
        { drugName: '', rawText: 'Ce???x', strength: '200mg', confidence: 'high', uncertainParts: ['strength', 'nonsense'] },
        { drugName: 'Losartan', confidence: 'very sure' },
        { foo: 'bar' }, // nothing read at all: dropped
      ],
    });
    expect(result.patientName).toBe('');
    expect(result.medications).toHaveLength(2);
    expect(result.medications[0].confidence).toBe('low');
    expect(result.medications[0].uncertainParts).toEqual(['drugName', 'strength']);
    expect(result.medications[1].confidence).toBe('low');
  });

  test('turns into the old one-medication fields for the current app screen', () => {
    const v1 = toVersion1Raw(normalizePrescription({ ...GOOD_ANSWER, medications: [...GOOD_ANSWER.medications, { drugName: 'Paracetamol', confidence: 'low' }] }));
    expect(v1.fields.drugName).toEqual({ value: 'Amoxicillin', confidence: 90 });
    expect(v1.fields.prescriber.value).toBe('Dr. M. Santos');
    expect(v1.warnings).toContainEqual({ code: 'inconsistent_format', field: 'drugName' });
  });
});

test('withRetry stops early when the next wait would not fit the time budget', async () => {
  let clock = 0;
  const error = Object.assign(new Error('busy'), { retryable: true });
  await expect(
    withRetry(async () => { throw error; }, {
      isRetryable: () => true,
      retryAfterMs: () => 40_000,
      budgetMs: 30_000,
      now: () => clock,
      wait: async (ms) => { clock += ms; },
    })
  ).rejects.toMatchObject({ attempts: 1, retryAfterMs: 40_000 });
});

test('free-tier privacy warning shows unless the paid tier is declared', () => {
  expect(dataUseWarning('gemini', 'false')).toMatch(/FREE tier/);
  expect(dataUseWarning('gemini', 'true')).toBeNull();
  expect(dataUseWarning('anthropic', undefined)).toBeNull();
});

// ---- The HTTP endpoint ----------------------------------------------------

function post(port, path, body, type) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method: path ? 'POST' : 'GET', path: path || '/health', headers: type ? { 'content-type': type } : {} }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, json: JSON.parse(text) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function multipart(file) {
  const b = 'xyz';
  const body = Buffer.concat([
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="image"; filename="p.png"\r\nContent-Type: image/png\r\n\r\n`),
    file,
    Buffer.from(`\r\n--${b}--\r\n`),
  ]);
  return { body, type: `multipart/form-data; boundary=${b}` };
}

async function withServer(options, run) {
  const server = createServer({ token: '', origins: new Set(), dataUseNotice: 'free tier', ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    return await run(server.address().port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('POST /api/scan returns every medication plus the privacy notice', async () => {
  const recognizer = createGeminiRecognizer({ client: fakeClient([answer(GOOD_ANSWER)]), model: 'm' });
  await withServer({ recognizer }, async (port) => {
    const { body, type } = multipart(PNG);
    const res = await post(port, '/api/scan', body, type);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ schemaVersion: 2, status: 'completed', processing: { provider: 'gemini', dataUseNotice: 'free tier' } });
    expect(res.json.prescription.medications).toHaveLength(1);

    // The app's current screen still works through the old endpoint, via Gemini.
    const v1 = await post(port, '/v1/prescriptions/analyze', body, type);
    expect(v1.status).toBe(200);
    expect(v1.json.processing.provider).toBe('gemini');
    expect(v1.json.fields.drugName.value).toBe('Amoxicillin');

    const health = await post(port);
    expect(health.json.scan).toEqual({ provider: 'gemini', model: 'm' });
  });
});

test('POST /api/scan passes rate-limit errors on with Retry-After, and is off without a recognizer', async () => {
  const busy = apiError(429, { code: 429, details: [{ retryDelay: '50s' }] });
  const recognizer = createGeminiRecognizer({ client: fakeClient([busy]), retry: noWait, budgetMs: 20_000 });
  await withServer({ recognizer }, async (port) => {
    const { body, type } = multipart(PNG);
    const res = await post(port, '/api/scan', body, type);
    expect(res.status).toBe(429);
    expect(res.json.error).toMatchObject({ code: 'AI_RATE_LIMITED', retryAfterSeconds: 50 });
    expect(res.headers['retry-after']).toBe('50');

    const notImage = multipart(Buffer.from('definitely not an image'));
    expect((await post(port, '/api/scan', notImage.body, notImage.type)).status).toBe(415);
  });
  await withServer({ recognizer: null, extractor: null }, async (port) => {
    const { body, type } = multipart(PNG);
    expect((await post(port, '/api/scan', body, type)).status).toBe(503);
  });
});

test('falls back to the second model when the first is out of today\'s quota', async () => {
  const daily = apiError(429, {
    code: 429,
    details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }],
  });
  const client = fakeClient([daily, answer(GOOD_ANSWER)]);
  const recognizer = createGeminiRecognizer({ client, model: 'lite', fallbackModel: 'flash', thinkingLevel: 'MINIMAL', retry: noWait });
  const { processing } = await recognizer.recognize([PAGE]);
  expect(client.calls.map((call) => call.model)).toEqual(['lite', 'flash']);
  expect(client.calls[0].config.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
  expect(processing.model).toBe('flash');
});

test('a bad image is not retried on the fallback model', async () => {
  const client = fakeClient([apiError(400, { code: 400, message: 'bad image' })]);
  const recognizer = createGeminiRecognizer({ client, model: 'lite', fallbackModel: 'flash', retry: noWait });
  await expect(recognizer.recognize([PAGE])).rejects.toMatchObject({ code: 'AI_BAD_REQUEST' });
  expect(client.calls).toHaveLength(1);
});
