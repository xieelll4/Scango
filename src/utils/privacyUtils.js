export const shortName = (name) => {
  const parts = String(name || '')
    .replace(/^Dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Patient';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
};

export const maskName = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Patient';
  return parts
    .map((part) => (part.length <= 1 ? part : `${part[0]}${'*'.repeat(Math.min(part.length - 1, 4))}`))
    .join(' ');
};

export const maskDrug = (drug) => {
  const name = String(drug || '').trim();
  if (name.length <= 2) return name;
  return `${name[0]}${'*'.repeat(Math.min(name.length - 2, 4))}${name[name.length - 1]}`;
};

export const notificationSummary = ({ patientName, drugName, status }) => {
  const parts = [maskName(patientName)];
  if (drugName) parts.push(maskDrug(drugName));
  if (status) parts.push(status);
  return parts.join(' · ');
};
