import {
  findDrug,
  parseDosesPerDay,
  parseStrengthMg,
  parseUnitsPerDose,
  patientKey,
  runSafetyChecks,
} from '../../src/utils/safetyChecks';
import { DAY, makeRecord } from './helpers';

const fields = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
const NOW = Date.parse('2026-12-06T10:00:00Z');

describe('parsers', () => {
  test.each([
    ['500 mg', 500],
    ['1 g', 1000],
    ['250mcg', 0.25],
    ['2,5 mg', 2.5],
    ['five hundred', null],
  ])('parseStrengthMg(%p) = %p', (text, mg) => expect(parseStrengthMg(text)).toBe(mg));

  test.each([
    ['1 tab TID', 3],
    ['twice daily', 2],
    ['every 6 hours', 4],
    ['q8h', 3],
    ['3x a day', 3],
    ['once daily at bedtime', 1],
    ['QID', 4],
    ['as needed', null],
  ])('parseDosesPerDay(%p) = %p', (text, doses) => expect(parseDosesPerDay(text)).toBe(doses));

  test('units per dose default to one', () => {
    expect(parseUnitsPerDose('2 tabs BID')).toBe(2);
    expect(parseUnitsPerDose('BID')).toBe(1);
  });

  test('patient keys ignore titles, case and punctuation', () => {
    expect(patientKey('Mr. Juan  Dela Cruz')).toBe('juan dela cruz');
    expect(patientKey('JUAN DELA CRUZ!')).toBe('juan dela cruz');
    expect(patientKey('MRS. Ana Reyes')).toBe('ana reyes');
  });

  test('finds drugs by generic, brand or partial name', () => {
    expect(findDrug('Amoxicillin 500mg')?.genericName).toBe('Amoxicillin');
    expect(findDrug('amox')?.genericName).toBe('Amoxicillin');
    expect(findDrug('Unobtainium')).toBeNull();
  });
});

describe('runSafetyChecks', () => {
  test('flags a dose above the daily maximum', () => {
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Ibuprofen', strength: '600 mg', frequency: '2 tabs QID' }),
      now: NOW,
    });
    expect(results.map((r) => r.id)).toContain('max-dose');
    expect(results.find((r) => r.id === 'max-dose').level).toBe('high');
  });

  test('flags a recorded allergy', () => {
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Amoxicillin', strength: '500 mg', frequency: 'TID' }),
      allergies: ['Penicillin'],
      now: NOW,
    });
    expect(results[0].id).toBe('allergy');
  });

  test('flags an interaction with a recent medicine, either way round', () => {
    const others = [makeRecord({ id: 'w', drug: 'Warfarin', strength: '5 mg', at: new Date(NOW - 10 * DAY).toISOString() })];
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Ibuprofen', strength: '400 mg', frequency: 'TID' }),
      patientRecords: others,
      now: NOW,
    });
    expect(results.some((r) => r.id.startsWith('interaction-'))).toBe(true);
  });

  test('ignores interactions older than 90 days', () => {
    const others = [makeRecord({ id: 'w', drug: 'Warfarin', at: new Date(NOW - 120 * DAY).toISOString() })];
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Ibuprofen', strength: '400 mg', frequency: 'TID' }),
      patientRecords: others,
      now: NOW,
    });
    expect(results.some((r) => r.id.startsWith('interaction-'))).toBe(false);
  });

  test('flags a duplicate within 30 days but not the record itself', () => {
    const at = new Date(NOW - 5 * DAY).toISOString();
    const others = [makeRecord({ id: 'a', drug: 'Losartan', at }), makeRecord({ id: 'self', drug: 'Losartan', at })];
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Losartan', strength: '50 mg', frequency: 'OD' }),
      patientRecords: others,
      currentId: 'self',
      now: NOW,
    });
    const duplicate = results.find((r) => r.id === 'duplicate');
    expect(duplicate).toBeDefined();
    expect(duplicate.detail.match(/,/g)).toBeNull();
  });

  test('notes an unlisted strength and an unknown drug', () => {
    expect(
      runSafetyChecks({ fields: fields({ drugName: 'Amoxicillin', strength: '300 mg', frequency: 'TID' }), now: NOW }).results.map(
        (r) => r.id
      )
    ).toContain('strength');
    expect(runSafetyChecks({ fields: fields({ drugName: 'Zzzmed' }), now: NOW }).results[0].id).toBe('unknown-drug');
  });

  test('a normal prescription has no alerts', () => {
    const { results } = runSafetyChecks({
      fields: fields({ drugName: 'Amoxicillin', strength: '500 mg', frequency: '1 cap TID x 7 days' }),
      now: NOW,
    });
    expect(results).toEqual([]);
  });
});
