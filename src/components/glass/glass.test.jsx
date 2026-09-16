// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
HTMLCanvasElement.prototype.getContext = () => null;

const { LiquidGlassProvider } = await import('./LiquidGlassProvider.jsx');
const glass = await import('./glass.jsx');

describe('glass components', () => {
  it('GlassCard/GlassHero/GlassButton/GlassPill/GlassToolbar/GlassControl rendono le classi lg-*', () => {
    const tree = React.createElement(
      LiquidGlassProvider,
      { weatherTheme: 'rain' },
      React.createElement(glass.GlassCard, null, 'card'),
      React.createElement(glass.GlassHero, null, 'hero'),
      React.createElement(glass.GlassButton, { variant: 'prominent' }, 'ok'),
      React.createElement(glass.GlassPill, null, 'pill'),
      React.createElement(glass.GlassToolbar, null, 'toolbar'),
      React.createElement(glass.GlassControl, null, 'control'),
    );
    const html = renderToString(tree);
    expect(html).toContain('lg-card');
    expect(html).toContain('lg-hero');
    expect(html).toContain('lg-btn--prominent');
    expect(html).toContain('lg-pill');
    expect(html).toContain('lg-toolbar');
    expect(html).toContain('lg-control');
  });

  it('provider espone weatherTheme via useLiquidGlass (SSR-safe)', async () => {
    const { useLiquidGlass } = await import('./LiquidGlassProvider.jsx');
    function Probe() {
      const { weatherTheme } = useLiquidGlass();
      return React.createElement('span', { 'data-probe': weatherTheme }, weatherTheme);
    }
    const html = renderToString(
      React.createElement(LiquidGlassProvider, { weatherTheme: 'snow' }, React.createElement(Probe)),
    );
    expect(html).toContain('data-probe="snow"');
  });
});
