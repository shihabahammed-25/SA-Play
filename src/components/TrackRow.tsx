import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileDown,
  Heart,
  ListMusic,
  ListPlus,
  MoreVertical,
  Pause,
  Play,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type { Track } from '../types/music';
import { formatBytes, formatTime } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { DownloadActionButton } from './DownloadActionButton';

interface TrackRowProps {
  track: Track;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  downloadProgress?: number;
  offlineSizeBytes?: number;
  showOfflineBadge?: boolean;
  compact?: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onSaveToDevice: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onRemoveFromPlaylist?: (trackId: string) => void;
}

export function TrackRow({
  track,
  isActive,
  isPlaying,
  isLiked,
  isDownloaded,
  isDownloading,
  downloadProgress,
  offlineSizeBytes,
  showOfflineBadge = false,
  compact = false,
  onPlay,
  onToggleLike,
  onDownload,
  onSaveToDevice,
  onRemoveDownload,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const sourceTag = track.source === 'jiosaavn' ? 'HQ' : 'Global';

  return (
    <div
      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all duration-300 ease-out ${
        isActive
          ? 'material-surface'
          : 'hover:bg-zinc-900/55 border border-transparent'
      }`}
    >
      {/* Primary clickable track info + play trigger */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={
          isActive && isPlaying
            ? `Pause ${track.title} by ${track.artist}`
            : `Play ${track.title} by ${track.artist}`
        }
        className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] rounded-xl"
      >
        <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0">
          <ArtworkImage
            src={track.thumbnail}
            alt={`${track.title} album cover`}
            className="w-12 h-12 rounded-xl"
          />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity duration-200 ${
              isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isActive && isPlaying ? (
              <Pause className="w-4 h-4 text-white fill-white" />
            ) : (
              <Play className="w-4 h-4 text-white fill-white ml-0.5" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-medium truncate transition-colors ${
              isActive ? 'text-[var(--accent-color)]' : 'text-[#FAFAFA]'
            }`}
          >
            {track.title}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wide text-zinc-400 shrink-0">
              {sourceTag}
            </span>
            <span className="text-zinc-600" aria-hidden="true">·</span>
            <p className="text-xs text-[#A1A1AA] truncate">{track.artist}</p>
          </div>
          {showOfflineBadge && isDownloaded && (
            <p className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-color)] font-medium mt-0.5 whitespace-nowrap">
              <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Downloaded{offlineSizeBytes ? ` · ${formatBytes(offlineSizeBytes)}` : ''}
              </span>
            </p>
          )}
        </div>
      </button>

      {/* Duration + Quick Actions */}
      <div className="flex items-center gap-1 shrink-0">
        {!compact && (
          <span className="hidden sm:inline-block font-mono-tabular text-xs text-[#A1A1AA] mr-1.5 min-w-[40px] text-right">
            {formatTime(track.duration)}
          </span>
        )}

        {!compact && (
          <button
            type="button"
            onClick={() => onToggleLike(track)}
            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)]"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${
                isLiked ? 'fill-[var(--accent-color)] text-[var(--accent-color)]' : ''
              }`}
            />
          </button>
        )}

        <DownloadActionButton
          trackTitle={track.title}
          isDownloaded={isDownloaded}
          isDownloading={isDownloading}
          progress={downloadProgress}
          variant={compact ? 'compact-icon' : 'icon'}
          onDownload={() => onDownload(track)}
          onRemoveDownload={() => onRemoveDownload(track.id)}
        />

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`More actions for ${track.title}`}
            aria-expanded={menuOpen}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)]"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-11 z-40 w-56 rounded-2xl glass-surface bg-zinc-950/95 shadow-2xl p-1.5 text-xs text-zinc-200"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onPlayNext(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                <SkipForward className="w-3.5 h-3.5 text-zinc-400" />
                <span>Play next</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddToQueue(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                <ListPlus className="w-3.5 h-3.5 text-zinc-400" />
                <span>Add to queue</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddToPlaylist(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                <ListMusic className="w-3.5 h-3.5 text-zinc-400" />
                <span>Add to playlist</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSaveToDevice(track);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                <FileDown className="w-3.5 h-3.5 text-zinc-400" />
                <span>Save Audio File to Phone</span>
              </button>
              {onRemoveFromPlaylist && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRemoveFromPlaylist(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span className="text-rose-300">Remove from playlist</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (isDownloaded) {
                    onRemoveDownload(track.id);
                  } else {
                    onDownload(track);
                  }
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                {isDownloaded ? (
                  <>
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    <span className="text-rose-300">Remove offline cache</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Cache for offline</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
