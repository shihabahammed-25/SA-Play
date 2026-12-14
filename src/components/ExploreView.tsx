import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Disc3,
  DownloadCloud,
  Heart,
  Infinity as InfinityIcon,
  ListMusic,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Shuffle,
  Video,
} from 'lucide-react';
import type {
  ExploreShelvesData,
  HomeCommunityPlaylist,
  MoodFilter,
  OfflineTrackRecord,
  Playlist,
  Track,
} from '../types/music';
import { formatTime, getGreeting, MOOD_FILTERS } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { DownloadActionButton } from './DownloadActionButton';

interface ExploreViewProps {
  selectedMood: MoodFilter;
  onSelectMood: (mood: MoodFilter) => void;
  shelves: ExploreShelvesData;
  userPlaylists: Playlist[];
  unlimitedTracks: Track[];
  isLoadingUnlimited: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onRefreshMix: () => void;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineMap: Map<string, OfflineTrackRecord>;
  downloadingIds: Set<string>;
  downloadProgressMap: Map<string, number>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayVideo: (track: Track, list: Track[]) => void;
  onShuffleSpeedDial: () => void;
  onPlayCommunityPlaylist: (playlist: HomeCommunityPlaylist) => void;
  onDownloadPlaylistTracks: (tracks: Track[], label: string) => void;
  onCreatePlaylist: (name: string) => void;
  onOpenLibraryPlaylists: () => void;
  onLoadMoreUnlimited: () => void;
  onSelectMoodGenreCard: (query: string) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onDownload: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
}

interface HorizontalTrackShelfProps {
  id: string;
  title: string;
  subtitle?: string;
  tracks: Track[];
  isLoading: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  offlineMap: Map<string, OfflineTrackRecord>;
  downloadingIds: Set<string>;
  downloadProgressMap: Map<string, number>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onDownload: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
}

