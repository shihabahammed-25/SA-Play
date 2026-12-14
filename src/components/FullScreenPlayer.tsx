import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileDown,
  Headphones,
  Heart,
  Languages,
  ListMusic,
  Loader2,
  MessageSquareQuote,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Settings2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Video,
} from 'lucide-react';
import type {
  AudioQuality,
  LyricLine,
  LyricsLanguageMode,
  PlaybackMediaMode,
  RepeatMode,
  SkipIntervalSeconds,
  SleepTimerOption,
  Track,
} from '../types/music';
import type { ResolvedMusicVideo } from '../services/musicApi';
import { translateLyricsLines } from '../services/musicApi';
import {
  detectLyricsScript,
  transliterateLyricsLines,
} from '../utils/lyricsTransliterator';
import {
  formatTime,
  getActiveLyricIndex,
  PLAYBACK_SPEEDS,
} from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { DownloadActionButton } from './DownloadActionButton';
import { UpNextDrawer } from './UpNextDrawer';

interface FullScreenPlayerProps {
  isOpen: boolean;
  track: Track | null;
  mediaMode: PlaybackMediaMode;
  onChangeMediaMode: (mode: PlaybackMediaMode) => void;
  resolvedVideo: ResolvedMusicVideo | null;
  isLoadingVideo: boolean;
  videoError: string | null;
  onVideoTimestampSync: (seconds: number) => void;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackSpeed: number;
  audioQuality: AudioQuality;
  skipInterval: SkipIntervalSeconds;
  sleepTimerOption: SleepTimerOption;
  sleepSecondsLeft: number | null;
  bitrateLabel: string;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  downloadProgress?: number;
  lyrics: LyricLine[];
  isLoadingLyrics: boolean;
  isSyncedLyrics: boolean;
  lyricsLanguage: LyricsLanguageMode;
  onChangeLyricsLanguage: (mode: LyricsLanguageMode) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onSkipRelative: (deltaSeconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeQuality: (quality: AudioQuality) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onSaveToDevice: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenSettings: () => void;
  queue: Track[];
  currentIndex: number;
  autoPlayRadio: boolean;
  isFetchingRadio: boolean;
  onToggleAutoPlayRadio: () => void;
  onSelectQueueTrack: (track: Track, index: number) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onRemoveFromQueue: (index: number) => void;
}

const QUALITY_OPTIONS: { value: AudioQuality; label: string; detail: string }[] = [
  { value: 'high', label: 'Extreme (320kbps)', detail: 'Up to 320 kbps MP4 / OPUS' },
  { value: 'medium', label: 'High (160kbps)', detail: '160 kbps adaptive stream' },
  { value: 'data-saver', label: 'Data Saver (96kbps)', detail: '96 kbps low bandwidth' },
];

const LYRICS_LANGUAGE_OPTIONS: { value: LyricsLanguageMode; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'romanized', label: 'Roman (EN)' },
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'বাংলা' },
  { value: 'hi', label: 'हिन्दी' },
];

