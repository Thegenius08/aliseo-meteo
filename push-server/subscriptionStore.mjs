// Store iscrizioni push: scritture serializzate + delta del poll.
//
// Il bug che questo modulo elimina: pollOnce leggeva lo store, faceva rete
// per minuti (Open-Meteo + invii) e alla fine riscriveva l'INTERO store
// letto all'inizio. Un subscribe/unsubscribe arrivato durante il poll veniva
// perso (o un disiscritto resuscitava), e lastAlertIds veniva aggiornato
// anche per allerte mai consegnate (invio fallito = allerta persa per sempre).
//
// Ora:
// - ogni mutazione passa da mutate(): coda serializzata, rilettura fresca,
//   modifica, salvataggio atomico (load/save iniettati da server.mjs);
// - il poll lavora su uno snapshot e alla fine applica solo un DELTA per
//   endpoint (applyPollResults) allo store fresco: iscrizioni nuove intatte,
//   disiscritti non resuscitati, posizione aggiornata nel frattempo intatta;
// - un alert ID entra in lastAlertIds solo se era già noto o l'invio è
//   riuscito: se l'invio fallisce, al prossimo poll si riprova.

export const DEFAULT_MAX_SUBSCRIPTIONS = 1000;
// Iscrizioni non più aggiornate da così tanto: il client ri-registra a ogni
// apertura/zona, quindi 180 giorni di silenzio = dispositivo sparito.
export const DEFAULT_SUBSCRIPTION_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
// Fallimenti di invio consecutivi (esclusi 404/410, che potano subito)
// prima di considerare morta un'iscrizione.
export const DEFAULT_MAX_SEND_FAILURES = 10;

function entryTimeMs(entry) {
  const raw = entry?.updatedAt || entry?.createdAt;
  const t = typeof raw === 'string' ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : null;
}

/**
 * Potatura in-place: età (updatedAt più vecchio di maxAgeMs) e fallimenti
 * consecutivi. Senza data valida non si pota per età (entry legacy: la
 * potano 404/410 o i fallimenti). maxAgeMs/maxFailures <= 0 = disattivati.
 * Ritorna quante iscrizioni sono state rimosse.
 */
export function pruneSubscriptions(store, {
  now = Date.now(),
  maxAgeMs = DEFAULT_SUBSCRIPTION_MAX_AGE_MS,
  maxFailures = DEFAULT_MAX_SEND_FAILURES,
} = {}) {
  if (!store || !Array.isArray(store.subs)) return 0;
  const before = store.subs.length;
  store.subs = store.subs.filter((sub) => {
    if (maxFailures > 0 && Number(sub?.failureCount || 0) >= maxFailures) return false;
    if (maxAgeMs > 0) {
      const t = entryTimeMs(sub);
      if (t !== null && now - t > maxAgeMs) return false;
    }
    return true;
  });
  return before - store.subs.length;
}

/**
 * Applica allo store FRESCO gli esiti di un poll fatto su uno snapshot.
 * results: [{ endpoint, activeAlertIds, sentAlertIds, dead, failed }]
 * - dead (404/410 dal push service): iscrizione rimossa;
 * - lastAlertIds = allerte attive già note prima del poll OPPURE inviate
 *   con successo ora (le fallite restano fuori: si riprova al prossimo poll;
 *   le non più attive escono, così se tornano vengono rinotificate);
 * - failureCount: +1 se qualche invio è fallito, azzerato se tutto ok;
 * - endpoint assenti dallo store fresco (disiscritti durante il poll) NON
 *   vengono ricreati; iscrizioni nuove non vengono toccate.
 * Infine potatura età/fallimenti. Ritorna { removed, pruned }.
 */
export function applyPollResults(store, results, options = {}) {
  const now = options.now ?? Date.now();
  const byEndpoint = new Map();
  for (const result of results || []) {
    if (result?.endpoint) byEndpoint.set(result.endpoint, result);
  }
  let removed = 0;
  store.subs = (store.subs || []).filter((sub) => {
    const result = byEndpoint.get(sub.endpoint);
    if (!result) return true; // nuova o non controllata: intatta
    if (result.dead) {
      removed += 1;
      return false;
    }
    const knownBefore = new Set(sub.lastAlertIds || []);
    const sent = new Set(result.sentAlertIds || []);
    sub.lastAlertIds = (result.activeAlertIds || []).filter(
      (id) => knownBefore.has(id) || sent.has(id),
    );
    if (result.failed) {
      sub.failureCount = Number(sub.failureCount || 0) + 1;
      sub.lastFailureAt = new Date(now).toISOString();
    } else if (sent.size > 0) {
      sub.failureCount = 0;
      delete sub.lastFailureAt;
    }
    return true;
  });
  const pruned = pruneSubscriptions(store, { ...options, now });
  return { removed, pruned };
}

/**
 * Inserisce/aggiorna un'iscrizione nello store fresco (dentro mutate()).
 * Prima pota le vecchie/fallite, così non occupano il tetto. L'aggiornamento
 * di un endpoint noto preserva lastAlertIds e azzera i fallimenti (il client
 * è vivo e si è ri-registrato). Ritorna { ok, created } o { ok:false, reason }.
 */
export function upsertSubscription(store, entry, {
  maxSubscriptions = DEFAULT_MAX_SUBSCRIPTIONS,
  ...pruneOptions
} = {}) {
  pruneSubscriptions(store, pruneOptions);
  const existing = store.subs.find((s) => s.endpoint === entry.endpoint);
  if (existing) {
    Object.assign(existing, entry, {
      lastAlertIds: existing.lastAlertIds || [],
      failureCount: 0,
    });
    delete existing.lastFailureAt;
    return { ok: true, created: false };
  }
  if (store.subs.length >= maxSubscriptions) return { ok: false, reason: 'full' };
  store.subs.push({ ...entry, lastAlertIds: entry.lastAlertIds || [], failureCount: 0 });
  return { ok: true, created: true };
}

export function removeSubscription(store, endpoint) {
  const before = (store.subs || []).length;
  store.subs = (store.subs || []).filter((s) => s.endpoint !== endpoint);
  return before - store.subs.length;
}

/**
 * Coda di scrittura serializzata sullo store su disco.
 * load()/save(store) sono iniettati (server.mjs: JSON + rename atomico).
 * mutate(fn): aspetta le mutazioni precedenti, rilegge fresco, applica fn
 * (sincrona), salva e ritorna il valore di fn. Se fn lancia, niente
 * salvataggio e la coda prosegue con la mutazione successiva.
 */
export function createSubscriptionStore({ load, save }) {
  let queue = Promise.resolve();
  return {
    loadSnapshot() {
      const store = load();
      if (!store || !Array.isArray(store.subs)) return { subs: [] };
      return store;
    },
    mutate(fn) {
      const run = queue.then(() => {
        const store = load();
        const fresh = store && Array.isArray(store.subs) ? store : { subs: [] };
        const result = fn(fresh);
        save(fresh);
        return result;
      });
      // La coda non deve restare avvelenata da un errore singolo.
      queue = run.catch(() => {});
      return run;
    },
  };
}
