import React, { Suspense, lazy } from 'react';

// NOTA: nessun import statico di `@samasante/liquid-glass` qui sopra.
// Il motore (~50KB) viaggia in un chunk separato caricato SOLO sul client
// e solo quando una lente deve davvero renderizzare: in Classico, in SSR
// o senza canvas non si scarica mai. Chi legge questo file non deve
// aggiungere import statici della libreria.

/**
 * ENGINE Liquid Glass — unico punto di contatto con `@samasante/liquid-glass`.
 *
 * Architettura (UI / token / setting / tema / engine separati):
 * - i componenti in `glass.jsx` NON importano mai la libreria: usano
 *   `LiquidLens` qui sotto, passando livello, tinta e ottiche;
 * - se la libreria cambia API, si cambia solo questo file.
 *
 * Strategia d'uso (dalle note ufficiali BROWSERS.md):
 * - lente reale (rifrazione live) SOLO per elementi content-sized e pochi
 *   alla volta (hero, CTA prominenti). Pannelli larghi (header, sheet,
 *   modali, toolbar mappa) = frost CSS, mai una lente stirata;
 * - in Chrome/Edge la lente piega anche la pagina live dietro
 *   (`backdrop-filter: url()`); in Safari/Firefox applica frost + tinta +
 *   luce di bordo (stessa API, nessun codice diverso).
 */

function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

let cachedSupport = null;
let glassModulePromise = null;

/** Import dinamico con cache: un solo fetch del chunk anche con N lenti. */
function loadGlassModule() {
  if (!glassModulePromise) glassModulePromise = import('@samasante/liquid-glass');
  return glassModulePromise;
}

/**
 * Risolve il componente Glass solo quando serve davvero. Il lazy fa sì che
 * il chunk (~50KB) si scarichi solo al primo render di una lente attiva;
 * in SSR/test resta sempre il fallback: idratazione coerente, mai flash.
 */
const LazyGlass = lazy(() => loadGlassModule().then((m) => ({ default: m.Glass })));

/**
 * Se il chunk della lente non si carica (offline al primo avvio, CDN
 * bloccato), si torna al fallback frost invece di bucare l'app.
 */
class GlassErrorGuard extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * La lente richiede: DOM misurabile (ResizeObserver) + rasterizzazione della
 * mappa di displacement (canvas 2d). In SSR/jsdom o browser senza canvas
 * ritorna false → fallback frost CSS, l'app non si rompe mai.
 */
export function isLensEngineSupported() {
  if (cachedSupport !== null) return cachedSupport;
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      cachedSupport = false;
      return cachedSupport;
    }
    if (typeof ResizeObserver === 'undefined') {
      cachedSupport = false;
      return cachedSupport;
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    cachedSupport = !!ctx;
    return cachedSupport;
  } catch {
    cachedSupport = false;
    return cachedSupport;
  }
}

/** Supersampling nitido solo su Chromium desktop (la libreria lo forza a 1 su Safari). */
export function lensFilterResolution() {
  try {
    if (typeof navigator === 'undefined') return 1;
    const ua = navigator.userAgent || '';
    const isChromium = /Chrome|Chromium|Edg/i.test(ua) && !/Firefox/i.test(ua);
    return isChromium ? 2 : 1;
  } catch {
    return 1;
  }
}

/**
 * Tinta traslucida del materiale per tema meteo: nella libreria il colore
 * di sfondo dell'elemento È la tinta del vetro, il cielo resta visibile
 * attraverso. Alpha bassi: il colore proviene dall'ambiente, non da un
 * pannello colorato.
 */
export function themeTint(theme) {
  switch (theme) {
    case 'rain':
      return 'rgba(56, 189, 248, 0.20)';
    case 'storm':
      return 'rgba(168, 85, 247, 0.18)';
    case 'snow':
      return 'rgba(224, 242, 254, 0.15)';
    case 'fog':
      return 'rgba(148, 163, 184, 0.17)';
    case 'cloudy':
      return 'rgba(100, 116, 139, 0.19)';
    case 'sunrise':
      return 'rgba(251, 146, 60, 0.19)';
    case 'sunset':
      return 'rgba(251, 113, 133, 0.19)';
    case 'night':
      return 'rgba(30, 58, 138, 0.24)';
    case 'clear':
    default:
      return 'rgba(56, 189, 248, 0.16)';
  }
}

