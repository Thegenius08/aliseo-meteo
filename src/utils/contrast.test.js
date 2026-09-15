import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { wcagContrast, compositeOver, textOn, AA } from './contrast.js';

// Legge il CSS REALE: così il test fallisce se qualcuno schiarisce il vetro
// o abbassa l'opacità del testo, senza dover aggiornare numeri a mano.
const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');

/** Estrae un token da :root (es. --glass-tint: 9, 14, 26;) */
function readRootToken(name) {
  const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`token ${name} non trovato nel CSS`);
  return m[1].trim();
}

/** Tutti gli alpha di tinta usati dai materiali: rgba(var(--glass-tint), X) */
function readTintAlphas() {
  return [...css.matchAll(/rgba\(var\(--glass-tint\),\s*([\d.]+)\)/g)]
    .map((m) => Number(m[1]))
    .filter((v) => !Number.isNaN(v));
}

const tint = readRootToken('--glass-tint')
  .split(',')
  .map((v) => Number(v.trim()));
const ink2 = Number(readRootToken('--glass-ink-2').match(/[\d.]+(?=\))/)?.[0] ?? 1);
const ink3 = Number(readRootToken('--glass-ink-3').match(/[\d.]+(?=\))/)?.[0] ?? 1);

// Gli sfondi più CHIARI dell'app (bg-weather-*): il caso peggiore per il testo
const BRIGHT_BACKGROUNDS = [
  [96, 165, 250],  // cielo alto
  [56, 189, 248],  // azzurro
  [235, 226, 160], // riflesso dorato
  [251, 146, 60],  // tramonto
];

describe('token del vetro letti dal CSS reale', () => {
  it('la tinta è scura (garantisce contrasto al testo bianco)', () => {
    for (const channel of tint) {
      expect(channel).toBeLessThanOrEqual(40);
    }
  });

  it('i materiali hanno una tinta sufficientemente opaca', () => {
    const alphas = readTintAlphas();
    expect(alphas.length).toBeGreaterThanOrEqual(4); // glass, card, pill, glow
    for (const a of alphas) {
      // Sotto 0.5 il testo secondario non passerebbe AA sugli sfondi chiari
      expect(a).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('il testo secondario e meta sono abbastanza opachi', () => {
    expect(ink2).toBeGreaterThanOrEqual(0.8);
    expect(ink3).toBeGreaterThanOrEqual(0.75);
  });
});

describe('contrasto WCAG del testo sul vetro', () => {
  it('il testo primario (bianco) passa AAA sul cielo e AA sul caso peggiore', () => {
    for (const alpha of readTintAlphas()) {
      // Cielo azzurro = sfondo più comune dell'app: qui pretendiamo AAA (7:1)
      const skyBase = compositeOver([56, 189, 248], tint, alpha);
      expect(wcagContrast([255, 255, 255], skyBase)).toBeGreaterThanOrEqual(7);

      // Caso peggiore (riflesso dorato): AA, che è il requisito reale
      for (const bg of BRIGHT_BACKGROUNDS) {
        const base = compositeOver(bg, tint, alpha);
        expect(wcagContrast([255, 255, 255], base)).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('il testo secondario passa AA su ogni sfondo', () => {
    for (const alpha of readTintAlphas()) {
      for (const bg of BRIGHT_BACKGROUNDS) {
        const base = compositeOver(bg, tint, alpha);
        const color = textOn(base, [255, 255, 255, ink2]);
        expect(wcagContrast(color, base)).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('il testo meta passa AA su ogni sfondo', () => {
    for (const alpha of readTintAlphas()) {
      for (const bg of BRIGHT_BACKGROUNDS) {
        const base = compositeOver(bg, tint, alpha);
        const color = textOn(base, [255, 255, 255, ink3]);
        expect(wcagContrast(color, base)).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('il fondo del vetro non contiene più un gradiente bianco forte', () => {
    // Il vecchio .liquid-glass usava un gradiente 135deg con bianco 0.22 → 0.06:
    // su sfondo chiaro il testo bianco scendeva a 1.58:1 (invisibile).
    // Ora il fondo dev'essere la tinta scura + al più un riflesso molto tenue.
    const block = css.match(/\.liquid-glass\s*\{([^}]*)\}/)?.[1] ?? '';
    // Solo la dichiarazione `background`, non i bordi (che sono bianchi tenui)
    const background = block.match(/background:\s*([^;]+);/)?.[1] ?? '';
    expect(background).toContain('rgba(var(--glass-tint)');
    // Nessun bianco con alpha >= 0.14 nel FONDO del vetro (solo riflesso tenue)
    const whites = [...background.matchAll(/rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    for (const a of whites) {
      expect(a).toBeLessThan(0.14);
    }
  });
});
