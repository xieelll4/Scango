import {
  allMedicationsConfirmed,
  editMedication,
  fieldsFromScan,
  knownMedicineSource,
  medicationAsFields,
  medicationsFromScan,
  medicationsNeedingAttention,
  needsAttention,
  setMedicationConfirmed,
  syncFieldIntoFirstMedicine,
  syncFirstMedicine,
} from '../../src/utils/medications';
import { validateScanResponse } from '../../src/services/aiReviewService';
import { buildPrescriptionHtml } from '../../src/utils/prescriptionPdf';
import { buildInstructionsHtml } from '../../src/utils/instructions';

const med = (over) => ({
  drugName: 'Amoxicillin',
  rawText: 'Amoxicilin',
  strength: '500mg',
  dosageForm: 'cap',
  frequency: '1 cap TID',
  duration: 'x 7 days',
  quantity: '#21',
  confidence: 'high',
  uncertainParts: [],
  ...over,
});

// The real answer Gemini gave for server/eval/samples/sample-rx-1.jpg (fake prescription).
const SCAN = {
  schemaVersion: 2,
  status: 'completed',
  prescription: {
    patientName: 'Juan Dela Cruz',
    doctorName: 'MARIA L. SANTOS, M.D.',
    date: '12/05/2026',
    notes: 'Inumin pagkatapos kumain',
    medications: [
      med(),
      med({ drugName: 'Losartan', rawText: 'Losartan', strength: '50 mg', dosageForm: 'tab', frequency: '1 tab OD', duration: '', quantity: '#30' }),
      med({ drugName: 'Paracetamol', rawText: 'Paracetamol', strength: '500mg', dosageForm: 'tab', frequency: '1 tab q6h prn fever', duration: '', quantity: '' }),
    ],
  },
  processing: { provider: 'gemini', model: 'gemini-3.5-flash', attempts: 1, completedAt: '2026-12-07T15:11:37.860Z' },
};

describe('reading the /api/scan answer', () => {
  test('accepts a good answer and keeps every medicine', () => {
    const result = validateScanResponse(SCAN);
    expect(result.prescription.medications.map((m) => m.drugName)).toEqual(['Amoxicillin', 'Losartan', 'Paracetamol']);
    expect(result.provider).toBe('gemini');
  });

  test('refuses anything unexpected instead of showing it', () => {
    expect(() => validateScanResponse({ ...SCAN, schemaVersion: 1 })).toThrow(/unsupported/);
    const badMed = { ...SCAN, prescription: { ...SCAN.prescription, medications: [med({ confidence: 'certain' })] } };
    expect(() => validateScanResponse(badMed)).toThrow(/invalid medicine/);
    const tooLong = { ...SCAN, prescription: { ...SCAN.prescription, medications: [med({ strength: 'x'.repeat(400) })] } };
    expect(() => validateScanResponse(tooLong)).toThrow(/invalid medicine/);
  });

  test('a photo with no medicines gives clear retake advice', () => {
    const none = { ...SCAN, status: 'no_medications_found', prescription: { ...SCAN.prescription, medications: [] } };
    expect(() => validateScanResponse(none)).toThrow(/Retake it closer/);
  });
});

describe('medicine list', () => {
  const scanned = () => medicationsFromScan(SCAN.prescription);

  test('nothing is confirmed automatically, even at high confidence', () => {
    const meds = scanned();
    expect(meds).toHaveLength(3);
    expect(meds.every((m) => m.confidence === 'high' && m.confirmed === false)).toBe(true);
    expect(allMedicationsConfirmed(meds)).toBe(false);
  });

  test('sign-off needs every medicine ticked; editing one un-ticks it', () => {
    let meds = scanned();
    meds = setMedicationConfirmed(setMedicationConfirmed(setMedicationConfirmed(meds, 0, true), 1, true), 2, true);
    expect(allMedicationsConfirmed(meds)).toBe(true);
    meds = editMedication(meds, 1, 'strength', '100 mg');
    expect(meds[1]).toMatchObject({ strength: '100 mg', confirmed: false, edited: { strength: true } });
    expect(allMedicationsConfirmed(meds)).toBe(false);
  });

  test('the first medicine stays the same in the older one-medicine fields', () => {
    const meds = scanned();
    let fields = fieldsFromScan(SCAN.prescription, meds);
    expect(fields.drugName.value).toBe('Amoxicillin');
    expect(fields.prescriber.value).toBe('MARIA L. SANTOS, M.D.');
    fields = syncFirstMedicine(fields, editMedication(meds, 0, 'drugName', 'Amoxicillin Trihydrate'));
    expect(fields.drugName).toMatchObject({ value: 'Amoxicillin Trihydrate', edited: true });
    const back = syncFieldIntoFirstMedicine(meds, 'strength', '250 mg');
    expect(back[0]).toMatchObject({ strength: '250 mg', confirmed: false });
    expect(syncFieldIntoFirstMedicine(meds, 'patientName', 'X')).toBe(meds); // not a medicine field
  });

  test('unsure and blank fields are flagged until the user edits them', () => {
    const unsure = medicationsFromScan({ medications: [med({ drugName: '', confidence: 'low', uncertainParts: ['strength'] })] })[0];
    expect(needsAttention(unsure, 'drugName')).toBe(true);
    expect(needsAttention(unsure, 'strength')).toBe(true);
    expect(needsAttention(unsure, 'frequency')).toBe(false);
    expect(needsAttention(editMedication([unsure], 0, 'strength', '5 mg')[0], 'strength')).toBe(false);
    expect(medicationsNeedingAttention([unsure])).toBe(1);
  });

  test('medicine names are checked against the reference and DOH/FDA lists', () => {
    expect(knownMedicineSource('Amoxicillin')).toBe('reference');
    expect(knownMedicineSource('Baclofen')).toBe('official');
    expect(knownMedicineSource('Gabapentin (Neurontin)')).toBe('reference');
    expect(knownMedicineSource('Carbamazepine (Tegretol)')).toBe('official');
    expect(knownMedicineSource('Amoxicilin')).toBeNull(); // misspelt: the card asks the user to check it
  });

  test('safety checks can run on each medicine', () => {
    const fields = fieldsFromScan(SCAN.prescription);
    expect(medicationAsFields(scanned()[1], fields).drugName.value).toBe('Losartan');
    expect(medicationAsFields(scanned()[1], fields).patientName.value).toBe('Juan Dela Cruz');
  });
});

describe('printouts list every medicine', () => {
  const record = () => {
    const meds = setMedicationConfirmed(medicationsFromScan(SCAN.prescription), 0, true);
    return { extracted: fieldsFromScan(SCAN.prescription, meds), medications: meds, status: 'Needs Review' };
  };

  test('PDF summary has a medicines table with "as written" and checked status', async () => {
    const html = await buildPrescriptionHtml(record(), { includeImages: false });
    expect(html).toContain('Medicines (3)');
    expect(html).toContain('Losartan');
    expect(html).toContain('as written: “Amoxicilin”');
    expect(html.match(/Not checked/g)).toHaveLength(2);
  });

  test('patient sheet has a numbered section per medicine', () => {
    const html = buildInstructionsHtml(record(), 'en');
    expect(html.match(/<section class="medicine">/g)).toHaveLength(3);
    expect(html).toContain('Paracetamol 500mg');
    expect(html).toMatch(/7 days/); // duration joined to the directions
  });
});
