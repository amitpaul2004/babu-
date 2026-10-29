export function scrollToTop(behavior = 'smooth') {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, behavior });
}
