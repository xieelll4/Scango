import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { Colors, Typography } from '../theme/colors';
import { formatDate } from './confidenceUtils';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

const rowsFor = (items) =>
  items.map((item) => [
    formatDate(item.date || item.createdAt),
    item.patientName || 'Unknown Patient',
    item.drugName || 'Unknown Drug',
    item.status || 'Needs Review',
    item.confidence ?? item.overallConfidence ?? '',
  ]);

export function buildCsv(items) {
  const header = ['Date', 'Patient', 'Drug', 'Status', 'OCR confidence'];
  return [header, ...rowsFor(items)]
    .map((row) => row.map(escapeCsv).join(','))
    .join('\r\n');
}

export async function exportCsv(items) {
  const csv = buildCsv(items);
  const fileName = `prescription-history-${Date.now()}.csv`;

  if (Platform.OS === 'web') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }

  const fileUri = `${FileSystem.cacheDirectory || ''}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(fileUri, {
    mimeType: 'text/csv',
    dialogTitle: 'Export prescription history (CSV)',
  });
}

export async function exportPdf(items) {
  const body = rowsFor(items)
    .map(
      (row) =>
        `<tr>${row.map((cell, index) => `<td class="${index === 0 ? 'date' : ''}">${escapeHtml(cell)}</td>`).join('')}</tr>`
    )
    .join('');

  const html = `
    <html>
      <head>
        <style>
          body {
            font-family: ${Typography.fontStack};
            color: ${Colors.textPrimary};
            background: ${Colors.background};
            padding: 24px;
          }
          h1 {
            font-size: 20px;
            font-weight: 600;
            color: ${Colors.textPrimary};
            margin: 0 0 4px;
          }
          p.disclaimer {
            font-size: 11px;
            color: ${Colors.warning};
            background: ${Colors.warningBg};
            border: 1px solid ${Colors.border};
            border-radius: 6px;
            padding: 8px;
            margin: 0;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 16px;
            font-size: 12px;
          }
          th {
            background: ${Colors.surfaceMuted};
            color: ${Colors.textSecondary};
            font-size: 11px;
            font-weight: 600;
            text-align: left;
            padding: 8px;
            border-bottom: 1px solid ${Colors.border};
          }
          td {
            border-bottom: 1px solid ${Colors.border};
            padding: 8px;
            color: ${Colors.textPrimary};
          }
          td.date, td:last-child {
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
          }
          tr:nth-child(even) td {
            background: ${Colors.surface};
          }
        </style>
      </head>
      <body>
        <h1>Prescription scan history</h1>
        <p class="disclaimer">OCR-assisted data. Verify every record against the original prescription before dispensing.</p>
        <table>
          <thead><tr><th>Date</th><th>Patient</th><th>Drug</th><th>Status</th><th>OCR confidence</th></tr></thead>
          <tbody>${body || '<tr><td colspan="5">No scans in this range.</td></tr>'}</tbody>
        </table>
      </body>
    </html>`;

  const result = await Print.printToFileAsync({ html });
  if (result?.uri && (await Sharing.isAvailableAsync())) {
    await Sharing.shareAsync(result.uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Export prescription history (PDF)',
    });
  }
}
