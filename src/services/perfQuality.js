// Qualità grafica adattiva — l'app si autoregola in base all'età/potenza
// del dispositivo (CPU, RAM, GPU, versione OS, risparmio dati) e resta fluida
// dai telefoni vecchi ai desktop moderni. L'utente può forzare un livello.

export const QUALITY_LEVELS = ['auto', 'high', 'medium', 'low'];

export const TIER_LABELS = {
  high: 'Alta',
  medium: 'Media',
  low: 'Bassa',
};

function getGpuRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    }
    return String(gl.getParameter(gl.RENDERER) || '');
  } catch {
    return '';
  }
}

/**
 * Rileva il livello del dispositivo con un punteggio (100 = top di gamma).
 * Tutto in try/catch con fallback: API mancanti = nessuna penalità grave.
 */
export function detectDeviceTier() {
  try {
    let score = 100;

    const cores = navigator.hardwareConcurrency || 4;
    if (cores <= 2) score -= 40;
    else if (cores <= 4) score -= 18;

    const ram = navigator.deviceMemory; // GB a scaglioni (Chrome/Android)
    if (typeof ram === 'number') {
      if (ram <= 2) score -= 30;
      else if (ram <= 4) score -= 12;
    }
    // Safari iOS non espone la RAM: nessun malus, decide il resto

    const conn = navigator.connection;
    if (conn && conn.saveData) score -= 25; // utente in risparmio dati

    const ua = navigator.userAgent || '';
    const ios = ua.match(/OS (\d+)_/);
    if (ios && Number(ios[1]) < 14) score -= 25; // iPhone datati
    const and = ua.match(/Android (\d+)/);
    if (and && Number(and[1]) < 9) score -= 25; // Android datati

    const gpu = getGpuRenderer();
    if (/Mali-4|Mali-T6|Mali-T7|Adreno \(TM\) [23]|PowerVR SGX|Apple A[789]/i.test(gpu)) {
      score -= 25; // GPU di 10+ anni fa
    }

    if (score >= 80) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
  } catch {
    return 'medium';
  }
}

/** Risolve l'impostazione utente ('auto' = rilevamento) in un livello concreto. */
export function resolveQuality(setting) {
  if (setting === 'high' || setting === 'medium' || setting === 'low') return setting;
  return detectDeviceTier();
}

/** Applica la classe prestazioni a <html> (sfocature ridotte, animazioni CSS spente). */
export function applyPerfClass(tier) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.classList.remove('perf-low', 'perf-medium');
  if (tier === 'low') html.classList.add('perf-low');
  else if (tier === 'medium') html.classList.add('perf-medium');
  html.setAttribute('data-gfx-tier', tier);
}
