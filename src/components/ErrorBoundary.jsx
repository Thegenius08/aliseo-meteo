import React from 'react';
import { RefreshCw, CloudOff } from 'lucide-react';

/**
 * Rete di sicurezza dell'app: se un componente lancia un errore in render,
 * l'utente vede una schermata coerente invece di un foglio bianco/nero.
 * - NON tocca localStorage: preferiti, posizioni e impostazioni restano intatti
 * - logga solo in sviluppo (in produzione nessuno stack finisce all'utente)
 * - un tap ricarica l'app ripartendo dallo stato salvato
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Solo in dev: in produzione evitiamo rumore e non esponiamo stack
    if (import.meta.env?.DEV) {
      console.error('Errore applicazione:', error, info?.componentStack);
    }
  }

  handleReload = () => {
    try {
      window.location.reload();
    } catch {
      // se anche il reload fallisce, lo stato resta visibile e leggibile
    }
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div
        className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 p-6 text-center bg-slate-950"
        role="alert"
      >
        <div className="w-14 h-14 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center">
          <CloudOff size={26} />
        </div>
        <h1 className="text-lg sm:text-xl font-black text-white">
          Qualcosa è andato storto
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 max-w-sm leading-relaxed">
          Le tue località preferite e le impostazioni sono al sicuro. Ricarica
          l&apos;app per continuare da dove eri.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          className="ds-btn-primary"
        >
          <RefreshCw size={15} />
          Ricarica l&apos;app
        </button>
      </div>
    );
  }
}
