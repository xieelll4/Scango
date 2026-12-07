import { readFileSync, writeFileSync } from 'node:fs';

const file = 'dist/index.html';
let html = readFileSync(file, 'utf8');

html = html.replace('httpEquiv=', 'http-equiv=');
html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />'
);
html = html.replace(/<link rel="icon" href="\/favicon.ico"\/>/, '');

const head = [
  '    <meta name="description" content="Prescription Reader helps pharmacists capture, review, and verify prescriptions." />',
  '    <meta name="theme-color" media="(prefers-color-scheme: light)" content="#FFFFFF" />',
  '    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0B0C0F" />',
  '    <link rel="icon" type="image/png" href="/favicon.png" />',
  '    <link rel="apple-touch-icon" href="/icon-192.png" />',
  '    <link rel="manifest" href="/manifest.json" />',
  '    <link rel="preconnect" href="https://fonts.googleapis.com" />',
  '    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
  '    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />',
  '    <style id="scango-tokens">',
  // Keep in sync with src/theme/colors.js (useThemeVariables re-applies these at runtime).
  '      :root {',
  '        --primary: #0A7339;',
  '        --primary-dark: #075C2D;',
  '        --primary-soft: #E5F8EC;',
  '        --bg: #FFFFFF;',
  '        --surface: #F5F6F8;',
  '        --text: #0D0F12;',
  '        --muted: #5B616E;',
  '        --divider: #ECEDF1;',
  '        --amber: #D97706;',
  '        --amber-bg: #FFF8EB;',
  '        --red: #C0262D;',
  '        --red-bg: #FEF2F2;',
  '        --shadow-card: none;',
  '        --shadow-nav: 0 8px 24px rgba(11,13,18,.10);',
  '        --font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
  '        --radius-card: 20px;',
  '        --radius-control: 14px;',
  '        --control-height: 48px;',
  '        --page-padding: 16px;',
  '        --section-gap: 24px;',
  '        --icon-size: 20px;',
  '        --icon-stroke: 2;',
  '        color-scheme: light;',
  '      }',
  '      @media (prefers-color-scheme: dark) {',
  '        :root {',
  '          --primary: #4ADE80;',
  '          --primary-dark: #86EFAC;',
  '          --primary-soft: #12261A;',
  '          --bg: #0B0C0F;',
  '          --surface: #16181C;',
  '          --text: #F2F3F5;',
  '          --muted: #A4AAB6;',
  '          --divider: #23262D;',
  '          --amber: #FBBF24;',
  '          --amber-bg: #251E10;',
  '          --red: #F87171;',
  '          --red-bg: #2A1618;',
  '          color-scheme: dark;',
  '        }',
  '      }',
  '      html, body {',
  '        background-color: var(--bg);',
  '        color: var(--text);',
  '        font-family: var(--font-family);',
  '        font-weight: 400;',
  '        -webkit-font-smoothing: antialiased;',
  '      }',
  '      @media (prefers-reduced-motion: reduce) {',
  '        *, *::before, *::after {',
  '          transition-duration: 0.01ms !important;',
  '          animation-duration: 0.01ms !important;',
  '        }',
  '      }',
  '    </style>',
].join('\n');

if (!html.includes('name="description"')) {
  html = html.replace('</head>', `${head}\n  </head>`);
}

writeFileSync(file, html);
