import { describe, it, expect } from 'vitest';
import { splitPeriods, rollingWindows, windowsAreDisjoint } from './rollingValidation.js';

const items = Array.from({ length: 10 }, (_, i) => `d${i}`);

describe('splitPeriods', () => {
  it('separa training/validation/test rispettando l\'ordine', () => {
    const { train, validation, test } = splitPeriods(items, { train: 0.6, validation: 0.2 });
    expect(train).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5']);
    expect(validation).toEqual(['d6', 'd7']);
    expect(test).toEqual(['d8', 'd9']);
  });

  it('gestisce serie vuote', () => {
    expect(splitPeriods([], {})).toEqual({ train: [], validation: [], test: [] });
  });
});

describe('rollingWindows', () => {
  it('produce finestre train/validation/test disjoint', () => {
    const windows = rollingWindows(items, { trainSize: 4, validationSize: 2, testSize: 2, step: 2 });
    expect(windows.length).toBeGreaterThan(0);
    expect(windowsAreDisjoint(windows)).toBe(true);
    for (const w of windows) {
      expect(w.train).toHaveLength(4);
      expect(w.validation).toHaveLength(2);
      expect(w.test).toHaveLength(2);
    }
  });

  it('non produce finestre se i dati sono insufficienti', () => {
    expect(rollingWindows(items, { trainSize: 20, validationSize: 5 })).toEqual([]);
  });
});
