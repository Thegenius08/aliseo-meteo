import React, { useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { TrendingUp, Droplets, Wind } from 'lucide-react';
import { MODEL_METADATA, MODEL_KEYS } from '../services/statisticalEngine';
import { formatHour, formatTempNumber } from '../utils/formatters';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export default function ForecastCharts({ hourly = [], unit = 'C' }) {
  const [activeTab, setActiveTab] = useState('temperature');
  const [showAllModels, setShowAllModels] = useState(true);

  // Parti dall'ora corrente (ultimo slot <= adesso wall-clock locale), non mezzanotte.
  const nowIdx = (() => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const nowStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    let idx = 0;
    for (let i = 0; i < hourly.length; i++) {
      if (typeof hourly[i]?.time === 'string' && hourly[i].time <= nowStr) idx = i;
      else if (typeof hourly[i]?.time === 'string') break;
    }
    return idx;
  })();
  const sliceHourly = hourly.slice(nowIdx, nowIdx + 30);
  const labels = sliceHourly.map(h => formatHour(h.time));

  // 1. Dati Temperatura Multi-Modello
  const consensusTempData = sliceHourly.map(h => formatTempNumber(h.temperature, unit));

  const modelDatasets = MODEL_KEYS.map(key => {
    const meta = MODEL_METADATA[key];
    const data = sliceHourly.map(h => {
      const val = h.models?.[key]?.temperature;
      return Number.isFinite(val) ? formatTempNumber(val, unit) : null;
    });

    return {
      label: `${meta.flag} ${meta.name}`.trim(),
      data,
      borderColor: meta.color,
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      pointRadius: 1.5,
      pointHoverRadius: 5,
      tension: 0.35,
      spanGaps: true,
      hidden: !showAllModels
    };
  }).filter((d) => d.data.some((v) => Number.isFinite(v)));

  const temperatureChartData = {
    labels,
    datasets: [
      {
        label: '⭐ Consenso multi-fonte',
        data: consensusTempData,
        borderColor: '#FFFFFF',
        backgroundColor: 'rgba(56, 189, 248, 0.18)',
        fill: true,
        borderWidth: 3.5,
        pointRadius: 3.5,
        pointBackgroundColor: '#38BDF8',
        pointBorderColor: '#FFFFFF',
        pointHoverRadius: 7,
        tension: 0.35,
        spanGaps: true,
        order: 0
      },
      ...modelDatasets
    ]
  };

  // 2. Dati Precipitazioni
  const rainConsensusData = sliceHourly.map(h => (Number.isFinite(h.precipitation) ? Math.max(0, h.precipitation) : null));
  const rainProbData = sliceHourly.map(h => (Number.isFinite(h.precipitationProbability) ? Math.min(100, Math.max(0, h.precipitationProbability)) : null));

  const precipitationChartData = {
    labels,
    datasets: [
      {
        type: 'bar',
        label: 'Accumulo Pioggia (mm)',
        data: rainConsensusData,
        backgroundColor: 'rgba(56, 189, 248, 0.75)',
        borderColor: '#38BDF8',
        borderWidth: 1,
        borderRadius: 8,
        yAxisID: 'yRain'
      },
      {
        type: 'line',
        label: 'Probabilità Pioggia (%)',
        data: rainProbData,
        borderColor: '#818CF8',
        backgroundColor: 'rgba(129, 140, 248, 0.12)',
        fill: true,
        borderWidth: 2.5,
        pointRadius: 3,
        tension: 0.3,
        spanGaps: true,
        yAxisID: 'yProb'
      }
    ]
  };

  // 3. Dati Vento
  const windConsensusData = sliceHourly.map(h => (Number.isFinite(h.windSpeed) ? Math.max(0, h.windSpeed) : null));

  const windChartData = {
    labels,
    datasets: [
      {
        label: 'Vento Consenso (km/h)',
        data: windConsensusData,
        borderColor: '#34D399',
        backgroundColor: 'rgba(52, 211, 153, 0.18)',
        fill: true,
        borderWidth: 3,
        pointRadius: 3,
        pointBackgroundColor: '#34D399',
        tension: 0.35,
        spanGaps: true
      }
    ]
  };

  const defaultOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false
    },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          color: '#e2e8f0',
          font: { size: 10, family: 'inherit', weight: '600' },
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          pointStyle: 'circle',
          // Legenda gestibile: consenso + primi modelli; il resto via toggle.
          filter: (item) => item.datasetIndex === 0 || item.datasetIndex <= 8
        }
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        titleColor: '#f8fafc',
        bodyColor: '#e2e8f0',
        borderColor: 'rgba(255, 255, 255, 0.2)',
        borderWidth: 1,
        padding: 12,
        boxPadding: 6,
        cornerRadius: 16,
        usePointStyle: true,
        filter: (item) => Number.isFinite(item.parsed?.y)
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { color: '#94a3b8', font: { size: 10 } }
      },
      y: {
        grid: { color: 'rgba(255, 255, 255, 0.07)' },
        ticks: {
          color: '#94a3b8',
          font: { size: 10 },
          callback: (value) => activeTab === 'temperature' ? `${value}°${unit}` : `${value}`
        }
      }
    }
  };

  const rainOptions = {
    ...defaultOptions,
    scales: {
      x: defaultOptions.scales.x,
      yRain: {
        type: 'linear',
        position: 'left',
        grid: { color: 'rgba(255, 255, 255, 0.07)' },
        ticks: { color: '#38BDF8', callback: (v) => `${v} mm` },
        min: 0
      },
      yProb: {
        type: 'linear',
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: { color: '#818CF8', callback: (v) => `${v}%` },
        min: 0,
        max: 100
      }
    }
  };

  return (
    <div className="liquid-glass p-3.5 sm:p-5 md:p-7 rounded-2xl sm:rounded-3xl md:rounded-[2rem] space-y-3 sm:space-y-4">
      {/* Header with tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <TrendingUp size={16} className="text-sky-400" />
          <span>Traiettorie Sovrapposte dei {modelDatasets.length} Centri Meteo</span>
        </div>

        {/* Tab buttons */}
        <div className="flex items-center space-x-1.5 bg-slate-900/80 p-1 rounded-2xl border border-white/10 overflow-x-auto custom-scrollbar max-w-full">
          <button
            onClick={() => setActiveTab('temperature')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition ${
              activeTab === 'temperature'
                ? 'bg-sky-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp size={13} />
            <span>Temperature</span>
          </button>

          <button
            onClick={() => setActiveTab('precipitation')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition ${
              activeTab === 'precipitation'
                ? 'bg-sky-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Droplets size={13} />
            <span>Precipitazioni</span>
          </button>

          <button
            onClick={() => setActiveTab('wind')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition ${
              activeTab === 'wind'
                ? 'bg-sky-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wind size={13} />
            <span>Vento</span>
          </button>
        </div>
      </div>

      {activeTab === 'temperature' && (
        <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
          <div className="flex items-center space-x-2">
            <span>Visibilità {modelDatasets.length} Modelli:</span>
            <button
              onClick={() => setShowAllModels(!showAllModels)}
              className={`px-3 py-1 rounded-xl border text-xs font-bold transition ${
                showAllModels
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-white/5 text-slate-400 border-white/10'
              }`}
            >
              {showAllModels ? `Tutti i ${modelDatasets.length} Modelli Visibili` : 'Solo Consenso'}
            </button>
          </div>
          <span className="italic text-[11px] text-slate-400 hidden sm:inline">
            Filtra i singoli modelli cliccando sulla legenda in alto
          </span>
        </div>
      )}

      {/* Chart Canvas */}
      <div className="h-72 w-full pt-2">
        {activeTab === 'temperature' && (
          <Line data={temperatureChartData} options={defaultOptions} />
        )}
        {activeTab === 'precipitation' && (
          <Bar data={precipitationChartData} options={rainOptions} />
        )}
        {activeTab === 'wind' && (
          <Line data={windChartData} options={defaultOptions} />
        )}
      </div>
    </div>
  );
}
