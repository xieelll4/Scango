export const SCAN_FILTERS = ['All', 'Reviewed', 'Pending', 'Flagged'];

export const HISTORY_STATUS_FILTERS = [
  { value: 'All', label: 'All' },
  { value: 'Reviewed', label: 'Reviewed' },
  { value: 'Pending', label: 'Needs review' },
  { value: 'Flagged', label: 'Flagged' },
];

export function isPending(item) {
  return !item.status || item.status === 'Needs Review' || item.status === 'Processing';
}

export function matchesStatus(item, filter) {
  if (!filter || filter === 'All') return true;
  if (filter === 'Pending') return isPending(item);
  return item.status === filter;
}

export function getStatusConfig(status, colors) {
  switch (status) {
    case 'Reviewed':
      return { bg: colors.successBg, text: colors.success, label: 'Reviewed', tone: 'reviewed' };
    case 'Flagged':
      return { bg: colors.errorBg, text: colors.error, label: 'Flagged', tone: 'error' };
    case 'Processing':
      return { bg: colors.infoBg, text: colors.info, label: 'Processing', tone: 'primary' };
    case 'Example':
      return { bg: colors.infoBg, text: colors.info, label: 'Example', tone: 'primary' };
    case 'Needs Review':
    default:
      return { bg: colors.warningBg, text: colors.warning, label: 'Needs review', tone: 'warning' };
  }
}