export function FullScreenPlayer({
  isOpen,
  track,
  mediaMode,
  onChangeMediaMode,
  resolvedVideo,
  isLoadingVideo,
  videoError,
  onVideoTimestampSync,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  playbackSpeed,
  audioQuality,
  skipInterval,
  sleepTimerOption,
  sleepSecondsLeft,
  bitrateLabel,
  isLiked,
  isDownloaded,
  isDownloading,
  downloadProgress,
  lyrics,
  isLoadingLyrics,
  isSyncedLyrics,
  lyricsLanguage,
  onChangeLyricsLanguage,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onSkipRelative,
  onToggleShuffle,
  onCycleRepeat,
  onChangeSpeed,
  onChangeQuality,
  onToggleLike,
  onDownload,
  onSaveToDevice,
  onRemoveDownload,
  onAddToPlaylist,
  onOpenSettings,
  queue,
  currentIndex,
  autoPlayRadio,
  isFetchingRadio,
  onToggleAutoPlayRadio,
  onSelectQueueTrack,
  onReorderQueue,
  onRemoveFromQueue,
}: FullScreenPlayerProps) {
  const [showLyrics, setShowLyrics] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [showUpNext, setShowUpNext] = useState(false);
  const [videoSourceMode, setVideoSourceMode] = useState<'direct' | 'dailymotion' | 'youtube'>(
    'direct',
  );
  const [directVideoFailed, setDirectVideoFailed] = useState(false);
  const [translatedLyrics, setTranslatedLyrics] = useState<LyricLine[] | null>(null);
  const [isTranslatingLyrics, setIsTranslatingLyrics] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [tapHud, setTapHud] = useState<{ side: 'left' | 'right'; label: string } | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const touchStartRef = useRef<{ y: number; x: number; active: boolean }>({
    y: 0,
    x: 0,
    active: false,
  });
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' }>({
    time: 0,
    side: 'left',
  });
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  const detectedScript = useMemo(() => detectLyricsScript(lyrics), [lyrics]);

  const romanizedLyrics = useMemo(() => {
    if (lyrics.length === 0) return [];
    if (detectedScript === 'latin') return lyrics;
    return transliterateLyricsLines(lyrics);
  }, [detectedScript, lyrics]);

  useEffect(() => {
    setTranslatedLyrics(null);
    setTranslationError(null);
    if (
      !track ||
      lyrics.length === 0 ||
      lyricsLanguage === 'original' ||
      lyricsLanguage === 'romanized'
    ) {
      setIsTranslatingLyrics(false);
      return;
    }

    let cancelled = false;
    setIsTranslatingLyrics(true);
    translateLyricsLines(track.id, lyrics, lyricsLanguage)
      .then((res) => {
        if (!cancelled) setTranslatedLyrics(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setTranslationError(
            err instanceof Error ? err.message : 'Unable to translate lyrics.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsTranslatingLyrics(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lyrics, lyricsLanguage, track]);

  const displayedLyrics = useMemo(() => {
    if (lyricsLanguage === 'romanized') return romanizedLyrics;
    if (
      (lyricsLanguage === 'en' || lyricsLanguage === 'bn' || lyricsLanguage === 'hi') &&
      translatedLyrics
    ) {
      return translatedLyrics;
    }
    return lyrics;
  }, [lyrics, lyricsLanguage, romanizedLyrics, translatedLyrics]);

  const safeDuration = track ? (duration > 0 ? duration : track.duration || 1) : 1;
  const clampedTime = Math.min(safeDuration, Math.max(0, currentTime));
  const remaining = Math.max(0, safeDuration - clampedTime);
  const progressPct = (clampedTime / safeDuration) * 100;
  const activeLyricIdx = isSyncedLyrics ? getActiveLyricIndex(displayedLyrics, clampedTime) : -1;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showUpNext) {
          setShowUpNext(false);
        } else if (showAudioSettings) {
          setShowAudioSettings(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, showAudioSettings, showUpNext]);

  useEffect(() => {
    if (isOpen && showLyrics && activeLyricIdx >= 0 && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [isOpen, activeLyricIdx, showLyrics]);

  useEffect(() => {
    if (!tapHud) return;
    const timer = window.setTimeout(() => setTapHud(null), 650);
    return () => window.clearTimeout(timer);
  }, [tapHud]);

  useEffect(() => {
    setDirectVideoFailed(false);
    if (resolvedVideo?.directVideoUrl) {
      setVideoSourceMode('direct');
    } else if (resolvedVideo?.dailymotionId) {
      setVideoSourceMode('dailymotion');
    } else {
      setVideoSourceMode('youtube');
    }
  }, [resolvedVideo, track?.id]);

  // Sync direct HTML5 <video> element start timestamp when opening video mode
  useEffect(() => {
    if (
      mediaMode === 'video' &&
      videoSourceMode === 'direct' &&
      videoElRef.current &&
      resolvedVideo?.directVideoUrl
    ) {
      const target = Math.max(0, Math.floor(currentTime));
      if (Math.abs(videoElRef.current.currentTime - target) > 2) {
        videoElRef.current.currentTime = target;
      }
    }
  }, [mediaMode, resolvedVideo?.directVideoUrl, videoSourceMode]);

  if (!isOpen || !track) return null;

  const triggerArtworkZoneTap = (side: 'left' | 'right') => {
    const now = Date.now();
    if (lastTapRef.current.side === side && now - lastTapRef.current.time < 320) {
      const delta = side === 'left' ? -skipInterval : skipInterval;
      onSkipRelative(delta);
      setTapHud({
        side,
        label: delta < 0 ? `${delta}s` : `+${delta}s`,
      });
      lastTapRef.current = { time: 0, side };
    } else {
      lastTapRef.current = { time: now, side };
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (showAudioSettings) return;
    const target = e.target as HTMLElement | null;
    if (target?.tagName === 'INPUT') return;
    if (
      showLyrics &&
      lyricsScrollRef.current &&
      lyricsScrollRef.current.contains(target) &&
      lyricsScrollRef.current.scrollTop > 4
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { y: touch.clientY, x: touch.clientX, active: true };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current.active) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - touchStartRef.current.y;
    const dx = Math.abs(touch.clientX - touchStartRef.current.x);
    if (dy > 8 && dy > dx) {
      setDragOffsetY(Math.min(220, dy));
    }
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current.active) return;
    touchStartRef.current.active = false;
    if (dragOffsetY > 90) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing ${track.title} by ${track.artist}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        opacity: dragOffsetY > 0 ? Math.max(0.55, 1 - dragOffsetY / 340) : 1,
      }}
      className={`fixed inset-0 z-50 bg-[var(--bg-surface)] flex flex-col overflow-hidden transition-colors duration-700 ${
        dragOffsetY === 0 ? 'transition-all duration-200 ease-out' : ''
      }`}
    >
      {/* Dynamic Material You Album Background Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {track.thumbnail && (
          <img
            src={track.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-125 blur-3xl opacity-25 transition-all duration-700"
          />
        )}
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background:
              'radial-gradient(circle at 50% 24%, rgba(var(--accent-rgb), 0.28) 0%, rgba(var(--material-tint-rgb), 0.90) 58%, var(--bg-surface) 100%)',
          }}
        />
      </div>

      {/* Mobile Swipe Handle */}
      <div className="relative z-10 md:hidden flex justify-center pt-2 pt-safe" aria-hidden="true">
        <span className="w-10 h-1 rounded-full bg-white/20" />
      </div>

      {/* Top Navigation Row with Centered Audio | Video Toggle */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-8 pt-2 md:pt-4 md:pt-safe pb-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Minimize player"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full material-surface text-zinc-200 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] shrink-0"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center gap-1 min-w-0">
          {/* Audio | Video Segmented Switch */}
          <div
            role="tablist"
            aria-label="Playback media mode"
            className="inline-flex items-center p-1 rounded-full material-surface shadow-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mediaMode === 'audio'}
              onClick={() => {
                if (videoElRef.current && mediaMode === 'video') {
                  onVideoTimestampSync(videoElRef.current.currentTime);
                }
                onChangeMediaMode('audio');
              }}
              className={`min-h-[32px] px-3.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                mediaMode === 'audio'
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold shadow-sm'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mediaMode === 'video'}
              onClick={() => {
                setShowLyrics(false);
                onChangeMediaMode('video');
              }}
              className={`min-h-[32px] px-3.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                mediaMode === 'video'
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold shadow-sm'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>

          <p className="text-[10px] font-mono-tabular text-zinc-400 truncate max-w-[200px]">
            {isDownloaded ? 'Downloaded Cache' : bitrateLabel || 'HQ Audio'}
            {sleepTimerOption !== 'off' && (
              <span className="ml-1.5 text-[var(--accent-color)]">
                · <Timer className="w-3 h-3 inline -mt-0.5" />{' '}
                {sleepTimerOption === 'end-of-track'
                  ? 'EOT'
                  : sleepSecondsLeft !== null
                    ? formatTime(sleepSecondsLeft)
                    : ''}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAudioSettings((prev) => !prev)}
          aria-label="Audio quality and playback speed"
          aria-expanded={showAudioSettings}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] shrink-0 ${
            showAudioSettings
              ? 'bg-[var(--accent-color)] text-zinc-950'
              : 'material-surface text-zinc-200 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </header>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between max-w-4xl w-full mx-auto px-6 sm:px-10 py-2 overflow-y-auto no-scrollbar">
        {mediaMode === 'video' && !showLyrics ? (
          /* 16:9 Real Music Video Stage */
          <div className="flex-1 flex flex-col items-center justify-center py-3 gap-2.5">
            <div className="relative w-full max-w-2xl aspect-video rounded-3xl overflow-hidden bg-black hairline-border shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex items-center justify-center">
              {isLoadingVideo ? (
                <div className="flex flex-col items-center gap-2 text-xs text-zinc-300">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--accent-color)]" />
                  <span>Loading official music video…</span>
                </div>
              ) : videoSourceMode === 'direct' &&
                resolvedVideo?.directVideoUrl &&
                !directVideoFailed ? (
                <video
                  ref={videoElRef}
                  src={resolvedVideo.directVideoUrl}
                  poster={track.thumbnail || undefined}
                  controls
                  autoPlay
                  playsInline
                  onTimeUpdate={() => {
                    if (videoElRef.current) {
                      onVideoTimestampSync(videoElRef.current.currentTime);
                    }
                  }}
                  onError={() => {
                    setDirectVideoFailed(true);
                    if (resolvedVideo.dailymotionId) {
                      setVideoSourceMode('dailymotion');
                    } else if (resolvedVideo.videoId) {
                      setVideoSourceMode('youtube');
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : videoSourceMode === 'dailymotion' && resolvedVideo?.dailymotionId ? (
                <iframe
                  title={resolvedVideo.title || `${track.title} Music Video`}
                  src={`https://www.dailymotion.com/embed/video/${encodeURIComponent(
                    resolvedVideo.dailymotionId,
                  )}?autoplay=1&queue-enable=false`}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : resolvedVideo?.videoId ? (
                <iframe
                  title={resolvedVideo.title || `${track.title} Music Video`}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                    resolvedVideo.videoId,
                  )}?autoplay=1&start=${Math.max(0, Math.floor(currentTime))}&rel=0&modestbranding=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : resolvedVideo?.dailymotionId ? (
                <iframe
                  title={resolvedVideo.title || `${track.title} Music Video`}
                  src={`https://www.dailymotion.com/embed/video/${encodeURIComponent(
                    resolvedVideo.dailymotionId,
                  )}?autoplay=1&queue-enable=false`}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium text-[#FAFAFA]">
                    {videoError || 'Music video stream unavailable for this track'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onChangeMediaMode('audio')}
                    className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold"
                  >
                    Switch Back to Audio
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-[11px] text-zinc-400">
                {resolvedVideo
                  ? `${resolvedVideo.sourceLabel} · Synced ${formatTime(Math.floor(clampedTime))}`
                  : `Video synced around ${formatTime(Math.floor(clampedTime))}`}
              </span>

              {resolvedVideo &&
                (Number(Boolean(resolvedVideo.directVideoUrl && !directVideoFailed)) +
                  Number(Boolean(resolvedVideo.dailymotionId)) +
                  Number(Boolean(resolvedVideo.videoId)) >
                  1) && (
                  <div
                    role="group"
                    aria-label="Video stream source"
                    className="inline-flex items-center gap-1 p-0.5 rounded-full material-surface"
                  >
                    {resolvedVideo.directVideoUrl && !directVideoFailed && (
                      <button
                        type="button"
                        onClick={() => setVideoSourceMode('direct')}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-colors whitespace-nowrap ${
                          videoSourceMode === 'direct'
                            ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        Direct HD
                      </button>
                    )}
                    {resolvedVideo.dailymotionId && (
                      <button
                        type="button"
                        onClick={() => setVideoSourceMode('dailymotion')}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-colors whitespace-nowrap ${
                          videoSourceMode === 'dailymotion'
                            ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        Dailymotion
                      </button>
                    )}
                    {resolvedVideo.videoId && (
                      <button
                        type="button"
                        onClick={() => setVideoSourceMode('youtube')}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-colors whitespace-nowrap ${
                          videoSourceMode === 'youtube'
                            ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        YouTube
                      </button>
                    )}
                  </div>
                )}
            </div>
          </div>
        ) : !showLyrics ? (
          /* Centered Album Art with Double-Tap Left/Right Seek Zones */
          <div className="flex-1 flex flex-col items-center justify-center py-3 gap-2">
            <div
              className={`relative w-64 h-64 sm:w-80 sm:h-80 rounded-3xl overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.75)] hairline-border transition-transform duration-500 ease-out select-none ${
                isPlaying ? 'scale-[1.03]' : 'scale-100'
              }`}
            >
              <ArtworkImage
                src={track.thumbnail}
                alt={`${track.title} album art`}
                className="w-full h-full"
              />

              <button
                type="button"
                aria-label={`Double tap left to rewind ${skipInterval} seconds`}
                onClick={() => triggerArtworkZoneTap('left')}
                onDoubleClick={() => {
                  onSkipRelative(-skipInterval);
                  setTapHud({ side: 'left', label: `-${skipInterval}s` });
                }}
                className="absolute inset-y-0 left-0 w-1/2 bg-transparent focus:outline-none"
              />
              <button
                type="button"
                aria-label={`Double tap right to skip forward ${skipInterval} seconds`}
                onClick={() => triggerArtworkZoneTap('right')}
                onDoubleClick={() => {
                  onSkipRelative(skipInterval);
                  setTapHud({ side: 'right', label: `+${skipInterval}s` });
                }}
                className="absolute inset-y-0 right-0 w-1/2 bg-transparent focus:outline-none"
              />

              {tapHud && (
                <div
                  className={`absolute inset-y-0 ${
                    tapHud.side === 'left' ? 'left-0 w-1/2' : 'right-0 w-1/2'
                  } bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center text-white pointer-events-none`}
                >
                  {tapHud.side === 'left' ? (
                    <RotateCcw className="w-6 h-6 mb-1" />
                  ) : (
                    <RotateCw className="w-6 h-6 mb-1" />
                  )}
                  <span className="font-mono-tabular text-sm font-semibold">{tapHud.label}</span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              Double-tap artwork sides to seek ±{skipInterval}s
            </p>
          </div>
        ) : (
          /* Blurred & Auto-Scrolling Synced Lyrics View */
          <div
            ref={lyricsScrollRef}
            aria-label="Track lyrics"
            className="flex-1 min-h-[240px] my-2 rounded-3xl material-surface p-5 sm:p-8 overflow-y-auto space-y-4"
          >
            <div className="space-y-3 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#A1A1AA] inline-flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>
                    {isSyncedLyrics ? 'Synced Lyrics · Tap line to seek' : 'Lyrics'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowLyrics(false)}
                  className="text-xs text-[var(--accent-color)] font-medium hover:underline shrink-0"
                >
                  Show Artwork
                </button>
              </div>

              <div
                role="group"
                aria-label="Lyrics language or script"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {LYRICS_LANGUAGE_OPTIONS.map((opt) => {
                  const active = lyricsLanguage === opt.value;
                  const label =
                    opt.value === 'romanized' && detectedScript === 'devanagari'
                      ? 'Hindi → EN'
                      : opt.value === 'romanized' && detectedScript === 'bengali'
                        ? 'Bangla → EN'
                        : opt.label;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeLyricsLanguage(opt.value)}
                      aria-pressed={active}
                      className={`min-h-[30px] px-3 py-1 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                          : 'bg-zinc-900/80 text-zinc-300 hover:text-white hairline-border'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoadingLyrics || isTranslatingLyrics ? (
              <div className="space-y-3 py-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-5 w-3/4 rounded skeleton-shimmer" />
                ))}
              </div>
            ) : translationError ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-sm font-medium text-[#FAFAFA]">Translation unavailable</p>
                <p className="text-xs text-[#A1A1AA]">{translationError}</p>
                <button
                  type="button"
                  onClick={() => onChangeLyricsLanguage('romanized')}
                  className="min-h-[36px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold"
                >
                  Switch to Roman (EN)
                </button>
              </div>
            ) : displayedLyrics.length > 0 ? (
              <div className="space-y-4 py-4">
                {displayedLyrics.map((line, index) => {
                  const active = index === activeLyricIdx;
                  return (
                    <button
                      key={`${index}-${line.text.slice(0, 12)}`}
                      ref={active ? activeLyricRef : null}
                      type="button"
                      disabled={line.time === null}
                      onClick={() => {
                        if (line.time !== null) onSeek(line.time);
                      }}
                      className={`block w-full text-left leading-snug transition-all duration-300 ease-out origin-left ${
                        active
                          ? 'text-xl sm:text-2xl text-[#FAFAFA] font-semibold scale-[1.02] blur-none'
                          : line.time !== null
                            ? 'text-base sm:text-lg text-zinc-400/70 blur-[0.65px] hover:blur-none hover:text-zinc-200'
                            : 'text-base sm:text-lg text-zinc-300'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-[#FAFAFA]">Lyrics unavailable</p>
                <p className="text-xs text-[#A1A1AA]">
                  No synced or plain lyrics were found on LRCLIB for this track.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Controls Block */}
        <div className="space-y-4 pb-4 pb-safe pt-2">
          {/* Track Metadata + Like / Download Badge / Save to Phone / Playlist */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#FAFAFA] truncate">
                {track.title}
              </h2>
              <p className="text-sm text-[#A1A1AA] truncate mt-0.5">{track.artist}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleLike(track)}
                aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full material-surface text-zinc-300 hover:text-white transition-colors"
              >
                <Heart
                  className={`w-4 h-4 ${
                    isLiked ? 'fill-[var(--accent-color)] text-[var(--accent-color)]' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => onAddToPlaylist(track)}
                aria-label={`Add ${track.title} to playlist`}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full material-surface text-zinc-300 hover:text-white transition-colors"
              >
                <ListMusic className="w-4 h-4" />
              </button>

              <DownloadActionButton
                trackTitle={track.title}
                isDownloaded={isDownloaded}
                isDownloading={isDownloading}
                progress={downloadProgress}
                variant="badge"
                onDownload={() => onDownload(track)}
                onRemoveDownload={() => onRemoveDownload(track.id)}
              />

              <button
                type="button"
                onClick={() => onSaveToDevice(track)}
                aria-label={`Save ${track.title} audio file to phone`}
                title="Save Audio File to Phone"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full material-surface text-zinc-300 hover:text-white transition-colors"
              >
                <FileDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Seekbar */}
          <div className="space-y-2">
            <input
              type="range"
              aria-label="Seek playback position"
              min={0}
              max={safeDuration}
              step={0.5}
              value={clampedTime}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="obsidian-slider w-full h-4"
              style={{
                backgroundImage: `linear-gradient(to right, var(--accent-color) ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
                backgroundSize: '100% 4px',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
              }}
            />
            <div className="flex items-center justify-between font-mono-tabular text-xs text-[#A1A1AA]">
              <span>{formatTime(clampedTime)}</span>
              <span>-{formatTime(remaining)}</span>
            </div>
          </div>

          {/* Primary Transport Controls */}
          <div className="flex items-center justify-between max-w-md mx-auto gap-1">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors ${
                shuffle ? 'text-[var(--accent-color)]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => onSkipRelative(-skipInterval)}
              aria-label={`Rewind ${skipInterval} seconds`}
              className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="font-mono-tabular text-[10px] leading-none mt-0.5">
                -{skipInterval}s
              </span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full bg-[var(--accent-color)] text-zinc-950 hover:scale-105 active:scale-95 flex items-center justify-center shadow-xl transition-all duration-500 shrink-0"
            >
              {isBuffering ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSkipRelative(skipInterval)}
              aria-label={`Forward ${skipInterval} seconds`}
              className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              <RotateCw className="w-4 h-4" />
              <span className="font-mono-tabular text-[10px] leading-none mt-0.5">
                +{skipInterval}s
              </span>
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors ${
                repeatMode !== 'off'
                  ? 'text-[var(--accent-color)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Bottom Utility Drawer Toggles */}
          <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => setShowLyrics((prev) => !prev)}
              aria-expanded={showLyrics}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                showLyrics
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                  : 'material-surface text-zinc-200 hover:text-white'
              }`}
            >
              <MessageSquareQuote className="w-3.5 h-3.5" />
              <span>{showLyrics ? 'Hide Lyrics' : 'Lyrics'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUpNext(true)}
              aria-expanded={showUpNext}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full material-surface text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2 transition-colors"
            >
              <ListMusic className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Up Next</span>
              <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-300">
                {Math.max(0, queue.length - currentIndex - 1)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowAudioSettings((prev) => !prev)}
              aria-expanded={showAudioSettings}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full material-surface text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2 transition-colors font-mono-tabular"
            >
              <span>{playbackSpeed}x</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{audioQuality}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full material-surface text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>EQ &amp; Settings</span>
            </button>
          </div>
        </div>
      </div>

      <UpNextDrawer
        isOpen={showUpNext}
        onClose={() => setShowUpNext(false)}
        queue={queue}
        currentIndex={currentIndex}
        autoPlayRadio={autoPlayRadio}
        isFetchingRadio={isFetchingRadio}
        onToggleAutoPlayRadio={onToggleAutoPlayRadio}
        onSelectTrack={(t) => {
          onSelectQueueTrack(t, queue.findIndex((item) => item.id === t.id));
        }}
        onReorderQueue={onReorderQueue}
        onRemoveFromQueue={onRemoveFromQueue}
      />

      {showAudioSettings && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowAudioSettings(false)}
        >
          <div
            role="dialog"
            aria-label="Audio quality and playback speed settings"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl glass-surface bg-zinc-950/95 p-6 space-y-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#FAFAFA]">Playback &amp; Audio</h3>
              <button
                type="button"
                onClick={() => setShowAudioSettings(false)}
                className="text-xs font-medium text-[var(--accent-color)] min-h-[36px] px-2"
              >
                Done
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#A1A1AA]">Playback Speed</p>
              <div className="grid grid-cols-5 gap-2">
                {PLAYBACK_SPEEDS.map((spd) => {
                  const active = playbackSpeed === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onChangeSpeed(spd)}
                      className={`min-h-[40px] rounded-xl text-xs font-mono-tabular font-medium transition-colors ${
                        active
                          ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hairline-border'
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#A1A1AA]">Stream Audio Quality</p>
              <div className="space-y-2">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = audioQuality === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeQuality(opt.value)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-left transition-colors ${
                        active
                          ? 'bg-zinc-800/90 border border-[var(--accent-color)]'
                          : 'bg-zinc-900/80 hover:bg-zinc-900 hairline-border'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-medium text-[#FAFAFA]">{opt.label}</p>
                        <p className="text-xs text-[#A1A1AA]">{opt.detail}</p>
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
