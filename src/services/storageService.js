import AsyncStorage from '@react-native-async-storage/async-storage';
import { sessionService } from './sessionService';
import { readJson, writeJson } from './secureStorage';
import { patientKey } from '../utils/safetyChecks';
import { buildMockRecords, isMockRecord } from '../data/mockRecords';
import { deleteAllPhotos, deletePhotos, photoFromDataUri, photoToDataUri } from './photoStore';

const recordPhotos = (item) => [...new Set([...(item?.pages || []), item?.imageUri].filter(Boolean))];

const USER_KEY = '@prescription_reader:user';
const HISTORY_KEY = '@prescription_reader:history';
const PATIENTS_KEY = '@prescription_reader:patients';
const BACKUP_FORMAT = 'prescription-reader-backup';

function buildSampleScans() {
  const now = Date.now();
  const iso = (minutesAgo) => new Date(now - minutesAgo * 60 * 1000).toISOString();

  return [
    {
      id: `rx_sample_1_${now}`,
      isSample: true,
      patientName: 'Sample Patient 1',
      drugName: 'Amoxicillin',
      strength: '500 mg',
      status: 'Needs Review',
      confidence: 89,
      date: iso(18),
      createdAt: iso(18),
      extracted: {
        patientName: { value: 'Sample Patient 1', confidence: 98, edited: false },
        drugName: { value: 'Amoxicillin', confidence: 93, edited: false },
        strength: { value: '500 mg', confidence: 95, edited: false },
        dosageForm: { value: 'Capsule', confidence: 89, edited: false },
        frequency: { value: '3 times daily', confidence: 84, edited: false },
        quantity: { value: '21', confidence: 76, edited: false },
        prescriber: { value: 'Dr. A. Reyes', confidence: 92, edited: false },
        date: { value: iso(18).slice(0, 10), confidence: 96, edited: false },
      },
    },
    {
      id: `rx_sample_2_${now}`,
      isSample: true,
      patientName: 'Sample Patient 2',
      drugName: 'Ibuprofen',
      strength: '400 mg',
      status: 'Flagged',
      confidence: 83,
      date: iso(74),
      createdAt: iso(74),
      verified: true,
      confirmedBy: 'Dr. Reyes',
      confirmedAt: iso(62),
      extracted: {
        patientName: { value: 'Sample Patient 2', confidence: 95, edited: false },
        drugName: { value: 'Ibuprofen', confidence: 90, edited: false },
        strength: { value: '400 mg', confidence: 94, edited: false },
        dosageForm: { value: 'Tablet', confidence: 91, edited: false },
        frequency: { value: 'Every 8 hours with food', confidence: 79, edited: false },
        quantity: { value: '15', confidence: 74, edited: false },
        prescriber: { value: 'Dr. L. Villanueva', confidence: 88, edited: false },
        date: { value: iso(74).slice(0, 10), confidence: 94, edited: false },
      },
    },
    {
      id: `rx_sample_3_${now}`,
      isSample: true,
      patientName: 'Sample Patient 3',
      drugName: 'Metformin',
      strength: '500 mg',
      status: 'Reviewed',
      confidence: 94,
      date: iso(145),
      createdAt: iso(145),
      verified: true,
      confirmedBy: 'Dr. Reyes',
      confirmedAt: iso(130),
      extracted: {
        patientName: { value: 'Sample Patient 3', confidence: 97, edited: false },
        drugName: { value: 'Metformin', confidence: 95, edited: false },
        strength: { value: '500 mg', confidence: 96, edited: false },
        dosageForm: { value: 'Tablet', confidence: 94, edited: false },
        frequency: { value: 'Twice daily with meals', confidence: 91, edited: false },
        quantity: { value: '60', confidence: 90, edited: false },
        prescriber: { value: 'Dr. R. Bautista', confidence: 93, edited: false },
        date: { value: iso(145).slice(0, 10), confidence: 97, edited: false },
      },
    },
    {
      id: `rx_sample_4_${now}`,
      isSample: true,
      patientName: 'Sample Patient 4',
      drugName: 'Cetirizine',
      strength: '10 mg',
      status: 'Reviewed',
      confidence: 96,
      date: iso(290),
      createdAt: iso(290),
      verified: true,
      confirmedBy: 'Dr. Reyes',
      confirmedAt: iso(275),
      extracted: {
        patientName: { value: 'Sample Patient 4', confidence: 98, edited: false },
        drugName: { value: 'Cetirizine', confidence: 96, edited: false },
        strength: { value: '10 mg', confidence: 97, edited: false },
        dosageForm: { value: 'Tablet', confidence: 95, edited: false },
        frequency: { value: 'Once daily at bedtime', confidence: 94, edited: false },
        quantity: { value: '10', confidence: 95, edited: false },
        prescriber: { value: 'Dr. M. Garcia', confidence: 94, edited: false },
        date: { value: iso(290).slice(0, 10), confidence: 98, edited: false },
      },
    },
  ];
}

