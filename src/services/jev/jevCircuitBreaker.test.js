import { describe, it, expect } from 'vitest';
import { createJevCircuitBreaker, BREAKER_STATE } from './jevCircuitBreaker.js';

describe('createJevCircuitBreaker', () => {
  it('parte chiuso e consente i tentativi', () => {
    const b = createJevCircuitBreaker();
    expect(b.state).toBe(BREAKER_STATE.CLOSED);
    expect(b.canAttempt()).toBe(true);
  });

  it('si apre dopo N errori consecutivi e blocca le chiamate', () => {
    let now = 0;
    const b = createJevCircuitBreaker({ failureThreshold: 3, cooldownMs: 1000, now: () => now });
    b.onFailure();
    b.onFailure();
    expect(b.canAttempt()).toBe(true);
    b.onFailure();
    expect(b.state).toBe(BREAKER_STATE.OPEN);
    expect(b.canAttempt()).toBe(false);
  });

  it('dopo il cooldown passa a half-open (probe)', () => {
    let now = 0;
    const b = createJevCircuitBreaker({ failureThreshold: 1, cooldownMs: 500, now: () => now });
    b.onFailure();
    expect(b.canAttempt()).toBe(false);
    now = 600;
    expect(b.canAttempt()).toBe(true);
    expect(b.state).toBe(BREAKER_STATE.HALF_OPEN);
  });

  it('un successo richiude il breaker', () => {
    const b = createJevCircuitBreaker({ failureThreshold: 1 });
    b.onFailure();
    b.onSuccess();
    expect(b.state).toBe(BREAKER_STATE.CLOSED);
    expect(b.canAttempt()).toBe(true);
  });

  it('un errore in half-open riapre il breaker', () => {
    let now = 0;
    const b = createJevCircuitBreaker({ failureThreshold: 1, cooldownMs: 500, now: () => now });
    b.onFailure();
    now = 600;
    b.canAttempt(); // -> half-open
    b.onFailure();
    expect(b.state).toBe(BREAKER_STATE.OPEN);
  });
});
