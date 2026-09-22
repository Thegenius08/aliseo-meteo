import { describe, it, expect } from 'vitest';
import { deriveNotificationState } from './notifications.js';

describe('deriveNotificationState', () => {
  it('backend online ma non configurato: subscription assente -> non configurate', () => {
    const s = deriveNotificationState({ pushBackend: 'ready', supported: true, permission: 'default', serverConfigured: true, subscription: false });
    expect(s.pushBackendReady).toBe(true);
    expect(s.configured).toBe(false);
    expect(s.label).toBe('permesso non concesso');
  });

  it('permesso non concesso', () => {
    const s = deriveNotificationState({ pushBackend: 'ready', supported: true, permission: 'default', subscription: false });
    expect(s.configured).toBe(false);
    expect(s.label).toMatch(/permesso/i);
  });

  it('permesso negato', () => {
    const s = deriveNotificationState({ pushBackend: 'ready', supported: true, permission: 'denied', subscription: false });
    expect(s.configured).toBe(false);
    expect(s.label).toBe('permesso negato');
  });

  it('subscription assente con permesso concesso', () => {
    const s = deriveNotificationState({ pushBackend: 'ready', supported: true, permission: 'granted', subscription: false });
    expect(s.configured).toBe(false);
    expect(s.label).toMatch(/subscription assente/);
  });

  it('subscription presente e permesso concesso -> configurate', () => {
    const s = deriveNotificationState({ pushBackend: 'ready', supported: true, permission: 'granted', serverConfigured: true, subscription: true });
    expect(s.configured).toBe(true);
    expect(s.label).toBe('configurate');
  });

  it('caso Vercel: backend unsupported + permesso default -> non configurato, mai errore', () => {
    const s = deriveNotificationState({ pushBackend: 'unsupported', supported: true, permission: 'default', serverConfigured: false, subscription: false });
    expect(s.pushBackendUnsupported).toBe(true);
    expect(s.configured).toBe(false);
    expect(s.label).toBe('permesso non concesso');
    expect(s.label).not.toMatch(/errore/i);
  });

  it('browser non supportato', () => {
    const s = deriveNotificationState({ pushBackend: 'unsupported', supported: false, permission: 'denied', subscription: false });
    expect(s.pushBackendUnsupported).toBe(true);
    expect(s.configured).toBe(false);
    expect(s.label).toMatch(/non supportate/);
  });
});
