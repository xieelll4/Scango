import { Colors } from '../theme/colors';

export const getConfidenceColor = (confidence, colors = Colors) => {
  if (confidence >= 90) return colors.success;
  if (confidence >= 70) return colors.warning;
  return colors.error;
};

export const getConfidenceLabel = (confidence) => {
  if (confidence >= 90) return 'High';
  if (confidence >= 70) return 'Review';
  return 'Low';
};

export const isLowConfidence = (confidence) => typeof confidence === 'number' && confidence < 90;

export const formatDate = (dateString) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const formatTime = (dateString) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatRelativeTime = (dateString) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  const ms = date.getTime();
  if (Number.isNaN(ms)) return '—';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

export const isEdited = (field) => Boolean(field && field.edited);
