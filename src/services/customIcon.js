// Icona personalizzata da cartella — basta appoggiare PNG in public/app-icon/
// e l'app li adotta da sola: barra in alto subito, e apple-touch-icon live
// (quello che iPhone fotografa con "Aggiungi alla schermata Home").
// Ha priorità sui preset del selettore interno. Mai bloccante: se manca tutto,
// torna null e l'app usa i preset come prima.

const FILES = {
  nav: './app-icon/icon-nav.png',
  icon180: './app-icon/icon-180.png',
  icon192: './app-icon/icon-192.png',
  icon512: './app-icon/icon-512.png',
};

async function urlExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (res.ok) return true;
  } catch {
    // fetch/HEAD non disponibile (es. file://): provo come immagine
  }
  try {
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => reject(new Error('missing'));
      img.src = `${url}?probe=${Date.now()}`;
    });
    return true;
  } catch {
    return false;
  }
}

/** Cerca i PNG in app-icon/. Ritorna {nav?, icon180?, icon192?, icon512?} o null. */
export async function detectCustomIcon() {
  if (typeof window === 'undefined') return null;
  const found = {};
  for (const [key, url] of Object.entries(FILES)) {
    try {
      if (await urlExists(url)) found[key] = url;
    } catch {
      // ignora e continua con gli altri
    }
  }
  return Object.keys(found).length ? found : null;
}

/** Applica i file al documento: Home iPhone + favicon del browser. */
export function applyCustomIconToDocument(found) {
  if (typeof document === 'undefined' || !found) return;
  const homeUrl = found.icon180 || found.icon192 || found.icon512;
  const favUrl = found.icon192 || found.icon180 || found.icon512;
  try {
    document
      .querySelectorAll("link[rel='apple-touch-icon']")
      .forEach((l) => l.setAttribute('href', homeUrl));
  } catch {
    // DOM non pronto: riproverà al prossimo avvio
  }
  try {
    let icon = document.querySelector("link[rel='icon']");
    if (!icon) {
      icon = document.createElement('link');
      icon.setAttribute('rel', 'icon');
      document.head.appendChild(icon);
    }
    icon.setAttribute('type', 'image/png');
    icon.setAttribute('href', favUrl);
  } catch {
    // ignora
  }
}
