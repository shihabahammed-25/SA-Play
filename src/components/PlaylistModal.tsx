import { FormEvent, useEffect, useState } from 'react';
import { Check, ListMusic, Plus, X } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface PlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onToggleTrackInPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (name: string, track: Track) => void;
}

export function PlaylistModal({
  track,
  playlists,
  onClose,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
}: PlaylistModalProps) {
  const [newPlaylistName, setNewPlaylistName] = useState('');

  useEffect(() => {
    if (!track) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [track, onClose]);

  if (!track) return null;

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylistWithTrack(trimmed, track);
    setNewPlaylistName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Add ${track.title} to playlist`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[82vh] overflow-y-auto rounded-3xl glass-surface bg-zinc-950/95 p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ArtworkImage
              src={track.thumbnail}
              alt={`${track.title} cover`}
              className="w-11 h-11 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#FAFAFA] truncate">
                Add to Playlist
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">
                {track.title} · {track.artist}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist modal"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create Playlist Inline */}
        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <input
            type="text"
            maxLength={40}
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            placeholder="New playlist name…"
            aria-label="New playlist name"
            className="flex-1 h-10 px-3.5 rounded-xl bg-zinc-900 hairline-border text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
          />
          <button
            type="submit"
            disabled={!newPlaylistName.trim()}
            className="h-10 px-4 rounded-xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition-opacity shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create</span>
          </button>
        </form>

        {/* Existing Playlists */}
        {playlists.length > 0 ? (
          <div className="space-y-2">
            {playlists.map((pl) => {
              const contains = pl.tracks.some((t) => t.id === track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onToggleTrackInPlaylist(pl.id, track)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl text-left transition-colors ${
                    contains
                      ? 'bg-zinc-900 border border-[var(--accent-color)]'
                      : 'bg-zinc-900/60 hover:bg-zinc-900 hairline-border'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-zinc-800 flex items-center justify-center text-zinc-300 shrink-0">
                      <ListMusic className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#FAFAFA] truncate">{pl.name}</p>
                      <p className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                        {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      contains
                        ? 'bg-[var(--accent-color)] text-zinc-950'
                        : 'bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {contains ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#A1A1AA] text-center py-4">
            No playlists yet for this profile. Create your first playlist above.
          </p>
        )}
      </div>
    </div>
  );
}
