import { useEffect, useRef, useState } from 'react';
import { analyzeForecastDecision } from '../services/jev/jevDecisionEngine.js';
import { deriveStatisticalDecision } from '../services/jev/jevFallback.js';

/**
 * Confidence/accordo/rischio per la localita' attiva.
 *
 * Modalita' asincrona (requisito 11):
 * 1. appena ci sono i dati, mostra SUBITO la decisione statistica;
 * 2. esegue Jev in background;
 * 3. quando Jev risponde aggiorna il risultato; se non risponde resta quello
 *    statistico. L'utente non percepisce mai un blocco.
 *
 * @param {object} weatherData consenso multi-modello
 * @param {object} location localita' attiva (per la cache key)
 * @param {object} [options] passate a analyzeForecastDecision (es. enabled)
 */
export default function useForecastConfidence(weatherData, location, options = {}) {
  const [decision, setDecision] = useState(() =>
    weatherData && options.fallbackEnabled !== false ? deriveStatisticalDecision(weatherData, { timezone: location?.timezone }) : null
  );
  const [pending, setPending] = useState(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!weatherData) {
      setDecision(null);
      setPending(false);
      return undefined;
    }
    let alive = true;

    // 1. Statistiche immediatamente disponibili (se il fallback e' abilitato).
    const fallbackEnabled = optionsRef.current.fallbackEnabled !== false;
    setDecision(fallbackEnabled ? deriveStatisticalDecision(weatherData, { timezone: location?.timezone }) : null);
    setPending(optionsRef.current.enabled !== false);

    // 2. Jev in background, senza bloccare la pagina.
    analyzeForecastDecision(weatherData, { ...optionsRef.current, location })
      .then((result) => {
        if (alive && result) setDecision(result);
      })
      .catch(() => {
        // analyzeForecastDecision non lancia mai: guardia difensiva.
      })
      .finally(() => {
        if (alive) setPending(false);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherData]);

  return { decision, pending };
}
