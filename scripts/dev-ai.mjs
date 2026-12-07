/**
 * npm run dev:ai              phone on the same Wi-Fi, or press "w" for the browser
 * npm run dev:ai -- --tunnel  phone anywhere (also works when Wi-Fi is blocked)
 *
 * Starts the AI reading server (Gemini, settings from server/.env) and the app
 * (Expo Go) with AI reading switched on, in one terminal. Scan the QR code
 * with Expo Go. Press Ctrl+C once to stop both.
 *
 * AI requests go to /ai/ on the Expo server, which forwards them to the AI
 * server on this computer (see metro.config.js). So whatever way the phone
 * reaches Expo, AI reading works too, and the Gemini key stays in server/.env.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const tunnel = process.argv.includes('--tunnel');

// A fresh access key each run. Through --tunnel the app is reachable from the
// internet; this stops strangers who find the address from using your Gemini
// quota. (It is built into the app, so it is a lock against casual use, not a password.)
const token = randomBytes(18).toString('base64url');

const appEnv = {
  ...process.env,
  EXPO_PUBLIC_AI_ENABLED: 'true',
  EXPO_PUBLIC_AI_API_URL: 'auto',
  EXPO_PUBLIC_AI_API_TOKEN: token,
  EXPO_PUBLIC_AI_UPLOAD_NOTICE:
    'This photo is sent to Google Gemini to read it. On the free tier Google may use it to improve its products, so do not use real patient prescriptions.',
};
const serverEnv = { ...process.env, AI_SERVER_TOKEN: token };

const children = [
  spawn(process.execPath, ['server/index.js'], { stdio: 'inherit', env: serverEnv }),
  // --clear: EXPO_PUBLIC_ values are baked in when the app is bundled, so the
  // cache must be cleared or an old bundle with different settings is reused.
  // One fixed command string (no user input), run through the shell so "npx" is found on Windows.
  spawn(`npx expo start --go --clear${tunnel ? ' --tunnel' : ''}`, { stdio: 'inherit', env: appEnv, shell: true }),
];

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
