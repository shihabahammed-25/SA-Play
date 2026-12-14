import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Disc3,
  Flame,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  User,
  Video,
  X,
} from 'lucide-react';
import { fetchSearchAutocompleteSuggestions } from '../services/musicApi';
import type {
  MusicSourceMode,
  OfflineTrackRecord,
  RichSearchResult,
  SearchAutocompleteResult,
  Track,
} from '../types/music';
import { formatTime } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { DownloadActionButton } from './DownloadActionButton';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSubmitSearch: (searchTerm: string) => void;
  sourceMode: MusicSourceMode;
  onChangeSourceMode: (mode: MusicSourceMode) => void;
  recentSearches: string[];
  onClearRecent: () => void;
  richResult: RichSearchResult;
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
  onPlayVideo: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onSaveToDevice: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

const TRENDING_SEARCHES = [
  'Another Love',
  'Coke Studio Bangla',
  'Arijit Singh Melodies',
  'Odd Signature',
  'Chill Lo-Fi',
  'Atif Aslam',
];

const MOOD_GENRE_CARDS = [
  { title: 'Romance', subtitle: 'Love ballads & warm duets', query: 'Romantic Hindi Bangla Love Songs', accentHex: '#F472B6' },
  { title: 'Sad / Soulful', subtitle: 'Deep acoustic & heartfelt', query: 'Sad Soulful Acoustic Melodies', accentHex: '#818CF8' },
  { title: 'Indie Rock', subtitle: 'Dhaka bands & alt guitars', query: 'Meghdol Shironamhin Odd Signature Indie Rock', accentHex: '#34D399' },
  { title: 'Focus & Study', subtitle: 'Ambient lo-fi & instrumentals', query: 'Focus Study Lo-Fi Chill Beats', accentHex: '#FBBF24' },
  { title: 'Workout', subtitle: 'High-energy bass & tempo', query: 'High Energy Workout Gym Hits', accentHex: '#FB7185' },
  { title: '90s Nostalgia', subtitle: 'Evergreen retro classics', query: '90s Evergreen Classics Hindi Bangla', accentHex: '#A78BFA' },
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
  richResult,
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
  onPlayVideo,
  onToggleLike,
  onDownload,
  onSaveToDevice,
  onRemoveDownload,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
}: SearchViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isInputFocused, setIsInputFocused] = useState(false);
  const [autocomplete, setAutocomplete] = useState<SearchAutocompleteResult>({
    textSuggestions: [],
    previewTracks: [],
  });
  const [isSuggesting, setIsSuggesting] = useState(false);

  const results = richResult.tracks;

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setAutocomplete({ textSuggestions: [], previewTracks: [] });
      setIsSuggesting(false);
      return;
    }

    let cancelled = false;
    setIsSuggesting(true);

    const timer = window.setTimeout(() => {
      fetchSearchAutocompleteSuggestions(trimmed)
        .then((res) => {
          if (!cancelled) setAutocomplete(res);
        })
        .catch(() => {
          if (!cancelled) setAutocomplete({ textSuggestions: [], previewTracks: [] });
        })
        .finally(() => {
          if (!cancelled) setIsSuggesting(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsInputFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      setIsInputFocused(false);
      onSubmitSearch(query.trim());
    }
  };

  const triggerQuerySearch = (term: string) => {
    setIsInputFocused(false);
    onQueryChange(term);
    onSubmitSearch(term);
  };

  const showAutocompleteDropdown =
    isInputFocused &&
    query.trim().length > 0 &&
    (isSuggesting ||
      autocomplete.textSuggestions.length > 0 ||
      autocomplete.previewTracks.length > 0);

  return (
    <div className="space-y-6 pb-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
          Search
        </h1>
        <p className="text-xs text-[#A1A1AA]">
          Songs, music videos, albums &amp; artists across global and HQ sources
        </p>
      </header>

      {/* Pill-Shaped Search Bar + Opaque Autocomplete Dropdown */}
      <div ref={containerRef} className="relative z-20">
        <form onSubmit={handleSubmit} role="search" className="relative">
          <label htmlFor="sa-play-search-input" className="sr-only">
            Search songs, artists, videos, or albums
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
            onFocus={() => setIsInputFocused(true)}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setIsInputFocused(true);
            }}
            placeholder="Search songs, artists, music videos, albums…"
            autoComplete="off"
            className="w-full h-12 pl-11 pr-12 rounded-full material-surface text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)] transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                setAutocomplete({ textSuggestions: [], previewTracks: [] });
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        {showAutocompleteDropdown && (
          <div
            role="listbox"
            aria-label="Search autocomplete suggestions"
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 rounded-3xl bg-[#121216] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.92)] overflow-hidden divide-y divide-white/[0.06]"
          >
            {autocomplete.textSuggestions.length > 0 && (
              <div className="p-2">
                {autocomplete.textSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => triggerQuerySearch(suggestion)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left text-xs text-zinc-200 hover:bg-white/[0.06] hover:text-white transition-colors"
                  >
                    <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="truncate flex-1">{suggestion}</span>
                    <span className="text-[10px] text-zinc-500">Search</span>
                  </button>
                ))}
              </div>
            )}

            {autocomplete.previewTracks.length > 0 && (
              <div className="p-2 space-y-1">
                <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 px-3 pt-1">
                  Instant Track Matches
                </p>
                {autocomplete.previewTracks.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      setIsInputFocused(false);
                      onPlayTrack(track, autocomplete.previewTracks);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left hover:bg-white/[0.06] transition-colors group"
                  >
                    <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0">
                      <ArtworkImage
                        src={track.thumbnail}
                        alt={`${track.title} cover`}
                        className="w-full h-full"
                      />
                      <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-3.5 h-3.5 text-white fill-current" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#FAFAFA] truncate">{track.title}</p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">{track.artist}</p>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-zinc-500 shrink-0">
                      {formatTime(track.duration)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {isSuggesting &&
              autocomplete.textSuggestions.length === 0 &&
              autocomplete.previewTracks.length === 0 && (
                <div className="px-4 py-3 text-xs text-zinc-400 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>Finding instant suggestions…</span>
                </div>
              )}
          </div>
        )}
      </div>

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

      {/* Recent Search Chips */}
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
                onClick={() => triggerQuerySearch(term)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-zinc-900/80 hover:bg-zinc-800 hairline-border text-xs text-zinc-200 transition-colors"
              >
                <Clock className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                <span>{term}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Zero-Query Discovery */}
      {!hasSearched && !query.trim() && (
        <div className="space-y-7">
          <section aria-label="Trending searches" className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <h2 className="text-xs font-medium text-[#A1A1AA]">Trending Searches</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {TRENDING_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => triggerQuerySearch(term)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-zinc-900/70 hover:bg-zinc-800 hairline-border text-xs text-zinc-200 transition-colors"
                >
                  <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
                  <span>{term}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Browse by mood and genre" className="space-y-3">
            <h2 className="text-sm font-semibold text-[#FAFAFA]">Browse by Mood &amp; Genre</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {MOOD_GENRE_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => triggerQuerySearch(card.query)}
                  className="rounded-2xl p-4 text-left material-surface hover:brightness-110 active:scale-[0.99] transition-all"
                  style={{ borderLeft: `4px solid ${card.accentHex}` }}
                >
                  <span className="text-sm font-semibold text-[#FAFAFA] block truncate">
                    {card.title}
                  </span>
                  <p className="text-[11px] text-[#A1A1AA] line-clamp-2 mt-1">{card.subtitle}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Rich Search Results (Videos, Albums, Artists, Tracks) */}
      <section aria-live="polite" className="space-y-6">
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
        ) : results.length > 0 || richResult.videos.length > 0 ? (
          <>
            {/* Horizontal Videos Carousel */}
            {richResult.videos.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#FAFAFA] inline-flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-[var(--accent-color)]" />
                    <span>Videos</span>
                  </h2>
                  <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                    {richResult.videos.length} videos
                  </span>
                </div>
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {richResult.videos.map((v) => (
                    <div key={v.id} className="group relative w-52 sm:w-60 shrink-0 snap-start">
                      <button
                        type="button"
                        onClick={() => onPlayVideo(v, richResult.videos)}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-2xl"
                      >
                        <div className="relative w-52 sm:w-60 aspect-video rounded-2xl overflow-hidden hairline-border bg-zinc-900">
                          <ArtworkImage
                            src={v.thumbnail}
                            alt={`${v.title} video thumbnail`}
                            className="w-full h-full"
                            imgClassName="group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <span className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center group-hover:bg-[var(--accent-color)] group-hover:text-zinc-950 transition-colors">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 text-xs font-semibold text-[#FAFAFA] truncate">
                          {v.title}
                        </p>
                        <p className="text-[11px] text-[#A1A1AA] truncate">{v.artist}</p>
                      </button>
                      <div className="absolute top-1.5 right-1.5 z-10">
                        <DownloadActionButton
                          trackTitle={v.title}
                          isDownloaded={offlineMap.has(v.id)}
                          isDownloading={downloadingIds.has(v.id)}
                          progress={downloadProgressMap.get(v.id)}
                          variant="compact-icon"
                          className="bg-black/65 backdrop-blur-md"
                          onDownload={() => onDownload(v)}
                          onRemoveDownload={() => onRemoveDownload(v.id)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Horizontal Albums Carousel */}
            {richResult.albums.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-[#FAFAFA] inline-flex items-center gap-1.5">
                  <Disc3 className="w-4 h-4 text-[var(--accent-color)]" />
                  <span>Albums</span>
                </h2>
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {richResult.albums.map((alb) => (
                    <button
                      key={alb.id}
                      type="button"
                      onClick={() => triggerQuerySearch(alb.query)}
                      className="group w-32 sm:w-36 shrink-0 snap-start text-left"
                    >
                      <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden hairline-border bg-zinc-900">
                        <ArtworkImage
                          src={alb.thumbnail}
                          alt={`${alb.title} album`}
                          className="w-full h-full"
                          imgClassName="group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#FAFAFA] truncate">
                        {alb.title}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">{alb.artist}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Horizontal Artists Carousel */}
            {richResult.artists.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-[#FAFAFA] inline-flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[var(--accent-color)]" />
                  <span>Artists</span>
                </h2>
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {richResult.artists.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => triggerQuerySearch(art.name)}
                      className="group w-24 sm:w-28 shrink-0 snap-start text-center"
                    >
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden hairline-border bg-zinc-900 mx-auto">
                        <ArtworkImage
                          src={art.thumbnail}
                          alt={art.name}
                          className="w-full h-full"
                          imgClassName="group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#FAFAFA] truncate">
                        {art.name}
                      </p>
                      <p className="text-[10px] text-[#A1A1AA] truncate">{art.subtitle}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tracks List */}
            {results.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#FAFAFA]">Tracks</h2>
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
              </div>
            )}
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
