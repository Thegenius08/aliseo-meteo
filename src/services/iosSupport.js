// Supporto iOS — requisiti e limiti reali della piattaforma Apple:
// - Geolocalizzazione: solo su HTTPS (mai su http://<ip-locale>), con
//   "Localizzazione" attiva nelle impostazioni e permesso a Safari.
// - Notifiche web: SOLO da iOS 16.4+ e SOLO se l'app è installata da
//   "Aggiungi alla schermata Home". Su iOS 15 sono impossibili per tutti.

export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // iPadOS 13+ si finge Mac: ha touch points multipli
  return /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Versione major di iOS (es. 17) oppure null se non iOS / non rilevabile. */
export function getIOSVersion() {
  if (!isIOS() || typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  const m = ua.match(/OS (\d+)_/) || ua.match(/Version\/(\d+)/);
  return m ? Number(m[1]) : null;
}

/** Minor di iOS se leggibile (es. 4 per la 16.4), altrimenti null. */
function getIOSMinor() {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  const m = ua.match(/OS \d+_(\d+)/) || ua.match(/Version\/\d+\.(\d+)/);
  return m ? Number(m[1]) : null;
}

/** true se la versione è precedente a iOS 16.4 (niente notifiche web). */
function isIOSBefore164() {
  const major = getIOSVersion();
  if (major === null) return false;
  if (major < 16) return true;
  if (major > 16) return false;
  const minor = getIOSMinor();
  return minor !== null && minor < 4;
}

/** true se gira come web app installata (standalone), non nel browser. */
export function isInstalledPWA() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch {
    // ignora
  }
  // Safari iOS legacy
  return window.navigator?.standalone === true;
}

export function isSecureContextOk() {
  if (typeof window === 'undefined') return false;
  try {
    return window.isSecureContext === true;
  } catch {
    return false;
  }
}

/**
 * Cosa può fare l'app con le notifiche su questo dispositivo:
 * - 'full': notifiche di sistema + banner
 * - 'banner-only': solo banner in-app (iOS 15, o iOS non installata)
 */
export function notificationCapability() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { level: 'banner-only', reason: 'unsupported' };
  }
  if (isIOS()) {
    // iOS 15 e precedenti (o 16.0-16.3): niente notifiche web per nessuno
    if (isIOSBefore164()) {
      return { level: 'banner-only', reason: 'ios-too-old' };
    }
    // iOS 16.4+: le notifiche esistono solo nell'app installata da Home.
    // Senza installazione Safari nega: meglio guidare che illudere.
    if (!isInstalledPWA()) {
      return { level: 'banner-only', reason: 'ios-needs-install' };
    }
  }
  return { level: 'full', reason: 'ok' };
}

/** Messaggio d'errore GPS tradotto in azione concreta per l'utente. */
export function gpsErrorGuidance(err) {
  if (!isSecureContextOk()) {
    return 'Apri l\u2019app su HTTPS (non su indirizzo http): iPhone blocca il GPS sui siti non sicuri.';
  }
  const code = err?.code;
  if (code === 1) {
    return isIOS()
      ? 'Permesso negato: Impostazioni → Privacy e sicurezza → Localizzazione (attiva) → Safari → consenti, poi riprova.'
      : 'Permesso negato: consenti la posizione nelle impostazioni del browser e riprova.';
  }
  if (code === 2) {
    return 'Posizione non disponibile: attiva la localizzazione del telefono e riprova all\u2019aperto.';
  }
  if (code === 3) {
    return 'Fix GPS troppo lento: riprova tra poco, meglio all\u2019aperto con rete attiva.';
  }
  return 'Impossibile leggere la posizione: controlla localizzazione e permessi, poi riprova.';
}
