import { expandFrequency, ocrService, parsePrescriptionText } from '../../src/services/ocrService';

// Text as iPhone Live Text copies it from a printed clinic prescription.
const PRINTED = `St. Luke's Family Clinic
Patient's Name: Juan Dela Cruz        Age: 45
Date: 03/14/2026
Rx
Amoxicillin 500mg cap
#21
Sig: 1 cap TID x 7 days
Dr. Ana Reyes, MD
Lic. No. 0123456`;

describe('pasted prescription text', () => {
  test('reads the fields from a printed prescription', () => {
    const { fields, isDemo, source } = parsePrescriptionText(PRINTED);
    expect(isDemo).toBe(false);
    expect(source).toBe('pasted_text');
    expect(fields.patientName.value).toBe('Juan Dela Cruz');
    expect(fields.drugName.value).toBe('Amoxicillin');
    expect(fields.strength.value).toBe('500mg');
    expect(fields.dosageForm.value).toBe('Capsule');
    expect(fields.frequency.value).toBe('1 cap TID x 7 days');
    expect(fields.quantity.value).toBe('21');
    expect(fields.prescriber.value).toMatch(/^Dr\. Ana Reyes/);
    expect(fields.date.value).toBe('03/14/2026');
    expect(fields.date.confidence).toBeGreaterThanOrEqual(90);
  });

  test('leaves missing fields empty and low-confidence instead of guessing', () => {
    const { fields } = parsePrescriptionText('Losartan\nOnce daily');
    expect(fields.drugName.value).toBe('Losartan');
    // The drug list knows Losartan's usual strength, but the slip did not say it.
    expect(fields.strength.value).toBe('');
    expect(fields.strength.confidence).toBeLessThan(70);
    expect(fields.dosageForm.value).toBe('');
    expect(fields.patientName.value).toBe('');
    expect(fields.prescriber.value).toBe('');
    // No date written: today's date, flagged for checking.
    expect(fields.date.confidence).toBeLessThan(70);
  });

  test('spells out Latin shorthand', () => {
    expect(expandFrequency('BID')).toBe('Twice daily (BID)');
    expect(expandFrequency('q8h')).toBe('Every 8 hours (Q8H)');
    expect(expandFrequency('prn')).toBe('As needed (PRN)');
    expect(expandFrequency('1 tab twice a day')).toBe('1 tab twice a day');
    expect(parsePrescriptionText('Cetirizine 10 mg tab\nOD').fields.frequency.value).toBe('Once daily (OD)');
  });

  test('matches brand names to the generic medicine', () => {
    const { fields } = parsePrescriptionText('Biogesic 500 mg tablet every 4 hours as needed');
    expect(fields.drugName.value).toBe('Paracetamol');
    expect(fields.frequency.value).toMatch(/^every 4 hours/i);
  });

  test('rejects empty text', () => {
    expect(() => parsePrescriptionText('   ')).toThrow('Prescription text is empty.');
  });

  test('processPrescription reads pasted text without an image', async () => {
    const result = await ocrService.processPrescription(null, { rawText: PRINTED });
    expect(result.isDemo).toBe(false);
    expect(result.fields.drugName.value).toBe('Amoxicillin');
  });
});