/**
 * Preset ottici per livello. Chiavi REALI di `GlassOptics` (README ufficiale):
 * strength, depth, curvature, dispersion, bend, sheen, specular, frost,
 * brightness, glow. Tutto il resto resta ai default bilanciati della libreria.
 *
 * REGOLA FONDAMENTALE: il testo NON vive mai dentro la lente (vedi
 * LensBackdrop sotto): sta sopra come sibling e resta nitido al 100%.
 * La lente piega solo il cielo dietro. Quindi qui si può osare un po' di
 * più che in modalità wrap — restando moderati: niente sbavature oltre
 * i bordi, niente aloni sul contenuto.
 */
export function lensOptics(level = 'prominent', intensity = 'normal') {
  const boost = intensity === 'intense' ? 1.25 : intensity === 'soft' ? 0.75 : 1;
  if (level === 'control') {
    // Bottoni/CTA: lente-sfondo piccola, piega leggibile.
    return {
      strength: 0.15 * boost,
      depth: 0.5,
      curvature: 0.2,
      dispersion: 0.22,
      bend: 0.55,
      sheen: 0.5,
      specular: 0.8,
      frost: 1.5 * boost,
      brightness: 0.03,
      glow: 0.2,
    };
  }
  // prominent (hero): lente-sfondo grande, rifrazione piena ma composta.
  return {
    strength: 0.22 * boost,
    depth: 0.6,
    curvature: 0.3,
    dispersion: 0.3,
    bend: 0.6,
    sheen: 0.6,
    specular: 0.85,
    frost: 2.2 * boost,
    brightness: 0.03,
    glow: 0.25,
  };
}

/**
 * Lente reale sopra i children (che restano nitidi, selezionabili e
 * cliccabili). Se `enabled` è false o l'engine non è supportato, rende lo
 * stesso Tag con le stesse classi → il frost CSS fa da fallback elegante.
 *
 * NOTA: usata solo dove il contenuto dentro la lente è poco testo grande.
 * Per hero e bottoni (molto testo piccolo) usare LensBackdrop qui sotto.
 */
export function LiquidLens({
  as: Tag = 'div',
  enabled = false,
  className,
  style,
  tint,
  optics,
  children,
  ...rest
}) {
  const canLens = enabled && isLensEngineSupported();
  if (!canLens) {
    return (
      <Tag className={className} style={style} {...rest}>
        {children}
      </Tag>
    );
  }
  const frostFallback = (
    <Tag className={className} style={style} {...rest}>
      {children}
    </Tag>
  );
  return (
    <GlassErrorGuard fallback={frostFallback}>
      <Suspense fallback={frostFallback}>
        <LazyGlass
          className={cx(className, 'lg-lens')}
          style={tint ? { ...style, background: tint } : style}
          optics={optics}
          filterResolution={lensFilterResolution()}
          {...rest}
        >
          {children}
        </LazyGlass>
      </Suspense>
    </GlassErrorGuard>
  );
}

/**
 * Lente-SFONDO: il pattern corretto per pannelli con molto testo (hero).
 * La lente è un layer assoluto SENZA figli che piega solo il cielo dietro;
 * il contenuto resta sibling sopra e non attraversa mai il filtro →
 * nitidezza garantita al 100% su ogni browser. È lo stesso principio del
 * `refract` della libreria ("children crisp on top").
 * Senza engine → null (il frost CSS del componente fa da fallback).
 *
 * La geometria è INLINE (non solo via classe): vince su qualsiasi
 * specificità e garantisce che la lente non occupi mai spazio nel layout,
 * anche se il CSS dell'app non fosse applicato.
 */
export function LensBackdrop({ enabled = false, className, tint, optics }) {
  if (!enabled || !isLensEngineSupported()) return null;
  return (
    <GlassErrorGuard fallback={null}>
      <Suspense fallback={null}>
        <LazyGlass
          aria-hidden="true"
          className={className}
          style={{
            background: tint,
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
          optics={optics}
          filterResolution={lensFilterResolution()}
        />
      </Suspense>
    </GlassErrorGuard>
  );
}

/** Reset cache supporto (solo test). */
export function __resetLensEngineCache() {
  cachedSupport = null;
}

export default LiquidLens;
