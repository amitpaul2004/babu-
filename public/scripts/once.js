export function once(callback) {
  let called = false;
  return (...args) => {
    if (called) return;
    called = true;
    return callback(...args);
  };
}
