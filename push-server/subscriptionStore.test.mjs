import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSubscriptionStore,
  applyPollResults,
  upsertSubscription,
  removeSubscription,
  pruneSubscriptions,
} from './subscriptionStore.mjs';

const sub = (endpoint, extra = {}) => ({
  endpoint,
  subscription: { endpoint, keys: { p256dh: 'x'.repeat(30), auth: 'y'.repeat(10) } },
  latitude: 45.6,
  longitude: 9.2,
  label: '',
  updatedAt: new Date().toISOString(),
  lastAlertIds: [],
  ...extra,
});

// Store in memoria con la stessa semantica del disco: load() ritorna una
// copia profonda (come JSON.parse), save() sostituisce il contenuto.
function memoryStore(initial) {
  let data = JSON.parse(JSON.stringify(initial));
  return {
    load: () => JSON.parse(JSON.stringify(data)),
    save: (store) => { data = JSON.parse(JSON.stringify(store)); },
    current: () => JSON.parse(JSON.stringify(data)),
  };
}

test('concorrenza: subscribe durante il poll non viene perso dal delta finale', async () => {
  const disk = memoryStore({ subs: [sub('https://fcm.googleapis.com/a')] });
  const store = createSubscriptionStore(disk);

  // Il poll parte da uno snapshot e fa "rete" (qui simulata da un'attesa).
  const snapshot = store.loadSnapshot();
  assert.equal(snapshot.subs.length, 1);

  // Nel frattempo un nuovo dispositivo si iscrive e uno si disiscrive/ri-iscrive.
  await store.mutate((fresh) => upsertSubscription(fresh, sub('https://fcm.googleapis.com/b')));

  // Fine poll: delta per endpoint sullo store fresco, non riscrittura snapshot.
  await store.mutate((fresh) => applyPollResults(fresh, [{
    endpoint: 'https://fcm.googleapis.com/a',
    activeAlertIds: ['storm_2026-12-28'],
    sentAlertIds: ['storm_2026-12-28'],
    dead: false,
    failed: false,
  }]));

  const after = disk.current();
  assert.equal(after.subs.length, 2); // b non e' stato perso
  assert.deepEqual(
    after.subs.find((s) => s.endpoint.endsWith('/a')).lastAlertIds,
    ['storm_2026-12-28'],
  );
  assert.deepEqual(after.subs.find((s) => s.endpoint.endsWith('/b')).lastAlertIds, []);
});

test('concorrenza: unsubscribe durante il poll non resuscita; update posizione intatto', async () => {
  const disk = memoryStore({
    subs: [sub('https://fcm.googleapis.com/a'), sub('https://fcm.googleapis.com/b')],
  });
  const store = createSubscriptionStore(disk);
  store.loadSnapshot(); // snapshot del poll

  await store.mutate((fresh) => removeSubscription(fresh, 'https://fcm.googleapis.com/a'));
  // b si sposta durante il poll: la nuova posizione non va sovrascritta.
  await store.mutate((fresh) => upsertSubscription(fresh, sub('https://fcm.googleapis.com/b', { latitude: 46.1 })));

  await store.mutate((fresh) => applyPollResults(fresh, [
    { endpoint: 'https://fcm.googleapis.com/a', activeAlertIds: ['rain_x'], sentAlertIds: ['rain_x'] },
    { endpoint: 'https://fcm.googleapis.com/b', activeAlertIds: ['rain_x'], sentAlertIds: ['rain_x'] },
  ]));

  const after = disk.current();
  assert.equal(after.subs.length, 1);
  assert.equal(after.subs[0].endpoint, 'https://fcm.googleapis.com/b');
  assert.equal(after.subs[0].latitude, 46.1);
  assert.deepEqual(after.subs[0].lastAlertIds, ['rain_x']);
});

test('lastAlertIds: ID solo per invii riusciti o gia noti; falliti ritentati', () => {
  const store = { subs: [sub('e1', { lastAlertIds: ['known'] })] };
  applyPollResults(store, [{
    endpoint: 'e1',
    activeAlertIds: ['known', 'sent', 'failed'],
    sentAlertIds: ['sent'],
    dead: false,
    failed: true,
  }]);
  assert.deepEqual(store.subs[0].lastAlertIds, ['known', 'sent']); // 'failed' fuori: retry
  assert.equal(store.subs[0].failureCount, 1);

  // Poll successivo: 'failed' ora consegnata, 'known' non piu attiva.
  applyPollResults(store, [{
    endpoint: 'e1',
    activeAlertIds: ['sent', 'failed'],
    sentAlertIds: ['failed'],
    dead: false,
    failed: false,
  }]);
  assert.deepEqual(store.subs[0].lastAlertIds, ['sent', 'failed']);
  assert.equal(store.subs[0].failureCount, 0);
});

