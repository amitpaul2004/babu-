export function trimString(value, maxLength = Infinity) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return Number.isFinite(maxLength) ? trimmed.slice(0, Math.max(0, maxLength)) : trimmed;
}
