import React from 'react';
import { X, Heart, MapPin, Trash2, Plus } from 'lucide-react';
import useLockBodyScroll from '../hooks/useLockBodyScroll';

export default function FavoritesModal({
  isOpen,
  onClose,
  favorites = [],
  onSelectFavorite,
  onRemoveFavorite,
  currentLocation,
  onAddCurrentToFavorites
}) {
  useLockBodyScroll(isOpen);
  if (!isOpen) return null;

  const isCurrentInFavs = favorites.some(
    f => f.id === currentLocation?.id || (Math.abs(f.latitude - (currentLocation?.latitude || 0)) < 0.01 && Math.abs(f.longitude - (currentLocation?.longitude || 0)) < 0.01)
  );

  return (
    <div className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl animate-in fade-in duration-200">
      <div className="liquid-glass modal-panel border border-white/20 rounded-[2.5rem] max-w-md w-full custom-scrollbar shadow-2xl p-6 md:p-7 space-y-5 bg-slate-900/90">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <Heart size={20} className="fill-rose-400" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-lg">Città Preferite</h3>
              <p className="text-xs text-slate-300">Accesso rapido alle tue località salvate</p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Chiudi preferiti"
            className="p-2 rounded-full bg-white/10 text-slate-300 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        {/* Add current location button if not already favorite */}
        {currentLocation && !isCurrentInFavs && (
          <button
            onClick={() => onAddCurrentToFavorites(currentLocation)}
            className="w-full p-3 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 rounded-2xl flex items-center justify-center space-x-2 text-rose-200 font-bold text-xs transition"
          >
            <Plus size={16} />
            <span>Salva "{currentLocation.name}" nei Preferiti</span>
          </button>
        )}

        {/* Favorites list */}
        <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pr-1">
          {favorites.length > 0 ? (
            favorites.map((fav) => (
              <div
                key={fav.id}
                className="p-3 liquid-glass-card rounded-2xl flex items-center justify-between group transition"
              >
                <button
                  onClick={() => {
                    onSelectFavorite(fav);
                    onClose();
                  }}
                  className="flex items-center space-x-3 text-left flex-1"
                >
                  <div className="p-2 rounded-xl bg-white/10 text-sky-400 group-hover:text-white group-hover:bg-sky-500 transition">
                    <MapPin size={16} />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-100 group-hover:text-sky-300 transition">
                      {fav.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {[fav.admin1, fav.country].filter(Boolean).join(', ')}
                    </div>
                  </div>
                </button>

                <button
                  onClick={() => onRemoveFavorite(fav.id)}
                  className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 rounded-xl transition"
                  title="Rimuovi dai preferiti"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-slate-400 text-sm">
              Nessuna città salvata nei preferiti.
            </div>
          )}
        </div>

        <div className="pt-2 text-center">
          <button
            onClick={onClose}
            className="w-full py-3 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-2xl transition"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
