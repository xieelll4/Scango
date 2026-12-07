const http = require('node:http');
const { createServer, sniffImageType } = require('../../server/index');
const { toContract } = require('../../server/claudeExtractor');
const { normalize, scoreCase } = require('../../server/eval/run-eval');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function multipart(parts) {
  const boundary = 'testboundary';
  const chunks = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="p.png"\r\nContent-Type: image/png\r\n\r\n`));
    chunks.push(part);
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), type: `multipart/form-data; boundary=${boundary}` };
}

function request(port, { method = 'POST', path = '/v1/prescriptions/analyze', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode, json: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const fakeExtractor = {
  model: 'fake',
  extract: async (images) => toContract({ fields: { drugName: { value: `pages:${images.length}`, confidence: 150 } } }, 'fake'),
};

async function withServer(options, run) {
  const server = createServer({ origins: new Set(['http://localhost:8081']), ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    return await run(server.address().port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('sniffs image types from bytes', () => {
  expect(sniffImageType(PNG)).toBe('image/png');
  expect(sniffImageType(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(12)]))).toBe('image/jpeg');
  expect(sniffImageType(Buffer.from('hello'))).toBeNull();
});

test('reads every page and clamps confidence', async () => {
  await withServer({ extractor: fakeExtractor, token: '' }, async (port) => {
    const { body, type } = multipart([PNG, PNG]);
    const res = await request(port, { headers: { 'content-type': type }, body });
    expect(res.status).toBe(200);
    expect(res.json.fields.drugName).toEqual({ value: 'pages:2', confidence: 100 });
    expect(res.json.warnings.some((w) => w.code === 'missing_field' && w.field === 'patientName')).toBe(true);
  });
});

test('access token is required when set', async () => {
  await withServer({ extractor: fakeExtractor, token: 'secret-token' }, async (port) => {
    const { body, type } = multipart([PNG]);
    expect((await request(port, { headers: { 'content-type': type }, body })).status).toBe(401);
    expect((await request(port, { headers: { 'content-type': type, authorization: 'Bearer wrong-token!' }, body })).status).toBe(401);
    expect((await request(port, { headers: { 'content-type': type, authorization: 'Bearer secret-token' }, body })).status).toBe(200);
    const health = await request(port, { method: 'GET', path: '/health' });
    expect(health.json.tokenRequired).toBe(true);
  });
});

test('refuses bad input, unknown origins, and is off without a provider', async () => {
  await withServer({ extractor: fakeExtractor, token: '' }, async (port) => {
    const notImage = multipart([Buffer.from('not an image')]);
    expect((await request(port, { headers: { 'content-type': notImage.type }, body: notImage.body })).status).toBe(415);
    const { body, type } = multipart([PNG]);
    expect((await request(port, { headers: { 'content-type': type, origin: 'https://evil.example' }, body })).status).toBe(403);
  });
  await withServer({ extractor: null, token: '' }, async (port) => {
    const { body, type } = multipart([PNG]);
    expect((await request(port, { headers: { 'content-type': type }, body })).status).toBe(503);
  });
});

test('accuracy scoring ignores case, spacing and punctuation', () => {
  expect(normalize('500mg')).toBe(normalize('500 MG'));
  expect(normalize('Dr. Maria Santos')).toBe('dr maria santos');
  const scores = scoreCase({ drugName: 'Amoxicillin', strength: '500 mg' }, { fields: { drugName: { value: 'amoxicillin', confidence: 90 }, strength: { value: '250 mg', confidence: 40 } } });
  expect(scores.map((s) => s.correct)).toEqual([true, false]);
});

test('the plain address says the server is running', async () => {
  await withServer({ extractor: fakeExtractor, token: 'secret' }, async (port) => {
    const res = await request(port, { method: 'GET', path: '/' });
    expect(res.status).toBe(200);
    expect(res.json.message).toMatch(/is running/);
  });
});
