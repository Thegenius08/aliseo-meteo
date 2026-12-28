import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import useLockBodyScroll from '../hooks/useLockBodyScroll';

/**
 * Bottom sheet stile nativo: il secondo livello dell'app.
 * Home → tap → sheet. Niente pagine tecniche separate.
 */
export default function Sheet({ open, onClose, title, subtitle, icon, children, wide = false }) {
  useLockBodyScroll(open);
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return undefined;
    // Ricorda il trigger per ripristinare il focus alla chiusura.
    const previouslyFocused = document.activeElement;
    const t = setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e) => {
      if (e.key === 'Escape') { onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      // Focus trap: Tab resta dentro il dialog.
      const focusables = panelRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      const visible = [...focusables].filter((el) => !el.disabled && el.offsetParent !== null);
      if (visible.length === 0) return;
      const first = visible[0];
      const last = visible[visible.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="presentation" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in" aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-auto w-full ${wide ? 'max-w-3xl' : 'max-w-2xl'} max-h-[92dvh] overflow-y-auto custom-scrollbar lg-surface bg-slate-950/95 backdrop-blur-2xl border-t border-x border-white/20 rounded-t-[28px] shadow-2xl animate-sheet-up px-4 sm:px-6 pt-2 pb-[max(env(safe-area-inset-bottom,0px),1.25rem)]`}
        >
          <div className="pt-2 pb-1 flex justify-center" aria-hidden="true">
            <span className="w-10 h-1.5 rounded-full bg-white/25" />
          </div>
          <div className="flex items-center gap-3 py-2">
            {icon}
            <div className="flex-1 min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white truncate">{title}</h2>
              {subtitle ? <p className="text-xs text-slate-400 truncate">{subtitle}</p> : null}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={`Chiudi ${title}`}
              className="p-2 rounded-full bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center flex-shrink-0"
            >
              <X size={18} />
            </button>
          </div>
          <div className="pb-2">{children}</div>
        </div>
      </div>
    </div>
  );
}
