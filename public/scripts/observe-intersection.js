export function observeIntersection(element, callback, options = {}) {
  if (!element || !('IntersectionObserver' in window)) return () => {};
  const observer = new IntersectionObserver(callback, options);
  observer.observe(element);
  return () => observer.disconnect();
}
