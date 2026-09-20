import { describe, it, expect } from 'vitest';
import { estimateJevCostUsd, formatUsd, JEV_DEFAULT_PRICE_PER_MTOK } from './jevCost.js';

describe('estimateJevCostUsd', () => {
  it('stima il costo dei soli token di input', () => {
    expect(estimateJevCostUsd(1_000_000)).toBeCloseTo(JEV_DEFAULT_PRICE_PER_MTOK, 10);
    expect(estimateJevCostUsd(884)).toBeCloseTo((884 / 1_000_000) * 0.042, 10);
  });

  it('N/D se i token non sono disponibili o non validi', () => {
    expect(estimateJevCostUsd(null)).toBeNull();
    expect(estimateJevCostUsd(undefined)).toBeNull();
    expect(estimateJevCostUsd(-1)).toBeNull();
    expect(estimateJevCostUsd('1000')).toBeNull();
  });

  it('usa un prezzo configurabile', () => {
    expect(estimateJevCostUsd(1_000_000, 1)).toBe(1);
  });
});

describe('formatUsd', () => {
  it('formatta e usa N/D quando manca il dato', () => {
    expect(formatUsd(null)).toBe('N/D');
    expect(formatUsd(0)).toBe('$0.000000');
    expect(formatUsd(0.000042)).toBe('$0.000042');
    expect(formatUsd(0.5)).toBe('$0.5000');
  });
});
