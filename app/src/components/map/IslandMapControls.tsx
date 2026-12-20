import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import Link from 'next/link';
import { PLANNING_AREAS, isSingaporeCoordinates, type EwasteAccept, type PointsLayer } from '@binwhere/core';
import type { useIslandPoints } from '@/hooks/useIslandMapData';
import { searchMap, toggleLayer, type MapOrigin, type SearchHit, type SelectedPoint } from '@/lib/island-map';
import { ALL_POINT_LAYERS, MAP_LAYER_META, MAP_POINT_COLORS } from '@/lib/web-map-style';
import { AppleIcon, CameraIcon, TrackedAppStoreLink } from '@/components/site/TrackedLinks';

// Keep /map consistently English like the other public SEO pages; do not mix locale-driven i18n into one section.
const EWASTE_FILTER_OPTIONS: readonly { id: EwasteAccept | 'all'; label: string }[] = [
  { id: 'all', label: 'All E-Waste' },
  { id: 'ict', label: 'ICT / Power Banks' },
  { id: 'battery', label: 'Batteries' },
  { id: 'lamp', label: 'Bulbs & Lamps' },
  { id: 'non_regulated', label: 'Small Appliances' },
  { id: 'all_regulated', label: 'All Regulated' },
];

interface Props {
  points: ReturnType<typeof useIslandPoints>;
  selectedArea: string;
  onAreaSelect: (code: string) => void;
  onPointSelect: (point: SelectedPoint) => void;
  visibleLayers: PointsLayer[];
  setVisibleLayers: Dispatch<SetStateAction<PointsLayer[]>>;
  ewasteFilter: EwasteAccept | 'all';
  setEwasteFilter: (filter: EwasteAccept | 'all') => void;
  userOrigin: MapOrigin | null;
  onLocate: (origin: MapOrigin) => void;
  pickingOrigin: boolean;
  setPickingOrigin: Dispatch<SetStateAction<boolean>>;
}

