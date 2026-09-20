import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { computeAgreement, describeDispersion } from '../services/consensus';
import { MODEL_AGREEMENT_LABELS, SEVERE_WEATHER_RISK_LABELS } from '../types/jev';

/**
 * Il consenso in una riga, ma ESPLICITO: non solo "affidabile 78%", anche
 * quanti modelli concordano e quanto e' dispersa la previsione.
 * Tutto da dati reali del motore (mai inventati): se mancano, si mostra meno.
 *
 * Se e' disponibile la decisione del motore (Jev o fallback statistico),
 * confidence/accordo/rischio arrivano da li'; altrimenti si usano i valori
 * gia' calcolati dal motore statistico. Nessun componente duplicato.
 */
export default function ConsensusStrip({ confidence, current, sourceCount = 0, decision = null, onOpen }) {
  const score = decision?.forecast_confidence != null
    ? Math.round(decision.forecast_confidence * 100)
    : (confidence?.score ?? 0);
  const sources = sourceCount || 0;

  const tone = score >= 80
    ? { label: 'Affidabilita alta', pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40', dot: 'bg-emerald-400' }
    : score >= 65
      ? { label: 'Abbastanza affidabile', pill: 'bg-amber-500/20 text-amber-200 border-amber-400/40', dot: 'bg-amber-400' }
      : { label: 'Previsione incerta', pill: 'bg-rose-500/20 text-rose-200 border-rose-400/40', dot: 'bg-rose-400' };

  const agreement = computeAgreement(current);
  const dispersion = describeDispersion(current?.tempStdDev);
  const agreementLabel = decision ? MODEL_AGREEMENT_LABELS[decision.model_agreement] : null;
  const riskLabel = decision ? SEVERE_WEATHER_RISK_LABELS[decision.severe_weather_risk] : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full liquid-glass rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 text-left transition active:scale-[0.99]"
      aria-label={`${tone.label}${score ? `, ${score}%` : ''}. ${agreementLabel ? `Accordo modelli ${agreementLabel}. ` : agreement ? agreement.label + '. ' : ''}Tocca per i dettagli tecnici.`}
    >
      <div className="flex items-center gap-2.5">
        <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
          <ShieldCheck size={17} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-xs sm:text-sm font-black text-white truncate">
            {tone.label}
          </span>
          {agreementLabel ? (
            <span className="block text-[11px] text-slate-300 truncate">
              Accordo modelli: {agreementLabel}
            </span>
          ) : agreement ? (
            <span className="block text-[11px] text-slate-300 truncate">
              {agreement.label}
            </span>
          ) : (
            <span className="block text-[11px] text-slate-300 truncate">
              {sources ? `${sources} fonti nel consenso` : 'Analisi dei modelli in corso'}
            </span>
          )}
        </span>
        <span className={`flex items-center gap-1.5 text-[10px] font-black uppercase px-2 py-1 rounded-full border flex-shrink-0 ${tone.pill}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
          {score > 0 ? `${score}%` : '\u2026'}
        </span>
        <span aria-hidden="true" className="text-slate-400 font-black flex-shrink-0">&#8250;</span>
      </div>

      {/* Dispersione: spiega PERCHE' la previsione e' (in)affidabile */}
      {dispersion && (
        <p className="mt-2 pl-[44px] text-[11px] text-slate-400">
          Dispersione <strong className="text-slate-200">{dispersion.level}</strong>
          {current?.tempStdDev !== undefined ? ` (\u00b1${current.tempStdDev.toFixed(1)}\u00b0C)` : ''}
          {' \u00b7 '}{dispersion.hint}
        </p>
      )}

      {/* Rischio meteo (dal motore decisionale): richiesto dalla UI */}
      {riskLabel && (
        <p className="mt-1 pl-[44px] text-[11px] text-slate-400">
          Rischio meteo: <strong className="text-slate-200">{riskLabel}</strong>
          {decision?.anomaly ? ' \u00b7 anomalia rilevata' : ''}
        </p>
      )}
    </button>
  );
}
