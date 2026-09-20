// Slot provider SATELLITARE.
//
// Nel progetto NON esiste (e non viene inventato) un feed satellitare numerico
// aperto con copertura globale affidabile. Questo modulo e' quindi un contenitore
// onesto: dichiara "non disponibile" finche' non viene registrato un provider
// reale tramite registerSatelliteProvider(). Nessun endpoint fittizio.

const providers = [];

/** Registra un provider satellitare reale (es. una fonte con API verificata). */
export function registerSatelliteProvider(provider) {
  if (!provider || typeof provider.id !== 'string' || typeof provider.fetch !== 'function') {
    throw new Error('provider satellitare non valido: richiesti { id, fetch }');
  }
  providers.push({ available: true, ...provider });
  return provider;
}

export function getSatelliteProviders() {
  return providers.slice();
}

export function satelliteAvailable() {
  return providers.some((p) => p.available);
}

/** Stato sintetico e veritiero per la dashboard. */
export function satelliteSummary() {
  return {
    available: satelliteAvailable(),
    providerCount: providers.length,
    reason: providers.length === 0
      ? 'nessun feed satellitare reale integrato (slot pronto per un provider verificato)'
      : null,
  };
}

/** Esegue tutti i provider in parallelo, isolando i fallimenti. */
export async function collectSatelliteSignals(context = {}) {
  if (providers.length === 0) return [];
  const settled = await Promise.allSettled(providers.map((p) => p.fetch(context)));
  return settled
    .map((r, i) => (r.status === 'fulfilled' ? { providerId: providers[i].id, ...r.value } : null))
    .filter(Boolean);
}
