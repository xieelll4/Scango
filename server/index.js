const http = require('node:http');
const { Buffer } = require('node:buffer');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { loadRecognizer, dataUseWarning } = require('./recognizers');

const DEFAULT_ORIGINS = ['http://localhost:8081', 'http://127.0.0.1:8081'];
const MAX_BODY_BYTES = 20 * 1024 * 1024; // whole multipart request
const MAX_PAGES = 5;
const MAX_IMAGE_BYTES = 3.75 * 1024 * 1024; // Claude accepts up to 5 MB once base64-encoded
const MAX_TOTAL_IMAGE_BYTES = 14 * 1024 * 1024; // all pages together; Gemini caps a request near 20 MB after base64
// Scans per minute per address. Keep it at or below your Gemini plan's limit
// (free tier is roughly 10/min for Flash models; see AI Studio > Rate limits).
const RATE_LIMIT = { windowMs: 60_000, max: Number(process.env.SCAN_RATE_LIMIT_PER_MIN) || 10 };

function allowedOrigins() {
  const extra = (process.env.AI_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

function sendJson(response, statusCode, body, headers = {}) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function sendError(response, statusCode, code, message, { retryAfterSeconds } = {}) {
  const error = { code, message };
  const headers = {};
  if (retryAfterSeconds) {
    error.retryAfterSeconds = retryAfterSeconds;
    headers['Retry-After'] = String(retryAfterSeconds); // standard header clients can obey
  }
  sendJson(response, statusCode, { error }, headers);
}

function readBody(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Body too large'), { code: 'BODY_TOO_LARGE' }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

/** Returns every multipart part with the given field name, in order. */
function findMultipartFiles(body, contentType, fieldName) {
  const files = [];
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) return files;
  const boundary = Buffer.from(`--${(match[1] || match[2]).trim()}`);
  let start = body.indexOf(boundary);
  while (start !== -1) {
    const headerStart = start + boundary.length + 2; // skip CRLF
    const headerEnd = body.indexOf('\r\n\r\n', headerStart);
    if (headerEnd === -1) break;
    const next = body.indexOf(boundary, headerEnd);
    if (next === -1) break;
    const headers = body.slice(headerStart, headerEnd).toString('utf8');
    const name = /name="([^"]*)"/i.exec(headers)?.[1];
    if (name === fieldName) {
      files.push({ data: body.slice(headerEnd + 4, next - 2) }); // drop the CRLF before the boundary
    }
    start = next;
  }
  return files;
}

