export function isValidContact(value) {
  return typeof value === 'string' && value.trim().length >= 3;
}
