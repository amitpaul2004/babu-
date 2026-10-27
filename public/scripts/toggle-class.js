export function toggleClass(element, className, force) {
  if (!element) return false;
  return element.classList.toggle(className, force);
}
