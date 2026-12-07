// Generate a proper favicon.ico from assets/favicon.png using @expo/image-utils
// This creates a multi-resolution .ico file (16x16, 32x32, 48x48)

import { readFileSync, writeFileSync } from 'node:fs';

const { generateFaviconAsync } = await import('@expo/image-utils');

const pngBuffer = readFileSync('assets/favicon.png');
console.log(`Source: assets/favicon.png (${pngBuffer.length} bytes)`);

const icoBuffer = await generateFaviconAsync(pngBuffer, [16, 32, 48]);
console.log(`Generated ICO: ${icoBuffer.length} bytes`);

writeFileSync('public/favicon.ico', icoBuffer);
console.log('Written: public/favicon.ico');

writeFileSync('dist/favicon.ico', icoBuffer);
console.log('Written: dist/favicon.ico');
