import { buildMockRecords, isMockRecord } from '../../src/data/mockRecords';
import { refillsDue } from '../../src/utils/refills';
import { computeInsights } from '../../src/utils/insights';
import { groupPatients, patientAlerts } from '../../src/utils/patients';

describe('mock records', () => {
  const now = Date.parse('2026-12-06T10:00:00Z');
  const records = buildMockRecords(now, 'Test Pharmacist');

  it('are all marked as mock data with unique ids', () => {
    expect(records.every(isMockRecord)).toBe(true);
    expect(new Set(records.map((record) => record.id)).size).toBe(records.length);
  });

  it('fill every kind of card', () => {
    const statuses = records.map((record) => record.status);
    expect(statuses).toContain('Needs Review');
    expect(statuses).toContain('Reviewed');
    expect(statuses).toContain('Flagged');

    const due = refillsDue(records, now);
    expect(due.length).toBeGreaterThanOrEqual(2);

    const insights = computeInsights(records, now);
    expect(insights.total).toBeGreaterThan(10);
    expect(insights.medianReview).not.toBeNull();
    expect(insights.correctionRate).toBeGreaterThan(0);
    expect(insights.topMedicines.length).toBe(5);

    const patients = groupPatients(records);
    const alerts = patients.flatMap((patient) => patientAlerts(patient));
    expect(alerts.length).toBeGreaterThan(0);
  });
});

describe('mock records in storage', () => {
  // Loaded lazily so the AsyncStorage mock from setup.js is in place.
  const { storageService } = require('../../src/services/storageService');

  it('can be added and removed without touching real scans, and stay out of backups', async () => {
    const real = { id: 'rx_real_1', patientName: 'Real Patient', drugName: 'Losartan', status: 'Reviewed', createdAt: new Date().toISOString() };
    await storageService.saveHistory([real]);

    const added = await storageService.addMockRecords();
    expect(added).toBeGreaterThan(10);
    expect((await storageService.getHistory()).length).toBe(added + 1);

    const backup = await storageService.buildBackup({ includePhotos: false });
    expect(backup.records.map((record) => record.id)).toEqual(['rx_real_1']);

    await expect(storageService.removeMockRecords()).resolves.toBe(added);
    expect((await storageService.getHistory()).map((record) => record.id)).toEqual(['rx_real_1']);
  });
});
