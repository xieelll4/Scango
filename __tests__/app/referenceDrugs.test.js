import { SAMPLE_DRUGS } from '../../src/data/sampleDrugs';
import { findDrug, runSafetyChecks } from '../../src/utils/safetyChecks';

const fields = (drugName, strength = '', frequency = '') => ({
  drugName: { value: drugName },
  strength: { value: strength },
  frequency: { value: frequency },
});

describe('reference medicine list', () => {
  test('has well over 100 medicines, each with a unique id and name', () => {
    expect(SAMPLE_DRUGS.length).toBeGreaterThan(180);
    expect(new Set(SAMPLE_DRUGS.map((d) => d.id)).size).toBe(SAMPLE_DRUGS.length);
    expect(new Set(SAMPLE_DRUGS.map((d) => d.genericName.toLowerCase())).size).toBe(SAMPLE_DRUGS.length);
  });

  test('every interaction points at a medicine in the list', () => {
    const names = new Set(SAMPLE_DRUGS.map((d) => d.genericName.toLowerCase()));
    const missing = SAMPLE_DRUGS.flatMap((d) => d.interactsWith.filter((n) => !names.has(n)).map((n) => `${d.genericName} -> ${n}`));
    expect(missing).toEqual([]);
  });

  test('every entry has the fields the screens and checks use', () => {
    for (const d of SAMPLE_DRUGS) {
      expect(d.brandName).toBeTruthy();
      expect(d.category).toBeTruthy();
      expect(d.strengths.length).toBeGreaterThan(0);
      expect(d.commonDosages.length).toBeGreaterThan(0);
      expect(d.maxDailyMg === null || d.maxDailyMg > 0).toBe(true);
    }
  });
});

describe('finding the right medicine', () => {
  test.each([
    ['Paracetamol 500mg', 'Paracetamol'],
    ['Amoxicillin', 'Amoxicillin'],
    ['Amoxicillin + Clavulanic Acid 625 mg', 'Co-Amoxiclav'],
    ['Co-amoxiclav', 'Co-Amoxiclav'],
    ['Levocetirizine', 'Levocetirizine'],
    ['Cetirizine 10 mg', 'Cetirizine'],
    ['Esomeprazole', 'Esomeprazole'],
    ['Omeprazole', 'Omeprazole'],
    ['Losartan', 'Losartan'],
    ['Losartan + HCTZ', 'Losartan + Hydrochlorothiazide'],
    ['Hyzaar', 'Losartan + Hydrochlorothiazide'],
    ['Metformin 500mg', 'Metformin'],
    ['Sitagliptin + Metformin', 'Sitagliptin + Metformin'],
    ['Tramadol + Paracetamol', 'Tramadol + Paracetamol'],
    ['Tramadol', 'Tramadol'],
    ['Salbutamol nebule', 'Salbutamol'],
    ['Ipratropium + Salbutamol', 'Ipratropium + Salbutamol'],
    ['Biogesic', 'Paracetamol'],
    ['Bioflu', 'Phenylephrine + Chlorphenamine + Paracetamol'],
    ['Chlorpheniramine', 'Chlorphenamine'],
    ['Solmux', 'Carbocisteine'],
    ['amox', 'Amoxicillin'],
    ['Ibuprofen 400 mg', 'Ibuprofen'],
    ['Alaxan FR', 'Ibuprofen + Paracetamol'],
    ['Ascorbic Acid 500mg', 'Ascorbic Acid'],
    ['Ascorbic Acid + Zinc', 'Ascorbic Acid + Zinc'],
    ['Vildagliptin + Metformin', 'Vildagliptin + Metformin'],
    ['Valsartan 80 mg', 'Valsartan'],
    ['Erceflora', 'Bacillus Clausii'],
    ['ORS', 'Oral Rehydration Salts'],
    ['Glyburide 5 mg', 'Glibenclamide'],
    ['Rifampicin 450mg', 'Rifampicin'],
    ['Sinecod syrup', 'Butamirate'],
  ])('%s → %s', (written, expected) => {
    expect(findDrug(written)?.genericName).toBe(expected);
  });

  test('a newly added pair is flagged as an interaction', () => {
    const now = Date.parse('2026-12-09T08:00:00Z');
    const nitrate = { id: 'r1', createdAt: '2026-12-01T08:00:00Z', extracted: { drugName: { value: 'Isosorbide Mononitrate' } } };
    const { results } = runSafetyChecks({ fields: fields('Sildenafil', '50 mg', 'once daily'), patientRecords: [nitrate], now });
    expect(results.map((r) => r.title)).toContain('Interaction with Isosorbide Mononitrate');
  });

  test('a new medicine gets its own dose and interaction checks', () => {
    const high = runSafetyChecks({ fields: fields('Celecoxib', '200 mg', '1 cap TID') });
    expect(high.drug.genericName).toBe('Celecoxib');
    expect(high.results.map((r) => r.id)).toContain('max-dose');
  });
});