export const storageService = {
  async getHistory() {
    const parsed = await readJson(HISTORY_KEY);
    if (!parsed) return [];
    if (!Array.isArray(parsed)) {
      throw new TypeError('Stored prescription history must be an array.');
    }
    const history = parsed.filter(
      (item) => !item?.isSample && !String(item?.id || '').startsWith('rx_sample_')
    );
    if (history.length !== parsed.length) {
      await writeJson(HISTORY_KEY, history);
    }
    return history;
  },

  async saveHistory(history) {
    await writeJson(HISTORY_KEY, history);
  },

  async getSampleScans() {
    return buildSampleScans();
  },

  /** Adds the mock records (replacing any already added). Returns how many were added. */
  async addMockRecords() {
    const history = (await this.getHistory()).filter((item) => !isMockRecord(item));
    const mock = buildMockRecords(Date.now(), sessionService.getUser()?.name || 'Pharmacist');
    const merged = [...mock, ...history].sort(
      (a, b) => Date.parse(b.createdAt || b.date || 0) - Date.parse(a.createdAt || a.date || 0)
    );
    await this.saveHistory(merged);
    return mock.length;
  },

  /** Removes only the mock records; real scans stay. Returns how many were removed. */
  async removeMockRecords() {
    const history = await this.getHistory();
    const kept = history.filter((item) => !isMockRecord(item));
    await this.saveHistory(kept);
    return history.length - kept.length;
  },

  async addPrescription(prescription) {
    const history = await this.getHistory();
    const updated = [prescription, ...history];
    await this.saveHistory(updated);
    return updated;
  },

  async updatePrescription(id, patch) {
    if (!sessionService.can('confirm')) return this.getHistory();
    const history = await this.getHistory();
    const updated = history.map((item) => (item.id === id ? { ...item, ...patch } : item));
    await this.saveHistory(updated);
    return updated;
  },

  async deletePrescription(id) {
    if (!sessionService.can('delete')) return this.getHistory();
    const history = await this.getHistory();
    const removed = history.find((item) => item.id === id);
    const updated = history.filter((item) => item.id !== id);
    await this.saveHistory(updated);
    if (removed) await deletePhotos(recordPhotos(removed));
    return updated;
  },

  async clearHistory() {
    if (!sessionService.can('delete')) {
      throw new Error('Your role cannot delete prescription records.');
    }
    await AsyncStorage.removeItem(HISTORY_KEY);
    await AsyncStorage.removeItem(PATIENTS_KEY);
    await deleteAllPhotos();
  },

  /** Adds one entry to a saved record's audit trail. */
  async appendAudit(id, entry) {
    const history = await this.getHistory();
    let found = false;
    const updated = history.map((item) => {
      if (item.id !== id) return item;
      found = true;
      return { ...item, audit: [...(item.audit || []), entry] };
    });
    if (found) await this.saveHistory(updated);
    return updated;
  },

  // ----- Patients -----------------------------------------------------------

  /** Patient details the pharmacist adds (allergies, notes), keyed by patientKey(name). */
  async getPatientProfiles() {
    const stored = await readJson(PATIENTS_KEY);
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  },

  async savePatientProfile(name, patch) {
    const key = patientKey(name);
    if (!key) return null;
    const profiles = await this.getPatientProfiles();
    profiles[key] = { ...(profiles[key] || {}), ...patch, updatedAt: new Date().toISOString() };
    await writeJson(PATIENTS_KEY, profiles);
    return profiles[key];
  },

  // ----- Backup and restore -------------------------------------------------

  async buildBackup({ includePhotos = true } = {}) {
    // Mock records are for previews only; keep them out of backups.
    const records = (await this.getHistory()).filter((item) => !isMockRecord(item));
    const photos = {};
    if (includePhotos) {
      for (const uri of records.flatMap(recordPhotos)) {
        if (photos[uri]) continue;
        const data = await photoToDataUri(uri);
        if (data) photos[uri] = data;
      }
    }
    return {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      exportedBy: sessionService.getUser().name,
      records,
      patients: await this.getPatientProfiles(),
      photos,
    };
  },

  /**
   * Merges a backup into this device. Records already here (same id) are kept
   * as they are; nothing is deleted. Returns counts for the confirmation.
   */
  async restoreBackup(backup) {
    if (!sessionService.can('confirm')) {
      throw new Error('Your role cannot restore records.');
    }
    if (!backup || backup.format !== BACKUP_FORMAT || backup.version !== 1 || !Array.isArray(backup.records)) {
      throw new Error('This file is not a Prescription Reader backup.');
    }
    const valid = backup.records.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        item.id.length < 120 &&
        !item.isSample
    );
    const history = await this.getHistory();
    const existing = new Set(history.map((item) => item.id));
    const added = valid.filter((item) => !existing.has(item.id));
    const now = new Date().toISOString();
    const photos = backup.photos && typeof backup.photos === 'object' ? backup.photos : {};
    const restoredPhotos = {};
    let photoIndex = 0;
    for (const uri of added.flatMap(recordPhotos)) {
      if (restoredPhotos[uri] || !photos[uri]) continue;
      try {
        photoIndex += 1;
        restoredPhotos[uri] = await photoFromDataUri(photos[uri], `restored-${Date.now().toString(36)}-${photoIndex}`);
      } catch {
        // Keep the record without this photo.
      }
    }
    const remap = (uri) => restoredPhotos[uri] || uri;
    const restored = added.map((item) => ({
      ...item,
      imageUri: item.imageUri ? remap(item.imageUri) : item.imageUri,
      pages: Array.isArray(item.pages) ? item.pages.map(remap) : item.pages,
      audit: [
        ...(Array.isArray(item.audit) ? item.audit : []),
        { at: now, by: sessionService.getUser().name, action: 'restored', detail: 'Restored from a backup file' },
      ],
    }));
    const merged = [...restored, ...history].sort(
      (a, b) => Date.parse(b.createdAt || b.date || 0) - Date.parse(a.createdAt || a.date || 0)
    );
    await this.saveHistory(merged);

    let patientsAdded = 0;
    if (backup.patients && typeof backup.patients === 'object' && !Array.isArray(backup.patients)) {
      const profiles = await this.getPatientProfiles();
      for (const [key, value] of Object.entries(backup.patients)) {
        if (!profiles[key] && value && typeof value === 'object') {
          profiles[key] = value;
          patientsAdded += 1;
        }
      }
      await writeJson(PATIENTS_KEY, profiles);
    }
    return {
      added: added.length,
      skipped: valid.length - added.length,
      invalid: backup.records.length - valid.length,
      patientsAdded,
      photosRestored: Object.values(restoredPhotos).filter(Boolean).length,
    };
  },

  async clearSession() {
    try {
      await AsyncStorage.removeItem(USER_KEY);
    } catch {
      // Nothing to clear when storage is unavailable.
    }
  },
};

export default storageService;
