#!/usr/bin/env node
/**
 * Runs before `npm run apk:build`.
 *
 * OneDrive marks Windows folders "Read-only". EAS packs that flag into the upload,
 * and Expo's Linux build server then can't create files inside those folders
 * ("tar: Cannot mkdir: Permission denied"). This clears the flag on the project's
 * folders. Files are not changed. Does nothing outside Windows.
 */
import { chmodSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32') process.exit(0);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', '.expo', 'dist', 'web-build']);
let fixed = 0;

function walk(dir) {
  // On Windows, chmod with the write bit clears the Read-only attribute.
  if (!(statSync(dir).mode & 0o200)) {
    chmodSync(dir, 0o777);
    fixed += 1;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !SKIP.has(entry.name)) walk(join(dir, entry.name));
  }
}

walk(root);
if (fixed) console.log(`Cleared OneDrive's Read-only flag on ${fixed} folder(s) so the Expo build can unpack them.`);
