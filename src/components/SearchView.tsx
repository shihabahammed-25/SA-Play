import { FormEvent, useRef } from 'react';
import { AlertCircle, Clock, RefreshCw, Search, X } from 'lucide-react';
import type { MusicSourceMode, OfflineTrackRecord, Track } from '../types/music';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSubmitSearch: (searchTerm: string) => void;
  sourceMode: MusicSourceMode;
  onChangeSourceMode: (mode: MusicSourceMode) => void;
  recentSearches: string[];
  onClearRecent: () => void;
  results: Track[];
  isLoading: boolean;
  hasSearched: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineMap: Map<string, OfflineTrackRecord>;
  downloadingIds: Set<string>;
  downloadProgressMap: Map<string, number>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onSaveToDevice: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

const SUGGESTED_SEARCHES = [
  'Meghdol',
  'Arijit Singh',
  'Coke Studio Pakistan',
  'Despacito',
  'BTS',
  'Shironamhin',
];

const SOURCE_OPTIONS: { value: MusicSourceMode; label: string }[] = [
  { value: 'all', label: 'All Sources' },
  { value: 'jiosaavn', label: 'HQ Direct (Saavn)' },
  { value: 'youtube', label: 'Global (YouTube)' },
];

export function SearchView({
  query,
  onQueryChange,
  onSubmitSearch,
  sourceMode,
  onChangeSourceMode,
  recentSearches,
  onClearRecent,
  results,
  isLoading,
  hasSearched,
  errorMessage,
  onRetry,
  currentTrackId,
  isPlaying,
  likedIds,
  offlineMap,
  downloadingIds,
  downloadProgressMap,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onSaveToDevice,
  onRemoveDownload,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
}: SearchViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onSubmitSearch(query.trim());
    }
  };

  return (
    <div className="space-y-6 pb-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
          Search
        </h1>
        <p className="text-xs text-[#A1A1AA]">
          Search Bangla, Hindi, Urdu, English, Spanish, Korean, Arabic, Japanese &amp; remixes
        </p>
      </header>

      {/* Instant Pill-Shaped Glassmorphic Search Bar */}
      <form onSubmit={handleSubmit} role="search" className="relative">
        <label htmlFor="sa-play-search-input" className="sr-only">
          Search songs, artists, languages, or covers
        </label>
        <Search
          className="w-4 h-4 text-[#A1A1AA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id="sa-play-search-input"
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search any song, language, cover, or artist…"
          className="w-full h-12 pl-11 pr-12 rounded-full glass-surface text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)] transition-all"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </form>

      {/* Unified Source Filter Chips */}
      <div
        role="group"
        aria-label="Music search source"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        {SOURCE_OPTIONS.map((opt) => {
          const active = sourceMode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeSourceMode(opt.value)}
              aria-pressed={active}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                  : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 hairline-border'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Recent & Suggested Search Chips */}
      {recentSearches.length > 0 && (
        <section aria-label="Recent searches" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium text-[#A1A1AA]">Recent searches</h2>
            <button
              type="button"
              onClick={onClearRecent}
              className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors min-h-[32px] px-2"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  onQueryChange(term);
                  onSubmitSearch(term);
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-zinc-900/80 hover:bg-zinc-800 hairline-border text-xs text-zinc-200 transition-colors"
              >
                <Clock className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                <span>{term}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!hasSearched && !query.trim() && (
        <section aria-label="Try searching for" className="space-y-2.5">
          <h2 className="text-xs font-medium text-[#A1A1AA]">Global quick searches</h2>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  onQueryChange(term);
                  onSubmitSearch(term);
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-zinc-900/60 hover:bg-zinc-800 hairline-border text-xs text-zinc-300 transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search Results */}
      <section aria-live="polite" className="space-y-3">
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3.5 px-3 py-2.5 rounded-2xl bg-zinc-900/40"
              >
                <div className="w-12 h-12 rounded-xl skeleton-shimmer shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-52 max-w-full rounded skeleton-shimmer" />
                  <div className="h-3 w-36 rounded skeleton-shimmer" />
                </div>
                <div className="h-3 w-12 rounded skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <div role="alert" className="rounded-2xl glass-surface p-8 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#FAFAFA]">Search request failed</p>
              <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : results.length > 0 ? (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-[#FAFAFA]">
                {hasSearched ? 'Search Results' : 'Live Tracks'}
              </h2>
              <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                {results.length} tracks
              </span>
            </div>
            <div className="space-y-1">
              {results.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrackId === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isDownloaded={offlineMap.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  downloadProgress={downloadProgressMap.get(track.id)}
                  onPlay={(t) => onPlayTrack(t, results)}
                  onToggleLike={onToggleLike}
                  onDownload={onDownload}
                  onSaveToDevice={onSaveToDevice}
                  onRemoveDownload={onRemoveDownload}
                  onPlayNext={onPlayNext}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))}
            </div>
          </>
        ) : hasSearched ? (
          <div className="rounded-2xl glass-surface p-8 text-center space-y-2">
            <p className="text-sm font-medium text-[#FAFAFA]">No tracks found</p>
            <p className="text-xs text-[#A1A1AA]">
              Try switching to All Sources or entering a different song title or artist.
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
