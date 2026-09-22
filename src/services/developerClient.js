// Client Developer Mode: parla SOLO con il push-server locale.
// Se il backend ha abilitato la protezione (DEVELOPER_PASSWORD_HASH), usa un
// token di sessione tenuto in memoria (mai in localStorage). Se la protezione è
// spenta, gli endpoint rispondono normalmente e nessun login è richiesto.

import { getBackendBase } from './pushClient.js';

let sessionToken = null;

export function getDeveloperToken() {
  return sessionToken;
}

export function setDeveloperToken(token) {
  sessionToken = token || null;
}

function backendRoot() {
  // '' = stessa origine (Vercel /api/*); locale = http://localhost:4174
  return getBackendBase();
}

async function request(path, { method = 'GET', body, token = sessionToken, timeoutMs = 10000 } = {}) {
  const root = backendRoot();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${root}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const e = new Error('Timeout del backend');
      e.status = 0;
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function developerLogin(password) {
  const result = await request('/api/developer/login', { method: 'POST', body: { password }, token: null });
  if (result?.token) sessionToken = result.token;
  return result;
}

export async function developerLogout() {
  try {
    await request('/api/developer/logout', { method: 'POST', body: {} });
  } finally {
    sessionToken = null;
  }
}

export const developerStats = () => request('/api/developer/stats');
export const developerJev = () => request('/api/developer/jev');
export const developerSystem = () => request('/api/developer/system');
export const developerLogs = () => request('/api/developer/logs');
export const developerTestJev = () => request('/api/developer/test/jev', { method: 'POST', body: {} });
export const developerTestFallback = () => request('/api/developer/test/fallback', { method: 'POST', body: {} });
export const developerResetMetrics = () => request('/api/developer/metrics/reset', { method: 'POST', body: {} });
export const developerStorageTest = () => request('/api/developer/storage/test', { method: 'POST', body: {} });
