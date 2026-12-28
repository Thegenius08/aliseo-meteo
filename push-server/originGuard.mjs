// Guardie di sicurezza del push-server locale.
//
// Il push-server ascolta su 127.0.0.1 (o sulla LAN se HOST=0.0.0.0) e serve
// endpoint sensibili: iscrizione push, API Jev (a pagamento) e Developer Mode
// (chiusa fail-closed senza DEVELOPER_PASSWORD_HASH). Con CORS '*'
// qualsiasi sito pubblico aperto nel browser poteva chiamarlo e leggere le
// risposte. Qui l'accesso cross-origin è consentito solo a origini locali o
// di rete privata: l'app servita da Launcher/Vite/Capacitor o dal telefono in
// LAN continua a funzionare, i siti pubblici no.

import { createHash, timingSafeEqual } from 'node:crypto';

function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return false;
  const [a, b] = parts.map(Number);
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true; // link-local
  return false;
}

export function isLocalHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '::1') return true;
  if (host.endsWith('.local')) return true; // mDNS (es. PC locale.local)
  return isPrivateIpv4(host);
}

/**
 * true se l'header Origin può accedere al push-server.
 * Origin assente = richiesta non-browser o same-origin: consentita
 * (il controllo serve a fermare i siti pubblici, non curl/strumenti locali).
 */
export function isAllowedOrigin(origin) {
  if (!origin) return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  // WebView Capacitor / app native
  if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') return url.hostname === 'localhost';
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return isLocalHostname(url.hostname);
}

export function isValidLatLon(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Host dei servizi Web Push reali dei browser (allowlist, non denylist):
 * - Chrome/Edge/Brave/Opera e altri Chromium: FCM (fcm.googleapis.com);
 * - Safari macOS/iOS: Apple (web.push.apple.com);
 * - Firefox: Mozilla autopush (updates.push.services.mozilla.com);
 * - Edge/Windows WNS legacy: <istanza>.notify.windows.com (sottodominio
 *   obbligatorio, es. db5p.notify.windows.com).
 * Tutto il resto è rifiutato: prima bastava un https pubblico qualsiasi e
 * passavano 0.0.0.0, [::ffff:127.0.0.1], [fd00::1], *.nip.io e host arbitrari
 * (SSRF dal push-server verso servizi interni o terzi). Un nuovo browser con
 * un push service diverso va aggiunto qui esplicitamente.
 */
const PUSH_ENDPOINT_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'web.push.apple.com',
  'updates.push.services.mozilla.com',
]);
const PUSH_ENDPOINT_SUFFIX_HOSTS = [
  '.notify.windows.com', // WNS: richiede almeno un label prima del suffisso
];

export function isAllowedPushHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || host.includes(':')) return false; // niente IP letterali/IPv6
  if (PUSH_ENDPOINT_EXACT_HOSTS.has(host)) return true;
  // Sottodomini WNS a qualsiasi profondita', ma mai il dominio nudo e mai
  // un suffisso-trucco (notify.windows.com.evil.com non finisce col suffisso).
  return PUSH_ENDPOINT_SUFFIX_HOSTS.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length,
  );
}

/**
 * Endpoint Web Push valido: https, host in allowlist push, nessuna
 * credenziale nell'URL e nessuna porta non standard (gli endpoint reali
 * usano la 443 implicita). Blocca SSRF verso rete interna/terzi.
 */
export function isValidPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  return isAllowedPushHost(url.hostname);
}

/**
 * IP del client per rate limit e lockout Developer del push-server.
 * Default: SOLO l'indirizzo del socket. X-Real-IP/X-Forwarded-For sono
 * header che chiunque può falsificare quando il server è raggiunto
 * direttamente: fidarsene permetteva di aggirare limiti per-IP e lockout
 * ruotando un header. Gli header si leggono solo con trustProxy esplicito
 * (TRUST_PROXY=1), cioè dietro un proprio reverse proxy che li sovrascrive.
 * NB: lato Vercel resta apiGuard.clientIpFromRequest, dove gli header sono
 * impostati dalla piattaforma.
 */
export function clientIpFromRequest(req, { trustProxy = false } = {}) {
  if (trustProxy) {
    const realIp = req?.headers?.['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) return realIp.trim().slice(0, 64);
    const forwarded = req?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim().slice(0, 64);
    }
  }
  return String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'unknown').slice(0, 64);
}

/** true solo per valori espliciti: TRUST_PROXY=1 / true (mai "si" impliciti). */
export function parseTrustProxy(value) {
  const v = String(value ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

/**
 * Confronto timing-safe del token di registrazione push opzionale.
 * Senza token configurato (default locale) è sempre ok; con token
 * configurato serve corrispondenza esatta. Si confrontano gli SHA-256 per
 * non far trapelare la lunghezza con timingSafeEqual.
 */
export function isValidRegistrationToken(provided, expected) {
  if (!expected) return true;
  if (typeof provided !== 'string' || provided.length === 0 || provided.length > 512) return false;
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(String(expected), 'utf8').digest();
  return timingSafeEqual(a, b);
}
