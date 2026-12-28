import React from 'react';
import { RefreshCw, CloudOff } from 'lucide-react';

/**
 * Rete di sicurezza dell'app: se un componente lancia un errore in render,
 * l'utente vede una schermata coerente invece di un foglio bianco/nero.
 * - NON tocca localStorage: preferiti, posizioni e impostazioni restano intatti
 * - logga solo in sviluppo (in produzione nessuno stack finisce all'utente)
 * - un tap ricarica l'app ripartendo dallo stato salvato
 */
/**
 * Boundary di SEZIONE: un errore in una sezione sotto la Home (es. la mappa
 * lazy che monta allo scorrimento, o il suo chunk che non si scarica dopo un
 * deploy) non deve uccidere tutta l'app con la schermata globale. Mostra un
 * fallback compatto con riprova; il resto della pagina resta usabile.
 */
export class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, attempt: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env?.DEV) {
      console.error(`Errore sezione ${this.props.name || ''}:`, error, info?.componentStack);
    }
  }

  handleRetry = () => {
    // Il genitore puo' ricreare il componente lazy: React.lazy cachea la
    // promise rigettata, rimontare lo stesso componente non ritenta il fetch.
    this.props.onRetry?.();
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render() {
    const { error, attempt } = this.state;
    if (!error) {
      // key sull'attempt: al riprova i figli lazy rimontano da zero
      return <React.Fragment key={attempt}>{this.props.children}</React.Fragment>;
    }
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="liquid-glass rounded-2xl sm:rounded-3xl p-5 flex flex-col items-center gap-3 text-center" role="alert">
        <CloudOff size={22} className="text-sky-300" />
        <p className="text-xs sm:text-sm text-slate-200 font-bold">
          {this.props.name ? `Sezione ${this.props.name} non disponibile` : 'Sezione non disponibile'} al momento.
          Il resto delle previsioni resta visibile.
        </p>
        <button type="button" onClick={this.handleRetry} className="ds-btn-primary">
          <RefreshCw size={15} />
          Riprova
        </button>
      </div>
    );
  }
}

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
