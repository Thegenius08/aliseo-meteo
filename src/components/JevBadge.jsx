import React from 'react';

// Badge JEV: mostrato SOLO quando la calibrazione ha realmente elaborato la
// previsione (advanced.diagnostics.jev.applied === true). Il chiamante decide
// con shouldShowJevBadge(): qui nessuna logica, solo presentazione discreta.
export default function JevBadge({ latencyMs = null, long = false }) {
  const title = latencyMs !== null && latencyMs !== undefined
    ? `Previsione elaborata con JEV in ${latencyMs} ms`
    : 'Previsione elaborata con JEV';
  if (long) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-black"
        title={title}
      >
        <span aria-hidden="true">✦</span>
        <span>Previsione elaborata con JEV</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-black"
      title={title}
    >
      <span aria-hidden="true">✦</span>
      <span>JEV</span>
    </span>
  );
}
