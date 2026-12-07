/**
 * Mock prescriptions for demos and design review. They are saved like real
 * records so every screen (Home, Flow, History, Patients, Insights) has cards
 * to show, and are marked `isMockData` so Settings can remove them again.
 * Names are invented; nothing here is clinical advice.
 */

export const MOCK_ID_PREFIX = 'rx_mock_';
export const isMockRecord = (record) =>
  Boolean(record?.isMockData) || String(record?.id || '').startsWith(MOCK_ID_PREFIX);

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// [patient, drug, strength, form, frequency, quantity, prescriber, status, scanned ago (ms), review seconds, edit]
const ROWS = [
  ['Maria Santos', 'Amoxicillin', '500 mg', 'Capsule', '3 times daily', '21', 'Dr. A. Reyes', 'Needs Review', 25 * MIN],
  ['Jose Dela Cruz', 'Losartan', '50 mg', 'Tablet', 'Once daily', '30', 'Dr. L. Villanueva', 'Needs Review', 2 * HOUR],
  ['Ana Bautista', 'Cetirizine', '10 mg', 'Tablet', 'Once daily at bedtime', '10', 'Dr. M. Garcia', 'Reviewed', 4 * HOUR, 95],
  ['Ramon Aquino', 'Ibuprofen', '400 mg', 'Tablet', 'Every 8 hours with food', '15', 'Dr. R. Bautista', 'Flagged', 6 * HOUR, 210, ['Frequency', 'Every 6 hours', 'Every 8 hours with food']],
  ['Pedro Garcia', 'Amlodipine', '5 mg', 'Tablet', 'Once daily', '7', 'Dr. L. Villanueva', 'Reviewed', 6 * DAY, 70],
  ['Liza Mendoza', 'Metformin', '500 mg', 'Tablet', 'Twice daily with meals', '14', 'Dr. R. Bautista', 'Reviewed', 8 * DAY, 120, ['Quantity', '4', '14']],
  ['Carmen Reyes', 'Paracetamol', '500 mg', 'Tablet', 'Every 6 hours as needed', '20', 'Dr. A. Reyes', 'Reviewed', 1 * DAY + 3 * HOUR, 60],
  ['Jose Dela Cruz', 'Atorvastatin', '20 mg', 'Tablet', 'Once daily at bedtime', '30', 'Dr. L. Villanueva', 'Reviewed', 1 * DAY + 5 * HOUR, 85],
  ['Sofia Ramos', 'Omeprazole', '20 mg', 'Capsule', 'Once daily before breakfast', '14', 'Dr. M. Garcia', 'Needs Review', 1 * DAY + 7 * HOUR],
  ['Ramon Aquino', 'Warfarin', '5 mg', 'Tablet', 'Once daily', '30', 'Dr. R. Bautista', 'Reviewed', 2 * DAY + 2 * HOUR, 140],
  ['Elena Torres', 'Lisinopril', '10 mg', 'Tablet', 'Once daily', '30', 'Dr. A. Reyes', 'Reviewed', 3 * DAY + 1 * HOUR, 75, ['Strength', '1 mg', '10 mg']],
  ['Miguel Navarro', 'Loratadine', '10 mg', 'Tablet', 'Once daily', '10', 'Dr. M. Garcia', 'Reviewed', 3 * DAY + 6 * HOUR, 50],
  ['Maria Santos', 'Ascorbic Acid', '500 mg', 'Tablet', 'Once daily', '30', 'Dr. A. Reyes', 'Reviewed', 4 * DAY + 2 * HOUR, 55],
  ['Elena Torres', 'Naproxen', '550 mg', 'Tablet', 'Twice daily', '10', 'Dr. A. Reyes', 'Flagged', 5 * DAY + 4 * HOUR, 180],
  ['Grace Lim', 'Simvastatin', '20 mg', 'Tablet', 'Once daily at bedtime', '30', 'Dr. L. Villanueva', 'Reviewed', 5 * DAY + 8 * HOUR, 90],
  ['Andres Cruz', 'Clopidogrel', '75 mg', 'Tablet', 'Once daily', '7', 'Dr. R. Bautista', 'Reviewed', 6 * DAY + 3 * HOUR, 100],
];

const field = (value, confidence, edited = false) => ({ value, confidence, edited });

/**
 * @param {number} now
 * @param {string} pharmacist who "signed off" the reviewed ones (the app user)
 */
export function buildMockRecords(now = Date.now(), pharmacist = 'Guest') {
  return ROWS.map(([patient, drug, strength, form, frequency, quantity, prescriber, status, ago, reviewSeconds, edit], index) => {
    const created = now - ago;
    const iso = (time) => new Date(time).toISOString();
    const base = 99 - ((index * 7) % 14); // 86–99, varied per record
    const editedKey = edit ? { Frequency: 'frequency', Quantity: 'quantity', Strength: 'strength' }[edit[0]] : null;
    const extracted = {
      patientName: field(patient, Math.min(99, base + 1)),
      drugName: field(drug, base),
      strength: field(strength, Math.max(70, base - 3), editedKey === 'strength'),
      dosageForm: field(form, Math.max(70, base - 4)),
      frequency: field(frequency, Math.max(62, base - 14), editedKey === 'frequency'),
      quantity: field(quantity, Math.max(60, base - 18), editedKey === 'quantity'),
      prescriber: field(prescriber, Math.max(70, base - 6)),
      date: field(iso(created).slice(0, 10), Math.min(99, base + 1)),
    };
    const confidence = Math.round(
      Object.values(extracted).reduce((sum, item) => sum + item.confidence, 0) / Object.keys(extracted).length
    );
    const record = {
      id: `${MOCK_ID_PREFIX}${index + 1}`,
      isMockData: true,
      isDemoData: true,
      patientName: patient,
      drugName: drug,
      strength,
      status,
      confidence,
      date: iso(created),
      createdAt: iso(created),
      extracted,
      audit: [{ at: iso(created), by: pharmacist, action: 'scanned', detail: '1 page · mock data' }],
    };
    if (status === 'Needs Review') return record;

    const signedAt = created + reviewSeconds * 1000;
    if (edit) {
      record.audit.push({
        at: iso(created + Math.round(reviewSeconds * 600)),
        by: pharmacist,
        action: 'edited',
        detail: `${edit[0]}: "${edit[1]}" → "${edit[2]}"`,
      });
    }
    record.audit.push({
      at: iso(signedAt),
      by: pharmacist,
      action: status === 'Flagged' ? 'flagged' : 'reviewed',
      // The flagged ones have an interaction alert (ibuprofen + warfarin, naproxen + lisinopril).
      alerts: status === 'Flagged' ? 1 : 0,
      detail: status === 'Flagged' ? '1 important safety alert acknowledged · mock data' : 'mock data',
    });
    return { ...record, verified: true, confirmedBy: pharmacist, confirmedAt: iso(signedAt) };
  });
}
