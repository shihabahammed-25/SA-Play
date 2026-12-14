import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Play,
  Radio,
  Trash2,
  X,
} from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';

interface UpNextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  queue: Track[];
  currentIndex: number;
  autoPlayRadio: boolean;
  isFetchingRadio: boolean;
  onToggleAutoPlayRadio: () => void;
  onSelectTrack: (track: Track, index: number) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onRemoveFromQueue: (index: number) => void;
}

export function UpNextDrawer({
  isOpen,
  onClose,
  queue,
  currentIndex,
  autoPlayRadio,
  isFetchingRadio,
  onToggleAutoPlayRadio,
  onSelectTrack,
  onReorderQueue,
  onRemoveFromQueue,
}: UpNextDrawerProps) {
  if (!isOpen) return null;

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const upcomingEntries = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > currentIndex);

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Up Next queue"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-3xl glass-surface bg-zinc-950/95 border border-white/[0.1] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ListMusic className="w-4 h-4 text-[var(--accent-color)]" />
            <div>
              <h3 className="text-sm font-semibold text-[#FAFAFA]">Up Next Queue</h3>
              <p className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                {upcomingEntries.length} upcoming
                {isFetchingRadio ? ' · Finding similar songs…' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={autoPlayRadio}
              onClick={onToggleAutoPlayRadio}
              className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                autoPlayRadio
                  ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                  : 'bg-zinc-900 text-zinc-300 hairline-border hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Auto-Play Radio</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Up Next queue"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-zinc-900/80 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {currentTrack && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 px-1">
                Now Playing
              </p>
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.06] border border-[var(--accent-color)]/30">
                <ArtworkImage
                  src={currentTrack.thumbnail}
                  alt={`${currentTrack.title} cover`}
                  className="w-11 h-11 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--accent-color)] truncate">
                    {currentTrack.title}
                  </p>
                  <p className="text-xs text-[#A1A1AA] truncate">{currentTrack.artist}</p>
                </div>
                <span className="font-mono-tabular text-[11px] text-zinc-400 pr-1">
                  {formatTime(currentTrack.duration)}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Up Next
              </p>
              <span className="text-[11px] text-zinc-500">
                {autoPlayRadio ? 'Smart Radio Active' : 'Manual Queue'}
              </span>
            </div>

            {upcomingEntries.length > 0 ? (
              <div className="space-y-1">
                {upcomingEntries.map(({ track, idx }, pos) => {
                  const canMoveUp = idx > currentIndex + 1;
                  const canMoveDown = idx < queue.length - 1;
                  return (
                    <div
                      key={`${track.id}-${idx}`}
                      className="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-white/[0.04] transition-colors group"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTrack(track, idx)}
                        aria-label={`Play ${track.title} now`}
                        className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 group/art"
                      >
                        <ArtworkImage
                          src={track.thumbnail}
                          alt={`${track.title} cover`}
                          className="w-full h-full"
                        />
                        <span className="absolute inset-0 bg-black/50 opacity-0 group-hover/art:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-4 h-4 text-white fill-current" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectTrack(track, idx)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="text-xs font-medium text-[#FAFAFA] truncate">
                          {pos + 1}. {track.title}
                        </p>
                        <p className="text-[11px] text-[#A1A1AA] truncate">
                          {track.artist}
                          {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={!canMoveUp}
                          onClick={() => onReorderQueue(idx, idx - 1)}
                          aria-label={`Move ${track.title} up in queue`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canMoveDown}
                          onClick={() => onReorderQueue(idx, idx + 1)}
                          aria-label={`Move ${track.title} down in queue`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(idx)}
                          aria-label={`Remove ${track.title} from queue`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-zinc-900/60 hairline-border p-6 text-center space-y-1.5">
                <p className="text-xs font-medium text-[#FAFAFA]">Queue is empty</p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {autoPlayRadio
                    ? 'Smart Radio will automatically load fresh recommendations as playback continues.'
                    : 'Enable Auto-Play Radio or add tracks from Explore and Search.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
