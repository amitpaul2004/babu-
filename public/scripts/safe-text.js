export function setTextContent(element, value) {
  if (!element) return false;
  element.textContent = value == null ? '' : String(value);
  return true;
}
