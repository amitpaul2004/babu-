export function hasClass(element, className) {
  return Boolean(element && element.classList && element.classList.contains(className));
}