/** Detects the image type from its first bytes; never trusts the declared type. */
function sniffImageType(data) {
  if (data.length < 12) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.slice(0, 4).toString('latin1') === 'RIFF' && data.slice(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((time) => now - time < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

/**
 * The one-medication "version 1" extractor behind /v1/prescriptions/analyze,
 * used by the app's current screen. Off unless AI_PROVIDER is set.
 * With AI_PROVIDER=gemini it reuses the Gemini recognizer and keeps the first
 * medication, so the current screen works until it moves to /api/scan.
 */
function loadExtractor(recognizer) {
  const provider = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (provider === 'anthropic') {
    const { createClaudeExtractor } = require('./claudeExtractor');
    return createClaudeExtractor();
  }
  if (!recognizer) return null;
  const { toContract } = require('./claudeExtractor');
  const { toVersion1Raw } = require('./recognizers/prescriptionShape');
  return {
    provider: recognizer.provider,
    model: recognizer.model,
    async extract(images) {
      const { prescription, processing } = await recognizer.recognize(images);
      return toContract(toVersion1Raw(prescription), processing.model, processing.provider);
    },
  };
}

/** Sends the error a recognizer or extractor threw, without leaking internals. */
function sendFailure(response, error, label) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  const code = typeof error.code === 'string' ? error.code : 'ANALYSIS_FAILED';
  process.stderr.write(`[${label}] ${code}: ${error.message}\n`);
  const retryAfterSeconds = status === 429 && error.retryAfterMs ? Math.ceil(error.retryAfterMs / 1000) : undefined;
  sendError(response, status, code, status === 500 ? 'Analysis failed.' : error.message, { retryAfterSeconds });
}

/**
 * Reads the uploaded pages from a multipart request (field name "image").
 * Checks size and the real file type from the bytes, so a renamed file is
 * refused. Sends the error itself and returns null when the upload is not OK.
 */
async function readImages(request, response) {
  const contentType = request.headers['content-type'] || '';
  if (!/^multipart\/form-data/i.test(contentType)) {
    sendError(response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the image as multipart/form-data.');
    return null;
  }

  let body;
  try {
    body = await readBody(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error.code === 'BODY_TOO_LARGE') {
      sendError(response, 413, 'IMAGE_TOO_LARGE', 'The image is too large.');
    }
    return null;
  }

  const files = findMultipartFiles(body, contentType, 'image').filter((file) => file.data.length > 0);
  if (!files.length) {
    sendError(response, 400, 'IMAGE_MISSING', 'No "image" field was sent.');
    return null;
  }
  if (files.length > MAX_PAGES) {
    sendError(response, 413, 'TOO_MANY_PAGES', `Send at most ${MAX_PAGES} pages.`);
    return null;
  }
  const images = [];
  let total = 0;
  for (const file of files) {
    if (file.data.length > MAX_IMAGE_BYTES) {
      sendError(response, 413, 'IMAGE_TOO_LARGE', 'Each page must be under 3.75 MB.');
      return null;
    }
    total += file.data.length;
    if (total > MAX_TOTAL_IMAGE_BYTES) {
      sendError(response, 413, 'IMAGE_TOO_LARGE', 'All pages together must be under 14 MB.');
      return null;
    }
    const mediaType = sniffImageType(file.data);
    if (!mediaType) {
      sendError(response, 415, 'UNSUPPORTED_IMAGE', 'Only JPEG, PNG and WebP images are accepted.');
      return null;
    }
    images.push({ data: file.data, mediaType });
  }
  return images;
}

/**
 * Optional shared access token. When AI_SERVER_TOKEN is set, analyze requests
 * must send "Authorization: Bearer <token>". It keeps casual callers out of a
 * public deployment; it is not a user login (the app build contains it).
 */
function tokenMatches(header, token) {
  const match = /^Bearer\s+(.+)$/i.exec(String(header || ''));
  if (!match) return false;
  const given = Buffer.from(match[1].trim());
  const expected = Buffer.from(token);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function clientAddress(request, trustProxy) {
  if (trustProxy) {
    const forwarded = String(request.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return request.socket.remoteAddress || 'unknown';
}

function createServer({
  recognizer = loadRecognizer(),
  extractor = loadExtractor(recognizer),
  dataUseNotice = dataUseWarning(),
  origins = allowedOrigins(),
  token = (process.env.AI_SERVER_TOKEN || '').trim(),
  trustProxy = process.env.TRUST_PROXY === '1',
} = {}) {
  const allow = createRateLimiter(RATE_LIMIT);

  return http.createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && !origins.has(origin)) {
      sendError(response, 403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed.');
      return;
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Cache-Control': 'no-store',
        Vary: 'Origin',
      });
      response.end();
      return;
    }

    // Opening the plain address in a browser: say it is running instead of "Not found".
    if (request.method === 'GET' && request.url === '/') {
      sendJson(response, 200, {
        status: 'ok',
        message: 'Prescription Reader AI server is running. The app sends photos to /api/scan; details are at /health.',
      });
      return;
    }

    if (request.method === 'GET' && request.url === '/health') {
      sendJson(response, 200, {
        status: 'ok',
        providerConfigured: Boolean(extractor),
        provider: extractor ? extractor.provider || 'anthropic' : null,
        model: extractor ? extractor.model : null,
        acceptsPrescriptionImages: Boolean(extractor),
        tokenRequired: Boolean(token),
        scan: recognizer ? { provider: recognizer.provider, model: recognizer.model } : null,
        dataUseNotice,
      });
      return;
    }

    // ---- New pipeline: every medication on the prescription (schema version 2)
    if (request.method === 'POST' && request.url === '/api/scan') {
      if (!recognizer) {
        sendError(response, 503, 'AI_PROVIDER_NOT_CONFIGURED', 'Prescription scanning is off. Set AI_PROVIDER=gemini in server/.env and restart the server.');
        return;
      }
      if (token && !tokenMatches(request.headers.authorization, token)) {
        sendError(response, 401, 'UNAUTHORIZED', 'This server needs an access token.');
        return;
      }
      if (!allow(clientAddress(request, trustProxy))) {
        sendError(response, 429, 'RATE_LIMITED', 'Too many scans in a short time. Wait a minute and try again.', { retryAfterSeconds: 60 });
        return;
      }
      const images = await readImages(request, response);
      if (!images) return;

      try {
        // Pages are held in memory for this request only and never written to disk.
        const { prescription, processing } = await recognizer.recognize(images);
        sendJson(response, 200, {
          schemaVersion: 2,
          status: prescription.medications.length ? 'completed' : 'no_medications_found',
          prescription,
          processing: { ...processing, dataUseNotice },
        });
      } catch (error) {
        sendFailure(response, error, 'scan');
      }
      return;
    }

    if (request.method === 'POST' && request.url === '/v1/prescriptions/analyze') {
      if (!extractor) {
        sendError(
          response,
          503,
          'AI_PROVIDER_NOT_CONFIGURED',
          'Prescription image analysis is off. Set AI_PROVIDER=gemini (or anthropic) in server/.env and restart the server.'
        );
        return;
      }
      if (token && !tokenMatches(request.headers.authorization, token)) {
        sendError(response, 401, 'UNAUTHORIZED', 'This server needs an access token.');
        return;
      }
      if (!allow(clientAddress(request, trustProxy))) {
        sendError(response, 429, 'RATE_LIMITED', 'Too many scans in a short time. Wait a minute and try again.');
        return;
      }
      const images = await readImages(request, response);
      if (!images) return;

      try {
        // Pages are held in memory for this request only and never written to disk.
        const result = await extractor.extract(images);
        sendJson(response, 200, result);
      } catch (error) {
        sendFailure(response, error, 'analyze');
      }
      return;
    }

    sendError(response, 404, 'NOT_FOUND', 'Not found.');
  });
}

/** Loads server/.env into process.env (built into Node 20.12+; no dotenv needed). */
function loadEnvFile() {
  const file = path.join(__dirname, '.env');
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

if (require.main === module) {
  loadEnvFile();
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  const server = createServer();
  server.listen(port, host, () => {
    const provider = (process.env.AI_PROVIDER || '').trim().toLowerCase();
    const mode =
      provider === 'anthropic'
        ? `Claude text reading ON (${process.env.AI_MODEL || 'claude-opus-5-5'})`
        : provider === 'gemini'
          ? `Gemini scanning ON (${(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim()}) - POST /api/scan`
          : 'text reading OFF (set AI_PROVIDER=gemini in server/.env to turn it on)';
    process.stdout.write(`Prescription AI server on http://${host}:${port} - ${mode}\n`);
    const warning = dataUseWarning();
    if (warning) process.stdout.write(`\n  !! PRIVACY WARNING: ${warning}\n\n`);
  });
}

module.exports = { createServer, findMultipartFiles, sniffImageType, loadEnvFile };
