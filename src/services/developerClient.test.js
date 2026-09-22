// @vitest-environment jsdom
// Contratto frontend -> backend per gli endpoint Developer: URL esatti, metodo
// HTTP e stesso meccanismo di autenticazione per tutti. Regression test per il
// 404 su POST /api/developer/test/fallback (causa: deploy obsoleto o base URL
// personalizzata, mai il path nel codice: qui il path e' bloccato).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

let captured;

beforeEach(async () => {
  localStorage.clear();
  captured = [];
  global.fetch = vi.fn(async (url, opts) => {
    captured.push({ url: String(url), opts });
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  });
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('developerClient (contratto endpoint)', () => {
  it('Testa fallback chiama esattamente POST .../api/developer/test/fallback', async () => {
    const { developerTestFallback } = await import('./developerClient.js');
    await developerTestFallback();
    expect(captured).toHaveLength(1);
    expect(captured[0].url.endsWith('/api/developer/test/fallback')).toBe(true);
    expect(captured[0].opts.method).toBe('POST');
    expect(captured[0].opts.headers['Content-Type']).toBe('application/json');
  });

  it('Testa Jev chiama esattamente POST .../api/developer/test/jev (mai /api/developer/jev/test o /api/jev/test)', async () => {
    const { developerTestJev } = await import('./developerClient.js');
    await developerTestJev();
    expect(captured).toHaveLength(1);
    expect(captured[0].url.endsWith('/api/developer/test/jev')).toBe(true);
    expect(captured[0].opts.method).toBe('POST');
    expect(captured[0].opts.headers['Content-Type']).toBe('application/json');
  });

  it('stesso auth header degli altri endpoint Developer', async () => {
    const mod = await import('./developerClient.js');
    mod.setDeveloperToken('tok-123');
    await mod.developerTestFallback();
    await mod.developerResetMetrics();
    await mod.developerStats();
    expect(captured).toHaveLength(3);
    for (const c of captured) {
      expect(c.opts.headers.Authorization).toBe('Bearer tok-123');
    }
    expect(captured[1].url.endsWith('/api/developer/metrics/reset')).toBe(true);
    expect(captured[1].opts.method).toBe('POST');
    expect(captured[2].url.endsWith('/api/developer/stats')).toBe(true);
    expect((captured[2].opts.method || 'GET')).toBe('GET');
  });

  it('un 404 del backend emerge come errore (mai nascosto in successo)', async () => {
    global.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }));
    const { developerTestFallback } = await import('./developerClient.js');
    await expect(developerTestFallback()).rejects.toMatchObject({ status: 404 });
  });
});
