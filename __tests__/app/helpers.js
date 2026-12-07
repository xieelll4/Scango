/** Builds a saved record the way the Result screen stores it. */
export function makeRecord({ id, patient = 'Juan Dela Cruz', drug, strength = '', frequency = '', quantity = '', form = '', at, status = 'Reviewed', audit } = {}) {
  const field = (value) => ({ value, confidence: 95 });
  return {
    id: id || `rx_${Math.random().toString(36).slice(2)}`,
    status,
    extracted: {
      patientName: field(patient),
      drugName: field(drug),
      strength: field(strength),
      dosageForm: field(form),
      frequency: field(frequency),
      quantity: field(quantity),
      prescriber: field('Dr. Maria Santos'),
      date: field(''),
    },
    patientName: patient,
    drugName: drug,
    createdAt: at,
    confirmedAt: at,
    audit,
  };
}

export const DAY = 24 * 60 * 60 * 1000;
