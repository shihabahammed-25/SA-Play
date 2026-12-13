import { AlertCircle, ChevronRight, Pause, Play, RefreshCw } from 'lucide-react';
import type { MoodFilter, OfflineTrackRecord, Track } from '../types/music';
import { getGreeting, MOOD_FILTERS } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

interface ExploreViewProps {
  selectedMood: MoodFilter;
  onSelectMood: (mood: MoodFilter) => void;
  tracks: Track[];
  isLoading: boolean;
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

export function ExploreView({
  selectedMood,
  onSelectMood,
  tracks,
  isLoading,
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
}: ExploreViewProps) {
  const greeting = getGreeting(new Date().getHours());
  const trendingTracks = tracks.slice(0, 8);
  const quickPicks = tracks.slice(0, 16);

  return (
    <div className="space-y-8 pb-6">
      {/* Minimal Greeting Header */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#A1A1AA] mb-1">Global Live Feed</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA] text-balance">
            {greeting}
          </h1>
        </div>
      </header>

      {/* Dynamic Global Category Pills */}
      <div
        role="group"
        aria-label="Global music categories"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {MOOD_FILTERS.map((mood) => {
          const active = selectedMood === mood;
          return (
            <button
              key={mood}
              type="button"
              onClick={() => onSelectMood(mood)}
              aria-pressed={active}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-medium transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                active
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold shadow-sm'
                  : 'bg-zinc-900/80 text-[#A1A1AA] hover:text-[#FAFAFA] hairline-border hover:bg-zinc-800/80'
              }`}
            >
              {mood}
            </button>
          );
        })}
      </div>

      {/* API Error State */}
      {!isLoading && errorMessage && tracks.length === 0 ? (
        <div
          role="alert"
          className="rounded-3xl glass-surface p-8 text-center space-y-4"
        >
          <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#FAFAFA]">Could not load tracks</p>
            <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] px-5 py-2 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <>
          {/* Trending Now Horizontal Scrollable Cards */}
          <section aria-labelledby="trending-heading" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2
                id="trending-heading"
                className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
              >
                Trending Now
              </h2>
              <span className="text-xs text-[#A1A1AA] inline-flex items-center gap-1">
                {selectedMood === 'All' ? 'Global Mix' : selectedMood}
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>

            {isLoading ? (
              <div className="flex gap-4 overflow-x-auto no-scrollbar">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="w-40 sm:w-44 shrink-0 space-y-2.5">
                    <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-2xl skeleton-shimmer" />
                    <div className="h-3.5 w-32 rounded-md skeleton-shimmer" />
                    <div className="h-3 w-24 rounded-md skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                {trendingTracks.map((track) => {
                  const active = currentTrackId === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onPlayTrack(track, tracks)}
                      aria-label={`Play trending track ${track.title} by ${track.artist}`}
                      className="group w-40 sm:w-44 shrink-0 snap-start text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-2xl"
                    >
                      <div className="relative w-40 h-40 sm:w-44 sm:h-44 rounded-2xl overflow-hidden hairline-border bg-zinc-900">
                        <ArtworkImage
                          src={track.thumbnail}
                          alt={`${track.title} cover art`}
                          className="w-full h-full"
                          imgClassName="group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80" />
                        <span
                          className={`absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded text-[10px] font-mono-tabular uppercase tracking-wide backdrop-blur-md border ${
                            track.source === 'jiosaavn'
                              ? 'bg-emerald-950/75 text-emerald-300 border-emerald-500/30'
                              : 'bg-black/65 text-zinc-200 border-white/15'
                          }`}
                        >
                          {track.source === 'jiosaavn' ? 'HQ' : 'Global'}
                        </span>
                        <span
                          className={`absolute bottom-3 right-3 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
                            active
                              ? 'bg-[var(--accent-color)] text-zinc-950 opacity-100 scale-100'
                              : 'bg-zinc-950/85 text-white opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                          }`}
                        >
                          {active && isPlaying ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                      <p
                        className={`mt-2.5 text-sm font-medium truncate ${
                          active ? 'text-[var(--accent-color)]' : 'text-[#FAFAFA]'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-xs text-[#A1A1AA] truncate mt-0.5">{track.artist}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quick Picks Vertical List */}
          <section aria-labelledby="quick-picks-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2
                id="quick-picks-heading"
                className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
              >
                Quick Picks
              </h2>
              <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                {isLoading ? 'Loading…' : `${quickPicks.length} tracks`}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 px-3 py-2.5 rounded-2xl bg-zinc-900/40"
                  >
                    <div className="w-12 h-12 rounded-xl skeleton-shimmer shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-48 max-w-full rounded skeleton-shimmer" />
                      <div className="h-3 w-32 rounded skeleton-shimmer" />
                    </div>
                    <div className="h-3 w-10 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1">
                {quickPicks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isActive={currentTrackId === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(track.id)}
                    isDownloaded={offlineMap.has(track.id)}
                    isDownloading={downloadingIds.has(track.id)}
                    downloadProgress={downloadProgressMap.get(track.id)}
                    onPlay={(t) => onPlayTrack(t, tracks)}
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
            )}
          </section>
        </>
      )}
    </div>
  );
}
