// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
// jsdom senza canvas 2d: l'engine deve rientrare sul fallback frost, mai crashare.
HTMLCanvasElement.prototype.getContext = () => null;

const engine = await import('./engine.jsx');
const { LiquidGlassProvider } = await import('./LiquidGlassProvider.jsx');

// Chiavi REALI di GlassOptics da README ufficiale: il preset non deve
// inventarne altre, altrimenti la libreria le ignorerebbe in silenzio.
const KNOWN_OPTICS = new Set([
  'strength', 'scaleX', 'scaleY', 'depth', 'curvature', 'dispersion',
  'bend', 'bendWidth', 'sheen', 'sheenWidth', 'sheenFalloff', 'sheenAngle',
  'specular', 'glow', 'glowSpread', 'glowFalloff', 'frost', 'brightness', 'splay',
]);

describe('engine (wrapper sopra @samasante/liquid-glass)', () => {
  it('usa solo chiavi ottiche reali della libreria', () => {
    for (const level of ['prominent', 'control']) {
      for (const intensity of ['soft', 'normal', 'intense']) {
        const optics = engine.lensOptics(level, intensity);
        for (const key of Object.keys(optics)) {
          expect(KNOWN_OPTICS.has(key), `chiave ottica sconosciuta: ${key}`).toBe(true);
        }
      }
    }
  });

  it('tinta traslucida per ogni tema meteo (il colore viene dall’ambiente)', () => {
    for (const theme of ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'sunrise', 'sunset', 'night']) {
      const tint = engine.themeTint(theme);
      expect(tint).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/);
      const alpha = Number(tint.match(/0\.\d+\)$/)[0].replace(')', ''));
      expect(alpha).toBeLessThanOrEqual(0.25);
    }
  });

  it('ottiche composte: niente valori estremi che sbavano fuori dai bordi', () => {
    for (const intensity of ['soft', 'normal', 'intense']) {
      const hero = engine.lensOptics('prominent', intensity);
      expect(hero.strength).toBeLessThanOrEqual(0.3);
      expect(hero.dispersion).toBeLessThanOrEqual(0.35);
      expect(hero.frost).toBeLessThanOrEqual(3);
      const ctrl = engine.lensOptics('control', intensity);
      expect(ctrl.strength).toBeLessThanOrEqual(0.2);
      expect(ctrl.frost).toBeLessThanOrEqual(2);
    }
  });

  it('LensBackdrop senza engine → null (il testo non entra mai nella lente)', () => {
    const html = renderToString(
      React.createElement(engine.LensBackdrop, { enabled: true, tint: 'rgba(0,0,0,0.1)', optics: {} }),
    );
    expect(html).toBe('');
  });

  it('LensBackdrop in SSR resta fallback (chunk caricato solo sul client)', () => {
    // Anche con engine supportato, senza effetti non si importa il chunk:
    // idratazione coerente, nessun flash. In SSR (renderToString, che non
    // supporta Suspense) non deve comparire nessun layer lente.
    const origRO = globalThis.ResizeObserver;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    try {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
      HTMLCanvasElement.prototype.getContext = () => ({});
      engine.__resetLensEngineCache();
      expect(engine.isLensEngineSupported()).toBe(true);
      const html = renderToString(
        React.createElement(engine.LensBackdrop, {
          enabled: true,
          tint: 'rgba(56,189,248,0.16)',
          optics: engine.lensOptics('prominent', 'normal'),
          className: 'lg-hero__lens',
        }),
      );
      expect(html).not.toContain('lg-hero__lens');
      expect(html).not.toContain('data-liquid-glass');
    } finally {
      if (origRO === undefined) delete globalThis.ResizeObserver;
      else globalThis.ResizeObserver = origRO;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      engine.__resetLensEngineCache();
    }
  });

  it('senza canvas 2d l’engine è non supportato (fallback, mai crash)', () => {
    expect(engine.isLensEngineSupported()).toBe(false);
  });

  it('LiquidLens in fallback rende lo stesso Tag con le stesse classi (no Glass)', () => {
    const html = renderToString(
      React.createElement(
        LiquidGlassProvider,
        { weatherTheme: 'rain' },
        React.createElement(
          engine.LiquidLens,
          { enabled: true, as: 'section', className: 'lg-hero foo', tint: 'rgba(0,0,0,0.1)', optics: {} },
          'hero',
        ),
      ),
    );
    expect(html).toContain('lg-hero');
    expect(html).toContain('foo');
    expect(html).not.toContain('lg-lens');
    expect(html).toContain('hero');
  });
});
