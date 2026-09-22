// Storage delle metriche Developer: interfaccia UNICA con due implementazioni.
//
//   devMetrics  ->  metricsStore  ->  [ memory (locale) | Redis REST (Vercel) ]
//
// - Locale (push-server): memoria di processo (nessuna dipendenza esterna).
// - Vercel: Upstash Redis via REST / Vercel KV (env server-side). NIENTE filesystem,
//   NIENTE localStorage, NIENTE memoria globale come persistenza.
// - Le credenziali dello storage restano SOLO lato server (process.env), mai VITE_*.
//
// Ogni metrica e' una chiave separata: gli incrementi usano INCRBY (atomico lato
// Redis), quindi due richieste concorrenti non perdono aggiornamenti.

export const METRICS_PREFIX = 'atmo:dm:';

// Contatori (INCRBY): default 0.
export const COUNTER_FIELDS = [
  'requests', 'success', 'failure', 'fallbacks', 'timeouts',
  'cacheHits', 'cacheMisses', 'latencySumMs', 'latencyCount',
  'calibrationRequests', 'calibrationSuccess', 'calibrationFailure', 'calibrationTimeout',
  'inputTokensTotal', 'outputTokensTotal',
  'testJevRuns', 'testFallbackRuns', 'loginSuccess', 'loginFailure',
  'consecutiveErrors',
];

// Valori (SET): default null.
export const VALUE_FIELDS = [
  'lastLatencyMs', 'lastSuccessAt', 'lastFailureAt', 'lastFailureReason', 'lastSource',
  'calibrationLatencyLast', 'lastCalibrationAt', 'usageSeen',
];

export const ALL_FIELDS = [...COUNTER_FIELDS, ...VALUE_FIELDS];

/** Chiave isolata per il test interno dell'adapter (mai la telemetria reale). */
export const TEST_METRICS_PREFIX = 'atmo:developer:metrics:test:';

function cleanEnvValue(v) {
  // I valori incollati nella dashboard Vercel possono avere spazi/newline:
  // una stringa di soli spazi non e' una configurazione valida.
  if (typeof v !== 'string') return v ?? '';
  const t = v.trim();
  return t;
}

/**
 * Diagnostica sicura della configurazione (punto 1): restituisce SOLO
 * booleani/enum, mai URL completi ne' token.
 * @returns {{configured:boolean, provider:'kv'|'upstash'|'memory'}}
 */
export function describeMetricsStoreEnv(env = (typeof process !== 'undefined' ? process.env : {})) {
  const kvUrl = cleanEnvValue(env.KV_REST_API_URL);
  const kvToken = cleanEnvValue(env.KV_REST_API_TOKEN);
  const upUrl = cleanEnvValue(env.UPSTASH_REDIS_REST_URL);
  const upToken = cleanEnvValue(env.UPSTASH_REDIS_REST_TOKEN);
  if (kvUrl && kvToken) return { configured: true, provider: 'kv' };
  if (upUrl && upToken) return { configured: true, provider: 'upstash' };
  return { configured: false, provider: 'memory' };
}

/** Store in-memory per l'ambiente locale (push-server). */
export function createMemoryMetricsStore() {
  const map = new Map();
  return {
    kind: 'memory',
    configured: false,
    async increment(fields) {
      for (const [k, v] of Object.entries(fields)) {
        map.set(k, (Number(map.get(k)) || 0) + Number(v));
      }
    },
    async set(fields) {
      for (const [k, v] of Object.entries(fields)) map.set(k, v);
    },
    async apply({ incr = {}, set = {} } = {}) {
      await this.increment(incr);
      await this.set(set);
    },
    async readAll() {
      const out = {};
      for (const k of map.keys()) out[k] = map.get(k);
      return out;
    },
    async reset() {
      map.clear();
    },
  };
}

/**
 * Store Redis via REST (Upstash / Vercel KV). Usa solo `fetch`, nessuna dipendenza.
 * Una HTTP 200 NON implica che ogni comando sia riuscito: gli errori per-comando
 * nel body (`{error}`) vengono rilevati e trasformati in eccezione (best effort
 * a monte: il forecast non viene mai bloccato).
 * @param {{url:string, token:string, fetchImpl?:Function, timeoutMs?:number, prefix?:string}} options
 */