function HorizontalTrackShelf({
  id,
  title,
  subtitle,
  tracks,
  isLoading,
  currentTrackId,
  isPlaying,
  offlineMap,
  downloadingIds,
  downloadProgressMap,
  onPlayTrack,
  onDownload,
  onRemoveDownload,
}: HorizontalTrackShelfProps) {
  if (!isLoading && tracks.length === 0) return null;

  return (
    <section aria-labelledby={id} className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold tracking-tight text-[#FAFAFA] truncate">
            {title}
          </h2>
          {subtitle && <p className="text-[11px] text-[#A1A1AA] truncate">{subtitle}</p>}
        </div>
        <span className="text-xs text-[#A1A1AA] inline-flex items-center gap-1 shrink-0">
          <span>{tracks.length > 0 ? `${tracks.length} tracks` : ''}</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-x-auto no-scrollbar">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="w-36 sm:w-44 shrink-0 space-y-2.5">
              <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl skeleton-shimmer" />
              <div className="h-3.5 w-28 rounded-md skeleton-shimmer" />
              <div className="h-3 w-20 rounded-md skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
          {tracks.map((track) => {
            const active = currentTrackId === track.id;
            return (
              <div
                key={track.id}
                className="group relative w-36 sm:w-44 shrink-0 snap-start"
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, tracks)}
                  aria-label={`Play ${track.title} by ${track.artist}`}
                  className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-2xl"
                >
                  <div
                    className={`relative w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-zinc-900 transition-all ${
                      active ? 'ring-2 ring-[var(--accent-color)]' : 'hairline-border'
                    }`}
                  >
                    <ArtworkImage
                      src={track.thumbnail}
                      alt={`${track.title} cover art`}
                      className="w-full h-full"
                      imgClassName="group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                    <span className="absolute top-2.5 left-2.5 text-[10px] font-mono-tabular uppercase tracking-wide text-zinc-200 bg-black/55 px-1.5 py-0.5 rounded-md backdrop-blur-sm">
                      {track.source === 'jiosaavn' ? 'HQ' : 'Global'}
                    </span>
                    <span
                      className={`absolute bottom-3 right-3 w-9 h-9 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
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

                <div className="absolute top-2 right-2 z-10">
                  <DownloadActionButton
                    trackTitle={track.title}
                    isDownloaded={offlineMap.has(track.id)}
                    isDownloading={downloadingIds.has(track.id)}
                    progress={downloadProgressMap.get(track.id)}
                    variant="compact-icon"
                    className="bg-black/60 backdrop-blur-md"
                    onDownload={() => onDownload(track)}
                    onRemoveDownload={() => onRemoveDownload(track.id)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ExploreView({
  selectedMood,
  onSelectMood,
  shelves,
  userPlaylists,
  unlimitedTracks,
  isLoadingUnlimited,
  isLoading,
  errorMessage,
  onRetry,
  onRefreshMix,
  currentTrackId,
  isPlaying,
  likedIds,
  offlineMap,
  downloadingIds,
  downloadProgressMap,
  onPlayTrack,
  onPlayVideo,
  onShuffleSpeedDial,
  onPlayCommunityPlaylist,
  onDownloadPlaylistTracks,
  onCreatePlaylist,
  onOpenLibraryPlaylists,
  onLoadMoreUnlimited,
  onSelectMoodGenreCard,
  onToggleLike,
  onAddToPlaylist,
  onDownload,
  onRemoveDownload,
}: ExploreViewProps) {
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef(onLoadMoreUnlimited);
  loadMoreRef.current = onLoadMoreUnlimited;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreRef.current();
        }
      },
      { rootMargin: '260px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [unlimitedTracks.length, isLoading]);

  const greeting = getGreeting(new Date().getHours());
  const totalTracks =
    shelves.speedDial.length +
    shelves.trendingPlaylists.length +
    shelves.workoutCardio.length +
    shelves.classicHits.length;

  const handleCreatePlaylistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewPlaylistName('');
    setShowCreatePlaylist(false);
  };

  return (
    <div className="space-y-8 pb-6">
      {/* Greeting Header + Refresh Mix */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#A1A1AA] mb-1 inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[var(--accent-color)]" aria-hidden="true" />
            <span>YouTube Music Discovery &amp; Radio</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA] text-balance">
            {greeting}
          </h1>
        </div>

        <button
          type="button"
          onClick={onRefreshMix}
          disabled={isLoading}
          aria-label="Refresh Mix"
          className="min-h-[38px] px-3.5 py-2 rounded-full material-surface hover:brightness-110 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-2 transition-all disabled:opacity-50 shrink-0 whitespace-nowrap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[var(--accent-color)] ${
              isLoading ? 'animate-spin' : ''
            }`}
          />
          <span>Refresh Mix</span>
        </button>
      </header>

      {/* Mood & Genre Pills */}
      <div
        role="group"
        aria-label="Mood and genre filters"
        className="flex items-center gap-2 overflow-x-auto md:overflow-visible md:flex-wrap no-scrollbar pb-1"
      >
        {MOOD_FILTERS.map((mood) => {
          const active = selectedMood === mood;
          return (
            <button
              key={mood}
              type="button"
              onClick={() => onSelectMood(mood)}
              aria-pressed={active}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] ${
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
      {!isLoading && errorMessage && totalTracks === 0 ? (
        <div role="alert" className="rounded-3xl glass-surface p-8 text-center space-y-4">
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
          {/* 1. Speed Dial (3x3 Square Grid + Shuffle Play) */}
          <section aria-labelledby="speed-dial-heading" className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="speed-dial-heading"
                  className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
                >
                  Speed Dial
                </h2>
                <p className="text-[11px] text-[#A1A1AA] truncate">
                  Quick-play 3x3 mix · Tap to stream or cache
                </p>
              </div>
              <button
                type="button"
                onClick={onShuffleSpeedDial}
                disabled={isLoading || shelves.speedDial.length === 0}
                aria-label="Shuffle play Speed Dial"
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg hover:brightness-105 disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Shuffle Play</span>
              </button>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="aspect-square rounded-2xl skeleton-shimmer" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                {shelves.speedDial.slice(0, 9).map((track) => {
                  const active = currentTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`group relative aspect-square rounded-2xl overflow-hidden bg-zinc-900 transition-all duration-300 ${
                        active
                          ? 'ring-2 ring-[var(--accent-color)] shadow-[0_8px_28px_rgba(var(--accent-rgb),0.28)]'
                          : 'hairline-border'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, shelves.speedDial)}
                        aria-label={`Play ${track.title} by ${track.artist}`}
                        className="w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)]"
                      >
                        <ArtworkImage
                          src={track.thumbnail}
                          alt={`${track.title} cover`}
                          className="w-full h-full"
                          imgClassName="group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

                        <div
                          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[var(--accent-color)] text-zinc-950 flex items-center justify-center shadow-lg">
                            {active && isPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>

                        <div className="absolute inset-x-0 bottom-0 p-2 sm:p-3 pointer-events-none">
                          <p
                            className={`text-xs sm:text-sm font-semibold truncate leading-tight ${
                              active ? 'text-[var(--accent-color)]' : 'text-white'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="text-[10px] sm:text-xs text-zinc-300 truncate mt-0.5">
                            {track.artist}
                          </p>
                        </div>
                      </button>

                      <div className="absolute top-1.5 right-1.5 z-10">
                        <DownloadActionButton
                          trackTitle={track.title}
                          isDownloaded={offlineMap.has(track.id)}
                          isDownloading={downloadingIds.has(track.id)}
                          progress={downloadProgressMap.get(track.id)}
                          variant="compact-icon"
                          className="bg-black/60 backdrop-blur-md"
                          onDownload={() => onDownload(track)}
                          onRemoveDownload={() => onRemoveDownload(track.id)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Your Playlists (Quick Create, Play & Background Sync Offline) */}
          <section aria-labelledby="your-playlists-heading" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="your-playlists-heading"
                  className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
                >
                  Your Playlists
                </h2>
                <p className="text-[11px] text-[#A1A1AA] truncate">
                  Create custom playlists &amp; sync them offline in the background
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCreatePlaylist((prev) => !prev)}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Playlist</span>
                </button>
                {userPlaylists.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenLibraryPlaylists}
                    className="min-h-[34px] px-3 py-1 rounded-full material-surface text-xs text-zinc-200 hover:text-white whitespace-nowrap"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>

            {showCreatePlaylist && (
              <form onSubmit={handleCreatePlaylistSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Name your playlist (e.g. Late Night Vibes)…"
                  aria-label="New home playlist name"
                  autoFocus
                  className="flex-1 h-10 px-4 rounded-2xl material-surface text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim()}
                  className="h-10 px-4 rounded-2xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  Create
                </button>
              </form>
            )}

            {userPlaylists.length > 0 ? (
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                {userPlaylists.map((pl) => {
                  const cover = pl.tracks[0]?.thumbnail || '';
                  return (
                    <div
                      key={pl.id}
                      className="w-56 shrink-0 snap-start rounded-2xl material-surface p-3 space-y-2.5"
                    >
                      <div className="flex items-center gap-3">
                        {cover ? (
                          <ArtworkImage
                            src={cover}
                            alt={`${pl.name} cover`}
                            className="w-12 h-12 rounded-xl shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-zinc-900 hairline-border flex items-center justify-center text-zinc-400 shrink-0">
                            <ListMusic className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#FAFAFA] truncate">{pl.name}</p>
                          <p className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                            {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={pl.tracks.length === 0}
                          onClick={() => pl.tracks[0] && onPlayTrack(pl.tracks[0], pl.tracks)}
                          className="flex-1 min-h-[32px] px-2.5 rounded-xl bg-[var(--accent-color)] text-zinc-950 text-[11px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          disabled={pl.tracks.length === 0}
                          onClick={() => onDownloadPlaylistTracks(pl.tracks, pl.name)}
                          aria-label={`Sync playlist ${pl.name} offline`}
                          className="min-h-[32px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
                        >
                          <DownloadCloud className="w-3 h-3 text-[var(--accent-color)]" />
                          <span>Sync</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              !showCreatePlaylist && (
                <div className="rounded-2xl material-surface px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ListMusic className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
                    <p className="text-xs text-zinc-300 truncate">
                      No custom playlists yet — create one to save &amp; sync mixes offline.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreatePlaylist(true)}
                    className="min-h-[32px] px-3 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap shrink-0"
                  >
                    Create First
                  </button>
                </div>
              )
            )}
          </section>

          {/* 3. Trending Community Playlists (Expanded 8 Playlists + Batch Sync) */}
          {(isLoading || shelves.trendingPlaylists.length > 0) && (
            <section aria-labelledby="community-playlists-heading" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    id="community-playlists-heading"
                    className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
                  >
                    Trending Community Playlists
                  </h2>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Curated multi-artist playlists with one-tap background offline sync
                  </p>
                </div>
                <Disc3 className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
              </div>

              {isLoading ? (
                <div className="flex gap-4 overflow-x-auto no-scrollbar">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="w-44 sm:w-52 shrink-0 space-y-2">
                      <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl skeleton-shimmer" />
                      <div className="h-3.5 w-32 rounded skeleton-shimmer" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {shelves.trendingPlaylists.map((playlist) => (
                    <div key={playlist.id} className="group relative w-44 sm:w-52 shrink-0 snap-start">
                      <button
                        type="button"
                        onClick={() => onPlayCommunityPlaylist(playlist)}
                        aria-label={`Play playlist ${playlist.title}`}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-2xl"
                      >
                        <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden hairline-border bg-zinc-900">
                          <ArtworkImage
                            src={playlist.coverArt}
                            alt={`${playlist.title} playlist cover`}
                            className="w-full h-full"
                            imgClassName="group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                          <span className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-[var(--accent-color)] text-zinc-950 flex items-center justify-center shadow-lg opacity-90 group-hover:scale-105 transition-transform">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                          <div className="absolute bottom-3 left-3 right-14">
                            <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-zinc-300">
                              {playlist.tracks.length} tracks
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-[#FAFAFA] truncate">
                          {playlist.title}
                        </p>
                        <p className="text-xs text-[#A1A1AA] truncate">{playlist.subtitle}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDownloadPlaylistTracks(playlist.tracks, playlist.title)}
                        aria-label={`Sync playlist ${playlist.title} offline`}
                        title="Sync playlist offline in background"
                        className="absolute top-2.5 right-2.5 z-10 h-8 px-2.5 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-medium text-white hover:bg-[var(--accent-color)] hover:text-zinc-950 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <DownloadCloud className="w-3 h-3" />
                        <span>Sync</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. New Music Videos (Real Video Stage Cards) */}
          {(isLoading || shelves.newMusicVideos.length > 0) && (
            <section aria-labelledby="music-videos-heading" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    id="music-videos-heading"
                    className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
                  >
                    New Music Videos
                  </h2>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Official HD music videos · Tap to watch in real Video Stage
                  </p>
                </div>
                <Video className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
              </div>

              {isLoading ? (
                <div className="flex gap-4 overflow-x-auto no-scrollbar">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="w-60 sm:w-72 shrink-0 space-y-2">
                      <div className="w-60 sm:w-72 aspect-video rounded-2xl skeleton-shimmer" />
                      <div className="h-3.5 w-40 rounded skeleton-shimmer" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {shelves.newMusicVideos.map((videoTrack) => {
                    const active = currentTrackId === videoTrack.id;
                    return (
                      <div
                        key={videoTrack.id}
                        className="group relative w-60 sm:w-72 shrink-0 snap-start"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayVideo(videoTrack, shelves.newMusicVideos)}
                          aria-label={`Watch music video ${videoTrack.title}`}
                          className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-2xl"
                        >
                          <div
                            className={`relative w-60 sm:w-72 aspect-video rounded-2xl overflow-hidden bg-zinc-900 ${
                              active ? 'ring-2 ring-[var(--accent-color)]' : 'hairline-border'
                            }`}
                          >
                            <ArtworkImage
                              src={videoTrack.thumbnail}
                              alt={`${videoTrack.title} video thumbnail`}
                              className="w-full h-full"
                              imgClassName="group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25" />
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-[10px] font-medium text-white inline-flex items-center gap-1">
                              <Video className="w-3 h-3 text-[var(--accent-color)]" />
                              <span>{videoTrack.directVideoUrl ? 'HD Video' : 'Video'}</span>
                            </span>
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="w-11 h-11 rounded-full bg-black/70 backdrop-blur-md text-white flex items-center justify-center border border-white/20 group-hover:bg-[var(--accent-color)] group-hover:text-zinc-950 transition-colors">
                                <Play className="w-5 h-5 fill-current ml-0.5" />
                              </span>
                            </span>
                          </div>
                          <p
                            className={`mt-2 text-sm font-medium truncate ${
                              active ? 'text-[var(--accent-color)]' : 'text-[#FAFAFA]'
                            }`}
                          >
                            {videoTrack.title}
                          </p>
                          <p className="text-xs text-[#A1A1AA] truncate">{videoTrack.artist}</p>
                        </button>

                        <div className="absolute top-2 right-2 z-10">
                          <DownloadActionButton
                            trackTitle={videoTrack.title}
                            isDownloaded={offlineMap.has(videoTrack.id)}
                            isDownloading={downloadingIds.has(videoTrack.id)}
                            progress={downloadProgressMap.get(videoTrack.id)}
                            variant="compact-icon"
                            className="bg-black/65 backdrop-blur-md"
                            onDownload={() => onDownload(videoTrack)}
                            onRemoveDownload={() => onRemoveDownload(videoTrack.id)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 5. Moods & Genres (2-Column Grid Cards) */}
          <section aria-labelledby="moods-genres-heading" className="space-y-3.5">
            <div>
              <h2
                id="moods-genres-heading"
                className="text-lg font-semibold tracking-tight text-[#FAFAFA]"
              >
                Moods &amp; Genres
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Jump straight into curated global &amp; South Asian collections
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {shelves.moodsAndGenres.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectMoodGenreCard(card.query)}
                  className="relative overflow-hidden rounded-2xl p-4 text-left material-surface hover:brightness-110 active:scale-[0.99] transition-all"
                  style={{ borderLeft: `4px solid ${card.accentHex}` }}
                >
                  <p className="text-sm font-semibold text-[#FAFAFA] truncate">{card.title}</p>
                  <p className="text-[11px] text-[#A1A1AA] line-clamp-2 mt-1">{card.subtitle}</p>
                </button>
              ))}
            </div>
          </section>

          {/* 6. Bangla & Indie Spotlight */}
          <HorizontalTrackShelf
            id="bangla-spotlight-heading"
            title="Bangla &amp; Indie Spotlight"
            subtitle="Meghdol, Odd Signature, Coke Studio Bangla &amp; Shironamhin"
            tracks={shelves.banglaSpotlight}
            isLoading={isLoading}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            offlineMap={offlineMap}
            downloadingIds={downloadingIds}
            downloadProgressMap={downloadProgressMap}
            onPlayTrack={onPlayTrack}
            onDownload={onDownload}
            onRemoveDownload={onRemoveDownload}
          />

          {/* 7. Hindi, Urdu & Sufi Hits */}
          <HorizontalTrackShelf
            id="hindi-sufi-heading"
            title="Hindi, Urdu &amp; Sufi Hits"
            subtitle="Arijit Singh, Atif Aslam, Pritam &amp; Coke Studio Pakistan"
            tracks={shelves.hindiSufiHits}
            isLoading={isLoading}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            offlineMap={offlineMap}
            downloadingIds={downloadingIds}
            downloadProgressMap={downloadProgressMap}
            onPlayTrack={onPlayTrack}
            onDownload={onDownload}
            onRemoveDownload={onRemoveDownload}
          />

          {/* 8. Workout & Cardio */}
          <HorizontalTrackShelf
            id="workout-cardio-heading"
            title="Workout &amp; Cardio"
            subtitle="High-BPM rhythms for training &amp; running"
            tracks={shelves.workoutCardio}
            isLoading={isLoading}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            offlineMap={offlineMap}
            downloadingIds={downloadingIds}
            downloadProgressMap={downloadProgressMap}
            onPlayTrack={onPlayTrack}
            onDownload={onDownload}
            onRemoveDownload={onRemoveDownload}
          />

          {/* 9. Classic & Evergreen Hits */}
          <HorizontalTrackShelf
            id="classic-hits-heading"
            title="Classic &amp; Evergreen Hits"
            subtitle="Timeless songs loved across generations"
            tracks={shelves.classicHits}
            isLoading={isLoading}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            offlineMap={offlineMap}
            downloadingIds={downloadingIds}
            downloadProgressMap={downloadProgressMap}
            onPlayTrack={onPlayTrack}
            onDownload={onDownload}
            onRemoveDownload={onRemoveDownload}
          />

          {/* 10. Unlimited Suggestions (Infinite Scroll Feed) */}
          <section aria-labelledby="unlimited-suggestions-heading" className="space-y-4 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="unlimited-suggestions-heading"
                  className="text-lg font-semibold tracking-tight text-[#FAFAFA] inline-flex items-center gap-2"
                >
                  <InfinityIcon className="w-4 h-4 text-[var(--accent-color)]" />
                  <span>Unlimited Suggestions</span>
                </h2>
                <p className="text-[11px] text-[#A1A1AA]">
                  Continuous non-repeating tracks across artists &amp; languages ({unlimitedTracks.length} loaded)
                </p>
              </div>
              <button
                type="button"
                onClick={onLoadMoreUnlimited}
                disabled={isLoadingUnlimited}
                className="min-h-[34px] px-3.5 py-1 rounded-full material-surface hover:brightness-110 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isLoadingUnlimited ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)]" />
                    <span>Loading…</span>
                  </>
                ) : (
                  <span>Load More</span>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {unlimitedTracks.map((track) => {
                const active = currentTrackId === track.id;
                const liked = likedIds.has(track.id);
                return (
                  <div
                    key={track.id}
                    className={`flex items-center gap-3 p-2.5 rounded-2xl material-surface transition-all ${
                      active ? 'ring-1 ring-[var(--accent-color)]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, unlimitedTracks)}
                      aria-label={`Play ${track.title} by ${track.artist}`}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                        <ArtworkImage
                          src={track.thumbnail}
                          alt={`${track.title} cover`}
                          className="w-full h-full"
                        />
                        {active && (
                          <span className="absolute inset-0 bg-black/55 flex items-center justify-center text-[var(--accent-color)]">
                            {isPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current" />
                            )}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            active ? 'text-[var(--accent-color)]' : 'text-[#FAFAFA]'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs text-[#A1A1AA] truncate">
                          {track.artist} · {formatTime(track.duration)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleLike(track)}
                        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            liked ? 'fill-[var(--accent-color)] text-[var(--accent-color)]' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddToPlaylist(track)}
                        aria-label={`Add ${track.title} to playlist`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                      </button>

                      <DownloadActionButton
                        trackTitle={track.title}
                        isDownloaded={offlineMap.has(track.id)}
                        isDownloading={downloadingIds.has(track.id)}
                        progress={downloadProgressMap.get(track.id)}
                        variant="compact-icon"
                        onDownload={() => onDownload(track)}
                        onRemoveDownload={() => onRemoveDownload(track.id)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div ref={sentinelRef} className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={onLoadMoreUnlimited}
                disabled={isLoadingUnlimited}
                className="min-h-[42px] px-6 py-2 rounded-full bg-zinc-900 hover:bg-zinc-800 hairline-border text-xs font-semibold text-[#FAFAFA] inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                {isLoadingUnlimited ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-color)]" />
                    <span>Fetching fresh tracks…</span>
                  </>
                ) : (
                  <>
                    <InfinityIcon className="w-4 h-4 text-[var(--accent-color)]" />
                    <span>Load More Suggestions</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