test('dead 404/410 rimuove; zona senza delta lascia tutto intatto', () => {
  const store = { subs: [sub('e1', { lastAlertIds: ['x'] }), sub('e2', { lastAlertIds: ['y'] })] };
  const { removed } = applyPollResults(store, [
    { endpoint: 'e1', activeAlertIds: [], sentAlertIds: [], dead: true },
    // e2: nessun risultato (check zona fallito) -> intatta
  ]);
  assert.equal(removed, 1);
  assert.equal(store.subs.length, 1);
  assert.deepEqual(store.subs[0].lastAlertIds, ['y']);
});

test('mutate serializza: mutazioni concorrenti non si sovrascrivono', async () => {
  const disk = memoryStore({ subs: [] });
  const store = createSubscriptionStore(disk);
  await Promise.all([
    store.mutate((fresh) => upsertSubscription(fresh, sub('e1'))),
    store.mutate((fresh) => upsertSubscription(fresh, sub('e2'))),
    store.mutate((fresh) => upsertSubscription(fresh, sub('e3'))),
  ]);
  assert.equal(disk.current().subs.length, 3);
  // Un errore in una mutazione non avvelena la coda ne' salva a meta'.
  await assert.rejects(store.mutate(() => { throw new Error('boom'); }));
  await store.mutate((fresh) => upsertSubscription(fresh, sub('e4')));
  assert.equal(disk.current().subs.length, 4);
});

test('potatura: eta, fallimenti consecutivi, legacy senza data', () => {
  const now = Date.parse('2026-12-28T00:00:00Z');
  const store = {
    subs: [
      sub('fresh', { updatedAt: '2026-12-01T00:00:00Z' }),
      sub('old', { updatedAt: '2025-01-01T00:00:00Z' }),
      sub('failing', { updatedAt: '2026-12-01T00:00:00Z', failureCount: 10 }),
      sub('legacy', { updatedAt: undefined }),
    ],
  };
  const pruned = pruneSubscriptions(store, { now, maxAgeMs: 180 * 86400000, maxFailures: 10 });
  assert.equal(pruned, 2);
  assert.deepEqual(store.subs.map((s) => s.endpoint), ['fresh', 'legacy']);
  // Disattivabile con 0.
  const store2 = { subs: [sub('old', { updatedAt: '2020-01-01T00:00:00Z', failureCount: 99 })] };
  assert.equal(pruneSubscriptions(store2, { now, maxAgeMs: 0, maxFailures: 0 }), 0);
});

test('upsert: tetto rispettato, potatura libera posto, update preserva lastAlertIds', () => {
  const now = Date.parse('2026-12-28T00:00:00Z');
  const store = {
    subs: [
      sub('old', { updatedAt: '2025-01-01T00:00:00Z' }),
      sub('e1', { updatedAt: '2026-12-01T00:00:00Z', lastAlertIds: ['x'], failureCount: 3 }),
    ],
  };
  // Tetto 2 ma 'old' viene potato: il nuovo entra.
  const created = upsertSubscription(store, sub('e2', { updatedAt: '2026-12-28T00:00:00Z' }),
    { maxSubscriptions: 2, now, maxAgeMs: 180 * 86400000, maxFailures: 10 });
  assert.deepEqual(created, { ok: true, created: true });
  // Ora pieno davvero.
  const full = upsertSubscription(store, sub('e3', { updatedAt: '2026-12-28T00:00:00Z' }),
    { maxSubscriptions: 2, now, maxAgeMs: 180 * 86400000, maxFailures: 10 });
  assert.deepEqual(full, { ok: false, reason: 'full' });
  // Update di endpoint noto: sempre ammesso, lastAlertIds preservati.
  const updated = upsertSubscription(store, sub('e1', { latitude: 47, updatedAt: '2026-12-28T00:00:00Z' }),
    { maxSubscriptions: 2, now, maxAgeMs: 180 * 86400000, maxFailures: 10 });
  assert.deepEqual(updated, { ok: true, created: false });
  const e1 = store.subs.find((s) => s.endpoint === 'e1');
  assert.equal(e1.latitude, 47);
  assert.deepEqual(e1.lastAlertIds, ['x']);
  assert.equal(e1.failureCount, 0);
});
