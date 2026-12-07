import { parsePrescriptionText } from '../../src/services/ocrService';
import { findOfficialMedicine, getOfficialMedicineNames, getOfficialSources } from '../../src/data/phMedicines';

test('the DOH formulary is loaded', () => {
  const doh = getOfficialSources().find((source) => source.id === 'doh');
  expect(doh.count).toBeGreaterThan(600);
  const names = getOfficialMedicineNames().map((entry) => entry.name);
  expect(names).toEqual(expect.arrayContaining(['Gabapentin', 'Baclofen', 'Rifampicin', 'Losartan', 'Lagundi']));
});

test('text read from the user\'s photo now finds a medicine instead of "Unknown"', () => {
  // Real (garbled) on-device reader output from a printed prescription photo.
  const ocr = [
    'RAY oc Gama AL Ng? B TO yr Lai',
    'p SHIRA t ET .',
    '& : endium Ast rhate, Zir',
    ': | Etoricoxit T',
    'Rifampicin, INH \' :',
    ': Baclofen ILA ah',
  ].join('\n');
  const result = parsePrescriptionText(ocr, { source: 'device_ocr' });
  expect(result.fields.drugName.value).toBe('Rifampicin');
  expect(result.fields.drugName.confidence).toBeGreaterThanOrEqual(80);
});

test('whole words only, and the longer name wins at the same place', () => {
  expect(findOfficialMedicine('Zincovit 1 tab')).toBeNull(); // "Zinc" inside another word
  expect(findOfficialMedicine('Isoniazid + Rifampicin 1 tab OD').name).toBe('Isoniazid + Rifampicin');
  expect(findOfficialMedicine('Vitex negundo syrup').genericName).toBe('Lagundi'); // alias -> official name
});

test('a misread letter still finds the official name', () => {
  const result = parsePrescriptionText('Baclofem 10mg tab\n1 tab TID', { source: 'device_ocr' });
  expect(result.fields.drugName.value).toBe('Baclofen');
});

test('the reviewed reference list still comes first', () => {
  const result = parsePrescriptionText('Amoxicillin 500 mg cap TID\nBaclofen 10mg', { source: 'device_ocr' });
  expect(result.fields.drugName.value).toBe('Amoxicillin');
  expect(result.fields.drugName.confidence).toBe(96);
});
