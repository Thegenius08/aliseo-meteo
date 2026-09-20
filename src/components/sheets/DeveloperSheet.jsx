import React, { useEffect, useMemo, useState } from 'react';
import {
  Terminal,
  Lock,
  LogOut,
  RefreshCw,
  Play,
  AlertTriangle,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import Sheet from '../Sheet';
import { buildJevPayload } from '../../services/jev/jevPayload';
import { formatUsd } from '../../services/developer/jevCost';
import {
  developerLogin,
  developerLogout,
  developerStats,
  developerSystem,
  developerLogs,
  developerJev,
  developerTestJev,
  developerTestFallback,
  getDeveloperToken,
} from '../../services/developerClient';

const nd = (v, suffix = '') => (v === null || v === undefined ? 'N/D' : `${v}${suffix}`);
const boolLabel = (v) => (v === true ? 'sì' : v === false ? 'no' : 'N/D');
const ms = (v) => (v === null || v === undefined ? 'N/D' : `${v} ms`);
const pct = (v) => (v === null || v === undefined ? 'N/D' : `${(v * 100).toFixed(2)}%`);
const dateTime = (v) => (typeof v === 'string' && v ? v.replace('T', ' ').slice(0, 19) : 'N/D');

function StatusPill({ ok, label }) {
  const tone = ok === true
    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
    : ok === false
      ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
      : 'bg-amber-500/20 text-amber-200 border-amber-400/40';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-black uppercase ${tone}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0 text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="font-bold text-white text-right break-all">{value}</span>
    </div>
  );
}

