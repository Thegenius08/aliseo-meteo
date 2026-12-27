// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../services/weatherApi', () => ({
  searchLocations: vi.fn(async () => [
    { id: 1, name: 'Roma', admin1: 'Lazio', country: 'Italia', country_code: 'IT', latitude: 41.9, longitude: 12.5 },
    { id: 2, name: 'Romano', admin1: 'Lombardia', country: 'Italia', country_code: 'IT', latitude: 45.6, longitude: 9.7 },
  ]),
  getRecentLocations: () => [],
  fetchCurrentGpsLocation: vi.fn(async () => null),
  getLastGpsError: () => null,
  isAutoGpsEnabled: () => false,
}));
vi.mock('../services/iosSupport', () => ({ gpsErrorGuidance: () => '' }));

const { default: SearchBar } = await import('./SearchBar.jsx');
const { default: Sheet } = await import('./Sheet.jsx');

let container;
let root;
async function render(el) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(el); });
}
afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  container?.remove();
  root = null;
});

describe('SearchBar accessibilità', () => {
  it('input con label e semantica combobox; tastiera seleziona il risultato', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    await render(React.createElement(SearchBar, { onSelectLocation: onSelect, currentLocation: null }));
    const input = container.querySelector('#location-search');
    expect(container.querySelector('label[for="location-search"]')).not.toBeNull();
    expect(input.getAttribute('role')).toBe('combobox');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Roma');
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(2);

    await act(async () => {
      input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(input.getAttribute('aria-activedescendant')).toBe('location-option-0');
    await act(async () => {
      input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Roma' }));
    vi.useRealTimers();
  });
});

describe('Sheet accessibilità', () => {
  it('Escape chiude e il focus torna al trigger', async () => {
    const onClose = vi.fn();
    const trigger = document.createElement('button');
    trigger.textContent = 'Apri';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await render(React.createElement(Sheet, { open: true, onClose, title: 'Prova' }, 'contenuto'));
    await act(async () => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => { root.unmount(); });
    root = null;
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
