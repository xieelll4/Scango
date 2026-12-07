import { buildDirections, buildInstructionsHtml } from '../../src/utils/instructions';
import { formularyToCsv, getDrugs, importFormulary, parseFormulary, resetFormulary } from '../../src/data/drugRegistry';
import { findDrug } from '../../src/utils/safetyChecks';
import { sharpnessScore, BLUR_THRESHOLD } from '../../src/utils/sharpness';
import { makeRecord } from './helpers';

describe('patient instructions', () => {
  test('plain English directions with a schedule', () => {
    const record = makeRecord({ drug: 'Amoxicillin', strength: '500 mg', form: 'Capsule', frequency: '1 cap TID x 7 days after meals' });
    const { lines, schedule, parsed } = buildDirections(record, 'en');
    expect(parsed).toBe(true);
    expect(lines[0]).toBe('Take 1 capsule 3 times a day for 7 days.');
    expect(lines).toContain('Take with food.');
    expect(lines).toContain('Finish all of it, even if you feel better.');
    expect(schedule).toEqual(['morning', 'noon', 'evening']);
  });

  test('Filipino directions', () => {
    const record = makeRecord({ drug: 'Losartan', form: 'Tablet', frequency: '1 tab OD' });
    expect(buildDirections(record, 'fil').lines[0]).toBe('Uminom ng 1 tableta, isang beses sa isang araw.');
  });

  test('unclear directions are shown as written, not guessed', () => {
    const record = makeRecord({ drug: 'Cetirizine', frequency: 'as directed' });
    const { parsed, asWritten } = buildDirections(record, 'en');
    expect(parsed).toBe(false);
    expect(asWritten).toBe('as directed');
    expect(buildInstructionsHtml(record, 'en')).toContain('Follow these directions:');
  });

  test('escapes HTML in record values', () => {
    const record = makeRecord({ patient: '<script>x</script>', drug: 'Losartan', frequency: 'OD' });
    expect(buildInstructionsHtml(record, 'en')).not.toContain('<script>x');
  });
});

describe('formulary', () => {
  afterEach(() => resetFormulary());

  test('parses CSV with quoted fields and lists', () => {
    const csv = 'genericName,brandName,category,strengths,maxDailyMg,interactsWith\n"Drug, A",Brand,Pain,"100 mg|200 mg",800,Warfarin\nDrug B,,Other,,,\n';
    const parsed = parseFormulary(csv, 'clinic.csv');
    expect(parsed.name).toBe('clinic');
    expect(parsed.drugs).toHaveLength(2);
    expect(parsed.drugs[0]).toMatchObject({ genericName: 'Drug, A', strengths: ['100 mg', '200 mg'], maxDailyMg: 800, interactsWith: ['warfarin'] });
  });

  test('rejects bad rows with the row number', () => {
    expect(() => parseFormulary('genericName,maxDailyMg\nX,-5\n')).toThrow(/Row 1 \(X\)/);
    expect(() => parseFormulary('brandName\nFoo\n')).toThrow(/genericName/);
    expect(() => parseFormulary('{"format":"something-else","drugs":[]}')).toThrow(/not a formulary/);
  });

  test('imported list replaces the sample list until reset', async () => {
    const sampleCount = getDrugs().length;
    await importFormulary(parseFormulary(JSON.stringify({ format: 'prescription-reader-formulary', name: 'Ward', drugs: [{ genericName: 'Zolpidem' }] })));
    expect(getDrugs()).toHaveLength(1);
    expect(findDrug('zolpidem')?.genericName).toBe('Zolpidem');
    await resetFormulary();
    expect(getDrugs()).toHaveLength(sampleCount);
  });

  test('CSV export round-trips', () => {
    const again = parseFormulary(formularyToCsv(), 'x.csv');
    expect(again.drugs.map((drug) => drug.genericName)).toEqual(getDrugs().map((drug) => drug.genericName));
  });
});

describe('sharpness', () => {
  const image = (w, h, pixel) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const v = pixel(x, y);
        const i = (y * w + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = v;
        data[i + 3] = 255;
      }
    return data;
  };

  test('sharp text-like stripes score high, flat grey scores low', () => {
    const sharp = sharpnessScore(image(120, 80, (x, y) => ((x >> 1) + (y >> 3)) % 2 ? 20 : 235), 120, 80);
    const flat = sharpnessScore(image(120, 80, () => 128), 120, 80);
    expect(sharp).toBeGreaterThan(BLUR_THRESHOLD);
    expect(flat).toBeLessThan(BLUR_THRESHOLD);
  });
});
