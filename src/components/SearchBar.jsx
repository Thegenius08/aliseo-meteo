import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, MapPin, Navigation, X, Loader2, History } from 'lucide-react';
import {
  searchLocations,
  getRecentLocations,
  fetchCurrentGpsLocation,
  getLastGpsError,
  isAutoGpsEnabled
} from '../services/weatherApi';
import { gpsErrorGuidance } from '../services/iosSupport';

export default function SearchBar({ onSelectLocation, currentLocation }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  // Zone recenti derivate: si rileggono a ogni cambio località, senza render a cascata
  const recentList = useMemo(() => {
    void currentLocation; // la selezione salva in localStorage: rileggi a ogni cambio
    return getRecentLocations();
  }, [currentLocation]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGpsLoading, setIsGpsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchSeqRef = useRef(0);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const seq = ++searchSeqRef.current;
    const timeoutId = setTimeout(async () => {
      const data = await searchLocations(query);
      if (searchSeqRef.current !== seq) return; // risposta obsoleta
      setResults(data);
      setActiveIndex(-1);
      setIsLoading(false);
      setIsOpen(true);
    }, 250);

    return () => clearTimeout(timeoutId);
  }, [query]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (loc) => {
    onSelectLocation(loc);
    setQuery('');
    setActiveIndex(-1);
    setIsOpen(false);
  };

  const onInputKeyDown = (e) => {
    if (e.key === 'Escape') { setIsOpen(false); setActiveIndex(-1); return; }
    if (!isOpen || results.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault(); handleSelect(results[activeIndex]);
    }
  };

  const isGpsActive = isAutoGpsEnabled() || currentLocation?.isGps;

  const handleGpsClick = async () => {
    setIsGpsLoading(true);
    const loc = await fetchCurrentGpsLocation(false);
    setIsGpsLoading(false);
    if (loc) {
      onSelectLocation(loc);
      setIsOpen(false);
    } else {
      alert(gpsErrorGuidance(getLastGpsError()));
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-3xl mx-auto z-40 space-y-2.5">
      {/* Search Input Bar */}
      <div className="relative flex items-center">
        <div className="absolute left-4 pointer-events-none text-sky-300">
          {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
        </div>

        <label htmlFor="location-search" className="sr-only">Cerca una località</label>
        <input
          id="location-search"
          type="text"
          role="combobox"
          aria-expanded={isOpen && results.length > 0}
          aria-controls="location-search-results"
          aria-activedescendant={activeIndex >= 0 ? `location-option-${activeIndex}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          onKeyDown={onInputKeyDown}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => query.length >= 2 && setIsOpen(true)}
          placeholder="Cerca qualsiasi comune o città nel mondo (es. Roma, Milano, Napoli, Parigi)..."
          className="w-full pl-11 pr-24 py-3 sm:py-3.5 liquid-glass hover:bg-white/15 focus:bg-slate-900/90 border border-white/20 focus:border-sky-400 rounded-full text-slate-100 placeholder-slate-300 text-sm md:text-base outline-none shadow-2xl backdrop-blur-3xl transition-all duration-200"
        />

        <div className="absolute right-2 flex items-center space-x-1.5">
          {query && (
            <button
              onClick={() => { setQuery(''); setResults([]); }}
              className="p-1 text-slate-400 hover:text-white rounded-full transition"
              title="Cancella"
              aria-label="Cancella ricerca"
            >
              <X size={15} />
            </button>
          )}

          <button
            onClick={handleGpsClick}
            disabled={isGpsLoading}
            className={`flex items-center space-x-1 px-3 py-1.5 active:scale-95 text-white font-bold text-xs rounded-full shadow-md transition disabled:opacity-50 touch-manipulation border ${
              isGpsActive
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 border-emerald-400/60 shadow-emerald-500/25'
                : 'bg-gradient-to-r from-sky-400 to-blue-600 hover:from-sky-300 hover:to-blue-500 border-white/20 shadow-sky-500/25'
            }`}
            title={isGpsActive ? 'Posizione GPS Attiva (Auto-aggiornamento memorizzato)' : 'Localizza la mia posizione attuale'}
            aria-label={isGpsActive ? 'Posizione GPS attiva' : 'Usa la mia posizione GPS'}
          >
            {isGpsLoading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Navigation size={13} className={`text-white ${isGpsActive ? 'fill-white' : ''}`} />
            )}
            <span className="hidden sm:inline">{isGpsActive ? 'Auto GPS' : 'GPS'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Carousel of Remembered Recent Zones */}
      {recentList && recentList.length > 0 && (
        <div className="flex items-center space-x-2 overflow-x-auto custom-scrollbar pb-1 px-1 text-xs">
          <div className="flex items-center space-x-1 text-slate-300 font-bold flex-shrink-0 text-[11px] uppercase tracking-wider">
            <History size={13} className="text-sky-400" />
            <span>Zone in Memoria:</span>
          </div>

          <div className="flex items-center space-x-1.5">
            {recentList.map((rec) => {
              const isSelected = currentLocation?.name === rec.name;
              return (
                <button
                  key={rec.id || `${rec.latitude}_${rec.longitude}`}
                  onClick={() => handleSelect(rec)}
                  className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center space-x-1 border ${
                    isSelected
                      ? 'bg-sky-500/30 text-sky-200 border-sky-400/60 shadow-lg shadow-sky-500/20'
                      : 'liquid-glass-card text-slate-200 hover:text-white hover:bg-white/15'
                  }`}
                  title={`${rec.name}, ${rec.country || ''}`}
                >
                  <MapPin size={11} className={isSelected ? 'text-sky-300' : 'text-slate-400'} />
                  <span>{rec.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Dropdown in Liquid Glass */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900/95 border border-white/20 rounded-3xl shadow-2xl backdrop-blur-3xl overflow-hidden divide-y divide-white/10 animate-in fade-in slide-in-from-top-2 duration-150 z-50">
          {results.length > 0 ? (
            <div id="location-search-results" role="listbox" aria-label="Località trovate" className="max-h-72 overflow-y-auto custom-scrollbar p-2">
              <div className="px-3 py-2 text-[11px] font-black uppercase tracking-wider text-slate-400">
                Località Trovate ({results.length})
              </div>
              {results.map((loc, idx) => (
                <button
                  key={loc.id}
                  id={`location-option-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(loc)}
                  className={`w-full text-left px-3.5 py-2.5 hover:bg-sky-500/20 rounded-2xl transition flex items-center justify-between group ${idx === activeIndex ? 'bg-sky-500/20' : ''}`}
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-xl bg-white/10 text-sky-400 group-hover:bg-sky-500 group-hover:text-white transition">
                      <MapPin size={16} />
                    </div>
                    <div>
                      <div className="font-bold text-slate-100 text-sm group-hover:text-sky-300 transition">
                        {loc.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                      </div>
                    </div>
                  </div>
                  {loc.country_code && (
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-white/10 text-slate-300 border border-white/15">
                      {loc.country_code}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : query.length >= 2 && !isLoading ? (
            <div className="p-6 text-center text-slate-400 text-sm">
              Nessuna località trovata per "{query}". Prova con un altro nome.
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
