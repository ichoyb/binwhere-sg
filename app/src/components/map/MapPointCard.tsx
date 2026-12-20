import type { EwasteAccept } from '@binwhere/core';
import type { RouteState } from '@/hooks/useIslandMapData';
import type { MapOrigin, SelectedPoint } from '@/lib/island-map';
import { formatDistance, estimateWalkTime } from '@/lib/format';
import { getNavigationUrl } from '@/lib/navigation';
import { MAP_LAYER_META, haversineKm } from '@/lib/web-map-style';

const EWASTE_BADGE_LABELS: Readonly<Record<EwasteAccept, string>> = {
  ict: 'ICT & Power Banks',
  battery: 'Batteries',
  lamp: 'Bulbs & Lamps',
  non_regulated: 'Small Appliances',
  all_regulated: 'All Regulated (incl. Large Appliances & PMD)',
};

interface Props {
  selectedPoint: SelectedPoint;
  userOrigin: MapOrigin | null;
  routeState: RouteState;
  onCalculateRoute: () => void;
  onClose: () => void;
}

export function MapPointCard({ selectedPoint, userOrigin, routeState, onCalculateRoute, onClose }: Props) {
  const selectedLayerMeta = MAP_LAYER_META.find((m) => m.id === selectedPoint.layer);
  if (!selectedLayerMeta) return null;
  const straightLineKm = userOrigin
    ? haversineKm(userOrigin.lat, userOrigin.lng, selectedPoint.lat, selectedPoint.lng)
    : null;

  return (
    <section
      aria-label="Selected recycling point"
      className="absolute bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-14 z-30 w-[calc(100vw-24px)] max-w-[380px] rounded-2xl bg-[#071321]/95 backdrop-blur-md border border-slate-600/70 p-4 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full mb-1.5"
            style={{
              backgroundColor: `${selectedLayerMeta.color}22`,
              color: selectedLayerMeta.color,
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedLayerMeta.color }} />
            {selectedLayerMeta.label}
          </span>
          <h2 className="text-sm font-bold text-white leading-snug">{selectedPoint.name}</h2>
          {selectedPoint.address && (
            <p className="mt-1 text-xs text-slate-300 leading-relaxed">{selectedPoint.address}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="text-slate-400 hover:text-white text-sm px-2 py-1 rounded-lg hover:bg-white/10 shrink-0"
        >
          ✕
        </button>
      </div>

      {selectedPoint.ewasteAccepts.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {selectedPoint.ewasteAccepts.map((kind) => (
            <span
              key={kind}
              className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-200 border border-amber-400/30"
            >
              {EWASTE_BADGE_LABELS[kind]}
            </span>
          ))}
        </div>
      )}

      {/* Distance / Route summary */}
      <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-2">
        {routeState.data ? (
          <div className="flex items-center justify-between text-xs bg-emerald-950/60 border border-emerald-400/30 rounded-xl px-3 py-2">
            <span className="text-emerald-200 font-semibold">
              OSRM Walk Route: {formatDistance(routeState.data.distanceM / 1000)}
            </span>
            <span className="text-emerald-300 font-mono">
              ~{Math.max(1, Math.round(routeState.data.durationS / 60))} min
            </span>
          </div>
        ) : straightLineKm !== null ? (
          <p className="text-xs text-slate-400">
            Straight-line from {userOrigin?.label}:{' '}
            <span className="text-slate-200 font-medium">
              {formatDistance(straightLineKm)} (~{estimateWalkTime(straightLineKm)} min walk)
            </span>
          </p>
        ) : (
          <p className="text-xs text-slate-400">
            Pick a Planning Area, Use My GPS, or Pin Start Point to compute a walking route.
          </p>
        )}

        {routeState.error && (
          <p className="text-xs text-amber-300 leading-snug">{routeState.error}</p>
        )}

        <div className="flex flex-wrap gap-2 pt-0.5">
          <button
            type="button"
            onClick={onCalculateRoute}
            disabled={routeState.loading}
            className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            {routeState.loading ? 'Routing…' : 'Walking Route'}
          </button>
          <a
            href={getNavigationUrl(selectedPoint.lat, selectedPoint.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold transition-colors"
          >
            Google Maps ↗
          </a>
        </div>
      </div>
    </section>
  );
}
