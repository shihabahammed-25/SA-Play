import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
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
  autoPlayRadio: boolean;
  isFetchingRadio: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onExpandPlayer: () => void;
  onSelectQueueTrack: (track: Track) => void;
  onToggleAutoPlayRadio: () => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onRemoveFromQueue: (index: number) => void;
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
  autoPlayRadio,
  isFetchingRadio,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onExpandPlayer,
  onSelectQueueTrack,
  onToggleAutoPlayRadio,
  onReorderQueue,
  onRemoveFromQueue,
}: DesktopInspectorProps) {
  const safeDuration =
    duration > 0 ? duration : currentTrack?.duration ? currentTrack.duration : 1;
  const clampedTime = Math.min(safeDuration, Math.max(0, currentTime));
  const progressPct = (clampedTime / safeDuration) * 100;
  const upNextEntries = queue
    .map((track, idx) => ({ track, idx }))
    .slice(Math.max(0, currentIndex + 1), currentIndex + 12);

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

          {/* Up Next Queue + Auto-Play Radio */}
          <section aria-label="Up next queue" className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-medium text-[#A1A1AA]">Up Next</h3>
                <span className="font-mono-tabular text-[10px] text-zinc-500">
                  {Math.max(0, queue.length - currentIndex - 1)} queued
                  {isFetchingRadio ? ' · Refilling…' : ''}
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoPlayRadio}
                onClick={onToggleAutoPlayRadio}
                className={`min-h-[28px] px-2.5 py-1 rounded-full text-[10px] font-medium inline-flex items-center gap-1 transition-colors ${
                  autoPlayRadio
                    ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                    : 'bg-zinc-900 text-zinc-400 hairline-border hover:text-zinc-200'
                }`}
              >
                <Radio className="w-3 h-3" />
                <span>Radio</span>
              </button>
            </div>

            {upNextEntries.length > 0 ? (
              <div className="space-y-1">
                {upNextEntries.map(({ track: qTrack, idx }) => {
                  const canMoveUp = idx > currentIndex + 1;
                  const canMoveDown = idx < queue.length - 1;
                  return (
                    <div
                      key={`${qTrack.id}-${idx}`}
                      className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-white/5 transition-colors group"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectQueueTrack(qTrack)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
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
                          <p className="text-[11px] text-[#A1A1AA] truncate">
                            {qTrack.artist}
                            {qTrack.duration > 0 ? ` · ${formatTime(qTrack.duration)}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 shrink-0">
                        <button
                          type="button"
                          disabled={!canMoveUp}
                          onClick={() => onReorderQueue(idx, idx - 1)}
                          aria-label={`Move ${qTrack.title} up`}
                          className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!canMoveDown}
                          onClick={() => onReorderQueue(idx, idx + 1)}
                          aria-label={`Move ${qTrack.title} down`}
                          className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(idx)}
                          aria-label={`Remove ${qTrack.title} from queue`}
                          className="w-6 h-6 rounded-md flex items-center justify-center text-zinc-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 py-2">
                {autoPlayRadio
                  ? 'Smart Radio will auto-queue similar tracks.'
                  : 'End of current queue. Pick another track to keep listening.'}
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
