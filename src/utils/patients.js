import { findDrug, patientKey, runSafetyChecks } from './safetyChecks';

const timeOf = (record) => {
  const time = Date.parse(record?.confirmedAt || record?.createdAt || record?.date || '');
  return Number.isNaN(time) ? 0 : time;
};

const valueOf = (record, key) => {
  const entry = record?.extracted?.[key];
  return (entry && typeof entry === 'object' ? entry.value : entry) || record?.[key] || '';
};

export const recordField = valueOf;
export const recordTime = timeOf;

/** Groups saved records into patients, most recently seen first. */
export function groupPatients(records) {
  const map = new Map();
  for (const record of records) {
    const name = String(valueOf(record, 'patientName')).trim();
    const key = patientKey(name);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { key, name, records: [] });
    map.get(key).records.push(record);
  }
  return [...map.values()]
    .map((patient) => {
      const sorted = [...patient.records].sort((a, b) => timeOf(b) - timeOf(a));
      const medicines = [...new Set(sorted.map((record) => String(valueOf(record, 'drugName')).trim()).filter(Boolean))];
      return {
        ...patient,
        // Show the most recent spelling of the name.
        name: String(valueOf(sorted[0], 'patientName')).trim() || patient.name,
        records: sorted,
        lastAt: timeOf(sorted[0]),
        medicines,
        flagged: sorted.filter((record) => record.status === 'Flagged').length,
        toReview: sorted.filter((record) => record.status !== 'Reviewed' && record.status !== 'Flagged').length,
        isSample: sorted.every((record) => record.isSample),
      };
    })
    .sort((a, b) => b.lastAt - a.lastAt);
}

/** Safety alerts across a patient's records, one per distinct problem. */
export function patientAlerts(patient, allergies = []) {
  const seen = new Set();
  const alerts = [];
  for (const record of patient.records) {
    const { results } = runSafetyChecks({
      fields: record.extracted || { drugName: { value: valueOf(record, 'drugName') } },
      patientRecords: patient.records,
      allergies,
      currentId: record.id,
      now: timeOf(record) || Date.now(),
    });
    for (const result of results) {
      if (result.level === 'info') continue;
      // An interaction shows up from both sides; keep one.
      const ownId = findDrug(valueOf(record, 'drugName'))?.id || '';
      const pair = [ownId, result.id.replace('interaction-', '')].sort().join('|');
      const id = result.id.startsWith('interaction') ? `interaction:${pair}` : `${result.id}:${record.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      alerts.push({ ...result, key: id, recordId: record.id, drugName: valueOf(record, 'drugName') });
    }
  }
  return alerts;
}

const SEARCH_FIELDS = ['patientName', 'drugName', 'strength', 'dosageForm', 'frequency', 'quantity', 'prescriber', 'date'];

/** Everything a pharmacist might type to find a record, lower-cased. */
export function searchText(record) {
  const parts = SEARCH_FIELDS.map((key) => recordField(record, key));
  parts.push(record?.status, record?.confirmedBy, record?.fileName);
  const time = timeOf(record);
  if (time) {
    const date = new Date(time);
    parts.push(
      date.toISOString().slice(0, 10),
      date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
      date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
    );
  }
  return parts.filter(Boolean).join(' \u2022 ').toLowerCase();
}

/** True when every word of the query appears somewhere in the record. */
export function matchesSearch(record, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchText(record);
  return words.every((word) => text.includes(word));
}
