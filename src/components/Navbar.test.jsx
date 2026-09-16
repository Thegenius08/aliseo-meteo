// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
HTMLCanvasElement.prototype.getContext = () => null;

const { default: Navbar } = await import('./Navbar.jsx');

function renderNavbar() {
  return renderToString(
    React.createElement(Navbar, {
      unit: 'C',
      onToggleUnit: () => {},
      onOpenInfo: () => {},
      onOpenAccessibility: () => {},
      onToggleAlerts: () => {},
      onOpenSearch: () => {},
      onOpenSettings: () => {},
      onLocateGps: () => {},
    }),
  );
}

describe('Navbar', () => {
  it('le Impostazioni sono raggiungibili anche su desktop (non solo nel mini-menu <400px)', () => {
    // Regressione: senza ingranaggio visibile sopra i 400px, su desktop
    // non esisteva alcun modo di aprire Impostazioni → Aspetto → Classico.
    const html = renderNavbar();
    expect(html).toContain('aria-label="Apri impostazioni"');
  });
});
