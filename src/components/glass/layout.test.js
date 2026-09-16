import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Legge il CSS REALE del sistema vetro: se qualcuno reintroduce una regola
// che sposta o ridimensiona i riquadri (il bug "si allungano o si
// rimpiccioliscono"), questi test falliscono prima dell'utente.
const css = fs.readFileSync(
  path.resolve(process.cwd(), 'src/components/glass/liquid-glass.css'),
  'utf8',
);

/** Blocchi `selettore { dichiarazioni }` di primo livello (no nesting). */
function blocks() {
  // Via i commenti: contengono parole come "border-radius" e falserebbero i test.
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return clean.split('}').map((b) => b.trim()).filter(Boolean);
}

describe('contratto anti-layout-shift del vetro', () => {
  it('lo speculare è registrato come @property (moto fluido, mai salti)', () => {
    expect(css).toMatch(/@property\s+--glass-sheen-x/);
  });

  it('niente pseudo-elementi sovradimensionati (inset negativi)', () => {
    expect(css).not.toMatch(/inset:\s*-\d/);
  });

  it('niente translateY sugli hover: i riquadri non saltano più', () => {
    expect(css).not.toMatch(/translateY\(\s*-/);
  });

  it('niente override dei raggi dei componenti (solo pill/cerchi intrinseci)', () => {
    for (const b of blocks()) {
      const m = b.match(/border-radius:\s*([^;]+);/);
      if (!m) continue;
      const value = m[1].trim();
      // Ammessi: eredità del raggio, pill e cerchi dei NUOVI componenti
      // (forma loro propria, identica in ON e OFF: nessuno shift al toggle).
      expect(
        ['inherit', '999px', '50%', '14px'].includes(value),
        `raggio vietato "${value}" in: ${b.slice(0, 90)}…`,
      ).toBe(true);
    }
  });

  it('border con spessore solo sui NUOVI bottoni (mai sui componenti esistenti)', () => {
    for (const b of blocks()) {
      if (!/border\s*:\s*1px\s+solid/.test(b)) continue;
      const selector = b.split('{')[0] ?? '';
      expect(
        selector.includes('lg-btn'),
        `spessore bordo vietato in: ${selector.slice(0, 100)}…`,
      ).toBe(true);
    }
  });

  it('overflow imposto solo dentro i NUOVI bottoni (mai clipping ai riquadri)', () => {
    for (const b of blocks()) {
      if (!/overflow\s*:\s*hidden/.test(b)) continue;
      const selector = b.split('{')[0] ?? '';
      expect(
        selector.includes('lg-btn'),
        `overflow vietato in: ${selector.slice(0, 100)}…`,
      ).toBe(true);
    }
  });

  it('niente animazioni infinite con filter (repaint continuo)', () => {
    expect(css).not.toMatch(/@keyframes\s+lg-hero-breathe/);
    expect(css).not.toMatch(/animation:\s*lg-hero-breathe/);
  });

  it('la lente-sfondo resta dietro al contenuto (mai sopra i testi)', () => {
    const block = blocks().find((b) =>
      /(^|,\s*)html\[data-lg-effective="glass"\] \.lg-hero__lens\s*\{/.test(b),
    );
    expect(block, 'blocco .lg-hero__lens assente dal CSS').toBeTruthy();
    expect(block).toMatch(/z-index:\s*-1/);
  });

  it('position sui componenti vetro solo con guardia :not(.fixed)', () => {
    // Regressione del menu mobile: `position: relative` con specificità
    // superiore a Tailwind vince su `.fixed` e il pannello menu diventa
    // un blocco in-flow da 272px dentro la navbar. Esentati: pseudo-elementi
    // (::before/::after, devono essere absolute) e layer interni dedicati.
    const targets = ['surface', 'card', 'hero', 'pill', 'toolbar', 'control', 'btn'];
    for (const b of blocks()) {
      const idx = b.indexOf('{');
      if (idx === -1) continue;
      const selector = b.slice(0, idx);
      if (selector.includes('::')) continue;
      const decl = b.slice(idx + 1);
      if (!/position\s*:\s*(relative|absolute|fixed|sticky)/.test(decl)) continue;
      const hitsComponent = targets.some((t) => new RegExp(`\\.lg-${t}(?![\\w-])`).test(selector));
      if (!hitsComponent) continue;
      expect(
        /:not\(\.fixed\)/.test(selector),
        `position senza guardia in: ${selector.slice(0, 120)}…`,
      ).toBe(true);
    }
  });

  it('mai regole sui figli diretti che ne cambiano position (rompono gli absolute)', () => {
    // Regressione del "mega rettangolo": un `> * { position: relative }`
    // strappa i layer decorativi absolute nel flusso (due glow w-80
    // diventano 640px di spazio fantasma). Gli strati ottici stanno
    // a z-index negativo: ai figli non si tocca nulla.
    for (const b of blocks()) {
      const selector = b.split('{')[0] ?? '';
      if (!selector.includes('> *')) continue;
      const declarations = b.slice(b.indexOf('{') + 1);
      expect(
        /position\s*:/.test(declarations),
        `position sui figli diretti vietata in: ${selector.slice(0, 100)}…`,
      ).toBe(false);
    }
  });
});
