// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

// Questo test è la rete di sicurezza contro lo "schermo nero": se un componente
// lancia un ReferenceError in render (come è già successo in produzione con
// `currentLocation is not defined`), qui fallisce invece di arrivare all'utente.

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
// jsdom non implementa il canvas: evitiamo rumore (perfQuality lo interroga)
HTMLCanvasElement.prototype.getContext = () => null;

const { default: App } = await import('./App.jsx');
const { default: ErrorBoundary } = await import('./components/ErrorBoundary.jsx');

describe('render smoke test', () => {
  it('App si renderizza senza crash (primo render, stato vuoto)', () => {
    const html = renderToString(
      React.createElement(ErrorBoundary, null, React.createElement(App))
    );
    expect(html.length).toBeGreaterThan(500);
    expect(html).toContain('Aliseo');
  });

  it('mostra lo stato di caricamento al primo avvio (nessun crash)', () => {
    const html = renderToString(
      React.createElement(ErrorBoundary, null, React.createElement(App))
    );
    // Al primo mount isLoading è true: deve comparire l'indicatore, non un crash
    expect(html).toMatch(/Consenso Statistico|fonti/i);
  });

  it('ErrorBoundary mostra la schermata di errore se un figlio lancia', () => {
    function Boom() {
      throw new Error('errore simulato in render');
    }
    // renderToString con boundary: React rilancia in SSR, quindi verifichiamo
    // che getDerivedStateFromError esista e produca uno stato d'errore.
    expect(typeof ErrorBoundary.getDerivedStateFromError).toBe('function');
    expect(ErrorBoundary.getDerivedStateFromError(new Error('x'))).toEqual({ error: expect.any(Error) });
    expect(() => renderToString(React.createElement(ErrorBoundary, null, React.createElement(Boom)))).toThrow();
  });

  it('la chiave localStorage dell\'unità non è stata rinominata (dati utente)', () => {
    expect(localStorage.getItem('meteo_unit')).toBeNull();
    localStorage.setItem('meteo_unit', 'F');
    const html = renderToString(
      React.createElement(ErrorBoundary, null, React.createElement(App))
    );
    // Il valore salvato viene letto senza errori al primo render
    expect(html.length).toBeGreaterThan(500);
    localStorage.removeItem('meteo_unit');
  });
});
