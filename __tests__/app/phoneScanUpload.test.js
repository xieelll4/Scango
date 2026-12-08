/**
 * The whole scan path as it runs on a phone, minus the camera and Gemini:
 * the app's real upload code (native branch: bytes read from the photo file,
 * multipart built by hand, sent with fetch) talks to the real AI server code.
 * This is the path that failed in the APK with "Unsupported FormDataPart
 * implementation".
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const mockSample = new Uint8Array(fs.readFileSync(path.join(__dirname, '../../server/eval/samples/sample-rx-1.jpg')));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(async (uri) => ({ uri: `${uri}.resized.jpg` })),
}));

jest.mock('expo-file-system', () => ({
  File: class {
    constructor(uri) {
      this.uri = uri;
    }
    async bytes() {
      if (!this.uri.startsWith('file:///')) throw new Error('not a file');
      return mockSample;
    }
  },
}));

const MEDS = ['Amoxicillin', 'Losartan', 'Paracetamol'].map((drugName) => ({
  drugName,
  rawText: drugName,
  strength: '500mg',
  dosageForm: 'tab',
  frequency: 'OD',
  duration: '',
  quantity: '',
  confidence: 'high',
  uncertainParts: [],
}));

function startServer(recognizer) {
  const { createServer } = require('../../server/index');
  const server = createServer({ recognizer, token: 'phone-token', origins: new Set(), dataUseNotice: '' });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** fetch as the phone would do it, carried over a real HTTP connection to the test server. */
function fetchOverHttp(port, seen) {
  return jest.fn(async (url, init) => {
    seen.push({ url, init });
    const target = new URL(url);
    return new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port, method: init.method, path: target.pathname, headers: init.headers },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({ ok: res.statusCode < 300, status: res.statusCode, text: async () => text, json: async () => JSON.parse(text) });
          });
        }
      );
      req.on('error', reject);
      req.end(init.body ? Buffer.from(init.body) : undefined);
    });
  });
}

describe('scanning on a phone, end to end', () => {
  let server;
  let received;
  const realFetch = global.fetch;

  beforeAll(async () => {
    process.env.EXPO_PUBLIC_AI_ENABLED = 'true';
    process.env.EXPO_PUBLIC_AI_API_URL = 'https://ai.example.test/';
    process.env.EXPO_PUBLIC_AI_API_TOKEN = 'phone-token';
    process.env.EXPO_PUBLIC_AI_UPLOAD_NOTICE = 'Test notice';
    server = await startServer({
      provider: 'gemini',
      model: 'fake',
      async recognize(images) {
        received = images;
        // The same clean-up the real Gemini recognizer applies to its answer.
        const { normalizePrescription } = require('../../server/recognizers/prescriptionShape');
        return { prescription: normalizePrescription({ patientName: 'Juan Dela Cruz', medications: MEDS }), processing: { provider: 'gemini', model: 'fake', attempts: 1, completedAt: new Date().toISOString() } };
      },
    });
  });

  afterAll(async () => {
    global.fetch = realFetch;
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  });

  test('two photographed pages reach the server intact and every medicine comes back', async () => {
    const seen = [];
    global.fetch = fetchOverHttp(server.address().port, seen);
    const { aiReviewService } = require('../../src/services/aiReviewService');

    const stages = [];
    const result = await aiReviewService.scanPrescription(['file:///photo/page-1.jpg', 'file:///photo/page-2.jpg'], {
      consent: true,
      onStage: (name) => stages.push(name),
    });

    // The server is woken (and waited for) before the photo is sent.
    expect(seen.map((call) => call.url)).toEqual(['https://ai.example.test/health', 'https://ai.example.test/api/scan']);
    expect(stages).toEqual(['preparing', 'waking', 'reading']);

    // What the phone sent: no FormData, a Uint8Array body with its own boundary, and the token.
    const { init } = seen[1];
    expect(init.body).toBeInstanceOf(Uint8Array);
    expect(init.headers['Content-Type']).toMatch(/^multipart\/form-data; boundary=/);
    expect(init.headers.Authorization).toBe('Bearer phone-token');

    // What the server got: both pages, byte for byte, recognised as JPEG.
    expect(received).toHaveLength(2);
    received.forEach((image) => {
      expect(image.mediaType).toBe('image/jpeg');
      expect(Uint8Array.from(image.data)).toEqual(mockSample);
    });

    // What the app shows: every medicine.
    expect(result.prescription.medications.map((m) => m.drugName)).toEqual(['Amoxicillin', 'Losartan', 'Paracetamol']);
  });

  test('a photo that cannot be read gives a clear message instead of a crash', async () => {
    global.fetch = jest.fn();
    const { manipulateAsync } = require('expo-image-manipulator');
    manipulateAsync.mockImplementationOnce(async () => ({ uri: 'content://not-a-file' }));
    const { aiReviewService } = require('../../src/services/aiReviewService');
    await expect(aiReviewService.scanPrescription('content://x', { consent: true })).rejects.toThrow(/could not be read for upload/);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
