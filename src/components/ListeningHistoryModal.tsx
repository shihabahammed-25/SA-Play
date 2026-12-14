import { useEffect } from 'react';
import { History, Play, Trash2, X } from 'lucide-react';
import type { OfflineTrackRecord, Track } from '../types/music';
import { formatTime } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { DownloadActionButton } from './DownloadActionButton';

interface ListeningHistoryModalProps {
  isOpen: boolean;
  history: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  offlineMap: Map<string, OfflineTrackRecord>;
  downloadingIds: Set<string>;
  downloadProgressMap: Map<string, number>;
  onClose: () => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onDownload: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onClearHistory: () => void;
}

export function ListeningHistoryModal({
  isOpen,
  history,
  currentTrackId,
  isPlaying,
  offlineMap,
  downloadingIds,
  downloadProgressMap,
  onClose,
  onPlayTrack,
  onDownload,
  onRemoveDownload,
  onClearHistory,
}: ListeningHistoryModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Listening History"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl glass-surface bg-zinc-950/95 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[var(--accent-color)]/15 text-[var(--accent-color)] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#FAFAFA]">Listening History</h2>
              <p className="text-xs text-[#A1A1AA] font-mono-tabular">
                {history.length} {history.length === 1 ? 'track' : 'tracks'} played locally
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                aria-label="Clear listening history"
                className="min-h-[34px] px-3 rounded-full bg-zinc-900 hairline-border hover:bg-zinc-800 text-xs font-medium text-zinc-300 hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close listening history"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-1.5 pb-safe">
          {history.length > 0 ? (
            history.map((track, idx) => {
              const active = currentTrackId === track.id;
              return (
                <div
                  key={`${track.id}-${idx}`}
                  className={`flex items-center gap-3 p-2.5 rounded-2xl transition-colors ${
                    active ? 'material-surface' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, history)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0">
                      <ArtworkImage
                        src={track.thumbnail}
                        alt={`${track.title} cover`}
                        className="w-full h-full"
                      />
                      <span
                        className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                          active && isPlaying ? 'opacity-100' : 'opacity-0 hover:opacity-100'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 text-white fill-current" />
                      </span>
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
                        {track.artist}
                        {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
                      </p>
                    </div>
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
              );
            })
          ) : (
            <div className="py-12 text-center space-y-2">
              <History className="w-7 h-7 text-zinc-500 mx-auto" />
              <p className="text-sm font-medium text-[#FAFAFA]">No listening history yet</p>
              <p className="text-xs text-[#A1A1AA]">
                Songs you play will appear here privately on your device.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
