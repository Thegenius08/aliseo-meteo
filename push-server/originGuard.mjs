// Guardie di sicurezza del push-server locale.
//
// Il push-server ascolta su 127.0.0.1 (o sulla LAN se HOST=0.0.0.0) e serve
// endpoint sensibili: iscrizione push, API Jev (a pagamento) e Developer Mode
// (chiusa fail-closed senza DEVELOPER_PASSWORD_HASH). Con CORS '*'
// qualsiasi sito pubblico aperto nel browser poteva chiamarlo e leggere le
// risposte. Qui l'accesso cross-origin è consentito solo a origini locali o
// di rete privata: l'app servita da Launcher/Vite/Capacitor o dal telefono in
// LAN continua a funzionare, i siti pubblici no.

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
 * Endpoint Web Push valido: deve essere un URL https pubblico
 * (FCM/APNs/Mozilla). Blocca host locali/privati: senza questo controllo
 * un'iscrizione malevola farebbe inviare richieste POST dal push-server
 * verso servizi interni della rete (SSRF).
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
  if (isLocalHostname(url.hostname)) return false;
  return true;
}
