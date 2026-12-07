import { storageService } from './storageService';
import { shortName } from '../utils/privacyUtils';
import { isPending } from '../utils/statusUtils';

export const NOTIFICATION_TYPES = Object.freeze({
  AWAITING_REVIEW: 'awaiting-review',
  REVIEWED: 'reviewed',
  LOW_CONFIDENCE: 'low-confidence',
  FLAGGED: 'flagged',
  EXPORT: 'export',
});

const listeners = new Set();
let derived = [];
let explicit = new Map();
let readIds = new Set();
let loading = false;
let error = false;

function emit() {
  listeners.forEach((listener) => listener());
}

function timeLabel(value) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return '';
  const elapsed = Date.now() - timestamp;
  if (elapsed < 60000) return 'Just now';
  if (elapsed < 3600000) return `${Math.floor(elapsed / 60000)}m ago`;
  if (elapsed < 86400000) return `${Math.floor(elapsed / 3600000)}h ago`;
  if (elapsed < 604800000) return `${Math.floor(elapsed / 86400000)}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function decorate(item) {
  return { ...item, time: timeLabel(item.createdAt), read: readIds.has(item.id) };
}

function eventsFromScan(item) {
  const createdAt = item.date || item.createdAt || new Date().toISOString();
  const id = item.id || `${createdAt}:${item.drugName || ''}`;
  const name = shortName(item.patientName);
  const confidence = Number(item.confidence ?? item.overallConfidence ?? 100);
  const events = [];

  if (item.status === 'Reviewed') {
    events.push({
      id: `reviewed:${id}`,
      type: NOTIFICATION_TYPES.REVIEWED,
      title: 'Scan reviewed',
      message: `${name} · review complete`,
      createdAt,
      icon: 'check',
    });
  } else if (item.status === 'Flagged') {
    events.push({
      id: `flagged:${id}`,
      type: NOTIFICATION_TYPES.FLAGGED,
      title: 'Flagged for follow-up',
      message: `${name} · needs attention`,
      createdAt,
      icon: 'file',
    });
  } else {
    if (isPending(item)) {
      events.push({
        id: `awaiting:${id}`,
        type: NOTIFICATION_TYPES.AWAITING_REVIEW,
        title: 'Scan awaiting review',
        message: `${name} · prescription captured`,
        createdAt,
        icon: 'file',
      });
    }
    if (Number.isFinite(confidence) && confidence < 90) {
      events.push({
        id: `low:${id}`,
        type: NOTIFICATION_TYPES.LOW_CONFIDENCE,
        title: 'Low confidence',
        message: `${name} · ${Math.round(confidence)}% confidence`,
        createdAt,
        icon: 'warning',
      });
    }
  }

  return events;
}

function recordEvent(type, payload = {}) {
  const at = payload.at || new Date().toISOString();
  let event;

  if (type === NOTIFICATION_TYPES.EXPORT) {
    const count = Number(payload.count) || 0;
    event = {
      id: `export:${at}`,
      type,
      title: 'Export completed',
      message: `${count} ${count === 1 ? 'result' : 'results'} exported`,
      createdAt: at,
      icon: 'file',
    };
  } else if (type === NOTIFICATION_TYPES.AWAITING_REVIEW && payload.id) {
    event = {
      id: `awaiting:${payload.id}`,
      type,
      title: 'Scan awaiting review',
      message: `${shortName(payload.patientName)} · prescription captured`,
      createdAt: at,
      icon: 'file',
    };
  } else if (type === NOTIFICATION_TYPES.REVIEWED && payload.id) {
    event = {
      id: `reviewed:${payload.id}`,
      type,
      title: 'Scan reviewed',
      message: `${shortName(payload.patientName)} · review complete`,
      createdAt: at,
      icon: 'check',
    };
  } else if (type === NOTIFICATION_TYPES.LOW_CONFIDENCE && payload.id) {
    event = {
      id: `low:${payload.id}`,
      type,
      title: 'Low confidence',
      message: `${shortName(payload.patientName)} · ${Math.round(Number(payload.confidence) || 0)}% confidence`,
      createdAt: at,
      icon: 'warning',
    };
  }

  if (!event) return;
  explicit.set(event.id, event);
  emit();
}

async function refresh() {
  loading = true;
  error = false;
  emit();
  try {
    const history = await storageService.getHistory();
    derived = history.flatMap(eventsFromScan);
  } catch {
    derived = [];
    error = true;
  } finally {
    loading = false;
    emit();
  }
  return notificationService.getNotifications();
}

function getNotifications() {
  const byId = new Map();
  derived.forEach((item) => byId.set(item.id, item));
  explicit.forEach((item, id) => byId.set(id, item));
  return Array.from(byId.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(decorate);
}

function markAllRead() {
  getNotifications().forEach((item) => readIds.add(item.id));
  emit();
}

function markRead(id) {
  readIds.add(id);
  emit();
}

function clearScanNotifications() {
  const scanTypes = new Set([
    NOTIFICATION_TYPES.AWAITING_REVIEW,
    NOTIFICATION_TYPES.REVIEWED,
    NOTIFICATION_TYPES.LOW_CONFIDENCE,
    NOTIFICATION_TYPES.FLAGGED,
  ]);
  const scanPrefixes = ['awaiting:', 'reviewed:', 'low:', 'flagged:'];

  derived = [];
  for (const [id, item] of explicit) {
    if (scanTypes.has(item.type)) {
      explicit.delete(id);
      readIds.delete(id);
    }
  }
  for (const id of readIds) {
    if (scanPrefixes.some((prefix) => id.startsWith(prefix))) readIds.delete(id);
  }
  emit();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const notificationService = {
  refresh,
  getNotifications,
  getUnreadCount: () => getNotifications().filter((item) => !item.read).length,
  isLoading: () => loading,
  getError: () => error,
  recordEvent,
  recordExport: (count) => recordEvent(NOTIFICATION_TYPES.EXPORT, { count }),
  clearScanNotifications,
  markAllRead,
  markRead,
  subscribe,
};

export default notificationService;
