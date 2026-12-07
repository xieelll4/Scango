import { parseQuantity, refillInfo, refillsDue, supplyDays } from '../../src/utils/refills';
import { computeInsights, formatDuration, reviewSeconds } from '../../src/utils/insights';
import { matchesSearch } from '../../src/utils/patients';
import { DAY, makeRecord } from './helpers';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const ago = (days) => new Date(NOW - days * DAY).toISOString();

describe('refills', () => {
  test('parses quantity and supply days', () => {
    expect(parseQuantity('#30 tabs')).toBe(30);
    expect(supplyDays(makeRecord({ drug: 'Losartan', quantity: '30', frequency: 'OD' }))).toBe(30);
    expect(supplyDays(makeRecord({ drug: 'Amoxicillin', quantity: '21', frequency: '1 cap TID' }))).toBe(7);
    expect(supplyDays(makeRecord({ drug: 'Ibuprofen', quantity: '20', frequency: '2 tabs BID' }))).toBe(5);
    expect(supplyDays(makeRecord({ drug: 'X', quantity: '', frequency: 'OD' }))).toBeNull();
  });

  test('only reviewed records count', () => {
    const record = makeRecord({ drug: 'Losartan', quantity: '30', frequency: 'OD', at: ago(28), status: 'Flagged' });
    expect(refillInfo(record, NOW)).toBeNull();
  });

  test('lists refills due soon, soonest first, latest record per medicine', () => {
    const records = [
      makeRecord({ id: 'old', drug: 'Losartan', quantity: '30', frequency: 'OD', at: ago(58) }),
      makeRecord({ id: 'new', drug: 'Losartan', quantity: '30', frequency: 'OD', at: ago(28) }),
      makeRecord({ id: 'met', patient: 'Ana Reyes', drug: 'Metformin', quantity: '60', frequency: 'BID', at: ago(31) }),
      makeRecord({ id: 'far', patient: 'Ana Reyes', drug: 'Amlodipine', quantity: '30', frequency: 'OD', at: ago(2) }),
      makeRecord({ id: 'gone', patient: 'Ben', drug: 'Amlodipine', quantity: '30', frequency: 'OD', at: ago(60) }),
    ];
    const due = refillsDue(records, NOW);
    expect(due.map((item) => item.record.id)).toEqual(['met', 'new']);
    expect(due[0].info.daysLeft).toBe(-1);
    expect(due[1].info.daysLeft).toBe(2);
  });
});

describe('insights', () => {
  test('counts the last 7 days by day and status', () => {
    const records = [
      makeRecord({ drug: 'Amoxicillin', at: ago(0) }),
      makeRecord({ drug: 'Amoxil', at: ago(0), status: 'Flagged' }),
      makeRecord({ drug: 'Losartan', at: ago(3), status: 'Needs Review' }),
      makeRecord({ drug: 'Losartan', at: ago(10) }),
    ];
    const data = computeInsights(records, NOW);
    expect(data.total).toBe(3);
    expect(data.perDay).toHaveLength(7);
    expect(data.perDay.reduce((sum, day) => sum + day.count, 0)).toBe(3);
    expect(data.status).toEqual({ reviewed: 1, toReview: 1, flagged: 1 });
    // Brand names count under the generic.
    expect(data.topMedicines[0]).toEqual({ name: 'Amoxicillin', count: 2 });
  });

  test('review time and correction rate come from the audit trail', () => {
    const audit = (edited) => [
      { action: 'scanned', at: '2026-12-06T09:00:00Z' },
      ...(edited ? [{ action: 'edited', at: '2026-12-06T09:00:30Z' }] : []),
      { action: 'reviewed', at: '2026-12-06T09:01:30Z', alerts: edited ? 1 : 0 },
    ];
    const records = [
      makeRecord({ drug: 'Amoxicillin', at: ago(0), audit: audit(true) }),
      makeRecord({ drug: 'Losartan', at: ago(0), audit: audit(false) }),
    ];
    expect(reviewSeconds(records[0])).toBe(90);
    const data = computeInsights(records, NOW);
    expect(data.medianReview).toBe(90);
    expect(data.correctionRate).toBe(0.5);
    expect(data.alerts).toBe(1);
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(42)).toBe('42s');
  });
});

describe('search', () => {
  const record = makeRecord({ drug: 'Amoxicillin', strength: '500 mg', frequency: '1 cap TID', form: 'Capsule', at: '2026-11-28T09:00:00Z' });
  test.each([
    ['amox', true],
    ['santos', true],
    ['500 mg', true],
    ['tid capsule', true],
    ['2026-11-28', true],
    ['juan amox', true],
    ['juan losartan', false],
  ])('%p → %p', (query, expected) => expect(matchesSearch(record, query)).toBe(expected));
});
