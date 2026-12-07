#!/usr/bin/env node
/**
 * Connects the APK build to your online AI server.
 *
 *   npm run apk:connect -- https://scango-ai-server.onrender.com YOUR_AI_SERVER_TOKEN
 *
 * 1. Checks that the server answers over HTTPS with Gemini switched on.
 * 2. Checks that the token is accepted (without sending a photo or using Gemini).
 * 3. Writes the server address into eas.json (the "preview" APK profile).
 * 4. Prints the one command that stores the token in EAS, outside this folder.
 *
 * The Gemini API key is never needed here: it lives only on the server.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const easPath = join(root, 'eas.json');
const [rawUrl, token] = process.argv.slice(2);

// Thrown, not process.exit(): exiting while a fetch is still open crashes Node on Windows.
class Stop extends Error {}
const fail = (message) => {
  throw new Stop(message);
};

async function main() {
  if (!rawUrl || !token) {
    fail('Usage: npm run apk:connect -- https://YOUR-SERVER.onrender.com YOUR_AI_SERVER_TOKEN');
  }

  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    fail(`"${rawUrl}" is not a web address.`);
  }
  if (url.protocol !== 'https:')
    fail('The address must start with https:// (photos must never travel over plain HTTP).');
  const base = `${url.origin}/`;

  async function call(path, init = {}) {
    // A free Render server can take up to a minute to wake up.
    return fetch(new URL(path, base), {
      ...init,
      signal: AbortSignal.timeout(90_000),
    });
  }

  console.log(`Checking ${base}health (can take up to a minute if the server is asleep)…`);
  let health;
  try {
    const response = await call('health');
    if (!response.ok) fail(`The server answered ${response.status}. Is the address right and the deploy finished?`);
    health = await response.json();
  } catch (error) {
    fail(`Could not reach the server: ${error.message}`);
  }

  if (health?.scan?.provider !== 'gemini') {
    fail(
      'The server is up but Gemini scanning is off. On Render, check GEMINI_API_KEY and AI_PROVIDER=gemini, then redeploy.',
    );
  }
  if (!health.tokenRequired) {
    fail('The server has no AI_SERVER_TOKEN, so anyone could use your Gemini quota. Set it on Render first.');
  }
  console.log(`✓ Server is up: ${health.scan.provider} (${health.scan.model})`);

  // Send the token with an empty request: a right token gets past the lock and the
  // server then refuses the missing photo; a wrong one is refused with 401.
  const probe = await call('api/scan', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.trim()}` },
  });
  await probe.text().catch(() => {});
  if (probe.status === 401)
    fail('The server refused this token. Copy AI_SERVER_TOKEN again from Render > Environment.');
  console.log('✓ Token accepted');

  const freeTier = Boolean(health.dataUseNotice);
  const notice = freeTier
    ? 'This photo is sent to our server and to Google Gemini to read it. It is not stored on our server. On the free tier Google may use it to improve its products, so do not use real patient prescriptions.'
    : 'This photo is sent to our server and to Google Gemini to read it. It is not stored on our server.';

  const eas = JSON.parse(readFileSync(easPath, 'utf8'));
  eas.build ??= {};
  eas.build.preview = {
    ...eas.build.preview,
    environment: 'preview',
    env: {
      ...eas.build.preview?.env,
      EXPO_PUBLIC_AI_ENABLED: 'true',
      EXPO_PUBLIC_AI_API_URL: base,
      EXPO_PUBLIC_AI_UPLOAD_NOTICE: notice,
    },
  };
  delete eas.build.preview.env.EXPO_PUBLIC_AI_API_TOKEN; // kept in EAS, not in this file
  writeFileSync(easPath, `${JSON.stringify(eas, null, 2)}\n`);
  console.log('✓ eas.json updated (preview profile)');
  if (freeTier) console.log('! Server says Gemini FREE tier: test with sample prescriptions only.');

  console.log(`
Next, store the token in EAS (run once; add --force to replace it later):

  npx eas-cli env:create --environment preview --name EXPO_PUBLIC_AI_API_TOKEN --value "${token.trim()}" --visibility sensitive --scope project --non-interactive

Then build the APK:

  npx eas-cli build -p android --profile preview
`);
}

main().catch((error) => {
  console.error(`\n✗ ${error instanceof Stop ? error.message : error.stack}\n`);
  process.exitCode = 1;
});
