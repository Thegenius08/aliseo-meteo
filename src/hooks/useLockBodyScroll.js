import { useEffect } from 'react';

// Contatore globale: più modali aperti insieme non sbloccano lo sfondo a vicenda
let lockCount = 0;

/**
 * Blocca lo scroll della pagina dietro al modale mentre è aperto.
 * Senza, su telefono il gesto di scroll finisce alla pagina sotto e
 * il contenuto del modale sembra "non scrollabile".
 */
export default function useLockBodyScroll(active) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    lockCount += 1;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    // Compensa la scrollbar su desktop per evitare il salto laterale
    const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarW > 0) document.body.style.paddingRight = `${scrollbarW}px`;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = prevOverflow;
        document.body.style.paddingRight = prevPaddingRight;
      }
    };
  }, [active]);
}
