/**
 * Estimates when a patient's supply runs out:
 * quantity ÷ (units per dose × doses per day) days after sign-off.
 * Only reviewed records with a readable quantity and frequency are counted.
 */
import { parseDosesPerDay, parseUnitsPerDose } from './safetyChecks';
import { recordField, recordTime } from './patients';

const DAY_MS = 24 * 60 * 60 * 1000;
export const REFILL_SOON_DAYS = 3;

export function parseQuantity(text) {
  const match = /(\d+(?:\.\d+)?)/.exec(String(text || ''));
  return match ? Number(match[1]) : null;
}

/** Days the dispensed quantity lasts, or null if it can't be worked out. */
export function supplyDays(record) {
  const quantity = parseQuantity(recordField(record, 'quantity'));
  const frequency = recordField(record, 'frequency');
  const doses = parseDosesPerDay(frequency);
  if (!quantity || !doses) return null;
  const perDay = doses * parseUnitsPerDose(frequency);
  if (!perDay) return null;
  return Math.max(1, Math.floor(quantity / perDay));
}

export function refillInfo(record, now = Date.now()) {
  if (record?.status !== 'Reviewed') return null;
  const days = supplyDays(record);
  const start = recordTime(record);
  if (!days || !start) return null;
  const runsOutAt = start + days * DAY_MS;
  const daysLeft = Math.ceil((runsOutAt - now) / DAY_MS);
  return { days, runsOutAt, daysLeft, due: daysLeft <= REFILL_SOON_DAYS };
}

/** "3 days left", "1 day left", "Runs out today", "Ran out 2 days ago". */
export function refillLabel(t, daysLeft) {
  if (daysLeft === 1) return t('refill.leftOne');
  if (daysLeft > 0) return t('refill.left', { days: daysLeft });
  if (daysLeft === 0) return t('refill.today');
  if (daysLeft === -1) return t('refill.overdueOne');
  return t('refill.overdue', { days: -daysLeft });
}

/**
 * Refills due soon or recently overdue (within two weeks), soonest first.
 * Only the latest record per patient + medicine counts.
 */
export function refillsDue(records, now = Date.now()) {
  const latest = new Map();
  for (const record of records) {
    const key = `${String(recordField(record, 'patientName')).toLowerCase()}|${String(recordField(record, 'drugName')).toLowerCase()}`;
    if (!latest.has(key) || recordTime(record) > recordTime(latest.get(key))) latest.set(key, record);
  }
  return [...latest.values()]
    .map((record) => ({ record, info: refillInfo(record, now) }))
    .filter(({ info }) => info && info.due && info.daysLeft >= -14)
    .sort((a, b) => a.info.daysLeft - b.info.daysLeft);
}
