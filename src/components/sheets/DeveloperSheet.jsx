import React, { useEffect, useMemo, useState } from 'react';
import {
  Terminal,
  RefreshCw,
  Play,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Lock,
  LogOut,
} from 'lucide-react';
import Sheet from '../Sheet';
import { buildJevPayload } from '../../services/jev/jevPayload';
import { formatUsd } from '../../services/developer/jevCost';
import {
  getForecastTelemetry,
  telemetrySummary,
  clearForecastTelemetry,
} from '../../services/weather/telemetry/forecastTelemetry';
import {
  developerStats,
  developerSystem,
  developerLogs,
  developerJev,
  developerTestJev,
  developerTestFallback,
  developerLogin,
  developerLogout,
  developerResetMetrics,
  developerStorageTest,
} from '../../services/developerClient';
import {
  auditRowState,
  radarText,
  nowcastText,
  rainText,
  modelRunTimeText,
  observationTimeText,
  forecastSourceText,
  pushServerCoherent,
  pushBackendText,
  jevPillState,
} from '../../services/developer/diagnosticText';
import { pushConfigured, pushSupported, getPushSubscription } from '../../services/pushClient';
import { getNotificationPermission } from '../../services/weatherAlerts';
import { deriveNotificationState } from '../../services/notifications';

const nd = (v, suffix = '') => (v === null || v === undefined ? 'Nessun dato' : `${v}${suffix}`);
const boolLabel = (v) => (v === true ? 'sì' : v === false ? 'no' : 'Non disponibile');
const ms = (v) => (v === null || v === undefined ? 'Nessun dato' : `${v} ms`);
const pct = (v) => (v === null || v === undefined ? 'Nessun dato' : `${(v * 100).toFixed(2)}%`);
const dateTime = (v) => (typeof v === 'string' && v ? v.replace('T', ' ').slice(0, 19) : 'Nessun dato');

