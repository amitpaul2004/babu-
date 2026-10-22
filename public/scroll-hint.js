(() => {
  const hint = document.querySelector('[data-scroll-hint]');
  if (!hint) return;
  const update = () => {
    hint.style.opacity = window.scrollY > 24 ? '0' : '1';
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
})();