export function createRestMetricsStore({ url, token, fetchImpl = fetch, timeoutMs = 1500, prefix = METRICS_PREFIX } = {}) {
  const base = String(url).replace(/\/+$/, '');
  const keyOf = (field) => `${prefix}${field}`;

  function assertPipelineOk(body) {
    if (body && typeof body === 'object' && !Array.isArray(body) && body.error) {
      throw new Error(`storage error: ${String(body.error).slice(0, 120)}`);
    }
    if (Array.isArray(body)) {
      for (const entry of body) {
        if (entry && typeof entry === 'object' && entry.error) {
          // Upstash segnala qui gli errori per-comando (es. comando non valido,
          // tipo errato) pur con HTTP 200: non devono passare silenziosi.
          const detail = typeof entry.error === 'string' ? entry.error : JSON.stringify(entry.error);
          throw new Error(`storage error: ${String(detail).slice(0, 120)}`);
        }
      }
    }
    return body;
  }

  async function pipeline(commands) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { try { controller?.abort(); } catch { /* */ } }, timeoutMs);
    try {
      const res = await fetchImpl(`${base}/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(commands),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) throw new Error(`storage HTTP ${res.status}`);
      return assertPipelineOk(await res.json());
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    kind: 'redis-rest',
    configured: true,
    async increment(fields) {
      const commands = Object.entries(fields)
        .filter(([, v]) => Number(v) !== 0)
        .map(([k, v]) => ['INCRBY', keyOf(k), String(Math.round(Number(v)))]);
      if (commands.length) await pipeline(commands);
    },
    async set(fields) {
      const commands = Object.entries(fields)
        .map(([k, v]) => ['SET', keyOf(k), v === null || v === undefined ? '' : String(v)]);
      if (commands.length) await pipeline(commands);
    },
    async apply({ incr = {}, set = {} } = {}) {
      const commands = [
        ...Object.entries(incr)
          .filter(([, v]) => Number(v) !== 0)
          .map(([k, v]) => ['INCRBY', keyOf(k), String(Math.round(Number(v)))]),
        ...Object.entries(set)
          .map(([k, v]) => ['SET', keyOf(k), v === null || v === undefined ? '' : String(v)]),
      ];
      if (commands.length) await pipeline(commands);
    },
    async readAll() {
      const keys = ALL_FIELDS.map(keyOf);
      const res = await pipeline([['MGET', ...keys]]);
      const arr = Array.isArray(res?.[0]?.result) ? res[0].result : [];
      const out = {};
      ALL_FIELDS.forEach((f, i) => { out[f] = arr[i] ?? null; });
      return out;
    },
    async reset() {
      await pipeline([['DEL', ...ALL_FIELDS.map(keyOf)]]);
    },
  };
}

/**
 * Sceglie lo store in base all'ambiente (server-side). Se non configurato -> memory.
 * Supporta Vercel KV (`KV_REST_API_URL` + `KV_REST_API_TOKEN`) e l'integrazione
 * Upstash (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`). I valori vengono
 * trimmmerati: spazi/newline incollati dalla dashboard non sono configurazione
 * valida. `KV_URL` / `REDIS_URL` (TCP) non sono endpoint REST e vengono ignorati.
 */
export function createMetricsStore(env = (typeof process !== 'undefined' ? process.env : {}), options = {}) {
  const kvUrl = cleanEnvValue(env.KV_REST_API_URL);
  const kvToken = cleanEnvValue(env.KV_REST_API_TOKEN);
  const upUrl = cleanEnvValue(env.UPSTASH_REDIS_REST_URL);
  const upToken = cleanEnvValue(env.UPSTASH_REDIS_REST_TOKEN);
  // Coppie indipendenti: mai mescolare URL di una con token dell'altra.
  if (kvUrl && kvToken) return createRestMetricsStore({ url: kvUrl, token: kvToken, ...options });
  if (upUrl && upToken) return createRestMetricsStore({ url: upUrl, token: upToken, ...options });
  return createMemoryMetricsStore();
}

/**
 * Store pigro anti-stale per le serverless function (punto 8): la risoluzione
 * avviene al primo uso reale e viene ripetuta finche' lo store e' memory ma le
 * env risultano nel frattempo configurate. Evita:
 *   module load -> env non rilevate -> memory per sempre.
 * `kind`/`configured` sono getter dinamici: la diagnostica resta veritiera.
 */
export function createLazyMetricsStore(envProvider = () => (typeof process !== 'undefined' ? process.env : {}), options = {}) {
  let cached = null;
  const resolve = () => {
    if (!cached) {
      cached = createMetricsStore(envProvider(), options);
    } else if (cached.kind === 'memory' && describeMetricsStoreEnv(envProvider()).configured) {
      cached = createMetricsStore(envProvider(), options);
    }
    return cached;
  };
  const delegate = (name) => async (...args) => resolve()[name](...args);
  return {
    get kind() { return resolve().kind; },
    get configured() { return resolve().configured; },
    increment: delegate('increment'),
    set: delegate('set'),
    apply: delegate('apply'),
    readAll: delegate('readAll'),
    reset: delegate('reset'),
  };
}
