/**
 * Metro (Expo's development server) configuration.
 *
 * Adds one thing to Expo's defaults: requests to /ai/... are forwarded to the
 * AI reading server running on this computer (http://127.0.0.1:8787).
 *
 * Why: the phone already reaches this computer through Expo (over Wi-Fi or
 * the tunnel). Sending AI requests the same way means the phone can use AI
 * reading without the AI server being opened to the network, and the Gemini
 * key never leaves this computer. Development only: a real deployment puts
 * the AI server behind its own HTTPS address (server/DEPLOY.md).
 */
const http = require('node:http');
const { getDefaultConfig } = require('expo/metro-config');

const AI_PREFIX = '/ai/';
const AI_TARGET = { host: '127.0.0.1', port: Number(process.env.AI_SERVER_PORT || 8787) };

const config = getDefaultConfig(__dirname);

function forwardToAiServer(request, response) {
  const headers = { ...request.headers, host: `${AI_TARGET.host}:${AI_TARGET.port}` };
  // Through this forwarder the app and the AI server share one address, so the
  // browser's cross-origin rules do not apply; drop Origin so the AI server's
  // origin allow-list (meant for direct calls) does not refuse tunnel addresses.
  delete headers.origin;
  delete headers.referer;

  const upstream = http.request(
    { ...AI_TARGET, method: request.method, path: request.url.slice(AI_PREFIX.length - 1), headers },
    (reply) => {
      response.writeHead(reply.statusCode || 502, reply.headers);
      reply.pipe(response);
    }
  );
  upstream.setTimeout(70_000, () => upstream.destroy(new Error('timeout')));
  upstream.on('error', () => {
    if (response.headersSent) return response.end();
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(
      JSON.stringify({
        error: {
          code: 'AI_SERVER_NOT_RUNNING',
          message: 'The AI reading server is not running on the computer. Start it with "npm run dev:ai".',
        },
      })
    );
  });
  request.pipe(upstream);
}

const previousEnhance = config.server?.enhanceMiddleware; // keep any existing hook
config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, server) => {
    const base = previousEnhance ? previousEnhance(metroMiddleware, server) : metroMiddleware;
    return (request, response, next) => {
      if (request.url && request.url.startsWith(AI_PREFIX)) return forwardToAiServer(request, response);
      return base(request, response, next);
    };
  },
};

module.exports = config;
