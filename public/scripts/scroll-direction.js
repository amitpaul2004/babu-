export function createScrollDirectionTracker(callback) {
  let previousY = window.scrollY;
  const handler = () => {
    const currentY = window.scrollY;
    if (currentY !== previousY) callback(currentY > previousY ? 'down' : 'up');
    previousY = currentY;
  };
  window.addEventListener('scroll', handler, { passive: true });
  return () => window.removeEventListener('scroll', handler);
}
