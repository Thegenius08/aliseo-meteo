import { describe, it, expect, beforeEach, vi } from 'vitest';

// localStorage finto, azzerato tra i test
const store = new Map();
const fakeStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
vi.stubGlobal('localStorage', fakeStorage);

const storage = await import('./storage.js');

beforeEach(() => store.clear());

describe('primitive sicure', () => {
  it('legge e scrive stringhe', () => {
    storage.writeString('k', 'v');
    expect(storage.readString('k')).toBe('v');
  });

  it('readString ritorna null se assente', () => {
    expect(storage.readString('manca')).toBeNull();
  });

  it('booleani: solo "true" esatto vale true', () => {
    storage.writeBool('b', true);
    expect(storage.readBool('b', false)).toBe(true);
    storage.writeString('b', 'yes');
    expect(storage.readBool('b', false)).toBe(false);
    expect(storage.readBool('assente', true)).toBe(true);
  });
});

describe('JSON con validazione', () => {
  it('legge JSON valido', () => {
    storage.writeJSON('j', { a: 1 });
    expect(storage.readJSON('j', null)).toEqual({ a: 1 });
  });

  it('JSON corrotto -> default E voce rimossa', () => {
    storage.writeString('j', '{rotto');
    expect(storage.readJSON('j', { safe: true })).toEqual({ safe: true });
    expect(storage.readString('j')).toBeNull(); // pulita, non avvelena
  });

  it('dato che non passa il validatore -> default', () => {
    storage.writeJSON('j', { name: 123 });
    const isValid = (v) => typeof v?.name === 'string';
    expect(storage.readJSON('j', { name: 'default' }, isValid)).toEqual({ name: 'default' });
  });

  it('non condivide il default tra letture (nessun aliasing)', () => {
    const fallback = { list: [] };
    const a = storage.readJSON('manca', fallback);
    a.list.push('x');
    const b = storage.readJSON('manca', fallback);
    expect(b.list).toEqual([]);
  });
});

describe('registry preferenze (impostazioni future)', () => {
  it('valida e rifiuta valori non ammessi', () => {
    storage.definePreference('test_unit', 'C', (v) => v === 'C' || v === 'F');
    storage.setPreference('test_unit', 'F');
    expect(storage.getPreference('test_unit')).toBe('F');
    storage.setPreference('test_unit', 'Kelvin'); // rifiutato
    expect(storage.getPreference('test_unit')).toBe('F');
  });

  it('valore corrotto -> default e pulizia', () => {
    storage.definePreference('test_unit2', 'C', (v) => v === 'C' || v === 'F');
    storage.writeString('test_unit2', 'Kelvin');
    expect(storage.getPreference('test_unit2')).toBe('C');
    expect(storage.readString('test_unit2')).toBeNull();
  });
});

describe('chiavi storiche non rinominate (compatibilità utenti)', () => {
  it('mantiene i nomi chiave originali', () => {
    expect(storage.KEYS.FAVORITES).toBe('meteo_consensus_favorites_v3');
    expect(storage.KEYS.ACTIVE_LOCATION).toBe('meteo_active_location_v3');
    expect(storage.KEYS.UNIT).toBe('meteo_unit');
    expect(storage.KEYS.A11Y_SETTINGS).toBe('meteo_a11y_settings_v1');
  });
});
