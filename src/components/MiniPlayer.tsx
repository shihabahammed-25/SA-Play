import { Loader2, Pause, Play, SkipForward } from 'lucide-react';
import type { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  progressPercent: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onExpand: () => void;
}

export function MiniPlayer({
  track,
  isPlaying,
  isBuffering,
  progressPercent,
  onTogglePlay,
  onNext,
  onExpand,
}: MiniPlayerProps) {
  if (!track) return null;

  const isLongTitle = track.title.length > 26;

  return (
    <div
      role="region"
      aria-label="Mini player"
      className="lg:hidden fixed left-3 right-3 md:left-[104px] md:right-6 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-30 h-[58px] rounded-2xl material-surface shadow-2xl overflow-hidden transition-all duration-700 ease-out"
    >
      {/* Hairline progress bar along top edge */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/10" aria-hidden="true">
        <div
          className="h-full bg-[var(--accent-color)] transition-[width] duration-200 ease-linear"
          style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
        />
      </div>

      <div className="h-full flex items-center gap-2.5 pl-2.5 pr-1.5 pt-0.5">
        <button
          type="button"
          onClick={onExpand}
          aria-label={`Open full-screen player for ${track.title}`}
          className="flex items-center gap-3 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-xl"
        >
          <ArtworkImage
            src={track.thumbnail}
            alt={`${track.title} album art`}
            spinning={isPlaying}
            className="w-10 h-10 rounded-full ring-1 ring-white/15 shrink-0"
          />
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="overflow-hidden whitespace-nowrap">
              <p
                className={`text-xs font-semibold text-[#FAFAFA] ${
                  isLongTitle && isPlaying ? 'animate-marquee' : 'truncate'
                }`}
              >
                {track.title}
              </p>
            </div>
            <p className="text-[11px] text-[#A1A1AA] truncate">{track.artist}</p>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#FAFAFA] hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-color)]" />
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
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