function StatusPill({ ok, label, tone }) {
  // ok: true = verde, false = rosso (errore reale).
  // tone='warn' = giallo (degradato/attenzione), tone='neutral'/null = grigio.
  const toneClass = tone === 'warn'
    ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
    : ok === true
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : ok === false
        ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
        : 'bg-slate-500/20 text-slate-300 border-slate-400/40';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-black uppercase ${toneClass}`}>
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
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [system, setSystem] = useState(null);
  const [jevStatus, setJevStatus] = useState(null);
  const [logsData, setLogsData] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [testBusy, setTestBusy] = useState(null);
  const [tick, setTick] = useState(0);
  const [authed, setAuthed] = useState(true);
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [notif, setNotif] = useState({ supported: false, permission: 'default', serverConfigured: false, subscription: false });

  // Stato notifiche lato CLIENT (il backend non puo' conoscere permesso/subscription).
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    (async () => {
      const supported = pushSupported();
      const permission = getNotificationPermission();
      const serverConfigured = pushConfigured();
      let subscription = false;
      try {
        subscription = Boolean(await getPushSubscription());
      } catch {
        subscription = false;
      }
      if (alive) setNotif({ supported, permission, serverConfigured, subscription });
    })();
    return () => { alive = false; };
  }, [open, tick]);

  useEffect(() => {
    if (!open) return undefined;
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
        if (err?.status === 401 || err?.status === 503) {
          // 401 = login richiesto; 503 = Developer Mode non configurata
          // sul server (fail-closed finche' manca DEVELOPER_PASSWORD_HASH).
          setAuthed(false);
          setError(err?.status === 503
            ? 'Developer Mode non configurata sul server: imposta DEVELOPER_PASSWORD_HASH (vedi README).'
            : null);
          return;
        }
        setError(err?.message || 'Backend non raggiungibile');
      }
    };
    load();
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open, tick]);

  const payloadPreview = useMemo(() => {
    try {
      return buildJevPayload(weatherData, { horizonHours: 24 });
    } catch {
      return null;
    }
  }, [weatherData]);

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

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await developerLogin(password);
      setPassword('');
      if (result?.token) {
        setAuthed(true);
        setTick((t) => t + 1);
      }
    } catch (err) {
      setAuthError(err?.status === 429
        ? 'Troppi tentativi, riprova tra poco.'
        : err?.status === 503
          ? 'Developer Mode non configurata sul server (manca DEVELOPER_PASSWORD_HASH).'
          : 'Autenticazione fallita.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await developerLogout();
    setAuthed(false);
  };

  const handleStorageTest = async () => {
    setTestBusy('storage');
    setTestResult(null);
    try {
      const result = await developerStorageTest();
      const steps = result?.steps || {};
      const pass = result?.ok === true && steps.writeRead && steps.increment && steps.reset;
      setTestResult({
        kind: 'storage',
        ok: pass,
        reason: result?.ok === true
          ? `write→read ${steps.writeRead ? 'ok' : 'KO'} · increment ${steps.increment ? 'ok' : 'KO'} · reset ${steps.reset ? 'ok' : 'KO'}`
          : (result?.reason || 'storage non disponibile'),
      });
    } catch (err) {
      setTestResult({ kind: 'storage', ok: false, reason: err?.message || 'Errore' });
    } finally {
      setTestBusy(null);
      setTick((t) => t + 1);
    }
  };

  const handleResetMetrics = async () => {
    setTestBusy('reset');
    setTestResult(null);
    try {
      const result = await developerResetMetrics();
      setTestResult({ kind: 'reset', ok: result?.ok !== false, reason: result?.ok === false ? 'storage non disponibile' : 'telemetria azzerata' });
    } catch (err) {
      setTestResult({ kind: 'reset', ok: false, reason: err?.message || 'Errore' });
    } finally {
      setTestBusy(null);
      setTick((t) => t + 1);
    }
  };

  const metrics = stats?.metrics || null;
  const lastSource = metrics?.lastSource || jevStatus?.source || null;
  const isJevSource = lastSource === 'jev';
  const breaker = system?.breaker || null;
  const advanced = weatherData?.advanced || null;
  const diag = advanced?.diagnostics || null;
  const notificationState = deriveNotificationState({
    pushBackend: system?.pushBackend,
    supported: notif.supported,
    permission: notif.permission,
    serverConfigured: notif.serverConfigured,
    subscription: notif.subscription,
  });
  const engineIsAdvanced = weatherData?.engine === 'advanced';
  const engineLabel = weatherData?.engine === 'advanced'
    ? 'Advanced Ensemble'
    : weatherData?.engine === 'legacy'
      ? 'Legacy Fallback'
      : 'IN ATTESA';
  const jevState = diag?.jev
    ? (diag.jev.applied
      ? (diag.jev.cache === 'hit' ? 'Cached' : 'Active')
      : (diag.jev.skipped ? `Skipped (${diag.jev.reason || 'skip'})` : (diag.jev.reason === 'disabled' ? 'Disabled' : 'Fallback')))
    : 'Non ancora disponibile';
  const telemetry = getForecastTelemetry();
  const tSummary = telemetrySummary();
  // Righe audit per sorgente: guidano gli stati semantici (richiesto/fallito/usato).
  const auditRows = diag?.audit?.rows || [];
  const auditRow = (id) => auditRows.find((r) => r.sourceId === id) || null;
  const radarRow = auditRow('radar_rainviewer');
  const nowcastRow = auditRow('nowcast_minutely15');
  const obsRow = auditRow('observation_current');
  const pushSrv = pushServerCoherent(system?.pushServer, system?.pushBackend, system?.backend);
  const pushBe = pushBackendText(system?.pushBackend);
  const jevPill = jevPillState(system?.jev);
  const lastForecastSource = forecastSourceText({ diag, engineIsAdvanced });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Sviluppatori"
      subtitle="Diagnostica — accesso protetto"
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
          {authError && <p className="text-xs text-rose-300 font-bold">{authError}</p>}
          <button
            type="submit"
            disabled={authBusy || password.length === 0}
            className="ds-btn-primary w-full disabled:opacity-50 min-h-[44px]"
          >
            {authBusy ? 'Verifica…' : 'Accedi'}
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
              Last request: {metrics?.lastLatencyMs != null ? ms(metrics.lastLatencyMs) : 'nessuna richiesta JEV registrata'} · Fallback rate: {metrics?.fallbackRate != null ? pct(metrics.fallbackRate) : 'nessuna richiesta'}
            </p>
          </div>
          <StatusPill ok={lastSource === 'jev' ? true : null} tone={lastSource === 'statistics' ? 'warn' : null} label={lastSource === 'jev' ? 'online' : lastSource === 'statistics' ? 'fallback statistico' : 'in attesa'} />
        </section>

        {/* ENGINE + JEV: quale motore ha prodotto la previsione mostrata */}
        <Panel title="Engine">
          <Row label="ENGINE" value={engineLabel} />
          <Row label="JEV" value={jevState} />
          <Row label="Fonte previsione UI" value={engineIsAdvanced ? 'forecast avanzato (unificato)' : 'legacy (fallback)'} />
          <Row label="Fallback" value={weatherData?.advancedFallback ? `sì (${weatherData.advancedFallback})` : 'no'} />
          <Row label="Forecast confidence" value={nd(weatherData?.forecastConfidence, '/100')} />
          <Row label="Sources available" value={nd(diag?.sourcesAvailable)} />
          <Row label="Sources used" value={nd(diag?.sourcesUsed)} />
          <Row label="Weather regime" value={diag?.regime || 'Non disponibile'} />
          <Row label="Regime stability" value={nd(diag?.regimeStability)} />
          <Row label="Dry score" value={nd(diag?.dryAgreement)} />
          <Row label="Historical accuracy" value={diag?.historicalAccuracy != null ? `${diag.historicalAccuracy}%` : 'Non disponibile (non calcolata)'} />
          <Row label="JEV forecast latency" value={diag?.jev?.latencyMs != null ? ms(diag.jev.latencyMs) : (diag?.jev?.skipped ? `Nessuna chiamata JEV nell'ultima previsione (${diag.jev.reason || 'skip'})` : 'Nessuna richiesta')} />
        </Panel>

        {/* Telemetria locale (anonima, nessun dato personale) */}
        <Panel title="Telemetria forecast">
          <p className="mb-2 text-[11px] text-slate-400">
            Esecuzioni del forecast su questo dispositivo. &quot;Volte con JEV&quot; conta gli
            eventi locali e non coincide con le richieste JEV backend: JEV viene chiamato
            solo quando il motore ne ha bisogno (uno skip e&apos; normale) e il backend
            conta solo cio&apos; che e&apos; presente nello storage corrente.
          </p>
          <Row label="Esecuzioni registrate" value={nd(tSummary.runs)} />
          <Row label="Advanced / Legacy" value={`${nd(tSummary.advanced)} / ${nd(tSummary.legacy)}`} />
          <Row label="Volte con JEV (dispositivo)" value={nd(tSummary.jevUsed)} />
          <Row label="Fallback rate" value={pct(tSummary.fallbackRate)} />
          <Row label="Confidence media" value={nd(tSummary.avgConfidence, '/100')} />
          <ul className="mt-2 space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
            {telemetry.slice().reverse().slice(0, 12).map((r, i) => (
              <li key={`${r.timestamp}_${i}`} className="text-[11px] font-mono text-slate-300">
                {dateTime(r.timestamp)} · {r.engineUsed || 'non registrato'} · conf {nd(r.confidence)} ·{' '}
                {r.jevUsed ? `JEV ${ms(r.jevLatency)}` : 'no JEV'} · {r.fallbackUsed ? 'fallback' : 'ok'}
              </li>
            ))}
            {telemetry.length === 0 && (
              <li className="text-[11px] text-slate-500">Nessuna esecuzione registrata.</li>
            )}
          </ul>
          {telemetry.length > 0 && (
            <button
              type="button"
              onClick={() => { clearForecastTelemetry(); setTick((t) => t + 1); }}
              className="mt-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white font-bold text-[11px]"
            >
              Pulisci telemetria
            </button>
          )}
        </Panel>

        {/* Stato ATMO */}
        <Panel title="Stato di ATMO">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <StatusPill ok={true} label="Frontend online" />
            <StatusPill ok={pushSrv.tone === 'ok' ? true : pushSrv.tone === 'err' ? false : null} label={`Push server: ${pushSrv.text.toLowerCase()}`} />
            <StatusPill
              ok={jevPill.tone === 'ok' ? true : jevPill.tone === 'err' ? false : null} tone={jevPill.tone === 'warn' ? 'warn' : null}
              label={jevPill.label}
            />
            <StatusPill ok={true} label="Statistics ready" />
            <StatusPill ok={true} label="Cache ready" />
            <StatusPill
              ok={pushBe.tone === 'ok' ? true : pushBe.tone === 'err' ? false : null}
              label={`Push backend: ${pushBe.text.toLowerCase()}`}
            />
          </div>
          <div className="mt-2">
            <Row label="Uptime" value={system?.uptimeSeconds != null ? `${system.uptimeSeconds} s` : 'In attesa'} />
            <Row label="Backend" value={system?.host ? `${system.host}:${system?.port ?? ''}` : 'In attesa'} />
            <Row label="Node" value={system?.node || 'In attesa'} />
          </div>
        </Panel>

        {/* Notifiche: il backend non conosce permesso/subscription (sono lato browser) */}
        <Panel title="Notifiche">
          <Row label="Push backend" value={pushBe.text} />
          <Row label="Browser supportato" value={boolLabel(notif.supported)} />
          <Row label="Permesso (browser)" value={notif.permission === 'default' ? 'non ancora richiesto' : notif.permission === 'denied' ? 'negato (errore: sbloccalo dal browser)' : notif.permission} />
          <Row label="Server URL configurato" value={notif.serverConfigured ? 'sì' : 'no — backend push non configurato'} />
          <Row label="Subscription" value={notif.subscription ? 'attiva' : 'non ancora attiva'} />
          <Row
            label="Notifiche configurate"
            value={`${notificationState.configured ? 'sì' : 'no'} — ${notificationState.label}`}
          />
          <p className="mt-2 text-[11px] text-slate-400">
            Su Vercel il push a schermo spento non e&apos; disponibile (serve un server persistente):
            restano banner in-app e notifiche ad app aperta. Permesso non richiesto, subscription
            assente e backend non configurato sono stati normali, non errori: il rosso e&apos;
            riservato al permesso negato o a errori reali di registrazione.
          </p>
        </Panel>

        {/* JEV */}
        <Panel title="Jev">
          <Row label="Enabled" value={boolLabel(jevStatus?.enabled)} />
          <Row label="API key configurata" value={boolLabel(jevStatus?.configured)} />
          <Row label="API pronta (config, non un ping)" value={boolLabel(jevStatus?.available)} />
          <Row label="Modello" value={jevStatus?.model || 'Non disponibile'} />
          <Row label="Source ultima previsione" value={lastForecastSource} />
          <Row label="Cache" value={`${jevStatus?.cacheEnabled ? 'attiva' : 'off'} · TTL ${nd(jevStatus?.cacheTtlSeconds, ' s')}`} />
          <Row label="Hit / Miss" value={`${nd(metrics?.cacheHits)} / ${nd(metrics?.cacheMisses)}`} />
          <Row label="Ultimo successo (API Jev)" value={jevStatus?.lastSuccess ? dateTime(jevStatus.lastSuccess) : 'Nessuna richiesta'} />
          <Row label="Ultimo errore (API Jev)" value={jevStatus?.lastFailure || 'Nessun errore'} />
          <Row label="JEV API — ultima richiesta" value={jevStatus?.lastLatencyMs != null ? ms(jevStatus.lastLatencyMs) : 'Nessuna richiesta'} />
          <Row label="JEV API — media" value={metrics?.avgLatencyMs != null ? ms(metrics.avgLatencyMs) : 'Nessun dato'} />
        </Panel>

        {/* Circuit breaker */}
        <Panel title="Circuit breaker">
          <Row label="Stato" value={breaker?.state || jevStatus?.circuitBreaker || 'Non ancora disponibile'} />
          <Row label="Errori consecutivi" value={nd(breaker?.failures)} />
          <Row
            label="Prossimo retry"
            value={breaker?.retryAt ? dateTime(new Date(breaker.retryAt).toISOString()) : 'Nessun retry programmato'}
          />
        </Panel>

        {/* Richieste e costi */}
        <Panel title="Richieste e costi">
          <p className="mb-2 text-[11px] text-slate-400">
            {metrics?.storage?.configured
              ? 'Metriche JEV lato backend, storage persistente condiviso tra dispositivi. Lo 0 e\u2019 un valore reale.'
              : 'Metriche JEV lato backend, memoria locale del serverless corrente: NON condivise tra dispositivi o riavvii. Lo 0 e\u2019 un valore reale dello storage corrente.'}
          </p>
          <Row label="Richieste JEV backend (storage corrente)" value={nd(metrics?.requests)} />
          <Row label="Riuscite" value={nd(metrics?.success)} />
          <Row label="Fallite" value={nd(metrics?.failure)} />
          <Row label="Timeout" value={nd(metrics?.timeouts)} />
          <Row label="Fallback usati" value={nd(metrics?.fallbacks)} />
          <Row label="Token input (ultima)" value={metrics?.inputTokensLast ?? 'Nessun dato (usage non ricevuto)'} />
          <Row label="Token input (totale)" value={metrics?.inputTokensTotal ?? 'Nessun dato (usage non ricevuto)'} />
          <Row label="Token output (totale)" value={metrics?.outputTokensTotal ?? 'Nessun dato (usage non ricevuto)'} />
          <Row label="Prezzo" value={metrics?.pricePerMTok != null ? `$${metrics.pricePerMTok}/Mtok` : 'Non disponibile'} />
          <Row label="Costo stimato" value={formatUsd(metrics?.estimatedCostUsd)} />
          <Row
            label="Telemetry storage"
            value={
              metrics?.storage?.configured
                ? (metrics.storage.kind === 'redis-rest'
                  ? (metrics.storage.available ? 'Redis · connected' : 'Redis · configured · unavailable')
                  : (metrics.storage.available ? `${metrics.storage.kind} · connected` : `${metrics.storage.kind} · configured · unavailable`))
                : 'Memory · local fallback'
            }
          />
          {metrics?.storage?.error && (
            <Row label="Errore storage" value={metrics.storage.error} />
          )}
          <button
            type="button"
            onClick={handleResetMetrics}
            disabled={testBusy !== null}
            className="mt-3 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-100 font-bold text-xs disabled:opacity-50 min-h-[40px]"
          >
            {testBusy === 'reset' ? 'Azzeramento…' : 'Azzera metriche JEV'}
          </button>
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
              onClick={handleStorageTest}
              disabled={testBusy !== null}
              className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white font-bold text-xs disabled:opacity-50 min-h-[40px]"
            >
              {testBusy === 'storage' ? 'Verifico…' : 'Testa storage (no JEV)'}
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
                {testResult.kind === 'jev' ? 'Test Jev' : testResult.kind === 'storage' ? 'Test storage' : testResult.kind === 'reset' ? 'Reset metriche' : 'Test fallback'}: {testResult.ok ? 'SUCCESSO' : 'ERRORE'}
              </p>
              <p className="mt-1 text-slate-300">
                source: <strong className="text-white">{testResult.source || 'non disponibile'}</strong>
                {' · '}latenza: <strong className="text-white">{testResult.latencyMs != null ? ms(testResult.latencyMs) : (testResult.kind === 'fallback' ? 'Non applicabile (simulazione)' : 'Nessun dato')}</strong>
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

          {/* Motore avanzato: ensemble multi-fonte, pesi, eventi, contributo JEV */}
          <Panel title="Motore avanzato (ensemble)">
            {advanced ? (
              <>
                <Row label="Sources available" value={`${nd(diag?.sourcesAvailable)} / 47`} />
                <Row label="Sources used" value={nd(diag?.sourcesUsed)} />
                <Row label="Models in ensemble" value={nd(diag?.modelCount)} />
                <Row label="Ensemble agreement" value={pct(advanced.confidence?.factors?.modelAgreement)} />
                <Row label="Forecast confidence" value={nd(advanced.confidence?.score, '%')} />
                <Row label="Ensemble spread (°C)" value={nd(diag?.spread)} />
                <Row label="Eventi rilevati" value={nd(advanced.events?.length)} />
                <Row label="Bias osservativo (n)" value={nd(Object.keys(diag?.observationBias || {}).length)} />
                <Row label="Radar" value={radarText(diag?.radar, radarRow)} />
                <Row label="Nowcast" value={nowcastText(diag?.currentState?.nowcastState, nowcastRow)} />
                <Row label="Satellite" value={diag?.satellite?.available ? 'disponibile' : 'non integrato'} />
                <Row
                  label="JEV contribution (forecast)"
                  value={diag?.jev?.applied
                    ? `applicata (ΔT ${nd(diag.jev.corrections?.temperatureCorrection)}°C, ${ms(diag.jev.latencyMs)})`
                    : `no${diag?.jev?.reason ? ` (${diag.jev.reason}${Number.isFinite(diag.jev.httpStatus) ? ` ${diag.jev.httpStatus}` : ''})` : ''}`}
                />
                <Row label="Fallback" value={weatherData?.advancedFallback ? `sì (${weatherData.advancedFallback})` : 'no'} />
                <div className="mt-2">
                  <p className="text-[11px] text-slate-400 mb-1">Top weighted sources</p>
                  <ul className="space-y-1">
                    {(diag?.topWeights || []).map((t, i) => (
                      <li key={t.id} className="text-[11px] font-mono text-slate-300">
                        {i + 1}. {t.id} — {t.weight} · {t.reason || ''}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-[11px] text-slate-400">Motore avanzato non attivo o non ancora calcolato.</p>
            )}
          </Panel>

          {/* REAL SOURCE AUDIT — ciclo di vita completo + invarianti */}
          <Panel title="Source audit">
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mb-2 text-center">
              {[
                ['Configured', diag?.audit?.configured, 'text-white'],
                ['Eligible', diag?.audit?.eligible, 'text-white'],
                ['Requested', diag?.audit?.requested, 'text-white'],
                ['Successful', diag?.audit?.successful, 'text-white'],
                ['Valid', diag?.audit?.valid, 'text-white'],
                ['Used', diag?.audit?.used, 'text-emerald-300'],
                ['Failed', diag?.audit?.failed, 'text-rose-300'],
                ['Excluded', diag?.audit?.excluded, 'text-amber-300'],
              ].map(([label, value, tone]) => (
                <div key={label}>
                  <p className="text-[10px] text-slate-400 uppercase">{label}</p>
                  <p className={`font-black ${tone}`}>{nd(value)}</p>
                </div>
              ))}
            </div>
            {diag?.audit?.invariantViolated && (
              <p className="mb-2 text-[11px] font-bold text-rose-300">
                INVARIANTE VIOLATO: conteggi incoerenti (used ≤ valid ≤ successful ≤ requested ≤ eligible ≤ configured). Riportati i valori reali.
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2 text-center">
              {['nwp', 'observations', 'radar', 'nowcast', 'derived', 'ensemble', 'satellite', 'reanalysis'].map((cat) => (
                <div key={cat} className="px-2 py-1 rounded-lg bg-slate-900/50 border border-white/10">
                  <p className="text-[10px] text-slate-400 uppercase">{cat}</p>
                  <p className="text-[11px] font-bold text-white">
                    {nd(diag?.byCategory?.[cat]?.used)} / {nd(diag?.byCategory?.[cat]?.configured)}
                  </p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto custom-scrollbar">
              <table className="w-full text-[10px] font-mono text-slate-300">
                <thead>
                  <tr className="text-slate-400 text-left sticky top-0 bg-slate-950/80">
                    <th className="pr-2">SOURCE</th>
                    <th className="pr-2">CAT</th>
                    <th className="pr-2">ELIG</th>
                    <th className="pr-2">REQ</th>
                    <th className="pr-2">VAL</th>
                    <th className="pr-2">USED</th>
                    <th className="pr-2">WEIGHT</th>
                    <th className="pr-2">EXCLUSION</th>
                    <th>STATO</th>
                  </tr>
                </thead>
                <tbody>
                  {(diag?.audit?.rows || []).map((r) => (
                    <tr key={r.sourceId} className="border-t border-white/5">
                      <td className="pr-2">{r.sourceId}</td>
                      <td className="pr-2">{r.category}</td>
                      <td className="pr-2">{r.eligible ? 'y' : 'n'}</td>
                      <td className="pr-2">{r.requested ? 'y' : 'n'}</td>
                      <td className="pr-2">{r.valid ? 'y' : 'n'}</td>
                      <td className={`pr-2 ${r.used ? 'text-emerald-300' : 'text-slate-500'}`}>{r.used ? 'y' : 'n'}</td>
                      <td className="pr-2">{r.weightAfter}</td>
                      <td className="pr-2 text-amber-200">{r.exclusionReason || ''}</td>
                      <td className="text-slate-200">{auditRowState(r)}</td>
                    </tr>
                  ))}
                  {(!diag?.audit || diag.audit.rows.length === 0) && (
                    <tr><td colSpan={9} className="text-slate-500 py-1">Nessun audit disponibile.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              STATO per riga: Utilizzata · Disponibile, non utilizzata · Non richiesta ·
              Nessun dato (richiesta senza risposta) · Dato non valido · Errore sorgente.
            </p>
          </Panel>

          {/* Timestamps separati */}
          <Panel title="Timestamps">
            <Row label="Request time" value={dateTime(diag?.timestamps?.requestTime)} />
            <Row label="Forecast valid time" value={diag?.timestamps?.forecastValidTime || 'Non disponibile'} />
            <Row label="Model run time" value={modelRunTimeText(diag?.timestamps?.modelRunTime)} />
            <Row label="Current observation time" value={observationTimeText(diag?.timestamps?.currentObservationTime, obsRow)} />
            <Row label="Data freshness" value={nd(diag?.freshness)} />
            <Row label="nowIndex" value={nd(diag?.nowIndex)} />
          </Panel>

          {/* Stato corrente, regime e calibrazione pioggia (debug) */}
          <Panel title="Stato corrente · regime · pioggia">
            <Row label="Weather regime" value={diag?.regime || 'Non disponibile'} />
            <Row label="Radar" value={nowcastText(diag?.currentState?.radarState, radarRow)} />
            <Row label="Nowcast" value={nowcastText(diag?.currentState?.nowcastState, nowcastRow)} />
            <Row label="Pioggia ora" value={diag?.currentState?.rainNow != null ? `${diag.currentState.rainNow} mm` : 'Nessun dato'} />
            <Row label="Pioggia ultima 1h" value={rainText(diag?.currentState?.rainLast1h, nowcastRow)} />
            <Row label="Pioggia ultime 3h" value={rainText(diag?.currentState?.rainLast3h, nowcastRow)} />
            <Row label="Observation agreement" value={nd(diag?.currentState?.observationAgreement)} />
            <Row label="Storm signal" value={boolLabel(diag?.currentState?.stormSignal)} />
            <Row label="P(ensemble grezza)" value={nd(diag?.precipitationDebug0?.rawProbability, '%')} />
            <Row label="P(weighted)" value={nd(diag?.precipitationDebug0?.weightedProbability, '%')} />
            <Row label="Dry suppression" value={nd(diag?.precipitationDebug0?.drySuppression)} />
            <Row label="Radar adj" value={nd(diag?.precipitationDebug0?.radarAdjustment)} />
            <Row label="Nowcast adj" value={nd(diag?.precipitationDebug0?.nowcastAdjustment)} />
            <Row label="Obs adj" value={nd(diag?.precipitationDebug0?.observationAdjustment)} />
            <Row label="P(calibrata)" value={nd(diag?.precipitationDebug0?.calibratedProbability, '%')} />
            <Row label="Motivo" value={diag?.precipitationDebug0?.reason || 'Nessun dettaglio'} />
          </Panel>

          {/* Dati meteo e debug (solo aggregati, mai il forecast completo) */}
        <Panel title="Dati meteo e debug">
          <Row label="Località" value={location?.label || location?.name || 'Non disponibile'} />
          <Row label="Coordinate" value={location?.latitude != null ? `${Number(location.latitude).toFixed(2)}, ${Number(location.longitude).toFixed(2)}` : 'Non disponibile'} />
          <Row label="Fonti attive" value={sourceCount ?? 'Non disponibile'} />
          <Row label="Models in payload (runtime)" value={diag?.audit?.used ?? 'In attesa'} />
          <Row label="Forecast valid time" value={diag?.timestamps?.forecastValidTime || 'Non disponibile'} />
          <Row label="Orizzonte" value={payloadPreview?.forecast_horizon_hours != null ? `${payloadPreview.forecast_horizon_hours} h` : 'Non disponibile'} />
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

        {stats?.developerProtection && (
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 font-bold text-xs min-h-[44px]"
          >
            <LogOut size={15} />
            Esci dalla sessione developer
          </button>
        )}
      </div>
      )}
    </Sheet>
  );
}
