/**
 * Figures for the Insights screen, worked out from saved records on the device.
 */
import { recordField, recordTime } from './patients';
import { findDrug } from './safetyChecks';

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (time) => {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const createdTime = (record) => {
  const time = Date.parse(record?.createdAt || record?.confirmedAt || record?.date || '');
  return Number.isNaN(time) ? null : time;
};

/** Seconds from scan to sign-off, from the audit trail. */
export function reviewSeconds(record) {
  const audit = Array.isArray(record?.audit) ? record.audit : [];
  const scanned = audit.find((entry) => entry.action === 'scanned');
  const signed = audit.find((entry) => entry.action === 'reviewed' || entry.action === 'flagged');
  if (!scanned || !signed) return null;
  const seconds = (Date.parse(signed.at) - Date.parse(scanned.at)) / 1000;
  return Number.isFinite(seconds) && seconds > 0 && seconds < 6 * 60 * 60 ? seconds : null;
}

export function computeInsights(records, now = Date.now(), days = 7) {
  const today = startOfDay(now);
  const from = today - (days - 1) * DAY_MS;
  const inRange = records.filter((record) => {
    const time = createdTime(record);
    return time !== null && time >= from;
  });

  const perDay = Array.from({ length: days }, (_, index) => ({ day: from + index * DAY_MS, count: 0 }));
  for (const record of inRange) {
    const index = Math.floor((startOfDay(createdTime(record)) - from) / DAY_MS);
    if (perDay[index]) perDay[index].count += 1;
  }

  const status = { reviewed: 0, toReview: 0, flagged: 0 };
  for (const record of inRange) {
    if (record.status === 'Reviewed') status.reviewed += 1;
    else if (record.status === 'Flagged') status.flagged += 1;
    else status.toReview += 1;
  }

  const times = inRange.map(reviewSeconds).filter((value) => value !== null).sort((a, b) => a - b);
  const medianReview = times.length ? times[Math.floor(times.length / 2)] : null;

  let edited = 0;
  let signed = 0;
  let alerts = 0;
  for (const record of inRange) {
    const audit = Array.isArray(record.audit) ? record.audit : [];
    if (audit.some((entry) => entry.action === 'reviewed' || entry.action === 'flagged')) {
      signed += 1;
      if (audit.some((entry) => entry.action === 'edited')) edited += 1;
    }
    for (const entry of audit) if (Number(entry.alerts) > 0) alerts += Number(entry.alerts);
  }

  const counts = new Map();
  for (const record of inRange) {
    const raw = recordField(record, 'drugName');
    if (!raw) continue;
    const name = findDrug(raw)?.genericName || raw.trim();
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const topMedicines = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);

  return {
    total: inRange.length,
    perDay,
    status,
    medianReview,
    correctionRate: signed ? edited / signed : null,
    alerts,
    topMedicines,
    lastScanAt: records.length ? Math.max(...records.map((record) => recordTime(record) || 0)) : null,
  };
}

export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}
