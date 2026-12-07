#!/usr/bin/env node
/**
 * Sends app changes to phones that already have the APK installed (EAS Update).
 *
 *   npm run apk:update -- "Fixed the profile screen"
 *
 * Phones download it the next time the app is opened, and use it from the
 * following start. Only JavaScript, text and pictures can be updated this way:
 * after adding a package with native code, raise "version" in app.json and
 * run `npm run apk:build` instead.
 *
 * `eas update` does not read the build profile's "env" in eas.json, so this
 * passes those (the AI server address and the upload notice) along; without
 * them the update would switch AI reading off. The token comes from the EAS
 * "preview" environment.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
const profileEnv = eas.build?.preview?.env || {};

// The message goes through the shell, so keep only plain characters.
const rawMessage = process.argv.slice(2).join(' ').trim() || `Update ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
const message = rawMessage.replace(/[^\w\s.,:;!?'()/+-]/g, '').slice(0, 200) || 'Update';

console.log(`Sending update "${message}" to the preview channel (APK)…`);
const child = spawn(
  `npx eas-cli update --channel preview --environment preview --platform android --non-interactive --message "${message}"`,
  { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, ...profileEnv } }
);
child.on('exit', (code) => {
  if (code === 0) console.log('\n✓ Sent. Open the app twice on the phone (once to download, once to use it).');
  process.exitCode = code ?? 1;
});
