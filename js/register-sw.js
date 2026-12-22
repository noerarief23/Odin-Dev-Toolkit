// Kept out of index.html so the CSP can forbid inline scripts
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(reg => console.log('⚡ Odin SW registered:', reg.scope))
      .catch(err => console.warn('SW registration failed:', err));
  });
}
