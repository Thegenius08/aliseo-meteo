// Registrazione Service Worker PWA (scope relativo: ok su root e
// sottocartelle, solo HTTPS/localhost). File esterno, niente script inline:
// la CSP di produzione puo' cosi' vietare 'unsafe-inline' in script-src.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => console.log('PWA Service Worker registrato con successo:', reg.scope))
      .catch((err) => console.log('Errore registrazione Service Worker:', err));
  });
}
