export function getScrollProgress(element) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  const total = element.offsetHeight - window.innerHeight;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, -rect.top / total));
}
