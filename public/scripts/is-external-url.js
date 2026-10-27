export function isExternalUrl(value) {
  try {
    const url = new URL(value, window.location.href);
    return url.origin !== window.location.origin;
  } catch {
    return false;
  }
}
