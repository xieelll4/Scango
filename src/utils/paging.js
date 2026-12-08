/**
 * Page numbers to show: the first, the last, and the pages next to the
 * current one, with '…' for the gaps. Pages are 0-based; labels are 1-based.
 * @returns {Array<number | 'gap-left' | 'gap-right'>}
 */
export function visiblePages(current, count) {
  if (count <= 5) return Array.from({ length: count }, (_, index) => index);
  const pages = new Set([0, count - 1, current - 1, current, current + 1]);
  if (current <= 1) pages.add(2);
  if (current >= count - 2) pages.add(count - 3);
  const sorted = [...pages].filter((page) => page >= 0 && page < count).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) out.push(index === 1 ? 'gap-left' : 'gap-right');
    out.push(page);
  });
  return out;
}
