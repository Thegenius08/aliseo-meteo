import React from 'react';
import { useLiquidGlass } from './LiquidGlassProvider.jsx';
import { LiquidLens, LensBackdrop, themeTint, lensOptics } from './engine.jsx';

function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

/**
 * Layer interno sopra `@samasante/liquid-glass` (che vive solo in engine.jsx).
 *
 * Livelli di materiale:
 * - 'prominent' → lente REALE della libreria (rifrazione live dove
 *   supportata): hero, CTA chiave. Poche istanze, elementi content-sized.
 * - 'regular' / 'subtle' → frost CSS dello stesso sistema (leggero, anche
 *   su pannelli larghi dove la libreria sconsiglia la lente).
 * Con vetro disattivato tutto degrada a superfici solide (contrasto AA).
 */

function useLensProps(level, opticsLevel) {
  const { weatherTheme, intensity, useLensLevel } = useLiquidGlass();
  const enabled = useLensLevel(level);
  return {
    enabled,
    tint: themeTint(weatherTheme),
    optics: lensOptics(opticsLevel, intensity),
  };
}

/**
 * Guardia locale della lente: se il motore grafico lancia in render, qui
 * si spegne solo la lente (null → frost CSS) invece di bucare l'hero.
 */
class LensGuard extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/** Superficie base (livello regular). */
export function LiquidGlassSurface({ as: Tag = 'div', level = 'regular', className, children, ...rest }) {
  const lens = useLensProps(level, 'control');
  if (level === 'prominent') {
    return (
      <LiquidLens enabled={lens.enabled} as={Tag} className={cx('lg-surface', className)} tint={lens.tint} optics={lens.optics} {...rest}>
        {children}
      </LiquidLens>
    );
  }
  return (
    <Tag className={cx('lg-surface', className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Card: regular | subtle (frost) | prominent (lente-sfondo reale). */
export function LiquidGlassCard({
  as: Tag = 'section',
  level = 'regular',
  variant = 'default',
  className,
  children,
  ...rest
}) {
  const lens = useLensProps(level, 'prominent');
  if (level === 'prominent') {
    // Contenuto FUORI dalla lente (sibling sopra): attraversa zero filtri.
    return (
      <Tag className={cx('lg-hero', lens.enabled && 'lg-has-lens', className)} {...rest}>
        {lens.enabled ? (
          <LensGuard>
            <LensBackdrop tint={lens.tint} optics={lens.optics} className="lg-hero__lens" />
          </LensGuard>
        ) : (
          <span aria-hidden="true" className="lg-hero__sheen" />
        )}
        {children}
      </Tag>
    );
  }
  return (
    <Tag
      className={cx('lg-card', (variant === 'subtle' || level === 'subtle') && 'lg-card--subtle', className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Card protagonista: sempre livello prominent (lente reale). */
export function LiquidGlassHero({ as: Tag = 'section', className, children, ...rest }) {
  return (
    <LiquidGlassCard as={Tag} level="prominent" className={className} {...rest}>
      {children}
    </LiquidGlassCard>
  );
}

/**
 * Bottone: icon | regular | prominent | pill (+ secondary alias).
 * prominent = lente reale + contrasto pieno; gli altri frost leggero.
 */
export function LiquidGlassButton({
  as: Tag = 'button',
  variant = 'regular',
  className,
  children,
  ...rest
}) {
  const lens = useLensProps(variant === 'prominent' ? 'prominent' : 'regular', 'control');
  const map = {
    regular: 'lg-btn',
    secondary: 'lg-btn lg-btn--secondary',
    prominent: 'lg-btn lg-btn--prominent',
    icon: 'lg-btn lg-btn--icon',
    pill: 'lg-btn lg-btn--pill',
  };
  if (variant === 'prominent') {
    // CTA corte: testo dentro la lente, spostamento in px minimo.
    return (
      <LiquidLens enabled={lens.enabled} as={Tag} className={cx(map.prominent, className)} tint={lens.tint} optics={lens.optics} {...rest}>
        {children}
      </LiquidLens>
    );
  }
  return (
    <Tag className={cx(map[variant] || map.regular, className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Pill flottante (frost): unità, cerca, badge, chip di stato. */
export function LiquidGlassPill({ as: Tag = 'span', className, children, ...rest }) {
  return (
    <Tag className={cx('lg-pill', className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Toolbar/header (frost): i pannelli larghi non usano la lente. */
export function LiquidGlassToolbar({ as: Tag = 'div', className, children, ...rest }) {
  return (
    <Tag className={cx('lg-toolbar', className)} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Controllo discreto (frost): search, selettori, zoom mappa, radar, legenda.
 * La mappa resta protagonista: niente pannelloni sopra.
 */
export function LiquidGlassControl({ as: Tag = 'div', className, children, ...rest }) {
  return (
    <Tag className={cx('lg-control', className)} {...rest}>
      {children}
    </Tag>
  );
}

// Alias storici: il resto dell'app continua a funzionare senza modifiche.
export const LiquidGlass = LiquidGlassSurface;
export const GlassCard = LiquidGlassCard;
export const GlassHero = LiquidGlassHero;
export const GlassButton = LiquidGlassButton;
export const GlassPill = LiquidGlassPill;
export const GlassToolbar = LiquidGlassToolbar;
export const GlassControl = LiquidGlassControl;

export default LiquidGlassSurface;
