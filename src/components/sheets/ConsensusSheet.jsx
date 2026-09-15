import React, { Suspense, lazy } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import Sheet from '../Sheet';
import ConsensusGauge from '../ConsensusGauge';
import ModelComparison from '../ModelComparison';
import ReliabilityStrip from '../ReliabilityStrip';
import { computeAgreement, describeDispersion, disagreementList } from '../../services/consensus';

// I grafici restano in un chunk separato: lo sheet è l'unico posto che li usa
const ForecastCharts = lazy(() => import('../ForecastCharts'));

function ChartsFallback() {
  return (
    <div className="liquid-glass rounded-2xl p-6 flex items-center justify-center" role="status">
      <span className="text-xs text-slate-300 font-bold">Caricamento grafici…</span>
    </div>
  );
}

/**
 * Livello tecnico del consenso: perché la previsione è (in)affidabile.
 * Tutti i numeri arrivano dal motore: qui si spiegano soltanto.
 */
export default function ConsensusSheet({
  open,
  onClose,
  current,
  daily,
  hourly,
  unit,
  sourceCount,
  onOpenInfo,
}) {
  const agreement = computeAgreement(current);
  const dispersion = describeDispersion(current?.tempStdDev);
  const disagreements = disagreementList(current);
  const score = current?.confidence?.score;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={sourceCount ? `Consenso su ${sourceCount} fonti` : 'Consenso modelli'}
      subtitle="Accordo, dispersione e modelli discordanti"
      wide
      icon={(
        <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/40 flex-shrink-0">
          <Sparkles size={18} />
        </span>
      )}
    >
      <div className="space-y-4">
        {/* Spiegazione in chiaro: il "perché" prima dei grafici */}
        <section className="liquid-glass rounded-2xl p-4 space-y-2" aria-label="Spiegazione dell'affidabilità">
          {agreement && (
            <p className="text-sm font-black text-white">{agreement.label}</p>
          )}
          {dispersion && (
            <p className="text-xs text-slate-300">
              Dispersione <strong className="text-white">{dispersion.level}</strong>
              {current?.tempStdDev !== undefined ? ` (±${current.tempStdDev.toFixed(1)}°C)` : ''}
              {' · '}{dispersion.hint}.
            </p>
          )}
          {score ? (
            <p className="text-xs text-slate-300">
              Affidabilità complessiva <strong className="text-white">{score}%</strong>
              {score >= 80
                ? ': previsione solida, puoi pianificare.'
                : score >= 65
                  ? ': previsione usabile, ma ricontrolla i dettagli.'
                  : ': situazione incerta, i modelli divergono.'}
            </p>
          ) : null}

          {disagreements.length > 0 ? (
            <div className="flex items-start gap-2 pt-1 text-xs text-amber-100">
              <AlertTriangle size={14} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <span>
                <strong className="text-amber-300">Modelli discordanti: </strong>
                {disagreements.map((d, i) => (
                  <span key={d.name}>
                    {i > 0 ? ', ' : ''}{d.name} ({d.diff}°C {d.direction})
                  </span>
                ))}
              </span>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 pt-1 text-xs text-emerald-300 font-bold">
              <CheckCircle2 size={14} />
              Nessun modello anomalo: allineamento completo
            </p>
          )}
        </section>

        <ConsensusGauge
          confidence={current?.confidence}
          stdDev={current?.tempStdDev}
          outliers={current?.outliers}
          sourceCount={sourceCount}
          onOpenInfo={onOpenInfo}
        />

        <ModelComparison
          current={current}
          unit={unit}
          activeCount={sourceCount}
          onOpenInfo={onOpenInfo}
        />

        <Suspense fallback={<ChartsFallback />}>
          <ForecastCharts hourly={hourly} unit={unit} />
        </Suspense>

        <ReliabilityStrip daily={daily} />
      </div>
    </Sheet>
  );
}
