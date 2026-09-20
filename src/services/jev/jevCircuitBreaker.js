// Circuit breaker minimale per Jev: dopo N errori consecutivi il servizio viene
// temporaneamente disabilitato e si usa direttamente il motore statistico.
// Dopo il cooldown si tenta un singolo probe (half-open): se riesce si riattiva,
// altrimenti resta aperto. Non blocca mai l'app.
//
// `now` iniettabile per i test.

import {
  JEV_DEFAULT_FAILURE_THRESHOLD,
  JEV_DEFAULT_COOLDOWN_MS,
} from '../../types/jev.js';

export const BREAKER_STATE = {
  CLOSED: 'closed',
  OPEN: 'open',
  HALF_OPEN: 'half-open',
};

export function createJevCircuitBreaker({
  failureThreshold = JEV_DEFAULT_FAILURE_THRESHOLD,
  cooldownMs = JEV_DEFAULT_COOLDOWN_MS,
  now = () => Date.now(),
} = {}) {
  let state = BREAKER_STATE.CLOSED;
  let failures = 0;
  let openedAt = null;

  function open() {
    state = BREAKER_STATE.OPEN;
    failures = 0;
    openedAt = now();
  }

  function canAttempt() {
    if (state === BREAKER_STATE.CLOSED) return true;
    if (state === BREAKER_STATE.OPEN) {
      if (now() - openedAt >= cooldownMs) {
        state = BREAKER_STATE.HALF_OPEN;
        return true;
      }
      return false;
    }
    return true; // half-open: un probe consentito
  }

  function onSuccess() {
    state = BREAKER_STATE.CLOSED;
    failures = 0;
    openedAt = null;
  }

  function onFailure() {
    failures += 1;
    if (state === BREAKER_STATE.HALF_OPEN || failures >= failureThreshold) {
      open();
    }
  }

  function snapshot() {
    return {
      state,
      failures,
      retryAt: state === BREAKER_STATE.OPEN ? openedAt + cooldownMs : null,
    };
  }

  return { canAttempt, onSuccess, onFailure, snapshot, get state() { return state; } };
}
