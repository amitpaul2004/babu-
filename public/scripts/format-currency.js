export function formatCurrency(amount, locale = 'en-IN', currency = 'INR') {
  if (!Number.isFinite(amount)) return '';
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
