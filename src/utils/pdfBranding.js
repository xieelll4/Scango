/**
 * Shared branding for printed/PDF pages: the app logo, the "Prescription
 * Reader" name, and the data security statement.
 *
 * The logo is drawn as inline SVG (same artwork as assets/app-icon.png: green
 * tile, scan corners, capsule) so it prints sharply on web, iOS and Android
 * without loading an image file.
 *
 * Keep the security text TRUE: it describes what the app actually does
 * (see services/secureStorage.js, photoStore.js, lockService.js and
 * server/README.md). Update it whenever that behaviour changes.
 */

export const APP_NAME = 'Prescription Reader';

export function logoSvg(size = 40) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="${APP_NAME} logo">
  <defs><linearGradient id="prLogoBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#34D07A"/></linearGradient></defs>
  <rect width="512" height="512" rx="112" fill="url(#prLogoBg)"/>
  <g fill="none" stroke="#111318" stroke-width="34" stroke-linecap="round" stroke-linejoin="round">
    <path d="M104 192V104h88"/><path d="M320 104h88v88"/><path d="M104 320v88h88"/><path d="M320 408h88v-88"/>
  </g>
  <g transform="rotate(-45 256 256)">
    <rect x="136" y="206" width="240" height="100" rx="50" fill="#111318"/>
    <path d="M256 206h70a50 50 0 0 1 0 100h-70z" fill="#2E8B57"/>
    <line x1="256" y1="206" x2="256" y2="306" stroke="#4ADE80" stroke-width="6"/>
  </g>
</svg>`;
}

/** CSS for brandHeaderHtml() and dataSecurityHtml(); add inside the page's <style>. */
export const BRAND_CSS = `
  .pr-brand { display: flex; align-items: center; gap: 10px; }
  .pr-brand svg { flex: none; }
  .pr-brand .pr-name { font-size: 16px; font-weight: 800; letter-spacing: -0.2px; color: #111318; line-height: 1.1; }
  .pr-brand .pr-tag { font-size: 10.5px; color: #525866; margin-top: 2px; }
  .pr-security { border: 1px solid #CDEFD9; background: #F2FBF5; border-radius: 10px; padding: 9px 12px; font-size: 11px; break-inside: avoid; }
  .pr-security ul { margin: 6px 0 0; padding-left: 18px; }
  .pr-security li { margin: 3px 0; }
  .pr-security .pr-warn { color: #A4520F; font-weight: 600; }
`;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Logo + "Prescription Reader" + a short line under it. */
export function brandHeaderHtml(tagline = 'Read · check · confirm', size = 40) {
  return `<div class="pr-brand">${logoSvg(size)}<div><div class="pr-name">${APP_NAME}</div><div class="pr-tag">${escapeHtml(tagline)}</div></div></div>`;
}

const PROVIDER_NAMES = { gemini: 'Google Gemini', anthropic: 'Anthropic Claude' };

/**
 * The data security statement for one record.
 * @param {object} options
 * @param {string} options.platform  Platform.OS: 'web' | 'ios' | 'android'
 * @param {string} [options.provider] the AI provider that read the photo, if any
 */
export function dataSecurityItems({ platform, provider } = {}) {
  const web = platform === 'web';
  const ai = provider ? PROVIDER_NAMES[provider] || provider : null;
  const items = [
    web
      ? { text: 'Stored only in this browser on this computer. Browsers have no secure key store, so records saved in the web version are NOT encrypted. Use the phone app for patient records.', warn: true }
      : { text: 'Stored only on this phone, encrypted (XChaCha20-Poly1305) with a key kept in the phone\'s secure keychain/keystore. A copied storage file cannot be read.' },
    { text: 'Prescription photos are kept on this device with the record. They are not sent to any app server for storage.' },
    ai
      ? { text: `This prescription was read by ${ai} AI. The photo was sent to the AI service to be read; the app\'s server keeps it in memory only for that request and does not save it. ${provider === 'gemini' ? 'On the Gemini free tier, Google may use uploaded images to improve its products.' : ''}`.trim(), warn: provider === 'gemini' }
      : { text: 'The text was read on this device (or typed/pasted). The photo was not uploaded anywhere.' },
    { text: web ? 'App lock (PIN, fingerprint or Face ID) is available in the phone app.' : 'The app can be locked with a PIN, fingerprint or Face ID (Profile > Security).' },
    { text: 'This document contains personal health information. Share it only with the patient, their doctor or pharmacist, and delete copies you no longer need.' },
  ];
  return items;
}

export function dataSecurityHtml(options) {
  const items = dataSecurityItems(options)
    .map((item) => `<li${item.warn ? ' class="pr-warn"' : ''}>${escapeHtml(item.text)}</li>`)
    .join('');
  return `<div class="pr-security"><strong>How this information is protected</strong><ul>${items}</ul></div>`;
}

/** One short, plain line for the patient sheet, in English or Filipino. */
export const PATIENT_PRIVACY_NOTE = {
  en: 'Your health information is private. Show this sheet only to your doctor, pharmacist or carer.',
  fil: 'Pribado ang iyong impormasyong pangkalusugan. Ipakita lamang ang papel na ito sa iyong doktor, parmasyutiko o tagapag-alaga.',
};