export function IslandMapControls({
  points, selectedArea, onAreaSelect, onPointSelect, visibleLayers, setVisibleLayers,
  ewasteFilter, setEwasteFilter, userOrigin, onLocate, pickingOrigin, setPickingOrigin,
}: Props) {
  const { pointsData, pointsLoading, pointsError, layerCounts, totalCount } = points;
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [geoStatus, setGeoStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const searchHits = useMemo(() => searchMap(searchQuery, pointsData), [searchQuery, pointsData]);

  useEffect(() => {
    if (window.innerWidth < 768) setPanelOpen(false);
  }, []);

  function handleSelectSearchHit(hit: SearchHit) {
    setSearchOpen(false);
    setSearchQuery(hit.title);
    if (hit.kind === 'area') {
      onAreaSelect(hit.areaCode);
      return;
    }
    if (!visibleLayers.includes(hit.layer)) {
      setVisibleLayers((prev) => [...prev, hit.layer]);
    }
    onPointSelect(hit.point);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searchHits.length > 0) {
      handleSelectSearchHit(searchHits[0]);
    } else {
      setSearchOpen(true);
    }
  }

  function handleLocateMe() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('error');
      setGeoError('Location is not supported in this browser.');
      return;
    }
    setGeoStatus('locating');
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!isSingaporeCoordinates(latitude, longitude)) {
          setGeoStatus('error');
          setGeoError('Your GPS position is outside Singapore. Pick a Planning Area instead.');
          return;
        }
        setGeoStatus('idle');
        onLocate({ lat: latitude, lng: longitude, label: 'Your location' });
      },
      () => {
        setGeoStatus('error');
        setGeoError('Location permission denied. Choose a Planning Area or pin a start point.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <>
      {/* Top Navigation Bar */}
      <header className="absolute top-0 inset-x-0 z-30 pointer-events-none">
        <div className="px-3 sm:px-5 pt-3 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-2xl bg-[#071321]/90 backdrop-blur-md border border-slate-700/60 px-3 sm:px-4 py-2 shadow-xl">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/binwhere-logo.png" alt="BinWhere" width={22} height={22} />
              <span className="text-base font-bold tracking-tight">
                <span className="text-emerald-400">Bin</span>
                <span className="text-sky-400">Where</span>
              </span>
            </Link>
            <span className="hidden md:inline-block h-4 w-px bg-slate-700" />
            <nav className="hidden md:flex items-center gap-1 text-xs font-medium text-slate-300">
              <Link href="/items" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                Items Guide
              </Link>
              <Link href="/areas" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                32 Areas
              </Link>
              <Link href="/reports/singapore-recycling-access-2026" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                2026 Report
              </Link>
              <Link href="/blog" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                Blog
              </Link>
            </nav>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              className="md:hidden inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#071321]/90 backdrop-blur-md border border-slate-700/60 text-xs font-semibold text-slate-100 shadow-lg"
            >
              <span>{panelOpen ? 'Hide Filters' : 'Filters'}</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-lg transition-colors"
            >
              <CameraIcon size={15} />
              <span>AI Scan</span>
            </Link>
            <TrackedAppStoreLink
              placement="site_header"
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/70 text-white text-xs sm:text-sm font-medium shadow-lg transition-colors"
            >
              <AppleIcon size={15} />
              <span>iPhone App</span>
            </TrackedAppStoreLink>
          </div>
        </div>
      </header>

      {/* Pick-origin hint banner */}
      {pickingOrigin && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-emerald-950/95 border border-emerald-400/50 px-4 py-2 text-xs text-emerald-100 shadow-2xl">
          <span>Tap anywhere in Singapore to pin your walking start point</span>
          <button
            type="button"
            onClick={() => setPickingOrigin(false)}
            className="font-semibold text-emerald-300 hover:text-white underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Left Floating Control Panel (Search + Planning Areas + 5 Layers) */}
      {panelOpen && (
        <aside className="absolute top-16 left-3 sm:left-5 z-20 w-[calc(100vw-24px)] max-w-[330px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-2xl bg-[#071321]/92 backdrop-blur-md border border-slate-700/60 p-4 shadow-2xl space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight">
                Singapore Recycling Map
              </h1>
              <p className="text-xs text-slate-400">
                {pointsLoading
                  ? 'Loading island-wide network…'
                  : `${totalCount.toLocaleString('en-SG')} verified drop-off points`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onAreaSelect('')}
              className="text-xs text-sky-300 hover:text-sky-200 font-medium px-2 py-1 rounded-lg hover:bg-white/5"
            >
              Island View
            </button>
          </div>

          {pointsError && (
            <p role="alert" className="text-xs text-amber-200 bg-amber-950/70 border border-amber-500/40 rounded-lg px-3 py-2">
              {pointsError}
            </p>
          )}

          {/* Search box (Planning Area, Mall, Street, Block) */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <label htmlFor="map-search-input" className="sr-only">
              Search planning area, mall, or street
            </label>
            <input
              id="map-search-input"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search mall, street, or town…"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50 focus:border-emerald-400"
            />
            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[#0b1b2d] border border-slate-700 shadow-2xl max-h-60 overflow-y-auto z-40">
                {searchHits.length > 0 ? (
                  <ul className="divide-y divide-slate-800">
                    {searchHits.map((hit) => (
                      <li key={hit.key}>
                        <button
                          type="button"
                          onClick={() => handleSelectSearchHit(hit)}
                          className="w-full text-left px-3 py-2.5 hover:bg-white/10 transition-colors flex items-start gap-2.5"
                        >
                          <span
                            className="mt-1 w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: hit.kind === 'point' ? MAP_POINT_COLORS[hit.layer] : '#38bdf8',
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-white truncate">{hit.title}</span>
                            <span className="block text-[11px] text-slate-400 truncate">{hit.subtitle}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-3 py-2.5 text-xs text-slate-400">
                    No matching town, mall, or street found. Try picking a Planning Area below.
                  </p>
                )}
              </div>
            )}
          </form>

          {/* 32 Planning Area Jump */}
          <div>
            <label htmlFor="planning-area-select" className="block text-xs font-medium text-slate-400 mb-1.5">
              Jump to URA Planning Area (32)
            </label>
            <select
              id="planning-area-select"
              value={selectedArea}
              onChange={(e) => onAreaSelect(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
            >
              <option value="">All Singapore (Island View)</option>
              {PLANNING_AREAS.map((area) => (
                <option key={area.code} value={area.code}>
                  {area.names.en} ({area.names.zh})
                </option>
              ))}
            </select>
          </div>

          {/* 5 Layer Toggles */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-400">Recycling Layers</span>
              <button
                type="button"
                onClick={() =>
                  setVisibleLayers((prev) =>
                    prev.length === ALL_POINT_LAYERS.length ? ['return_point'] : [...ALL_POINT_LAYERS],
                  )
                }
                className="text-sky-300 hover:text-sky-200 font-medium"
              >
                {visibleLayers.length === ALL_POINT_LAYERS.length ? 'BCRS Only' : 'Show All'}
              </button>
            </div>
            <div className="space-y-1.5">
              {MAP_LAYER_META.map((layer) => {
                const active = visibleLayers.includes(layer.id);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setVisibleLayers((prev) => toggleLayer(prev, layer.id))}
                    aria-pressed={active}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-slate-800/80 border-slate-600 text-white'
                        : 'bg-slate-900/40 border-slate-800 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{
                          backgroundColor: layer.color,
                          boxShadow: active ? `0 0 10px ${layer.color}` : 'none',
                          opacity: active ? 1 : 0.3,
                        }}
                      />
                      <span className="text-xs font-semibold truncate">{layer.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {layerCounts[layer.id].toLocaleString('en-SG')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* E-Waste Granular Filter (powered by ewasteAccepts) */}
          {visibleLayers.includes('ewaste') && (
            <div className="pt-1 border-t border-slate-800">
              <p className="text-xs font-medium text-amber-300/90 mb-1.5">
                E-Waste Accepted Type
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EWASTE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={ewasteFilter === opt.id}
                    onClick={() => setEwasteFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      ewasteFilter === opt.id
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-400/60'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Origin controls */}
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={geoStatus === 'locating'}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-semibold transition-colors"
            >
              {geoStatus === 'locating' ? 'Locating…' : 'Use My GPS'}
            </button>
            <button
              type="button"
              onClick={() => setPickingOrigin((v) => !v)}
              className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                pickingOrigin
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {pickingOrigin ? 'Tap Map…' : 'Pin Start Point'}
            </button>
          </div>
          {userOrigin && (
            <p className="text-xs text-slate-400">
              Start point: <span className="text-emerald-300 font-medium">{userOrigin.label}</span>
            </p>
          )}
          {geoError && <p className="text-xs text-amber-300">{geoError}</p>}
        </aside>
      )}
    </>
  );
}
