// Escape HTML per valori interpolati in innerHTML/setHTML (marker mappa):
// il nome localita' arriva da geocoding/ricerca e non deve poter iniettare markup.
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
