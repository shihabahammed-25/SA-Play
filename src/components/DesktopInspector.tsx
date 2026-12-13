import {
  Loader2,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { formatTime } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';

interface DesktopInspectorProps {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  bitrateLabel: string;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onExpandPlayer: () => void;
  onSelectQueueTrack: (track: Track) => void;
}

export function DesktopInspector({
  currentTrack,
  queue,
  currentIndex,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  bitrateLabel,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onExpandPlayer,
  onSelectQueueTrack,
}: DesktopInspectorProps) {
  const safeDuration =
    duration > 0 ? duration : currentTrack?.duration ? currentTrack.duration : 1;
  const clampedTime = Math.min(safeDuration, Math.max(0, currentTime));
  const progressPct = (clampedTime / safeDuration) * 100;
  const upNext = queue.slice(Math.max(0, currentIndex + 1), currentIndex + 7);

  return (
    <aside
      aria-label="Now playing and queue"
      className="hidden lg:flex flex-col h-full border-l border-white/[0.08] bg-zinc-950/60 p-6 overflow-y-auto no-scrollbar"
    >
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-[#FAFAFA]">Now Playing</h2>
        {currentTrack && (
          <button
            type="button"
            onClick={onExpandPlayer}
            aria-label="Open full-screen player"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {currentTrack ? (
        <div className="space-y-5">
          {/* Active Track Card */}
          <div className="rounded-3xl glass-surface p-4 space-y-4">
            <button
              type="button"
              onClick={onExpandPlayer}
              aria-label={`Expand player for ${currentTrack.title}`}
              className="block w-full aspect-square rounded-2xl overflow-hidden hairline-border group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <ArtworkImage
                src={currentTrack.thumbnail}
                alt={`${currentTrack.title} album cover`}
                className="w-full h-full"
                imgClassName="group-hover:scale-105"
              />
            </button>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-semibold text-[#FAFAFA] truncate">
                  {currentTrack.title}
                </p>
              </div>
              <p className="text-xs text-[#A1A1AA] truncate">{currentTrack.artist}</p>
              <p className="font-mono-tabular text-[11px] text-zinc-500 truncate">
                {bitrateLabel || 'Stream Ready'}
              </p>
            </div>

            {/* Seekbar */}
            <div className="space-y-1.5">
              <input
                type="range"
                aria-label="Seek playback position"
                min={0}
                max={safeDuration}
                step={0.5}
                value={clampedTime}
                onChange={(e) => onSeek(Number(e.target.value))}
                className="obsidian-slider w-full h-3"
                style={{
                  backgroundImage: `linear-gradient(to right, var(--accent-color) ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
                  backgroundSize: '100% 4px',
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: 'center',
                }}
              />
              <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[#A1A1AA]">
                <span>{formatTime(clampedTime)}</span>
                <span>{formatTime(safeDuration)}</span>
              </div>
            </div>

            {/* Transport */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full transition-colors ${
                  shuffle ? 'text-[var(--accent-color)]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-11 h-11 rounded-full bg-[#FAFAFA] text-[#09090B] hover:scale-105 active:scale-95 flex items-center justify-center transition-transform"
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeatMode}`}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full transition-colors ${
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
          </div>

          {/* Up Next Queue */}
          <section aria-label="Up next queue" className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-[#A1A1AA]">Up Next</h3>
              <span className="font-mono-tabular text-[11px] text-zinc-500">
                {upNext.length} queued
              </span>
            </div>

            {upNext.length > 0 ? (
              <div className="space-y-1">
                {upNext.map((qTrack) => (
                  <button
                    key={qTrack.id}
                    type="button"
                    onClick={() => onSelectQueueTrack(qTrack)}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition-colors text-left"
                  >
                    <ArtworkImage
                      src={qTrack.thumbnail}
                      alt={`${qTrack.title} cover`}
                      className="w-9 h-9 rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#FAFAFA] truncate">
                        {qTrack.title}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">{qTrack.artist}</p>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-zinc-500">
                      {formatTime(qTrack.duration)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 py-2">
                End of current queue. Pick another track to keep listening.
              </p>
            )}
          </section>
        </div>
      ) : (
        <div className="rounded-3xl glass-surface p-6 text-center space-y-2 my-auto">
          <p className="text-sm font-medium text-[#FAFAFA]">Nothing playing yet</p>
          <p className="text-xs text-[#A1A1AA]">
            Select any track from Explore, Search, or your Library to start listening.
          </p>
        </div>
      )}
    </aside>
  );
}
