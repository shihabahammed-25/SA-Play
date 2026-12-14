import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  DownloadCloud,
  HardDrive,
  Heart,
  History,
  ListMusic,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  DeviceStorageStats,
  LibrarySubTab,
  OfflineTrackRecord,
  Playlist,
  Track,
  DownloadQueueItem,
} from '../types/music';
import { formatBytes } from '../utils/musicLogic';
import { ArtworkImage } from './ArtworkImage';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  subTab: LibrarySubTab;
  onSelectSubTab: (tab: LibrarySubTab) => void;
  offlineRecords: OfflineTrackRecord[];
  likedTracks: Track[];
  playlists: Playlist[];
  historyTracks: Track[];
  downloadQueue: DownloadQueueItem[];
  isSyncingQueue: boolean;
  storageStats?: DeviceStorageStats | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineMap: Map<string, OfflineTrackRecord>;
  downloadingIds: Set<string>;
  downloadProgressMap: Map<string, number>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onDownloadPlaylistTracks: (tracks: Track[], label: string) => void;
  onSyncPendingDownloads: () => void;
  onSaveToDevice: (track: Track) => void;
  onRemoveDownload: (trackId: string) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onClearHistory: () => void;
  onExploreClick: () => void;
}

export function LibraryView({
  subTab,
  onSelectSubTab,
  offlineRecords,
  likedTracks,
  playlists,
  historyTracks,
  downloadQueue,
  isSyncingQueue,
  storageStats,
  currentTrackId,
  isPlaying,
  likedIds,
  offlineMap,
  downloadingIds,
  downloadProgressMap,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onDownloadPlaylistTracks,
  onSyncPendingDownloads,
  onSaveToDevice,
  onRemoveDownload,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  onClearHistory,
  onExploreClick,
}: LibraryViewProps) {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const pendingQueueCount = downloadQueue.filter(
    (q) => q.status === 'pending' || q.status === 'downloading' || q.status === 'error',
  ).length;

  const totalBytes = offlineRecords.reduce((acc, rec) => acc + rec.sizeBytes, 0);
  const offlineTracks = offlineRecords.map((rec) => rec.track);
  const displayedTracks =
    subTab === 'downloaded'
      ? offlineTracks
      : subTab === 'liked'
        ? likedTracks
        : historyTracks;
  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const handleCreatePlaylistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewPlaylistName('');
  };

  return (
    <div className="space-y-6 pb-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
          Library
        </h1>
        <p className="text-xs text-[#A1A1AA]">
          On-device offline songs, liked tracks, playlists &amp; listening history
        </p>
      </header>

      {/* Segmented Control Toggle */}
      <div
        role="tablist"
        aria-label="Library sections"
        className="grid grid-cols-4 p-1 rounded-2xl bg-zinc-900/90 hairline-border w-full sm:w-auto sm:inline-grid sm:min-w-[520px]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'downloaded'}
          onClick={() => {
            setSelectedPlaylistId(null);
            onSelectSubTab('downloaded');
          }}
          className={`min-h-[40px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap truncate ${
            subTab === 'downloaded'
              ? 'bg-zinc-800 text-[#FAFAFA] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
          }`}
        >
          Offline · {offlineRecords.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'liked'}
          onClick={() => {
            setSelectedPlaylistId(null);
            onSelectSubTab('liked');
          }}
          className={`min-h-[40px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap truncate ${
            subTab === 'liked'
              ? 'bg-zinc-800 text-[#FAFAFA] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
          }`}
        >
          Liked · {likedTracks.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'playlists'}
          onClick={() => onSelectSubTab('playlists')}
          className={`min-h-[40px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap truncate ${
            subTab === 'playlists'
              ? 'bg-zinc-800 text-[#FAFAFA] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
          }`}
        >
          Playlists · {playlists.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => {
            setSelectedPlaylistId(null);
            onSelectSubTab('history');
          }}
          className={`min-h-[40px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap truncate ${
            subTab === 'history'
              ? 'bg-zinc-800 text-[#FAFAFA] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
          }`}
        >
          History · {historyTracks.length}
        </button>
      </div>

      {/* Downloaded, Liked & History Views */}
      {subTab !== 'playlists' && (
        <>
          {subTab === 'downloaded' && (
            <div className="rounded-2xl material-surface p-4 space-y-2.5 text-xs text-[#A1A1AA]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[var(--accent-color)]" aria-hidden="true" />
                  <span className="font-semibold text-[#FAFAFA]">Device Internal Storage</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[var(--accent-color)]/15 text-[var(--accent-color)] font-mono-tabular text-[10px] font-medium border border-[var(--accent-color)]/30 whitespace-nowrap">
                  {storageStats?.opfsSupported ? 'OPFS + IndexedDB' : 'On-Device IndexedDB'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <p className="text-zinc-300">
                  Saved Offline Audio:{' '}
                  <span className="font-mono-tabular font-semibold text-[#FAFAFA]">
                    {formatBytes(totalBytes)}
                  </span>
                  {offlineRecords.length > 0 && ` (${offlineRecords.length} tracks)`}
                </p>
                {storageStats && (
                  <p className="text-zinc-400">
                    Available Internal Storage:{' '}
                    <span className="font-mono-tabular font-semibold text-[var(--accent-color)]">
                      {formatBytes(storageStats.availableBytes)}
                    </span>
                  </p>
                )}
              </div>

              {storageStats && storageStats.deviceQuotaBytes > 0 && (
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full bg-[var(--accent-color)] rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          1,
                          (storageStats.allAppUsageBytes / storageStats.deviceQuotaBytes) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              )}

              {pendingQueueCount > 0 && (
                <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-200">
                    Background Sync Queue: {pendingQueueCount} pending
                  </span>
                  <button
                    type="button"
                    onClick={onSyncPendingDownloads}
                    className="min-h-[30px] px-3 rounded-full bg-[var(--accent-color)] text-zinc-950 text-[11px] font-semibold whitespace-nowrap"
                  >
                    {isSyncingQueue ? 'Syncing…' : 'Sync Now'}
                  </button>
                </div>
              )}
            </div>
          )}

          {subTab === 'history' && historyTracks.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <p className="text-xs text-[#A1A1AA]">Recently played on this profile</p>
              <button
                type="button"
                onClick={onClearHistory}
                className="min-h-[32px] px-3 rounded-full bg-zinc-900 hairline-border hover:bg-zinc-800 text-xs text-zinc-300 hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            </div>
          )}

          {displayedTracks.length > 0 ? (
            <div className="space-y-1">
              {displayedTracks.map((track, idx) => (
                <TrackRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  isActive={currentTrackId === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isDownloaded={offlineMap.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  downloadProgress={downloadProgressMap.get(track.id)}
                  offlineSizeBytes={offlineMap.get(track.id)?.sizeBytes}
                  showOfflineBadge={subTab === 'downloaded'}
                  onPlay={(t) => onPlayTrack(t, displayedTracks)}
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
          ) : (
            <div className="rounded-2xl glass-surface p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-zinc-900 hairline-border flex items-center justify-center mx-auto text-zinc-400">
                {subTab === 'downloaded' ? (
                  <DownloadCloud className="w-5 h-5" />
                ) : subTab === 'liked' ? (
                  <Heart className="w-5 h-5" />
                ) : (
                  <History className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#FAFAFA]">
                  {subTab === 'downloaded'
                    ? 'No downloaded tracks yet'
                    : subTab === 'liked'
                      ? 'No liked songs yet'
                      : 'No listening history yet'}
                </p>
                <p className="text-xs text-[#A1A1AA] max-w-xs mx-auto">
                  {subTab === 'downloaded'
                    ? 'Tap the download icon on any track to save audio directly to device storage.'
                    : subTab === 'liked'
                      ? 'Tap the heart button on tracks you want to keep close.'
                      : 'Play any song from Explore or Search to build your private local history.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onExploreClick}
                className="min-h-[40px] px-5 py-2 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Browse Explore
              </button>
            </div>
          )}
        </>
      )}

      {/* Playlists View */}
      {subTab === 'playlists' && !activePlaylist && (
        <div className="space-y-4">
          <form onSubmit={handleCreatePlaylistSubmit} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={40}
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Create a new playlist…"
              aria-label="Create a new playlist"
              className="flex-1 h-11 px-4 rounded-2xl glass-surface text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="h-11 px-4 rounded-2xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition-opacity shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create</span>
            </button>
          </form>

          {playlists.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {playlists.map((pl) => {
                const coverArt = pl.tracks[0]?.thumbnail || '';
                return (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl glass-surface hover:bg-zinc-900/90 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      {coverArt ? (
                        <ArtworkImage
                          src={coverArt}
                          alt={`${pl.name} cover`}
                          className="w-12 h-12 rounded-xl shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-zinc-900 hairline-border flex items-center justify-center text-zinc-400 shrink-0">
                          <ListMusic className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#FAFAFA] truncate">{pl.name}</p>
                        <p className="text-xs text-[#A1A1AA] font-mono-tabular">
                          {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {pl.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(pl.tracks[0], pl.tracks)}
                          aria-label={`Play playlist ${pl.name}`}
                          className="w-9 h-9 rounded-full bg-[var(--accent-color)] text-zinc-950 flex items-center justify-center hover:opacity-90 transition-opacity"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPlaylistId === pl.id) setSelectedPlaylistId(null);
                          onDeletePlaylist(pl.id);
                        }}
                        aria-label={`Delete playlist ${pl.name}`}
                        className="w-9 h-9 rounded-full text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl glass-surface p-8 text-center space-y-2">
              <ListMusic className="w-7 h-7 text-zinc-500 mx-auto" />
              <p className="text-sm font-medium text-[#FAFAFA]">No playlists yet</p>
              <p className="text-xs text-[#A1A1AA]">
                Create a playlist above or tap the 3-dot menu on any song to add it.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Selected Playlist Detail View */}
      {subTab === 'playlists' && activePlaylist && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl glass-surface">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedPlaylistId(null)}
                aria-label="Back to all playlists"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#FAFAFA] truncate">
                  {activePlaylist.name}
                </h2>
                <p className="text-xs text-[#A1A1AA] font-mono-tabular">
                  {activePlaylist.tracks.length}{' '}
                  {activePlaylist.tracks.length === 1 ? 'track' : 'tracks'}
                </p>
              </div>
            </div>

            {activePlaylist.tracks.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onDownloadPlaylistTracks(activePlaylist.tracks, activePlaylist.name)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <DownloadCloud className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>Sync Offline</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play All</span>
                </button>
              </div>
            )}
          </div>

          {activePlaylist.tracks.length > 0 ? (
            <div className="space-y-1">
              {activePlaylist.tracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrackId === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isDownloaded={offlineMap.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  downloadProgress={downloadProgressMap.get(track.id)}
                  onPlay={(t) => onPlayTrack(t, activePlaylist.tracks)}
                  onToggleLike={onToggleLike}
                  onDownload={onDownload}
                  onSaveToDevice={onSaveToDevice}
                  onRemoveDownload={onRemoveDownload}
                  onPlayNext={onPlayNext}
                  onAddToQueue={onAddToQueue}
                  onAddToPlaylist={onAddToPlaylist}
                  onRemoveFromPlaylist={(trackId) =>
                    onRemoveTrackFromPlaylist(activePlaylist.id, trackId)
                  }
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl glass-surface p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[#FAFAFA]">This playlist is empty</p>
              <p className="text-xs text-[#A1A1AA]">
                Open the 3-dot menu on any track in Explore or Search to add it here.
              </p>
              <button
                type="button"
                onClick={onExploreClick}
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold"
              >
                Find Tracks
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile Developer / Founder Bio Card */}
      <footer className="lg:hidden pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400">
        <div>
          <p className="font-medium text-[#FAFAFA]">SA Play</p>
          <p className="text-[11px] text-[#A1A1AA]">Developed &amp; Founded by Shihab</p>
        </div>
        <span className="font-mono-tabular text-[11px] px-2.5 py-1 rounded-lg bg-zinc-900 hairline-border text-[var(--accent-color)]">
          ExCMHSIAN-25
        </span>
      </footer>
    </div>
  );
}
