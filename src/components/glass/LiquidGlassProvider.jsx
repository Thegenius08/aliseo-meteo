import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LG_DEFAULTS,
  getLiquidGlassSettings,
  setLiquidGlassMode as persistMode,
  setLiquidGlassIntensity as persistIntensity,
  setWeatherTheme as persistTheme,
  shouldAutoEnable,
} from '../../services/liquidGlass.js';
import { isLensEngineSupported } from './engine.jsx';

const LiquidGlassContext = React.createContext(null);

/**
 * Usa il sistema Liquid Glass da qualsiasi componente.
 * Ritorna { mode, intensity, effective, weatherTheme, supported, enabled,
 *           lensAllowed, useLensLevel, setMode, setIntensity }.
 * - mode: 'auto' | 'glass' | 'classic' (scelta utente, persistita)
 * - effective: 'glass' | 'standard' (stato reale)
 * - lensAllowed: true solo se la lente reale è usabile (engine + vetro
 *   attivo + niente fallback solido + niente perf-low).
 */
export function useLiquidGlass() {
  const ctx = useContext(LiquidGlassContext);
  if (!ctx) {
    // Fuori dal provider (es. test isolati): default sicuri, scritture no-op.
    return {
      mode: LG_DEFAULTS.mode,
      intensity: LG_DEFAULTS.intensity,
      effective: 'glass',
      weatherTheme: 'clear',
      supported: true,
      enabled: true,
      lensAllowed: false,
      useLensLevel: () => false,
      setMode: () => {},
      setIntensity: () => {},
    };
  }
  return ctx;
}

function readSupported() {
  try {
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
      return (
        CSS.supports('backdrop-filter', 'blur(1px)') ||
        CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
      );
    }
  } catch {
    // ignora
  }
  return true;
}

/**
 * Provider centrale (spec §2): UNICO punto che decide ON/OFF/Auto,
 * intensità e weatherTheme. Applica gli attributi su <html> e una
 * variabile --glass-scroll che muove i riflessi allo scroll (rAF,
 * passivo, un solo listener per tutta l'app).
 */
export function LiquidGlassProvider({
  children,
  weatherTheme = 'clear',
  initialMode,
  initialIntensity,
}) {
  const [mode, setModeState] = useState(
    () => initialMode ?? getLiquidGlassSettings().mode,
  );
  const [intensity, setIntensityState] = useState(
    () => initialIntensity ?? getLiquidGlassSettings().intensity,
  );
  const [supported] = useState(() => readSupported());
  const [engineReady] = useState(() => isLensEngineSupported());
  const [perfLow] = useState(() => {
    try {
      return (
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('perf-low')
      );
    } catch {
      return false;
    }
  });
  const [autoHint, setAutoHint] = useState(() => shouldAutoEnable());

  const effective = useMemo(
    () =>
      mode === 'glass'
        ? 'glass'
        : mode === 'classic'
          ? 'standard'
          : autoHint
            ? 'glass'
            : 'standard',
    [mode, autoHint],
  );

  // Lente reale: solo a vetro attivo, engine disponibile, niente fallback
  // solido (autoHint) e niente dispositivi lenti. Poche lenti content-sized
  // alla volta: la libreria sconsiglia lenti stirate e istanze numerose.
  const lensAllowed = effective === 'glass' && engineReady && autoHint && !perfLow;

  // Quali livelli usano la lente reale: solo 'prominent' (hero, CTA chiave).
  // 'regular' e 'subtle' usano sempre il frost CSS (stesso sistema, leggero).
  const useLensLevel = useCallback((level) => lensAllowed && level === 'prominent', [lensAllowed]);

  // Applica attributi su <html> a ogni cambio (persistenza già in localStorage).
  useEffect(() => {
    try {
      const html = document.documentElement;
      html.setAttribute('data-lg-mode', mode);
      html.setAttribute('data-lg-effective', effective);
      html.setAttribute('data-lg-intensity', intensity);
      html.setAttribute('data-lg-theme', weatherTheme);
    } catch {
      // SSR/test: niente DOM
    }
  }, [mode, intensity, effective, weatherTheme]);

  // La modalità "auto" segue il contesto: se il browser perde il supporto
  // (o l'utente attiva riduci-trasparenza) il materiale rientra da solo.
  useEffect(() => {
    if (mode !== 'auto') return undefined;
    const update = () => {
      try {
        setAutoHint(shouldAutoEnable());
      } catch {
        // ignora
      }
    };
    update();
    try {
      const mqList = [
        window.matchMedia('(prefers-reduced-transparency: reduce)'),
        window.matchMedia('(prefers-contrast: more)'),
      ];
      mqList.forEach((mq) => mq.addEventListener?.('change', update));
      const obs = new MutationObserver(update);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      return () => {
        mqList.forEach((mq) => mq.removeEventListener?.('change', update));
        obs.disconnect();
      };
    } catch {
      return undefined;
    }
  }, [mode]);

  // Dinamica scroll (spec §6): UN solo listener passivo + rAF.
  // --glass-scroll ∈ [0,1]: sposta highlight/speculare, mai animazioni infinite.
  const scrollRaf = useRef(0);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let alive = true;
    const onScroll = () => {
      if (!alive || effective !== 'glass') return;
      if (scrollRaf.current) return;
      scrollRaf.current = requestAnimationFrame(() => {
        scrollRaf.current = 0;
        if (!alive) return;
        try {
          const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const p = Math.min(1, Math.max(0, window.scrollY / Math.min(max, 1200)));
          document.documentElement.style.setProperty('--glass-scroll', p.toFixed(3));
          document.documentElement.style.setProperty(
            '--glass-sheen-x',
            `${(50 + p * 24 - 12).toFixed(1)}%`,
          );
        } catch {
          // ignora
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      alive = false;
      window.removeEventListener('scroll', onScroll);
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
      scrollRaf.current = 0;
    };
  }, [effective]);

  // Picco di "bloom" quando cambia località/pagina: il CSS lo usa per
  // alzare 600ms lo speculare (transizione, non loop).
  const prevTheme = useRef(weatherTheme);
  useEffect(() => {
    if (prevTheme.current === weatherTheme) return;
    prevTheme.current = weatherTheme;
    try {
      persistTheme(weatherTheme);
      const html = document.documentElement;
      html.setAttribute('data-lg-swap', '1');
      const t = setTimeout(() => html.removeAttribute('data-lg-swap'), 650);
      return () => clearTimeout(t);
    } catch {
      return undefined;
    }
  }, [weatherTheme]);

  const setMode = useCallback((next) => {
    setModeState(persistMode(next));
  }, []);

  const setIntensity = useCallback((next) => {
    setIntensityState(persistIntensity(next));
  }, []);

  const value = useMemo(
    () => ({
      mode,
      intensity,
      effective,
      enabled: effective === 'glass',
      weatherTheme,
      supported,
      lensAllowed,
      useLensLevel,
      setMode,
      setIntensity,
    }),
    [mode, intensity, effective, weatherTheme, supported, lensAllowed, useLensLevel, setMode, setIntensity],
  );

  return <LiquidGlassContext.Provider value={value}>{children}</LiquidGlassContext.Provider>;
}

export default LiquidGlassProvider;
