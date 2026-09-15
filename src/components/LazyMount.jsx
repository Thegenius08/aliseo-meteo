import React, { useEffect, useRef, useState } from 'react';

/**
 * Monta i figli solo quando il contenitore entra (quasi) nel viewport.
 * Serve a non avviare Leaflet, le tile, il radar, i timer e i canvas
 * della mappa finché l'utente non scorre davvero fino a lì.
 * Fallback: se IntersectionObserver non esiste, monta subito (mai bloccare).
 */
export default function LazyMount({ children, placeholderHeight = 320, rootMargin = '400px' }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setShow(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);

  return (
    <div ref={ref}>
      {show ? (
        children
      ) : (
        // Segnaposto della stessa altezza: nessun salto di layout (CLS 0)
        <div
          className="liquid-glass rounded-2xl sm:rounded-3xl animate-pulse"
          style={{ height: placeholderHeight }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
