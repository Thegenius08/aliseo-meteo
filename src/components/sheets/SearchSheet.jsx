import React from 'react';
import { MapPin } from 'lucide-react';
import Sheet from '../Sheet';
import SearchBar from '../SearchBar';
import { isSameLocation } from '../../services/weatherApi';

/**
 * Sheet di ricerca: città, GPS, zone recenti e preferiti.
 * Estratto da App.jsx per alleggerirlo; nessuna logica di stato qui dentro.
 */
export default function SearchSheet({
  open,
  onClose,
  location,
  favorites,
  isCurrentFavorite,
  onSelectLocation,
  onAddFavorite,
  onRemoveFavorite,
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Cerca località"
      subtitle="Città, GPS, recenti e preferiti"
      icon={(
        <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
          <MapPin size={18} />
        </span>
      )}
    >
      <div className="space-y-4">
        <SearchBar onSelectLocation={onSelectLocation} currentLocation={location} />

        {location && !isCurrentFavorite && (
          <button type="button" onClick={() => onAddFavorite(location)} className="ds-btn-primary w-full">
            Salva “{location.name}” nei preferiti
          </button>
        )}

        <div>
          <h3 className="ds-eyebrow">Preferiti</h3>
          {favorites.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Nessun preferito: tocca il cuore su una località per ritrovarla qui in un tap.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {favorites.map((fav) => {
                const selected = isSameLocation(fav, location);
                return (
                  <li
                    key={fav.id || `${fav.latitude}_${fav.longitude}`}
                    className={`flex items-center gap-2 p-2.5 rounded-2xl border transition ${
                      selected ? 'border-sky-400/60 bg-sky-500/10' : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectLocation(fav)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <span className="block text-sm font-bold text-white truncate">{fav.name}</span>
                      <span className="block text-[11px] text-slate-400 truncate">
                        {[fav.admin1, fav.country].filter(Boolean).join(', ')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFavorite(fav)}
                      aria-label={`Rimuovi ${fav.name} dai preferiti`}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center flex-shrink-0"
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}
