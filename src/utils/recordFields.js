/**
 * The prescription fields the app reads, and how a saved record's fields are
 * turned into { value, confidence, edited }. Shared by the Result screen and
 * the History cards, so both show the same confidence.
 */
export const FIELDS = [
  { key: 'patientName', label: 'Patient name' },
  { key: 'drugName', label: 'Drug name' },
  { key: 'strength', label: 'Strength' },
  { key: 'dosageForm', label: 'Dosage form' },
  { key: 'frequency', label: 'Frequency' },
  { key: 'quantity', label: 'Quantity' },
  { key: 'prescriber', label: 'Prescriber' },
  { key: 'date', label: 'Date' },
];

export const fieldsFromRecord = (record) => {
  const source = record?.extracted || {};
  const fields = {};
  FIELDS.forEach(({ key }) => {
    const entry = source[key];
    if (entry && typeof entry === 'object') {
      fields[key] = { value: String(entry.value ?? ''), confidence: entry.confidence ?? 0, edited: Boolean(entry.edited) };
    } else {
      fields[key] = {
        value: String(entry ?? record?.[key] ?? ''),
        confidence: record?.confidenceScores?.[key] ?? record?.confidence ?? 90,
        edited: false,
      };
    }
  });
  return fields;
};

/** Average confidence across all fields, as a whole percent. */
export function averageConfidence(fields) {
  const values = Object.values(fields || {}).map((field) => field.confidence);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}
