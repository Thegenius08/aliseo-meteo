// Matematica del contrasto WCAG 2.2 — usata per verificare che il testo
// resti leggibile sopra i materiali Liquid Glass su qualunque sfondo.

/** Luminanza relativa di un colore sRGB [r,g,b] (0-255). */
export function luminance([r, g, b]) {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Rapporto di contrasto WCAG tra due colori sRGB (1..21). */
export function wcagContrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Composita `top` (con alpha) sopra `bottom`: alpha compositing in sRGB. */
export function compositeOver(bottom, top, alpha) {
  return bottom.map((c, i) => Math.round(top[i] * alpha + c * (1 - alpha)));
}

/** Colore effettivo di un testo (anche con alpha) sopra un fondo. */
export function textOn(base, [r, g, b, a = 1]) {
  return base.map((c, i) => Math.round([r, g, b][i] * a + c * (1 - a)));
}

/** Soglie WCAG: AA = 4.5:1 per testo normale, 3:1 per testo grande. */
export const AA = 4.5;
export const AA_LARGE = 3;