function Panel({ title, icon, children }) {
  return (
    <section className="liquid-glass rounded-2xl p-3.5 sm:p-4">
      <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-300 mb-2">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

export default function DeveloperSheet({ open, onClose, weatherData, location, sourceCount }) {
  const [authed, setAuthed] = useState(() => Boolean(getDeveloperToken()));
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [system, setSystem] = useState(null);
  const [jevStatus, setJevStatus] = useState(null);
  const [logsData, setLogsData] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [testBusy, setTestBusy] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!open || !authed) return undefined;
    let alive = true;
    const load = async () => {
      try {
        const [s, sys, logs, jev] = await Promise.all([
          developerStats(),
          developerSystem(),
          developerLogs(),
          developerJev(),
        ]);
        if (!alive) return;
        setStats(s);
        setSystem(sys);
        setLogsData(logs);
        setJevStatus(jev);
        setError(null);
      } catch (err) {
        if (!alive) return;
        if (err?.status === 401) {
          setAuthed(false);
          setError('Sessione scaduta. Accedi di nuovo.');
        } else {
          setError(err?.message || 'Backend non raggiungibile');
        }
      }
    };
    load();
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open, authed, tick]);

  const payloadPreview = useMemo(() => {
    try {
      return buildJevPayload(weatherData, { horizonHours: 24 });
    } catch {
      return null;
    }
  }, [weatherData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await developerLogin(password);
      setPassword('');
      setAuthed(true);
      setTick((t) => t + 1);
    } catch (err) {
      setError(err?.status === 503 ? 'Developer mode non configurato.' : 'Autenticazione fallita.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await developerLogout();
    } finally {
      setAuthed(false);
      setStats(null);
      setSystem(null);
      setJevStatus(null);
      setLogsData(null);
      setTestResult(null);
      setError(null);
    }
  };

  const runTest = async (kind) => {
    setTestBusy(kind);
    setTestResult(null);
    try {
      const result = kind === 'jev' ? await developerTestJev() : await developerTestFallback();
      setTestResult({ kind, ...result });
    } catch (err) {
      setTestResult({ kind, ok: false, reason: err?.message || 'Errore' });
    } finally {
      setTestBusy(null);
      setTick((t) => t + 1);
    }
  };

  const metrics = stats?.metrics || null;
  const lastSource = metrics?.lastSource || jevStatus?.source || null;
  const isJevSource = lastSource === 'jev';
  const breaker = system?.breaker || null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Sviluppatori"
      subtitle="Diagnostica locale — accesso protetto"
      wide
      icon={(
        <span className="p-2 rounded-xl bg-slate-500/20 text-slate-200 border border-white/20 flex-shrink-0">
          <Terminal size={18} />
        </span>
      )}
    >
      {!authed ? (
        <form onSubmit={handleLogin} className="space-y-3 max-w-md mx-auto py-4">
          <div className="flex items-center gap-2 text-slate-300">
            <Lock size={16} />
            <p className="text-xs">Area riservata. Inserisci la password developer.</p>
          </div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Password"
            className="w-full px-3 py-2.5 rounded-xl bg-slate-900/70 border border-white/20 text-white text-sm focus:outline-none focus:border-sky-400/60 min-h-[44px]"
          />
          {error && (
            <p className="flex items-center gap-1.5 text-xs text-rose-300 font-bold">
              <AlertTriangle size={14} />
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || password.length === 0}
            className="ds-btn-primary w-full disabled:opacity-50 min-h-[44px]"
          >
            {busy ? 'Verifica…' : 'Accedi'}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          {/* AI ENGINE — indicatore reale dell'ultima decisione */}
          <section className="liquid-glass rounded-2xl p-4 flex items-center gap-3">
            <span className={`p-2.5 rounded-2xl border flex-shrink-0 ${isJevSource ? 'bg-sky-500/20 text-sky-300 border-sky-400/40' : 'bg-amber-500/20 text-amber-300 border-amber-400/40'}`}>
              <Cpu size={18} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">AI Engine</p>
              <p className="text-sm font-black text-white">
                {lastSource === 'jev' ? 'JEV' : lastSource === 'statistics' ? 'STATISTICS FALLBACK' : 'IN ATTESA'}
              </p>
              <p className="text-[11px] text-slate-400">
                Last request: {ms(metrics?.lastLatencyMs)} · Fallback rate: {pct(metrics?.fallbackRate)}
              </p>
            </div>
            <StatusPill ok={isJevSource} label={lastSource === 'jev' ? 'online' : lastSource === 'statistics' ? 'fallback' : 'n/d'} />
          </section>

          {/* Stato ATMO */}
          <Panel title="Stato di ATMO">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <StatusPill ok={true} label="Frontend online" />
              <StatusPill ok={system?.pushServer === 'online'} label={`Push ${system?.pushServer || 'N/D'}`} />
              <StatusPill
                ok={system?.jev === 'online'}
                label={`Jev ${system?.jev === 'disabled' ? 'disabled' : system?.jev || 'N/D'}`}
              />
              <StatusPill ok={true} label="Statistics ready" />
              <StatusPill ok={true} label="Cache ready" />
              <StatusPill ok={system?.notifications === 'ready'} label={`Notifiche ${system?.notifications || 'N/D'}`} />
            </div>
            <div className="mt-2">
              <Row label="Uptime" value={system?.uptimeSeconds != null ? `${system.uptimeSeconds} s` : 'N/D'} />
              <Row label="Backend" value={`${system?.host || 'N/D'}:${system?.port || 'N/D'}`} />
              <Row label="Node" value={system?.node || 'N/D'} />
            </div>
          </Panel>

          {/* JEV */}
          <Panel title="Jev">
            <Row label="Enabled" value={boolLabel(jevStatus?.enabled)} />
            <Row label="API key configurata" value={boolLabel(jevStatus?.configured)} />
            <Row label="API reachable" value={boolLabel(jevStatus?.available)} />
            <Row label="Modello" value={jevStatus?.model || 'N/D'} />
            <Row label="Source attuale" value={lastSource || 'N/D'} />
            <Row label="Cache" value={`${jevStatus?.cacheEnabled ? 'attiva' : 'off'} · TTL ${nd(jevStatus?.cacheTtlSeconds, ' s')}`} />
            <Row label="Hit / Miss" value={`${nd(metrics?.cacheHits)} / ${nd(metrics?.cacheMisses)}`} />
            <Row label="Ultimo successo" value={dateTime(jevStatus?.lastSuccess)} />
            <Row label="Ultimo errore" value={jevStatus?.lastFailure || 'N/D'} />
            <Row label="Latenza ultima" value={ms(jevStatus?.lastLatencyMs)} />
            <Row label="Latenza media" value={ms(metrics?.avgLatencyMs)} />
          </Panel>

          {/* Circuit breaker */}
          <Panel title="Circuit breaker">
            <Row label="Stato" value={breaker?.state || jevStatus?.circuitBreaker || 'N/D'} />
            <Row label="Errori consecutivi" value={nd(breaker?.failures)} />
            <Row
              label="Prossimo retry"
              value={breaker?.retryAt ? dateTime(new Date(breaker.retryAt).toISOString()) : 'N/D'}
            />
          </Panel>

          {/* Richieste e costi */}
          <Panel title="Richieste e costi">
            <Row label="Richieste" value={nd(metrics?.requests)} />
            <Row label="Riuscite" value={nd(metrics?.success)} />
            <Row label="Fallite" value={nd(metrics?.failure)} />
            <Row label="Timeout" value={nd(metrics?.timeouts)} />
            <Row label="Fallback usati" value={nd(metrics?.fallbacks)} />
            <Row label="Token input (ultima)" value={nd(metrics?.inputTokensLast)} />
            <Row label="Token input (totale)" value={nd(metrics?.inputTokensTotal)} />
            <Row label="Token output (totale)" value={nd(metrics?.outputTokensTotal)} />
            <Row label="Prezzo" value={metrics?.pricePerMTok != null ? `$${metrics.pricePerMTok}/Mtok` : 'N/D'} />
            <Row label="Costo stimato" value={formatUsd(metrics?.estimatedCostUsd)} />
          </Panel>

          {/* Test */}
          <Panel title="Test">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => runTest('jev')}
                disabled={testBusy !== null}
                className="ds-btn-primary flex items-center gap-2 disabled:opacity-50 min-h-[40px]"
              >
                <Play size={14} />
                {testBusy === 'jev' ? 'Testo…' : 'Testa Jev'}
              </button>
              <button
                type="button"
                onClick={() => runTest('fallback')}
                disabled={testBusy !== null}
                className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white font-bold text-xs disabled:opacity-50 min-h-[40px]"
              >
                {testBusy === 'fallback' ? 'Testo…' : 'Testa fallback'}
              </button>
              <button
                type="button"
                onClick={() => setTick((t) => t + 1)}
                className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 min-h-[40px]"
              >
                <RefreshCw size={13} />
                Aggiorna
              </button>
            </div>

            {testResult && (
              <div className={`mt-3 rounded-xl border p-3 text-xs ${testResult.ok ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-rose-400/40 bg-rose-500/10'}`}>
                <p className="flex items-center gap-1.5 font-black text-white">
                  {testResult.ok ? <CheckCircle2 size={14} className="text-emerald-400" /> : <AlertTriangle size={14} className="text-rose-400" />}
                  {testResult.kind === 'jev' ? 'Test Jev' : 'Test fallback'}: {testResult.ok ? 'SUCCESSO' : 'ERRORE'}
                </p>
                <p className="mt-1 text-slate-300">
                  source: <strong className="text-white">{testResult.source || 'N/D'}</strong>
                  {' · '}latenza: <strong className="text-white">{ms(testResult.latencyMs)}</strong>
                  {testResult.reason ? <> · motivo: <strong className="text-white">{testResult.reason}</strong></> : null}
                </p>
                {testResult.decision && (
                  <p className="mt-1 text-slate-400">
                    confidence {testResult.decision.forecast_confidence} · agreement {testResult.decision.model_agreement} ·
                    {' '}rischio {testResult.decision.severe_weather_risk} · notifica {testResult.decision.notification_priority}
                  </p>
                )}
              </div>
            )}
          </Panel>

          {/* Dati meteo e debug (solo aggregati, mai il forecast completo) */}
          <Panel title="Dati meteo e debug">
            <Row label="Località" value={location?.label || location?.name || 'N/D'} />
            <Row label="Coordinate" value={location?.latitude != null ? `${Number(location.latitude).toFixed(2)}, ${Number(location.longitude).toFixed(2)}` : 'N/D'} />
            <Row label="Fonti attive" value={nd(sourceCount)} />
            <Row label="Modelli nel payload" value={nd(payloadPreview?.models)} />
            <Row label="Forecast timestamp" value={weatherData?.hourly?.[0]?.time || 'N/D'} />
            <Row label="Orizzonte" value={nd(payloadPreview?.forecast_horizon_hours, ' h')} />
            {payloadPreview && (
              <pre className="mt-2 p-2.5 rounded-xl bg-slate-950/70 border border-white/10 text-[11px] text-slate-300 overflow-x-auto">
                {JSON.stringify(payloadPreview, null, 2)}
              </pre>
            )}
          </Panel>

          {/* Eventi recenti */}
          <Panel title="Eventi recenti">
            <ul className="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
              {(logsData?.events || []).slice().reverse().map((line, i) => (
                <li key={`${line}_${i}`} className="text-[11px] font-mono text-slate-300">{line}</li>
              ))}
              {(!logsData?.events || logsData.events.length === 0) && (
                <li className="text-[11px] text-slate-500">Nessun evento registrato.</li>
              )}
            </ul>
          </Panel>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-rose-300 font-bold">
              <AlertTriangle size={14} />
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 font-bold text-xs min-h-[44px]"
          >
            <LogOut size={15} />
            Esci dalla sessione developer
          </button>
        </div>
      )}
    </Sheet>
  );
}
