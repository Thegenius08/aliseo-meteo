import { useEffect, useState } from 'react';

/**
 * Orologio condiviso: UN solo timer per tutta l'app, invece di un
 * setInterval per componente. Aggiorna il timestamp a intervalli
 * allineati al minuto (così "Adesso" cambia esattamente allo scoccare)
 * e si ferma quando la scheda è in background.
 *
 * @param {number} ms intervallo di aggiornamento (default 60s)
 * @returns {number} Date.now() dell'ultimo tick
 */
export default function useNowTick(ms = 60000) {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    let timer = null;

    const schedule = () => {
      // Allinea al prossimo multiplo dell'intervallo: niente drift
      const delay = ms - (Date.now() % ms);
      timer = setTimeout(() => {
        setTick(Date.now());
        schedule();
      }, delay);
    };

    const start = () => {
      if (timer === null) schedule();
    };
    const stop = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setTick(Date.now()); // riallinea subito al ritorno in primo piano
        start();
      } else {
        stop(); // in background non serve: risparmia batteria
      }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ms]);

  return tick;
}
