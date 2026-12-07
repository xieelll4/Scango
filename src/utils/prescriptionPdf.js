import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { photoToDataUri } from '../services/photoStore';
import { APP_NAME, BRAND_CSS, brandHeaderHtml, dataSecurityHtml } from './pdfBranding';

const FIELDS = [
  ['patientName', 'Patient'],
  ['drugName', 'Medicine'],
  ['strength', 'Strength'],
  ['dosageForm', 'Form'],
  ['frequency', 'Directions'],
  ['quantity', 'Quantity'],
  ['prescriber', 'Prescriber'],
  ['date', 'Prescription date'],
];

const LEVEL_LABEL = { high: 'Important', medium: 'Check', info: 'Note' };
const ACTION_LABEL = {
  scanned: 'Scanned',
  edited: 'Edited',
  reviewed: 'Signed off as reviewed',
  flagged: 'Flagged for clarification',
  exported: 'Summary exported',
  restored: 'Restored from backup',
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatDateTime = (value) => {
  const time = Date.parse(value || '');
  if (Number.isNaN(time)) return '';
  return new Date(time).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const toDataUri = (uri) => photoToDataUri(uri);

/** HTML for a one-prescription summary; the same markup prints on web and phones. */
export async function buildPrescriptionHtml(record, { safety = [], includeImages = true } = {}) {
  const fields = record.extracted || {};
  const value = (key) => {
    const entry = fields[key];
    return entry && typeof entry === 'object' ? entry.value : entry ?? record[key] ?? '';
  };
  const confidence = (key) => {
    const entry = fields[key];
    return entry && typeof entry === 'object' && Number.isFinite(entry.confidence) ? `${entry.confidence}%` : '';
  };
  const isDemo = Boolean(record.isDemoData || record.isSample);
  const status = record.status || 'Needs Review';
  const statusClass = status === 'Reviewed' ? 'ok' : status === 'Flagged' ? 'bad' : 'warn';
  const pages = (record.pages && record.pages.length ? record.pages : [record.imageUri]).filter(Boolean);
  const images = includeImages ? (await Promise.all(pages.map(toDataUri))).filter(Boolean) : [];

  // Every medicine (AI scans). Then the "Prescription" table only lists the
  // patient, prescriber and date, and the medicines get their own table.
  const medications = Array.isArray(record.medications) ? record.medications : [];
  const shownFields = medications.length ? FIELDS.filter(([key]) => ['patientName', 'prescriber', 'date'].includes(key)) : FIELDS;
  const medicineRows = medications
    .map((med, index) => {
      const cell = (key) =>
        `${escapeHtml(med[key]) || '<span class="muted">—</span>'}${med.edited?.[key] ? ' <span class="tag">edited</span>' : ''}`;
      const asWritten =
        med.rawText && med.rawText.toLowerCase() !== String(med.drugName || '').toLowerCase()
          ? `<div class="muted">as written: “${escapeHtml(med.rawText)}”</div>`
          : '';
      return `
      <tr>
        <td class="num">${index + 1}</td>
        <td><strong>${cell('drugName')}</strong>${asWritten}</td>
        <td>${cell('strength')}</td>
        <td>${cell('dosageForm')}</td>
        <td>${cell('frequency')}</td>
        <td>${cell('duration')}</td>
        <td>${cell('quantity')}</td>
        <td>${med.confirmed ? '<span class="pill ok">Checked</span>' : '<span class="pill warn">Not checked</span>'}</td>
      </tr>`;
    })
    .join('');
  const medicinesHtml = medications.length
    ? `<h2>Medicines (${medications.length})</h2>
  <table class="meds">
    <tr><th>#</th><th>Medicine</th><th>Strength</th><th>Form</th><th>How often</th><th>How long</th><th>Qty</th><th></th></tr>
    ${medicineRows}
  </table>`
    : '';

  const fieldRows = shownFields.map(
    ([key, label]) => `
      <tr>
        <th>${label}</th>
        <td>${escapeHtml(value(key)) || '<span class="muted">Not recorded</span>'}${
          fields[key]?.edited ? ' <span class="tag">edited</span>' : ''
        }</td>
        <td class="num">${confidence(key)}</td>
      </tr>`
  ).join('');

  const safetyHtml = safety.length
    ? safety
        .map(
          (item) => `
        <div class="check ${item.level}">
          <strong>${LEVEL_LABEL[item.level] || 'Note'} · ${escapeHtml(item.title)}</strong>
          <div>${escapeHtml(item.detail)}</div>
        </div>`
        )
        .join('')
    : '<p class="muted">No safety alerts against the reference list.</p>';

  const audit = Array.isArray(record.audit) ? record.audit : [];
  const auditRows = audit.length
    ? audit
        .map(
          (entry) => `
        <tr>
          <td class="num">${escapeHtml(formatDateTime(entry.at))}</td>
          <td>${escapeHtml(entry.by || '')}</td>
          <td>${escapeHtml(ACTION_LABEL[entry.action] || entry.action)}${
            entry.detail ? ` <span class="muted">· ${escapeHtml(entry.detail)}</span>` : ''
          }</td>
        </tr>`
        )
        .join('')
    : '<tr><td colspan="3" class="muted">No activity recorded.</td></tr>';

  const signedOff = record.verified && record.confirmedBy;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Prescription summary · ${escapeHtml(value('patientName') || 'Patient')}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif; color: #14161B; font-size: 12px; line-height: 1.45; margin: 0; }
  .brand { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #34D07A; padding-bottom: 10px; margin-bottom: 14px; }
  .brand h1 { font-size: 20px; margin: 0; letter-spacing: -0.2px; }
  .brand .sub { color: #525866; margin-top: 2px; }
  .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-weight: 600; font-size: 11px; }
  .pill.ok { background: #E6F4EE; color: #1B7A4E; }
  .pill.warn { background: #FDF0E4; color: #A4520F; }
  .pill.bad { background: #FCEBEF; color: #B42D52; }
  .demo { background: #FFF4D6; border: 1px solid #F0C75E; color: #7A5300; padding: 8px 10px; border-radius: 8px; margin-bottom: 14px; font-weight: 600; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.6px; color: #525866; margin: 16px 0 7px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #E4E7EC; vertical-align: top; }
  .fields th { width: 30%; color: #525866; font-weight: 500; }
  .fields td { font-weight: 600; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; color: #525866; font-weight: 400; }
  .audit td:first-child { text-align: left; }
  .meds th { color: #525866; font-weight: 600; font-size: 11px; }
  .meds td { font-size: 11.5px; }
  .meds .pill { font-size: 10px; padding: 2px 8px; white-space: nowrap; }
  .muted { color: #8A909C; font-weight: 400; }
  .tag { font-size: 10px; background: #E8EEFD; color: #1F4FB8; padding: 1px 6px; border-radius: 999px; font-weight: 600; }
  .check { border-left: 4px solid #8A909C; background: #F5F6F8; padding: 8px 10px; border-radius: 6px; margin-bottom: 6px; }
  .check.high { border-color: #D64545; background: #FCEEEE; }
  .check.medium { border-color: #E08A1E; background: #FDF4E8; }
  .signoff { display: flex; gap: 16px; border: 1px solid #E4E7EC; border-radius: 10px; padding: 12px; }
  .signoff .box { flex: 1; }
  .signoff .label { color: #525866; font-size: 11px; }
  .signoff .value { font-size: 14px; font-weight: 700; margin-top: 2px; }
  .signature { font-family: 'Brush Script MT', 'Segoe Script', cursive; font-size: 22px; color: #1F4FB8; }
  .pages { display: flex; flex-wrap: wrap; gap: 10px; }
  .pages img { max-width: 48%; max-height: 300px; border: 1px solid #E4E7EC; border-radius: 6px; }
  .footer { break-inside: avoid; margin-top: 14px; color: #8A909C; font-size: 10px; border-top: 1px solid #E4E7EC; padding-top: 8px; }
  .titlebar { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 14px; }
  .titlebar h1 { font-size: 20px; margin: 0; letter-spacing: -0.2px; }
  .titlebar .sub { color: #525866; margin-top: 2px; }
  ${BRAND_CSS}
</style>
</head>
<body>
  <div class="brand">
    ${brandHeaderHtml('Prescription reading and review')}
    <span class="pill ${statusClass}">${escapeHtml(status)}</span>
  </div>
  <div class="titlebar">
    <div>
      <h1>Prescription review summary</h1>
      <div class="sub">Generated ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
    </div>
  </div>
  ${isDemo ? '<div class="demo">DEMO DATA · simulated reading, not a real prescription. Do not use for dispensing.</div>' : ''}

  <h2>Prescription</h2>
  <table class="fields">${fieldRows}</table>
  ${medicinesHtml}

  <h2>Safety checks</h2>
  ${safetyHtml}

  <h2>Pharmacist sign-off</h2>
  <div class="signoff">
    <div class="box">
      <div class="label">Reviewed by</div>
      <div class="value">${signedOff ? `<span class="signature">${escapeHtml(record.confirmedBy)}</span>` : '<span class="muted">Not signed off</span>'}</div>
      ${record.confirmedLicense ? `<div class="label">Licence no. ${escapeHtml(record.confirmedLicense)}</div>` : ''}
      ${signedOff && record.pinVerified ? '<div class="label">Confirmed with PIN</div>' : ''}
    </div>
    <div class="box">
      <div class="label">Signed off</div>
      <div class="value">${escapeHtml(formatDateTime(record.confirmedAt)) || '<span class="muted">—</span>'}</div>
    </div>
    <div class="box">
      <div class="label">Read by</div>
      <div class="value">${escapeHtml(record.analysisMetadata?.model ? `AI (${record.analysisMetadata.model})` : isDemo ? 'Demo reader' : 'Manual entry')}</div>
    </div>
  </div>

  <h2>Audit trail</h2>
  <table class="audit">${auditRows}</table>

  ${
    images.length
      ? `<h2>Original ${images.length > 1 ? `pages (${images.length})` : 'image'}</h2><div class="pages">${images
          .map((src, index) => `<img src="${src}" alt="Page ${index + 1}" />`)
          .join('')}</div>`
      : ''
  }

  <h2>Data security</h2>
  ${dataSecurityHtml({ platform: Platform.OS, provider: record.analysisMetadata?.provider })}

  <div class="footer">
    ${APP_NAME} · Values were read from the original image and checked by the person named above. Safety checks compare
    against a sample reference list and do not replace professional judgement or the current formulary.
  </div>
</body>
</html>`;
}

function printHtmlOnWeb(html) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const run = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1000);
  };
  // Let images load before printing.
  if (doc.readyState === 'complete') setTimeout(run, 250);
  else frame.onload = run;
}

/** Opens the print dialog (web) or a shareable PDF (iOS/Android). */
export async function sharePrescriptionPdf(record, options) {
  const html = await buildPrescriptionHtml(record, options);
  await shareHtmlAsPdf(html, {
    baseName: `${record.extracted?.patientName?.value || record.patientName || 'prescription'}-summary`,
    dialogTitle: 'Prescription summary',
  });
}

/** Prints (web) or shares as a PDF file (native) any HTML page. */
export async function shareHtmlAsPdf(html, { baseName = 'document', dialogTitle = 'Share PDF' } = {}) {
  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const safeName = String(baseName)
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  const target = `${FileSystem.cacheDirectory}${safeName || 'document'}.pdf`;
  try {
    await FileSystem.deleteAsync(target, { idempotent: true });
    await FileSystem.moveAsync({ from: uri, to: target });
  } catch {
    // Keep the generated name if the rename fails.
  }
  const fileUri = (await FileSystem.getInfoAsync(target)).exists ? target : uri;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle });
  }
}
