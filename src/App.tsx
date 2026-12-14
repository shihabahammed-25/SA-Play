import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  HardDrive,
  History,
  Library,
  Search as SearchIcon,
  Settings,
  Timer,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { DesktopInspector } from './components/DesktopInspector';
import { ExploreView } from './components/ExploreView';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { LibraryView } from './components/LibraryView';
import { ListeningHistoryModal } from './components/ListeningHistoryModal';
import { ListenTogetherModal } from './components/ListenTogetherModal';
import { MiniPlayer } from './components/MiniPlayer';
import { PlaylistModal } from './components/PlaylistModal';
import { ProfileModal } from './components/ProfileModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SearchView } from './components/SearchView';
import { SettingsModal } from './components/SettingsModal';
import {
  applyAudioDspSettings,
  ensureAudioDsp,
  resumeAudioDsp,
  triggerGaplessFadeIn,
} from './services/audioDsp';
import {
  postAudioUrlToServiceWorkerCache,
  registerBackgroundDownloadSync,
  subscribeSwDownloadSync,
} from './services/downloadSync';
import {
  createListenTogetherSession,
  type ListenTogetherController,
} from './services/listenTogether';
import {
  fetchLyricsForTrack,
  fetchMultiShelfExploreFeed,
  fetchSmartRadioBatch,
  fetchTrackAudioBlob,
  fetchUnlimitedExploreBatch,
  resolveMusicVideoForTrack,
  resolveTrackAudioStream,
  searchMusicRich,
  type ResolvedMusicVideo,
} from './services/musicApi';
import {
  clearVaultTracks,
  deleteVaultTrack,
  getDeviceInternalStorageStats,
  getVaultTracks,
  loadDownloadQueue,
  loadLocalProfilePayload,
  requestPersistentDeviceStorage,
  saveDownloadQueue,
  saveLocalProfilePayload,
  saveVaultTrack,
  wipeVaultDatabase,
} from './services/vaultStorage';
import type {
  AppTab,
  AudioQuality,
  DeviceStorageStats,
  DownloadQueueItem,
  EqPresetId,
  ExploreShelvesData,
  HomeCommunityPlaylist,
  LibrarySubTab,
  ListenTogetherMessage,
  LocalProfilePayload,
  LyricLine,
  MoodFilter,
  MusicSourceMode,
  OfflineTrackRecord,
  PlaybackMediaMode,
  Playlist,
  RepeatMode,
  RichSearchResult,
  SleepTimerOption,
  ToastMessage,
  Track,
  UserProfile,
  UserSettings,
} from './types/music';
import { extractDominantColor } from './utils/colorExtractor';
import {
  ACCENT_THEMES,
  appendSmartRadioTracks,
  buildSafeAudioFilename,
  DEFAULT_PROFILES,
  DEFAULT_USER_SETTINGS,
  diversifyTracksByArtist,
  EQ_PRESETS,
  formatTime,
  generateRoomCode,
  getNextTrackIndex,
  getPrimaryArtistKey,
  getSeekTargetTime,
  getTrackDedupeKey,
  MOOD_FILTERS,
  removeQueueItem,
  reorderQueueItem,
  sanitizeListenPin,
  shouldHandleGlobalPlaybackShortcut,
  shuffleArray,
  userStorageKey,
} from './utils/musicLogic';

const STORAGE_PROFILES = 'sa_play_profiles_v2';
const STORAGE_ACTIVE_PROFILE = 'sa_play_active_user_v2';
const MAX_HISTORY_ITEMS = 50;

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_EMPTY_SHELVES: ExploreShelvesData = {
  speedDial: [],
  trendingPlaylists: [],
  newMusicVideos: [],
  moodsAndGenres: [],
  banglaSpotlight: [],
  hindiSufiHits: [],
  workoutCardio: [],
  classicHits: [],
};

const EMPTY_RICH_SEARCH: RichSearchResult = {
  tracks: [],
  videos: [],
  albums: [],
  artists: [],
  sourceLabel: '',
};

function readInitialProfiles(): UserProfile[] {
  const stored = readJsonStorage<UserProfile[]>(STORAGE_PROFILES, []);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored.map((p) => ({
      id: p.id,
      name: p.name,
      avatarEmoji: p.avatarEmoji || '🎧',
      avatarColor: p.avatarColor || '#10B981',
      createdAt: p.createdAt || Date.now(),
    }));
  }
  return DEFAULT_PROFILES;
}

function readInitialActiveProfileId(profiles: UserProfile[]): string {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_PROFILE);
    if (raw && profiles.some((p) => p.id === raw)) {
      return raw;
    }
  } catch {
    // Ignore
  }
  return profiles[0]?.id || 'shihab';
}

function loadFallbackLocalUserData(userId: string): LocalProfilePayload {
  const defaultRecent = userId === 'shihab' ? ['Meghdol', 'Arijit Singh'] : [];
  const liked = readJsonStorage<Track[]>(userStorageKey(userId, 'liked'), []);
  const playlists = readJsonStorage<Playlist[]>(userStorageKey(userId, 'playlists'), []);
  const recent = readJsonStorage<string[]>(userStorageKey(userId, 'recent'), defaultRecent);
  const history = readJsonStorage<Track[]>(userStorageKey(userId, 'history'), []);
  const storedSettings = readJsonStorage<Partial<UserSettings>>(
    userStorageKey(userId, 'settings'),
    {},
  );
  const settings: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    ...storedSettings,
    eqBands:
      Array.isArray(storedSettings.eqBands) && storedSettings.eqBands.length === 5
        ? (storedSettings.eqBands as UserSettings['eqBands'])
        : DEFAULT_USER_SETTINGS.eqBands,
  };
  return { liked, playlists, recent, history, settings, updatedAt: Date.now() };
}

export default function App() {
  const initialProfiles = useMemo(() => readInitialProfiles(), []);
  const initialActiveId = useMemo(
    () => readInitialActiveProfileId(initialProfiles),
    [initialProfiles],
  );
  const initialFallback = useMemo(
    () => loadFallbackLocalUserData(initialActiveId),
    [initialActiveId],
  );

  const [profiles, setProfiles] = useState<UserProfile[]>(initialProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(initialActiveId);
  const hydratedUserIdRef = useRef<string>('');
  const [storageStats, setStorageStats] = useState<DeviceStorageStats | null>(null);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? DEFAULT_PROFILES[0],
    [profiles, activeProfileId],
  );

  // Per-user isolated states (100% pure on-device storage, no PIN)
  const [likedTracks, setLikedTracks] = useState<Track[]>(initialFallback.liked);
  const [playlists, setPlaylists] = useState<Playlist[]>(initialFallback.playlists);
  const [recentSearches, setRecentSearches] = useState<string[]>(initialFallback.recent);
  const [historyTracks, setHistoryTracks] = useState<Track[]>(initialFallback.history);
  const [settings, setSettings] = useState<UserSettings>(initialFallback.settings);
  const [offlineRecords, setOfflineRecords] = useState<OfflineTrackRecord[]>([]);

  // Navigation & Modal state
  const [activeTab, setActiveTab] = useState<AppTab>('explore');
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('downloaded');
  const [selectedMood, setSelectedMood] = useState<MoodFilter>('All');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [isListenModalOpen, setIsListenModalOpen] = useState<boolean>(false);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<Track | null>(null);

  // Live API Explore & Rich Search state
  const [exploreShelves, setExploreShelves] = useState<ExploreShelvesData>(DEFAULT_EMPTY_SHELVES);
  const [isLoadingExplore, setIsLoadingExplore] = useState<boolean>(true);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [exploreReloadNonce, setExploreReloadNonce] = useState<number>(0);

  // Unlimited Suggestions infinite feed state
  const [unlimitedTracks, setUnlimitedTracks] = useState<Track[]>([]);
  const [unlimitedPage, setUnlimitedPage] = useState<number>(0);
  const [isLoadingUnlimited, setIsLoadingUnlimited] = useState<boolean>(false);
  const unlimitedFetchInFlightRef = useRef<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [richSearchResult, setRichSearchResult] = useState<RichSearchResult>(EMPTY_RICH_SEARCH);
  const [isLoadingSearch, setIsLoadingSearch] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Persistent Background Download & Sync Queue state
  const [downloadQueue, setDownloadQueue] = useState<DownloadQueueItem[]>([]);
  const downloadQueueRef = useRef<DownloadQueueItem[]>([]);
  useEffect(() => {
    downloadQueueRef.current = downloadQueue;
  }, [downloadQueue]);
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);
  const activeBgDownloadsRef = useRef<Set<string>>(new Set());

  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [downloadProgressMap, setDownloadProgressMap] = useState<Map<string, number>>(new Map());
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Audio / Video Player refs & state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const usingFallbackAudioRef = useRef<boolean>(false);
  const activeObjectUrlRef = useRef<string | null>(null);
  const playbackRequestIdRef = useRef<number>(0);
  const failedStreamUrlsRef = useRef<Set<string>>(new Set());
  const retryCountForTrackRef = useRef<number>(0);

  const getActiveAudio = useCallback(
    () => (usingFallbackAudioRef.current ? fallbackAudioRef.current : audioRef.current),
    [],
  );

  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [bitrateLabel, setBitrateLabel] = useState<string>('320kbps · HQ Direct');
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState<boolean>(false);

  // Audio | Video Mode state
  const [mediaMode, setMediaMode] = useState<PlaybackMediaMode>('audio');
  const [resolvedVideo, setResolvedVideo] = useState<ResolvedMusicVideo | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Smart Radio anti-duplicate state
  const [isFetchingRadio, setIsFetchingRadio] = useState<boolean>(false);
  const playedHistoryRef = useRef<Set<string>>(new Set());
  const playedTitleKeysRef = useRef<Set<string>>(new Set());
  const radioFetchInFlightRef = useRef<boolean>(false);
  const queueRef = useRef<Track[]>([]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // Listen Together state
  const listenControllerRef = useRef<ListenTogetherController | null>(null);
  const suppressListenBroadcastRef = useRef<boolean>(false);
  const [listenRoomCode, setListenRoomCode] = useState<string | null>(null);
  const [listenRole, setListenRole] = useState<'host' | 'guest' | null>(null);
  const [listenStatus, setListenStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'local-only'
  >('idle');
  const [listenPeers, setListenPeers] = useState<string[]>([]);

  // Sleep timer
  const [sleepTimerOption, setSleepTimerOption] = useState<SleepTimerOption>('off');
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);

  // Lyrics state
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState<boolean>(false);
  const [isSyncedLyrics, setIsSyncedLyrics] = useState<boolean>(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const offlineMap = useMemo(() => {
    const map = new Map<string, OfflineTrackRecord>();
    for (const rec of offlineRecords) {
      map.set(rec.id, rec);
    }
    return map;
  }, [offlineRecords]);

  // Material You Dynamic Album-Art Adaptive Color Engine
  useEffect(() => {
    let cancelled = false;
    const applyPalette = (
      hex: string,
      rgb: string,
      surfaceTintHex: string,
      surfaceTintRgb: string,
      pillText: string,
    ) => {
      const root = document.documentElement.style;
      root.setProperty('--accent-color', hex);
      root.setProperty('--accent-rgb', rgb);
      root.setProperty('--material-tint', surfaceTintHex);
      root.setProperty('--material-tint-rgb', surfaceTintRgb);
      root.setProperty('--pill-text', pillText);
      root.setProperty('--bg-surface', settings.amoledPureBlack ? '#000000' : '#09090B');
    };

    if (settings.adaptiveAlbumTheme && currentTrack) {
      extractDominantColor(
        currentTrack.thumbnail,
        `${currentTrack.title} ${currentTrack.artist}`,
      ).then((palette) => {
        if (!cancelled) {
          applyPalette(
            palette.hex,
            palette.rgb,
            palette.surfaceTintHex,
            palette.surfaceTintRgb,
            palette.pillTextHex,
          );
        }
      });
    } else {
      const theme = ACCENT_THEMES[settings.accentTheme] ?? ACCENT_THEMES.emerald;
      applyPalette(theme.hex, theme.rgb, '#121216', '18, 18, 22', '#09090B');
    }

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack,
    settings.accentTheme,
    settings.adaptiveAlbumTheme,
    settings.amoledPureBlack,
  ]);

  // Apply Studio DSP EQ & Dynamics settings in real time
  useEffect(() => {
    if (audioRef.current) {
      applyAudioDspSettings(audioRef.current, settings);
      audioRef.current.playbackRate = settings.playbackSpeed;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.playbackRate = settings.playbackSpeed;
    }
  }, [settings]);

  // Request persistent internal storage (OPFS / IndexedDB) once
  useEffect(() => {
    requestPersistentDeviceStorage().catch(() => {});
  }, []);

  // Persist profiles list & active profile selection
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
      localStorage.setItem(STORAGE_ACTIVE_PROFILE, activeProfileId);
    } catch {
      // Ignore
    }
  }, [profiles, activeProfileId]);

  // Hydrate active profile instantly from isolated IndexedDB partition (zero PIN lock)
  useEffect(() => {
    let cancelled = false;
    hydratedUserIdRef.current = '';

    async function hydrateProfile() {
      const localState = await loadLocalProfilePayload(activeProfileId);
      if (cancelled) return;

      const resolved = localState || loadFallbackLocalUserData(activeProfileId);
      setLikedTracks(Array.isArray(resolved.liked) ? resolved.liked : []);
      setPlaylists(Array.isArray(resolved.playlists) ? resolved.playlists : []);
      setRecentSearches(Array.isArray(resolved.recent) ? resolved.recent : []);
      setHistoryTracks(Array.isArray(resolved.history) ? resolved.history : []);
      setSettings({
        ...DEFAULT_USER_SETTINGS,
        ...(resolved.settings || {}),
        eqBands:
          Array.isArray(resolved.settings?.eqBands) && resolved.settings.eqBands.length === 5
            ? resolved.settings.eqBands
            : DEFAULT_USER_SETTINGS.eqBands,
      });

      const tracks = await getVaultTracks(activeProfileId);
      if (cancelled) return;
      setOfflineRecords(tracks);

      const savedQueue = await loadDownloadQueue(activeProfileId);
      if (cancelled) return;
      const offlineSet = new Set(tracks.map((t) => t.id));
      const normalizedQueue: DownloadQueueItem[] = savedQueue.map((item) => {
        if (offlineSet.has(item.id)) {
          return { ...item, status: 'synced', progress: 100 };
        }
        if (item.status === 'downloading') {
          return { ...item, status: 'pending' };
        }
        return item;
      });
      setDownloadQueue(normalizedQueue);

      const stats = await getDeviceInternalStorageStats(activeProfileId);
      if (cancelled) return;
      setStorageStats(stats);

      hydratedUserIdRef.current = activeProfileId;
    }

    void hydrateProfile();

    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  // Save profile state automatically into isolated IndexedDB partition
  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    let cancelled = false;
    const payload: LocalProfilePayload = {
      liked: likedTracks,
      playlists,
      recent: recentSearches,
      history: historyTracks,
      settings,
      updatedAt: Date.now(),
    };

    saveLocalProfilePayload(activeProfileId, payload)
      .then(() => {
        if (!cancelled) {
          getDeviceInternalStorageStats(activeProfileId).then((stats) => {
            if (!cancelled) setStorageStats(stats);
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeProfileId, historyTracks, likedTracks, playlists, recentSearches, settings]);

  // Persist background download queue per isolated user vault
  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    saveDownloadQueue(activeProfileId, downloadQueue).catch(() => {});
  }, [activeProfileId, downloadQueue]);

  // Instant Profile Switcher (no PIN prompt)
  const handleSelectProfile = useCallback(
    (nextUserId: string) => {
      if (nextUserId === activeProfileId) return;
      const target = profiles.find((p) => p.id === nextUserId);
      if (!target) return;
      setActiveProfileId(nextUserId);
      pushToast(`Switched to ${target.avatarEmoji} ${target.name}`, 'success');
    },
    [activeProfileId, profiles, pushToast],
  );

  // Instant Profile Creation (no PIN required)
  const handleCreateProfile = useCallback(
    (name: string, emoji: string, color: string) => {
      const id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const newProfile: UserProfile = {
        id,
        name: name.trim(),
        avatarEmoji: emoji,
        avatarColor: color,
        createdAt: Date.now(),
      };
      const updated = [...profiles, newProfile];
      setProfiles(updated);
      setActiveProfileId(id);
      pushToast(`Created profile ${emoji} ${newProfile.name}`, 'success');
    },
    [profiles, pushToast],
  );

  const handleDeleteProfile = useCallback(
    async (userId: string) => {
      if (profiles.length <= 1) return;
      const target = profiles.find((p) => p.id === userId);
      if (!target) return;

      await wipeVaultDatabase(userId).catch(() => {});
      const remaining = profiles.filter((p) => p.id !== userId);
      setProfiles(remaining);
      if (activeProfileId === userId && remaining[0]) {
        setActiveProfileId(remaining[0].id);
      }
      pushToast(`Deleted profile "${target.name}" & freed storage`, 'info');
    },
    [activeProfileId, profiles, pushToast],
  );

  const handleWipeProfileStorage = useCallback(async () => {
    const targetId = activeProfileId;
    try {
      await wipeVaultDatabase(targetId);
      setLikedTracks([]);
      setPlaylists([]);
      setRecentSearches([]);
      setHistoryTracks([]);
      setOfflineRecords([]);
      setSettings(DEFAULT_USER_SETTINGS);
      const stats = await getDeviceInternalStorageStats(targetId);
      setStorageStats(stats);
      pushToast(`Wiped local storage for ${activeProfile.name}`, 'info');
    } catch {
      pushToast('Failed to wipe local storage', 'error');
    }
  }, [activeProfile.name, activeProfileId, pushToast]);

  // Network listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      pushToast('Back online — streaming restored', 'success');
    };
    const onOffline = () => {
      setIsOnline(false);
      pushToast('You are offline — play tracks from Library → Offline', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushToast]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    if (sleepSecondsLeft <= 0) {
      audioRef.current?.pause();
      fallbackAudioRef.current?.pause();
      setIsPlaying(false);
      setSleepTimerOption('off');
      setSleepSecondsLeft(null);
      pushToast('Sleep timer finished — playback paused', 'info');
      return;
    }

    const interval = window.setInterval(() => {
      setSleepSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [sleepSecondsLeft, pushToast]);

  const handleSelectSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      setSleepTimerOption(option);
      if (option === 'off') {
        setSleepSecondsLeft(null);
        pushToast('Sleep timer turned off', 'info');
      } else if (option === 'end-of-track') {
        setSleepSecondsLeft(null);
        pushToast('Sleep timer set: stops at end of track', 'info');
      } else {
        const mins = Number(option);
        setSleepSecondsLeft(mins * 60);
        pushToast(`Sleep timer set for ${mins} minutes`, 'info');
      }
    },
    [pushToast],
  );

  // Fetch Material You YouTube Music-style Explore feed + initial Unlimited Suggestions batch
  useEffect(() => {
    let cancelled = false;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsLoadingExplore(false);
      setExploreError('Offline — switch to Library → Offline to play saved tracks.');
      return;
    }

    setIsLoadingExplore(true);
    setExploreError(null);
    setUnlimitedTracks([]);
    setUnlimitedPage(0);

    fetchMultiShelfExploreFeed(selectedMood, exploreReloadNonce)
      .then(async (shelves) => {
        if (cancelled) return;
        setExploreShelves(shelves);
        const initialQueue = diversifyTracksByArtist(
          [...shelves.speedDial, ...shelves.workoutCardio, ...shelves.classicHits],
          { maxPerArtist: 2, limit: 20, shuffle: false },
        );
        setQueue((prev) => (prev.length === 0 ? initialQueue : prev));

        // Seed Unlimited Suggestions below shelves
        setIsLoadingUnlimited(true);
        const seenIds = new Set<string>(
          [
            ...shelves.speedDial,
            ...shelves.banglaSpotlight,
            ...shelves.hindiSufiHits,
            ...shelves.workoutCardio,
            ...shelves.classicHits,
          ].map((t) => t.id),
        );
        const seenTitleKeys = new Set<string>(
          [...shelves.speedDial, ...shelves.workoutCardio, ...shelves.classicHits]
            .map((t) => getTrackDedupeKey(t))
            .filter(Boolean),
        );
        try {
          const initialUnlimited = await fetchUnlimitedExploreBatch(
            selectedMood,
            exploreReloadNonce,
            seenIds,
            seenTitleKeys,
          );
          if (!cancelled && initialUnlimited.length > 0) {
            setUnlimitedTracks(initialUnlimited);
            setUnlimitedPage(1);
          }
        } catch {
          // Non-blocking
        } finally {
          if (!cancelled) setIsLoadingUnlimited(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Unable to fetch recommendations.';
        setExploreShelves(DEFAULT_EMPTY_SHELVES);
        setExploreError(message);
        pushToast(message, 'error');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingExplore(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMood, exploreReloadNonce, pushToast]);

  const handleLoadMoreUnlimited = useCallback(async () => {
    if (unlimitedFetchInFlightRef.current || isLoadingExplore) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    unlimitedFetchInFlightRef.current = true;
    setIsLoadingUnlimited(true);
    try {
      const existingAll = [
        ...exploreShelves.speedDial,
        ...exploreShelves.banglaSpotlight,
        ...exploreShelves.hindiSufiHits,
        ...exploreShelves.workoutCardio,
        ...exploreShelves.classicHits,
        ...unlimitedTracks,
      ];
      const seenIds = new Set(existingAll.map((t) => t.id));
      const seenTitleKeys = new Set(
        existingAll.map((t) => getTrackDedupeKey(t)).filter(Boolean),
      );

      let nextTracks = await fetchUnlimitedExploreBatch(
        selectedMood,
        unlimitedPage + exploreReloadNonce,
        seenIds,
        seenTitleKeys,
      );
      if (nextTracks.length === 0) {
        // Rotate further into discovery pool so suggestions never stall
        nextTracks = await fetchUnlimitedExploreBatch(
          selectedMood,
          unlimitedPage + exploreReloadNonce + 3,
          seenIds,
          seenTitleKeys,
        );
      }

      if (nextTracks.length > 0) {
        setUnlimitedTracks((prev) => [...prev, ...nextTracks]);
      }
      setUnlimitedPage((p) => p + 1);
    } catch {
      // Non-blocking
    } finally {
      unlimitedFetchInFlightRef.current = false;
      setIsLoadingUnlimited(false);
    }
  }, [
    exploreReloadNonce,
    exploreShelves.banglaSpotlight,
    exploreShelves.classicHits,
    exploreShelves.hindiSufiHits,
    exploreShelves.speedDial,
    exploreShelves.workoutCardio,
    isLoadingExplore,
    selectedMood,
    unlimitedPage,
    unlimitedTracks,
  ]);

  // Rich Search (Tracks + Videos + Albums + Artists)
  const runSearch = useCallback(
    async (term: string, recordRecent = false, modeOverride?: MusicSourceMode) => {
      const trimmed = term.trim();
      if (!trimmed) {
        setRichSearchResult(EMPTY_RICH_SEARCH);
        setHasSearched(false);
        setSearchError(null);
        return;
      }

      if (recordRecent) {
        setRecentSearches((prev) =>
          [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(
            0,
            8,
          ),
        );
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setRichSearchResult(EMPTY_RICH_SEARCH);
        setHasSearched(true);
        setSearchError('You are offline. Connect to the internet to search.');
        pushToast('Offline — search unavailable', 'warning');
        return;
      }

      setIsLoadingSearch(true);
      setSearchError(null);
      setHasSearched(true);
      try {
        const res = await searchMusicRich(trimmed, modeOverride ?? settings.sourceMode);
        setRichSearchResult(res);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Search failed.';
        setRichSearchResult(EMPTY_RICH_SEARCH);
        setSearchError(message);
        pushToast(message, 'error');
      } finally {
        setIsLoadingSearch(false);
      }
    },
    [pushToast, settings.sourceMode],
  );

  useEffect(() => {
    if (activeTab !== 'search') return;
    if (!searchQuery.trim()) {
      setRichSearchResult(EMPTY_RICH_SEARCH);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(() => {
      runSearch(searchQuery, false);
    }, 420);

    return () => window.clearTimeout(timer);
  }, [searchQuery, activeTab, settings.sourceMode, runSearch]);

  // Fetch real LRCLIB lyrics whenever current track changes
  useEffect(() => {
    if (!currentTrack) {
      setLyrics([]);
      setIsSyncedLyrics(false);
      return;
    }

    let cancelled = false;
    setIsLoadingLyrics(true);
    fetchLyricsForTrack(currentTrack)
      .then((res) => {
        if (!cancelled) {
          setLyrics(res.lines);
          setIsSyncedLyrics(res.isSynced);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLyrics(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  // Broadcast Listen Together state helper
  const broadcastRoomState = useCallback(
    (track: Track | null, playing: boolean, position: number) => {
      if (suppressListenBroadcastRef.current || !listenControllerRef.current) return;
      listenControllerRef.current.broadcast({
        type: 'sync-state',
        senderId: activeProfile.id,
        senderName: activeProfile.name,
        track,
        isPlaying: playing,
        currentTime: position,
        sentAt: Date.now(),
      });
    },
    [activeProfile.id, activeProfile.name],
  );

  // Record Listening History locally on active profile
  const recordTrackHistory = useCallback((track: Track) => {
    setHistoryTracks((prev) =>
      [track, ...prev.filter((t) => t.id !== track.id)].slice(0, MAX_HISTORY_ITEMS),
    );
  }, []);

  // Play real stream URL or offline IndexedDB Blob via Web Audio Studio DSP + CORS fallback
  const startTrackPlayback = useCallback(
    async (
      track: Track,
      qualityOverride?: AudioQuality,
      isRetry = false,
      forceNonCorsFallback = false,
      presetStreamUrl?: string,
      presetBitrateLabel?: string,
      startAtSeconds = 0,
    ) => {
      const primaryAudio = audioRef.current;
      const fallbackAudio = fallbackAudioRef.current;
      if (!primaryAudio) return;

      const reqId = ++playbackRequestIdRef.current;
      if (!isRetry && !forceNonCorsFallback) {
        failedStreamUrlsRef.current = new Set();
        retryCountForTrackRef.current = 0;
        setCurrentTime(startAtSeconds);
        recordTrackHistory(track);
      }

      primaryAudio.pause();
      fallbackAudio?.pause();

      usingFallbackAudioRef.current = Boolean(forceNonCorsFallback && fallbackAudio);
      const activeAudio =
        usingFallbackAudioRef.current && fallbackAudio ? fallbackAudio : primaryAudio;

      setIsBuffering(true);
      setDuration(track.duration || 0);

      if (!forceNonCorsFallback && activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }

      let srcUrl = presetStreamUrl ?? '';
      let label = presetBitrateLabel ?? '';

      try {
        const offlineEntry = offlineMap.get(track.id);

        if (!srcUrl) {
          if (offlineEntry) {
            const objUrl = URL.createObjectURL(offlineEntry.blob);
            activeObjectUrlRef.current = objUrl;
            srcUrl = objUrl;
            label = 'Downloaded · On-Device';
          } else {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
              throw new Error('You are offline. Play saved tracks from Library → Offline.');
            }
            const resolved = await resolveTrackAudioStream(
              track,
              qualityOverride ?? settings.audioQuality,
              failedStreamUrlsRef.current,
            );
            if (reqId !== playbackRequestIdRef.current) return;
            srcUrl = resolved.url;
            label = resolved.bitrateLabel;
          }
        }

        if (reqId !== playbackRequestIdRef.current) return;

        setBitrateLabel(label);

        if (!usingFallbackAudioRef.current) {
          ensureAudioDsp(activeAudio);
          await resumeAudioDsp(activeAudio);
          applyAudioDspSettings(activeAudio, settings);
          triggerGaplessFadeIn(activeAudio, settings.crossfadeGapless);
        }

        activeAudio.src = srcUrl;
        activeAudio.playbackRate = settings.playbackSpeed;
        if (startAtSeconds > 0) {
          activeAudio.currentTime = startAtSeconds;
        }

        await activeAudio.play();
        if (reqId === playbackRequestIdRef.current) {
          setIsPlaying(true);
          broadcastRoomState(track, true, startAtSeconds);
        }
      } catch (err) {
        if (reqId !== playbackRequestIdRef.current) return;
        const offlineEntry = offlineMap.get(track.id);

        if (!usingFallbackAudioRef.current && !offlineEntry && srcUrl && fallbackAudio) {
          startTrackPlayback(
            track,
            qualityOverride,
            isRetry,
            true,
            srcUrl,
            label,
            startAtSeconds,
          );
          return;
        }

        if (!offlineEntry && retryCountForTrackRef.current < 1 && navigator.onLine) {
          if (srcUrl) failedStreamUrlsRef.current.add(srcUrl);
          retryCountForTrackRef.current += 1;
          startTrackPlayback(track, qualityOverride, true, false, undefined, undefined, startAtSeconds);
          return;
        }

        setIsPlaying(false);
        const msg =
          err instanceof Error ? err.message : `Failed to play "${track.title}".`;
        pushToast(`Playback failed: ${msg}`, 'error');
      } finally {
        if (reqId === playbackRequestIdRef.current) {
          setIsBuffering(false);
        }
      }
    },
    [broadcastRoomState, offlineMap, pushToast, recordTrackHistory, settings],
  );

  const handleAudioElementError = useCallback(
    (isFallbackElement: boolean) => {
      if (isFallbackElement !== usingFallbackAudioRef.current) return;
      const activeAudio = getActiveAudio();
      if (!currentTrack) return;

      if (
        !isFallbackElement &&
        activeAudio?.src &&
        !offlineMap.has(currentTrack.id) &&
        fallbackAudioRef.current
      ) {
        startTrackPlayback(
          currentTrack,
          settings.audioQuality,
          false,
          true,
          activeAudio.src,
          bitrateLabel,
        );
        return;
      }

      if (
        activeAudio?.src &&
        !offlineMap.has(currentTrack.id) &&
        retryCountForTrackRef.current < 1 &&
        navigator.onLine
      ) {
        failedStreamUrlsRef.current.add(activeAudio.src);
        retryCountForTrackRef.current += 1;
        startTrackPlayback(currentTrack, settings.audioQuality, true, false);
        return;
      }

      setIsPlaying(false);
      setIsBuffering(false);
      if (!navigator.onLine) {
        pushToast('Offline — play saved tracks from Library → Offline', 'warning');
      } else {
        pushToast(`Audio stream failed to load for "${currentTrack.title}"`, 'error');
      }
    },
    [
      bitrateLabel,
      currentTrack,
      getActiveAudio,
      offlineMap,
      pushToast,
      settings.audioQuality,
      startTrackPlayback,
    ],
  );

  // Resolve Music Video whenever mediaMode === 'video' and currentTrack changes
  useEffect(() => {
    if (mediaMode !== 'video' || !currentTrack) {
      setResolvedVideo(null);
      setVideoError(null);
      setIsLoadingVideo(false);
      return;
    }

    let cancelled = false;
    setIsLoadingVideo(true);
    setVideoError(null);
    setResolvedVideo(null);

    // Pause audio element while Video stage plays to prevent double audio
    audioRef.current?.pause();
    fallbackAudioRef.current?.pause();

    resolveMusicVideoForTrack(currentTrack)
      .then((res) => {
        if (!cancelled) {
          setResolvedVideo(res);
          setIsPlaying(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setVideoError(err instanceof Error ? err.message : 'Unable to find music video.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVideo(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mediaMode, currentTrack]);

  // Toggle Audio <-> Video mode with timestamp sync
  const handleChangeMediaMode = useCallback(
    (nextMode: PlaybackMediaMode) => {
      if (nextMode === mediaMode) return;
      setMediaMode(nextMode);
      if (nextMode === 'audio' && currentTrack) {
        startTrackPlayback(
          currentTrack,
          settings.audioQuality,
          false,
          false,
          undefined,
          undefined,
          Math.max(0, Math.floor(currentTime)),
        );
      }
    },
    [currentTime, currentTrack, mediaMode, settings.audioQuality, startTrackPlayback],
  );

  // Smart Radio Refiller with title + slowed/reverb/remix deduplication
  const refillSmartRadioQueue = useCallback(
    async (seedTrack: Track, autoAdvanceOnComplete = false) => {
      if (!settings.autoPlayRadio || radioFetchInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      radioFetchInFlightRef.current = true;
      setIsFetchingRadio(true);
      try {
        const candidates = await fetchSmartRadioBatch(
          seedTrack,
          playedHistoryRef.current,
          playedTitleKeysRef.current,
        );
        if (candidates.length > 0) {
          const prevQueue = queueRef.current;
          const prevLen = prevQueue.length;
          const updated = appendSmartRadioTracks(
            prevQueue,
            candidates,
            playedHistoryRef.current,
            seedTrack,
            18,
            playedTitleKeysRef.current,
          );
          queueRef.current = updated;
          setQueue(updated);
          if (autoAdvanceOnComplete && updated.length > prevLen) {
            const nextTrack = updated[prevLen];
            playedHistoryRef.current.add(nextTrack.id);
            const nextKey = getTrackDedupeKey(nextTrack);
            if (nextKey) playedTitleKeysRef.current.add(nextKey);
            setCurrentIndex(prevLen);
            if (mediaMode === 'audio') {
              startTrackPlayback(nextTrack);
            } else {
              recordTrackHistory(nextTrack);
            }
          }
        }
      } catch {
        // Non-blocking background enrichment
      } finally {
        radioFetchInFlightRef.current = false;
        setIsFetchingRadio(false);
      }
    },
    [mediaMode, recordTrackHistory, settings.autoPlayRadio, startTrackPlayback],
  );

  useEffect(() => {
    if (!settings.autoPlayRadio || !currentTrack) return;
    const remainingCount = queue.length - 1 - currentIndex;
    if (remainingCount <= 3 && !radioFetchInFlightRef.current) {
      void refillSmartRadioQueue(currentTrack, false);
    }
  }, [currentIndex, currentTrack, queue.length, refillSmartRadioQueue, settings.autoPlayRadio]);

  const handlePlayTrack = useCallback(
    (track: Track, list?: Track[], openInVideoMode = false, preferRadioQueue = false) => {
      const activeAudio = getActiveAudio();
      if (!openInVideoMode && mediaMode === 'audio' && currentTrack?.id === track.id && activeAudio?.src) {
        if (isPlaying) {
          activeAudio.pause();
          setIsPlaying(false);
          broadcastRoomState(track, false, activeAudio.currentTime);
        } else {
          if (!usingFallbackAudioRef.current) resumeAudioDsp(activeAudio);
          activeAudio
            .play()
            .then(() => {
              setIsPlaying(true);
              broadcastRoomState(track, true, activeAudio.currentTime);
            })
            .catch(() => startTrackPlayback(track));
        }
        return;
      }

      playedHistoryRef.current.add(track.id);
      const seedTitleKey = getTrackDedupeKey(track);
      if (seedTitleKey) playedTitleKeysRef.current.add(seedTitleKey);

      let nextQueue: Track[];
      if (list && list.length > 1 && !(preferRadioQueue && settings.autoPlayRadio)) {
        const remainingPool = list.filter((item) => {
          if (item.id === track.id) return false;
          // Exclude duplicate / slowed / reverb / remix / cover copies of the clicked song!
          if (seedTitleKey && getTrackDedupeKey(item) === seedTitleKey) return false;
          return true;
        });

        const seedArtistKey = getPrimaryArtistKey(track.artist);
        const distinctArtists = new Set(list.map((t) => getPrimaryArtistKey(t.artist))).size;

        const candidatePool =
          settings.autoPlayRadio && distinctArtists <= 2
            ? remainingPool.filter((t) => getPrimaryArtistKey(t.artist) !== seedArtistKey)
            : remainingPool;

        const diversifiedRest = diversifyTracksByArtist(candidatePool, {
          maxPerArtist: 2,
          seedTrack: track,
          shuffle: false,
        });
        nextQueue = [track, ...diversifiedRest];
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        setCurrentIndex(0);
      } else if (queue.some((item) => item.id === track.id)) {
        const idx = queue.findIndex((item) => item.id === track.id);
        nextQueue = queue;
        setCurrentIndex(idx);
      } else {
        nextQueue = [track];
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        setCurrentIndex(0);
      }

      if (openInVideoMode) {
        setMediaMode('video');
        setIsFullPlayerOpen(true);
        recordTrackHistory(track);
        broadcastRoomState(track, true, 0);
      } else {
        setMediaMode('audio');
        startTrackPlayback(track);
      }

      if (settings.autoPlayRadio && nextQueue.length < 15) {
        void refillSmartRadioQueue(track, false);
      }
    },
    [
      broadcastRoomState,
      currentTrack,
      getActiveAudio,
      isPlaying,
      mediaMode,
      queue,
      recordTrackHistory,
      refillSmartRadioQueue,
      settings.autoPlayRadio,
      startTrackPlayback,
    ],
  );

  const handleTogglePlay = useCallback(() => {
    const activeAudio = getActiveAudio();
    if (!currentTrack) {
      const seedList =
        exploreShelves.speedDial.length > 0
          ? exploreShelves.speedDial
          : exploreShelves.classicHits;
      if (seedList.length > 0) {
        handlePlayTrack(seedList[0], seedList);
      }
      return;
    }
    if (mediaMode === 'video') {
      setIsPlaying((prev) => !prev);
      return;
    }
    if (!activeAudio) return;
    if (isPlaying) {
      activeAudio.pause();
      setIsPlaying(false);
      broadcastRoomState(currentTrack, false, activeAudio.currentTime);
    } else if (activeAudio.src) {
      if (!usingFallbackAudioRef.current) resumeAudioDsp(activeAudio);
      activeAudio
        .play()
        .then(() => {
          setIsPlaying(true);
          broadcastRoomState(currentTrack, true, activeAudio.currentTime);
        })
        .catch(() => startTrackPlayback(currentTrack));
    } else {
      startTrackPlayback(currentTrack);
    }
  }, [
    broadcastRoomState,
    currentTrack,
    exploreShelves.classicHits,
    exploreShelves.speedDial,
    getActiveAudio,
    handlePlayTrack,
    isPlaying,
    mediaMode,
    startTrackPlayback,
  ]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const activeAudio = getActiveAudio();
    if (repeatMode === 'one' && activeAudio && mediaMode === 'audio') {
      activeAudio.currentTime = 0;
      activeAudio.play().then(() => setIsPlaying(true)).catch(() => {});
      return;
    }

    const isAtEnd = !shuffle && repeatMode === 'off' && currentIndex >= queue.length - 1;
    if (isAtEnd && settings.autoPlayRadio && currentTrack) {
      void refillSmartRadioQueue(currentTrack, true);
      return;
    }

    const nextIdx = getNextTrackIndex(currentIndex, queue.length, shuffle, repeatMode, 'next');
    if (nextIdx >= 0 && queue[nextIdx]) {
      const nextTrack = queue[nextIdx];
      playedHistoryRef.current.add(nextTrack.id);
      const nextKey = getTrackDedupeKey(nextTrack);
      if (nextKey) playedTitleKeysRef.current.add(nextKey);
      setCurrentIndex(nextIdx);
      if (mediaMode === 'audio') {
        startTrackPlayback(nextTrack);
      } else {
        recordTrackHistory(nextTrack);
      }
    }
  }, [
    currentIndex,
    currentTrack,
    getActiveAudio,
    mediaMode,
    queue,
    recordTrackHistory,
    refillSmartRadioQueue,
    repeatMode,
    settings.autoPlayRadio,
    shuffle,
    startTrackPlayback,
  ]);

  const handleTrackEnded = useCallback(() => {
    if (sleepTimerOption === 'end-of-track') {
      setIsPlaying(false);
      setSleepTimerOption('off');
      setSleepSecondsLeft(null);
      pushToast('Sleep timer stopped playback at end of track', 'info');
      return;
    }
    handleNext();
  }, [handleNext, pushToast, sleepTimerOption]);

  const handlePrev = useCallback(() => {
    const activeAudio = getActiveAudio();
    if (mediaMode === 'audio' && activeAudio && activeAudio.currentTime > 4) {
      activeAudio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = getNextTrackIndex(currentIndex, queue.length, shuffle, repeatMode, 'prev');
    if (prevIdx >= 0 && queue[prevIdx]) {
      const prevTrack = queue[prevIdx];
      playedHistoryRef.current.add(prevTrack.id);
      setCurrentIndex(prevIdx);
      if (mediaMode === 'audio') {
        startTrackPlayback(prevTrack);
      } else {
        recordTrackHistory(prevTrack);
      }
    }
  }, [
    currentIndex,
    getActiveAudio,
    mediaMode,
    queue,
    recordTrackHistory,
    repeatMode,
    shuffle,
    startTrackPlayback,
  ]);

  const handleSeek = useCallback(
    (seconds: number) => {
      const activeAudio = getActiveAudio();
      if (activeAudio && mediaMode === 'audio') {
        activeAudio.currentTime = seconds;
      }
      setCurrentTime(seconds);
      if (currentTrack) {
        broadcastRoomState(currentTrack, isPlaying, seconds);
      }
    },
    [broadcastRoomState, currentTrack, getActiveAudio, isPlaying, mediaMode],
  );

  const handleSkipRelative = useCallback(
    (deltaSeconds: number) => {
      const activeAudio = getActiveAudio();
      const total =
        activeAudio && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0
          ? activeAudio.duration
          : duration > 0
            ? duration
            : currentTrack?.duration || 0;
      const baseTime = activeAudio && mediaMode === 'audio' ? activeAudio.currentTime : currentTime;
      const target = getSeekTargetTime(baseTime, total, deltaSeconds);
      handleSeek(target);
    },
    [currentTime, currentTrack?.duration, duration, getActiveAudio, handleSeek, mediaMode],
  );

  const handleCycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (
          patch.audioQuality &&
          patch.audioQuality !== prev.audioQuality &&
          currentTrack &&
          !offlineMap.has(currentTrack.id) &&
          mediaMode === 'audio'
        ) {
          startTrackPlayback(currentTrack, patch.audioQuality);
        }
        return next;
      });
    },
    [currentTrack, mediaMode, offlineMap, startTrackPlayback],
  );

  const handleSelectEqPreset = useCallback((presetId: EqPresetId) => {
    const preset = EQ_PRESETS[presetId];
    setSettings((prev) => ({
      ...prev,
      eqPreset: presetId,
      eqBands: [...preset.bands],
      bassBoost: preset.bassBoost,
      vocalClarity: preset.vocalClarity,
    }));
  }, []);

  const handleChangeEqBand = useCallback((bandIndex: number, gainDb: number) => {
    setSettings((prev) => {
      const nextBands = [...prev.eqBands] as UserSettings['eqBands'];
      nextBands[bandIndex] = gainDb;
      return { ...prev, eqBands: nextBands };
    });
  }, []);

  // Listen Together Room Setup & Friend PIN Verification Handlers
  const startListenSession = useCallback(
    (code: string, role: 'host' | 'guest', pinOverride?: string) => {
      listenControllerRef.current?.close();
      const effectivePin =
        role === 'host'
          ? pinOverride !== undefined
            ? sanitizeListenPin(pinOverride)
            : settings.listenRequirePin
              ? sanitizeListenPin(settings.listenFriendsPin)
              : ''
          : sanitizeListenPin(pinOverride || '');

      const controller = createListenTogetherSession(
        code,
        role,
        activeProfile.id,
        activeProfile.name,
        {
          onStatusChange: (st) => setListenStatus(st),
          onPeersChange: (list) => setListenPeers(list),
          onPinRejected: (reason) => {
            listenControllerRef.current?.close();
            listenControllerRef.current = null;
            setListenRoomCode(null);
            setListenRole(null);
            setListenStatus('idle');
            setListenPeers([]);
            pushToast(reason || 'Incorrect Friend PIN for this room', 'error');
          },
          onMessage: (msg: ListenTogetherMessage) => {
            if (msg.type === 'request-sync' && role === 'host') {
              const activeAudio = getActiveAudio();
              controller.broadcast({
                type: 'sync-state',
                senderId: activeProfile.id,
                senderName: activeProfile.name,
                track: currentTrack,
                isPlaying,
                currentTime: activeAudio ? activeAudio.currentTime : currentTime,
                sentAt: Date.now(),
              });
              return;
            }
            if (msg.type === 'sync-state' && msg.track) {
              suppressListenBroadcastRef.current = true;
              const incomingTrack = msg.track;
              if (!currentTrack || currentTrack.id !== incomingTrack.id) {
                setQueue((prev) =>
                  prev.some((t) => t.id === incomingTrack.id)
                    ? prev
                    : [incomingTrack, ...prev],
                );
                setCurrentIndex(0);
                startTrackPlayback(
                  incomingTrack,
                  undefined,
                  false,
                  false,
                  undefined,
                  undefined,
                  msg.currentTime || 0,
                );
              } else {
                const activeAudio = getActiveAudio();
                if (activeAudio && typeof msg.currentTime === 'number') {
                  if (Math.abs(activeAudio.currentTime - msg.currentTime) > 2.5) {
                    activeAudio.currentTime = msg.currentTime;
                    setCurrentTime(msg.currentTime);
                  }
                }
                if (typeof msg.isPlaying === 'boolean' && activeAudio) {
                  if (msg.isPlaying && activeAudio.paused) {
                    activeAudio.play().then(() => setIsPlaying(true)).catch(() => {});
                  } else if (!msg.isPlaying && !activeAudio.paused) {
                    activeAudio.pause();
                    setIsPlaying(false);
                  }
                }
              }
              window.setTimeout(() => {
                suppressListenBroadcastRef.current = false;
              }, 300);
            }
          },
        },
        effectivePin,
      );
      listenControllerRef.current = controller;
      setListenRoomCode(controller.roomCode);
      setListenRole(role);
    },
    [
      activeProfile.id,
      activeProfile.name,
      currentTime,
      currentTrack,
      getActiveAudio,
      isPlaying,
      pushToast,
      settings.listenFriendsPin,
      settings.listenRequirePin,
      startTrackPlayback,
    ],
  );

  const handleHostListenRoom = useCallback(
    (pinOverride?: string) => {
      const code = generateRoomCode(8);
      startListenSession(code, 'host', pinOverride);
      const activePin =
        pinOverride !== undefined
          ? sanitizeListenPin(pinOverride)
          : settings.listenRequirePin
            ? sanitizeListenPin(settings.listenFriendsPin)
            : '';
      pushToast(
        activePin
          ? `Hosting room ${code} (Friend PIN: ${activePin})`
          : `Hosting Listen Together room ${code}`,
        'success',
      );
    },
    [pushToast, settings.listenFriendsPin, settings.listenRequirePin, startListenSession],
  );

  const handleJoinListenRoom = useCallback(
    (code: string, pin?: string) => {
      startListenSession(code, 'guest', pin);
      pushToast(`Connecting to Listen Together room ${code}`, 'success');
    },
    [pushToast, startListenSession],
  );

  const handleLeaveListenRoom = useCallback(() => {
    listenControllerRef.current?.close();
    listenControllerRef.current = null;
    setListenRoomCode(null);
    setListenRole(null);
    setListenStatus('idle');
    setListenPeers([]);
    pushToast('Left Listen Together room', 'info');
  }, [pushToast]);

  useEffect(() => {
    return () => {
      listenControllerRef.current?.close();
    };
  }, []);

  // MediaSession API background playback
  useEffect(() => {
    if (!currentTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'SA Play',
        artwork: currentTrack.thumbnail
          ? [{ src: currentTrack.thumbnail, sizes: '500x500', type: 'image/jpeg' }]
          : [],
      });

      navigator.mediaSession.setActionHandler('play', () => {
        const activeAudio = getActiveAudio();
        if (activeAudio) {
          if (!usingFallbackAudioRef.current) resumeAudioDsp(activeAudio);
          activeAudio.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        getActiveAudio()?.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        handleSkipRelative(-(details.seekOffset || settings.skipInterval));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        handleSkipRelative(details.seekOffset || settings.skipInterval);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          handleSeek(details.seekTime);
        }
      });
    } catch {
      // Ignore partial MediaSession support
    }
  }, [
    currentTrack,
    getActiveAudio,
    handleNext,
    handlePrev,
    handleSeek,
    handleSkipRelative,
    settings.skipInterval,
  ]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (currentTrack && typeof navigator.mediaSession.setPositionState === 'function') {
        const activeAudio = getActiveAudio();
        const total =
          activeAudio && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0
            ? activeAudio.duration
            : duration > 0
              ? duration
              : currentTrack.duration || 0;
        const pos = activeAudio ? activeAudio.currentTime : currentTime;
        if (total > 0 && Number.isFinite(pos)) {
          navigator.mediaSession.setPositionState({
            duration: total,
            playbackRate: settings.playbackSpeed || 1,
            position: Math.min(total, Math.max(0, pos)),
          });
        }
      }
    } catch {
      // Ignore unsupported positionState values
    }
  }, [currentTime, currentTrack, duration, getActiveAudio, isPlaying, settings.playbackSpeed]);

  // Desktop & Tablet Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        isProfileModalOpen ||
        isSettingsModalOpen ||
        isHistoryModalOpen ||
        isListenModalOpen ||
        playlistTargetTrack
      ) {
        return;
      }
      if (!shouldHandleGlobalPlaybackShortcut(e.target as HTMLElement | null)) return;

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkipRelative(-settings.skipInterval);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSkipRelative(settings.skipInterval);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleSkipRelative,
    handleTogglePlay,
    isHistoryModalOpen,
    isListenModalOpen,
    isProfileModalOpen,
    isSettingsModalOpen,
    playlistTargetTrack,
    settings.skipInterval,
  ]);

  // Queue manipulation
  const handlePlayNext = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        const filtered = prev.filter((t) => t.id !== track.id);
        const insertAt = currentIndex >= 0 ? currentIndex + 1 : 0;
        const copy = [...filtered];
        copy.splice(insertAt, 0, track);
        return copy;
      });
      pushToast(`"${track.title}" will play next`, 'info');
    },
    [currentIndex, pushToast],
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [...prev, track];
      });
      pushToast(`Added "${track.title}" to queue`, 'info');
    },
    [pushToast],
  );

  const handleReorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => reorderQueueItem(prev, fromIndex, toIndex).queue);
  }, []);

  const handleRemoveFromQueue = useCallback(
    (removeIndex: number) => {
      setQueue((prev) => {
        const res = removeQueueItem(prev, removeIndex, currentIndex);
        setCurrentIndex(res.currentIndex);
        return res.queue;
      });
    },
    [currentIndex],
  );

  const handleSelectQueueIndex = useCallback(
    (track: Track, index: number) => {
      if (index >= 0 && index < queue.length) {
        playedHistoryRef.current.add(track.id);
        setCurrentIndex(index);
        if (mediaMode === 'audio') {
          startTrackPlayback(track);
        } else {
          recordTrackHistory(track);
        }
      } else {
        handlePlayTrack(track, queue);
      }
    },
    [handlePlayTrack, mediaMode, queue, recordTrackHistory, startTrackPlayback],
  );

  // Like / Unlike
  const handleToggleLike = useCallback(
    (track: Track) => {
      setLikedTracks((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        if (exists) {
          pushToast(`Removed "${track.title}" from Liked Songs`, 'info');
          return prev.filter((t) => t.id !== track.id);
        }
        pushToast(`Saved "${track.title}" to Liked Songs`, 'success');
        return [track, ...prev];
      });
    },
    [pushToast],
  );

  // Playlists CRUD
  const handleCreatePlaylist = useCallback(
    (name: string, initialTrack?: Track) => {
      const now = Date.now();
      const created: Playlist = {
        id: `pl_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        tracks: initialTrack ? [initialTrack] : [],
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [created, ...prev]);
      pushToast(
        initialTrack
          ? `Created "${created.name}" and added "${initialTrack.title}"`
          : `Created playlist "${created.name}"`,
        'success',
      );
    },
    [pushToast],
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (target) {
        pushToast(`Deleted playlist "${target.name}"`, 'info');
      }
    },
    [playlists, pushToast],
  );

  const handleToggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.tracks.some((t) => t.id === track.id);
          pushToast(
            exists
              ? `Removed "${track.title}" from "${pl.name}"`
              : `Added "${track.title}" to "${pl.name}"`,
            exists ? 'info' : 'success',
          );
          return {
            ...pl,
            tracks: exists
              ? pl.tracks.filter((t) => t.id !== track.id)
              : [...pl.tracks, track],
            updatedAt: Date.now(),
          };
        }),
      );
    },
    [pushToast],
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? {
                ...pl,
                tracks: pl.tracks.filter((t) => t.id !== trackId),
                updatedAt: Date.now(),
              }
            : pl,
        ),
      );
      pushToast('Removed track from playlist', 'info');
    },
    [pushToast],
  );

  // Non-blocking Background Song Download & Service Worker Cache Sync Engine
  const processDownloadItem = useCallback(
    async (item: DownloadQueueItem, targetUserId: string) => {
      const track = item.track;
      if (activeBgDownloadsRef.current.has(track.id)) return;
      activeBgDownloadsRef.current.add(track.id);

      setDownloadingIds((prev) => new Set(prev).add(track.id));
      setDownloadProgressMap((prev) => new Map(prev).set(track.id, 2));
      setDownloadQueue((prev) =>
        prev.map((q) =>
          q.id === track.id ? { ...q, status: 'downloading', updatedAt: Date.now() } : q,
        ),
      );

      try {
        // Also hint Service Worker audio cache for offline resilience
        resolveTrackAudioStream(track, item.quality)
          .then((resolved) => {
            if (resolved?.url) postAudioUrlToServiceWorkerCache(resolved.url);
          })
          .catch(() => {});

        const { blob, mimeType } = await fetchTrackAudioBlob(
          track,
          item.quality,
          (pct) => {
            setDownloadProgressMap((prev) => new Map(prev).set(track.id, pct));
            setDownloadQueue((prev) =>
              prev.map((q) => (q.id === track.id ? { ...q, progress: pct } : q)),
            );
          },
        );
        await saveVaultTrack(targetUserId, track, blob, mimeType);
        if (hydratedUserIdRef.current === targetUserId) {
          const updated = await getVaultTracks(targetUserId);
          setOfflineRecords(updated);
          getDeviceInternalStorageStats(targetUserId).then(setStorageStats);
        }
        setDownloadQueue((prev) =>
          prev.map((q) =>
            q.id === track.id
              ? { ...q, status: 'synced', progress: 100, error: undefined, updatedAt: Date.now() }
              : q,
          ),
        );
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Download failed';
        setDownloadQueue((prev) =>
          prev.map((q) =>
            q.id === track.id
              ? {
                  ...q,
                  status: 'error',
                  error: reason,
                  retries: q.retries + 1,
                  updatedAt: Date.now(),
                }
              : q,
          ),
        );
      } finally {
        activeBgDownloadsRef.current.delete(track.id);
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
        setDownloadProgressMap((prev) => {
          const next = new Map(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [],
  );

  const drainBackgroundDownloadQueue = useCallback(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      void registerBackgroundDownloadSync();
      return;
    }
    const targetUserId = activeProfileId;
    const pendingItems = downloadQueueRef.current.filter((q) => q.status === 'pending');
    const availableSlots = Math.max(0, 2 - activeBgDownloadsRef.current.size);
    if (availableSlots === 0 || pendingItems.length === 0) {
      setIsSyncingQueue(activeBgDownloadsRef.current.size > 0);
      return;
    }

    setIsSyncingQueue(true);
    const batch = pendingItems.slice(0, availableSlots);
    for (const item of batch) {
      void processDownloadItem(item, targetUserId).then(() => {
        const stillHasPending = downloadQueueRef.current.some(
          (q) => q.status === 'pending' || q.status === 'downloading',
        );
        setIsSyncingQueue(stillHasPending);
      });
    }
  }, [activeProfileId, processDownloadItem]);

  useEffect(() => {
    if (!settings.autoBackgroundSync) return;
    const hasPending = downloadQueue.some((q) => q.status === 'pending');
    if (hasPending) {
      drainBackgroundDownloadQueue();
    } else {
      setIsSyncingQueue(downloadQueue.some((q) => q.status === 'downloading'));
    }
  }, [downloadQueue, drainBackgroundDownloadQueue, settings.autoBackgroundSync]);

  // Resume pending downloads on reconnect, tab visibility change, and SW Background Sync wakeups
  useEffect(() => {
    const resumePending = () => {
      if (!settings.autoBackgroundSync) return;
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        setDownloadQueue((prev) =>
          prev.map((q) =>
            q.status === 'error' && q.retries < 3 ? { ...q, status: 'pending' } : q,
          ),
        );
        drainBackgroundDownloadQueue();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') resumePending();
    };
    window.addEventListener('online', resumePending);
    document.addEventListener('visibilitychange', onVisibility);
    const unsubscribeSw = subscribeSwDownloadSync(resumePending);
    return () => {
      window.removeEventListener('online', resumePending);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribeSw();
    };
  }, [drainBackgroundDownloadQueue, settings.autoBackgroundSync]);

  const enqueueBackgroundDownloads = useCallback(
    (tracksToQueue: Track[], label?: string) => {
      const candidates = tracksToQueue.filter(
        (t) => !offlineMap.has(t.id) && !activeBgDownloadsRef.current.has(t.id),
      );
      if (candidates.length === 0) {
        pushToast(
          label ? `"${label}" is already synced offline` : 'Track is already saved offline',
          'info',
        );
        return;
      }

      const now = Date.now();
      setDownloadQueue((prev) => {
        const map = new Map(prev.map((item) => [item.id, item]));
        for (const t of candidates) {
          const existing = map.get(t.id);
          if (!existing || existing.status === 'error') {
            map.set(t.id, {
              id: t.id,
              track: t,
              quality: settings.audioQuality,
              status: 'pending',
              progress: 0,
              retries: existing?.retries ?? 0,
              addedAt: existing?.addedAt ?? now,
              updatedAt: now,
            });
          }
        }
        return Array.from(map.values());
      });

      void registerBackgroundDownloadSync();
      pushToast(
        candidates.length === 1
          ? `Syncing "${candidates[0].title}" in background`
          : `Queued ${candidates.length} songs from "${label || 'Playlist'}" for background sync`,
        'success',
      );
    },
    [offlineMap, pushToast, settings.audioQuality],
  );

  const handleDownloadTrack = useCallback(
    (track: Track) => {
      if (downloadingIds.has(track.id) || offlineMap.has(track.id)) return;
      enqueueBackgroundDownloads([track]);
    },
    [downloadingIds, enqueueBackgroundDownloads, offlineMap],
  );

  const handleSyncPendingDownloads = useCallback(() => {
    setDownloadQueue((prev) =>
      prev.map((q) => (q.status === 'error' ? { ...q, status: 'pending' } : q)),
    );
    window.setTimeout(() => {
      drainBackgroundDownloadQueue();
    }, 30);
    pushToast('Syncing pending downloads in background', 'info');
  }, [drainBackgroundDownloadQueue, pushToast]);

  const handleRetryFailedDownloads = useCallback(() => {
    setDownloadQueue((prev) =>
      prev.map((q) => (q.status === 'error' ? { ...q, status: 'pending', retries: 0 } : q)),
    );
    window.setTimeout(() => {
      drainBackgroundDownloadQueue();
    }, 30);
    pushToast('Retrying failed background downloads', 'info');
  }, [drainBackgroundDownloadQueue, pushToast]);

  const handleClearDownloadQueue = useCallback(() => {
    setDownloadQueue((prev) => prev.filter((q) => q.status === 'downloading'));
    pushToast('Cleared completed & pending download queue entries', 'info');
  }, [pushToast]);

  const handleSaveToDevice = useCallback(
    async (track: Track) => {
      if (downloadingIds.has(track.id)) return;
      setDownloadingIds((prev) => new Set(prev).add(track.id));
      setDownloadProgressMap((prev) => new Map(prev).set(track.id, 1));
      try {
        const cached = offlineMap.get(track.id);
        const audioData = cached
          ? { blob: cached.blob, mimeType: cached.mimeType }
          : await fetchTrackAudioBlob(track, settings.audioQuality, (pct) => {
              setDownloadProgressMap((prev) => new Map(prev).set(track.id, pct));
            });

        const filename = buildSafeAudioFilename(
          track.title,
          track.artist,
          audioData.mimeType,
        );
        const blobUrl = URL.createObjectURL(audioData.blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = filename;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        pushToast(`Saving "${filename}" to your device`, 'success');
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Save failed';
        pushToast(`Could not save "${track.title}": ${reason}`, 'error');
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
        setDownloadProgressMap((prev) => {
          const next = new Map(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [downloadingIds, offlineMap, pushToast, settings.audioQuality],
  );

  const handleRemoveDownload = useCallback(
    async (trackId: string) => {
      try {
        await deleteVaultTrack(activeProfileId, trackId);
        setOfflineRecords((prev) => prev.filter((r) => r.id !== trackId));
        getDeviceInternalStorageStats(activeProfileId).then(setStorageStats);
        pushToast('Removed offline track from storage', 'info');
      } catch {
        pushToast('Failed to remove offline track', 'error');
      }
    },
    [activeProfileId, pushToast],
  );

  const handleClearOfflineCache = useCallback(async () => {
    try {
      await clearVaultTracks(activeProfileId);
      setOfflineRecords([]);
      getDeviceInternalStorageStats(activeProfileId).then(setStorageStats);
      pushToast(`Cleared offline cache for ${activeProfile.name}`, 'info');
    } catch {
      pushToast('Failed to clear offline cache', 'error');
    }
  }, [activeProfile.name, activeProfileId, pushToast]);

  const handleExportProfileBackup = useCallback(() => {
    const backup = {
      app: 'SA Play',
      exportedAt: new Date().toISOString(),
      profile: activeProfile,
      settings,
      likedTracks,
      playlists,
      recentSearches,
      historyTracks,
      offlineTrackMetadata: offlineRecords.map((r) => ({
        id: r.id,
        title: r.track.title,
        artist: r.track.artist,
        sizeBytes: r.sizeBytes,
        downloadedAt: r.downloadedAt,
      })),
    };
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sa-play-${activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-backup.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    pushToast(`Exported backup JSON for ${activeProfile.name}`, 'success');
  }, [
    activeProfile,
    historyTracks,
    likedTracks,
    offlineRecords,
    playlists,
    pushToast,
    recentSearches,
    settings,
  ]);

  const handleShuffleSpeedDial = useCallback(() => {
    if (exploreShelves.speedDial.length === 0) return;
    const shuffled = shuffleArray(exploreShelves.speedDial);
    handlePlayTrack(shuffled[0], shuffled);
    pushToast('Shuffling Speed Dial mix', 'info');
  }, [exploreShelves.speedDial, handlePlayTrack, pushToast]);

  const handlePlayCommunityPlaylist = useCallback(
    (playlist: HomeCommunityPlaylist) => {
      if (playlist.tracks.length === 0) return;
      handlePlayTrack(playlist.tracks[0], playlist.tracks);
      pushToast(`Playing "${playlist.title}"`, 'info');
    },
    [handlePlayTrack, pushToast],
  );

  const handleSelectMoodGenreCard = useCallback(
    (queryStr: string) => {
      setSearchQuery(queryStr);
      setActiveTab('search');
      void runSearch(queryStr, true);
    },
    [runSearch],
  );

  const offlineTotalBytes = useMemo(
    () => offlineRecords.reduce((acc, rec) => acc + rec.sizeBytes, 0),
    [offlineRecords],
  );

  const safeDuration = duration > 0 ? duration : currentTrack?.duration || 1;
  const miniProgressPct = (currentTime / safeDuration) * 100;

  return (
    <div
      className="min-h-screen bg-[var(--bg-surface)] text-[#FAFAFA] flex flex-col md:grid md:grid-cols-[88px_minmax(0,1fr)] md:h-screen md:overflow-hidden lg:grid-cols-[248px_minmax(0,1fr)_340px] transition-colors duration-700"
      style={{
        backgroundImage: currentTrack
          ? 'radial-gradient(ellipse at 50% -10%, rgba(var(--accent-rgb), 0.14) 0%, transparent 55%)'
          : undefined,
      }}
    >
      {/* Primary Studio DSP Audio Engine */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        playsInline
        preload="auto"
        onTimeUpdate={() => {
          if (!usingFallbackAudioRef.current && audioRef.current && mediaMode === 'audio') {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (
            !usingFallbackAudioRef.current &&
            audioRef.current &&
            Number.isFinite(audioRef.current.duration)
          ) {
            setDuration(audioRef.current.duration);
          }
        }}
        onError={() => handleAudioElementError(false)}
        onEnded={() => {
          if (!usingFallbackAudioRef.current) handleTrackEnded();
        }}
        onPlay={() => {
          if (!usingFallbackAudioRef.current) setIsPlaying(true);
        }}
        onPause={() => {
          if (!usingFallbackAudioRef.current && mediaMode === 'audio') setIsPlaying(false);
        }}
      />

      {/* Transparent Fallback Audio Engine */}
      <audio
        ref={fallbackAudioRef}
        playsInline
        preload="auto"
        onTimeUpdate={() => {
          if (usingFallbackAudioRef.current && fallbackAudioRef.current && mediaMode === 'audio') {
            setCurrentTime(fallbackAudioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (
            usingFallbackAudioRef.current &&
            fallbackAudioRef.current &&
            Number.isFinite(fallbackAudioRef.current.duration)
          ) {
            setDuration(fallbackAudioRef.current.duration);
          }
        }}
        onError={() => handleAudioElementError(true)}
        onEnded={() => {
          if (usingFallbackAudioRef.current) handleTrackEnded();
        }}
        onPlay={() => {
          if (usingFallbackAudioRef.current) setIsPlaying(true);
        }}
        onPause={() => {
          if (usingFallbackAudioRef.current && mediaMode === 'audio') setIsPlaying(false);
        }}
      />

      {/* Tablet / iPad Persistent Side Rail */}
      <aside
        aria-label="Tablet navigation"
        className="hidden md:flex lg:hidden flex-col items-center justify-between border-r border-white/[0.08] bg-[var(--bg-surface)] py-5 px-2 overflow-y-auto transition-colors duration-700"
      >
        <div className="flex flex-col items-center gap-6 w-full">
          <BrandLogo size={32} showWordmark={false} />
          <nav className="flex flex-col items-center gap-2 w-full">
            {(
              [
                { id: 'explore', label: 'Explore', Icon: Compass },
                { id: 'search', label: 'Search', Icon: SearchIcon },
                { id: 'library', label: 'Library', Icon: Library },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full py-2.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'material-surface text-[var(--accent-color)]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 w-full">
          <button
            type="button"
            onClick={() => {
              setLibrarySubTab('downloaded');
              setActiveTab('library');
            }}
            aria-label={`Offline tracks: ${offlineRecords.length}`}
            className="w-full py-2 rounded-2xl glass-surface flex flex-col items-center justify-center gap-0.5 text-[10px] font-mono-tabular text-zinc-300 hover:text-white"
          >
            <HardDrive className="w-4 h-4 text-[var(--accent-color)]" />
            <span>{offlineRecords.length}</span>
          </button>
        </div>
      </aside>

      {/* Desktop Left Navigation Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex flex-col justify-between border-r border-white/[0.08] bg-[var(--bg-surface)] p-6 overflow-y-auto transition-colors duration-700"
      >
        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <BrandLogo size={32} />
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                Offline
              </span>
            )}
          </div>

          <nav className="space-y-1.5">
            {(
              [
                { id: 'explore', label: 'Explore', Icon: Compass },
                { id: 'search', label: 'Search', Icon: SearchIcon },
                { id: 'library', label: 'Library', Icon: Library },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'material-surface text-[var(--accent-color)]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
            <p className="text-xs font-medium text-[#A1A1AA] px-1">Moods</p>
            <div className="space-y-1">
              {MOOD_FILTERS.filter((m) => m !== 'All').map((mood) => (
                <button
                  key={mood}
                  type="button"
                  onClick={() => {
                    setSelectedMood(mood);
                    setActiveTab('explore');
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${
                    activeTab === 'explore' && selectedMood === mood
                      ? 'text-[var(--accent-color)] font-medium bg-white/[0.04]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {mood}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Offline Storage + Founder Credit Footer */}
        <div className="space-y-3 pt-4">
          <button
            type="button"
            onClick={() => {
              setLibrarySubTab('downloaded');
              setActiveTab('library');
            }}
            className="w-full flex items-center gap-3 p-3.5 rounded-2xl material-surface text-left hover:brightness-110 transition-all"
          >
            <HardDrive className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#FAFAFA]">Device Storage</p>
              <p className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                {offlineRecords.length} {offlineRecords.length === 1 ? 'track' : 'tracks'} saved
              </p>
            </div>
          </button>

          <div className="px-3.5 py-2.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-1">
            <p className="text-[11px] text-[#A1A1AA]">Developer &amp; Founder</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#FAFAFA]">Shihab</p>
              <span className="shrink-0 font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-zinc-900 hairline-border text-[var(--accent-color)]">
                ExCMHSIAN-25
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0 md:overflow-y-auto px-4 sm:px-8 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] md:pt-5 pb-[calc(8.75rem+env(safe-area-inset-bottom,0px))] md:pb-24 lg:pb-10">
        <div className="max-w-3xl mx-auto">
          {/* Top Header: Brand/Status, Listening History, Listen Together, Settings, Profile */}
          <div className="flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              <BrandLogo size={28} />
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Offline
                </span>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.06] font-mono-tabular">
                EQ: {EQ_PRESETS[settings.eqPreset]?.label || 'Flat'}
              </span>
              {settings.adaptiveAlbumTheme && (
                <span className="px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.06]">
                  Material You
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton variant="header" />

              {sleepTimerOption !== 'off' && (
                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(true)}
                  aria-label="Sleep timer active, open settings"
                  className="h-9 px-2.5 rounded-full material-surface text-[11px] font-mono-tabular text-[var(--accent-color)] inline-flex items-center gap-1.5"
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {sleepTimerOption === 'end-of-track'
                      ? 'EOT'
                      : sleepSecondsLeft !== null
                        ? formatTime(sleepSecondsLeft)
                        : ''}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(true)}
                aria-label="Listening history"
                title="Listening History"
                className="w-9 h-9 rounded-full material-surface flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
              >
                <History className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsListenModalOpen(true)}
                aria-label="Listen Together room"
                title="Listen Together"
                className={`h-9 px-2.5 rounded-full flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  listenRoomCode
                    ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                    : 'material-surface text-zinc-300 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                {listenRoomCode ? (
                  <span className="font-mono-tabular text-[11px]">{listenRoomCode}</span>
                ) : (
                  <span className="hidden sm:inline text-xs font-medium">Listen Together</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(true)}
                aria-label="Open settings"
                title="Settings"
                className="w-9 h-9 rounded-full material-surface flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsProfileModalOpen(true)}
                aria-label={`Switch user profile (active: ${activeProfile.name})`}
                className="h-9 pl-1.5 pr-1.5 sm:pr-3 rounded-full material-surface hover:brightness-110 flex items-center gap-2 transition-all shrink-0"
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-xs"
                  style={{
                    backgroundColor: `${activeProfile.avatarColor}28`,
                    border: `1px solid ${activeProfile.avatarColor}66`,
                  }}
                >
                  {activeProfile.avatarEmoji}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-[#FAFAFA] max-w-[78px] truncate">
                  {activeProfile.name}
                </span>
              </button>
            </div>
          </div>

          {activeTab === 'explore' && (
            <ExploreView
              selectedMood={selectedMood}
              onSelectMood={setSelectedMood}
              shelves={exploreShelves}
              userPlaylists={playlists}
              unlimitedTracks={unlimitedTracks}
              isLoadingUnlimited={isLoadingUnlimited}
              isLoading={isLoadingExplore}
              errorMessage={exploreError}
              onRetry={() => setExploreReloadNonce((n) => n + 1)}
              onRefreshMix={() => setExploreReloadNonce((n) => n + 1)}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              offlineMap={offlineMap}
              downloadingIds={downloadingIds}
              downloadProgressMap={downloadProgressMap}
              onPlayTrack={(t, list) => handlePlayTrack(t, list, false)}
              onPlayVideo={(t, list) => handlePlayTrack(t, list, true)}
              onShuffleSpeedDial={handleShuffleSpeedDial}
              onPlayCommunityPlaylist={handlePlayCommunityPlaylist}
              onDownloadPlaylistTracks={enqueueBackgroundDownloads}
              onCreatePlaylist={(name) => handleCreatePlaylist(name)}
              onOpenLibraryPlaylists={() => {
                setLibrarySubTab('playlists');
                setActiveTab('library');
              }}
              onLoadMoreUnlimited={() => void handleLoadMoreUnlimited()}
              onSelectMoodGenreCard={handleSelectMoodGenreCard}
              onToggleLike={handleToggleLike}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onDownload={handleDownloadTrack}
              onRemoveDownload={handleRemoveDownload}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onSubmitSearch={(term) => runSearch(term, true)}
              sourceMode={settings.sourceMode}
              onChangeSourceMode={(mode) => {
                handleUpdateSettings({ sourceMode: mode });
                if (searchQuery.trim()) {
                  runSearch(searchQuery, false, mode);
                }
              }}
              recentSearches={recentSearches}
              onClearRecent={() => setRecentSearches([])}
              richResult={richSearchResult}
              isLoading={isLoadingSearch}
              hasSearched={hasSearched}
              errorMessage={searchError}
              onRetry={() => {
                if (searchQuery.trim()) {
                  runSearch(searchQuery, false);
                }
              }}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              offlineMap={offlineMap}
              downloadingIds={downloadingIds}
              downloadProgressMap={downloadProgressMap}
              onPlayTrack={(t, list) => handlePlayTrack(t, list, false, true)}
              onPlayVideo={(t, list) => handlePlayTrack(t, list, true, true)}
              onToggleLike={handleToggleLike}
              onDownload={handleDownloadTrack}
              onSaveToDevice={handleSaveToDevice}
              onRemoveDownload={handleRemoveDownload}
              onPlayNext={handlePlayNext}
              onAddToQueue={handleAddToQueue}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              subTab={librarySubTab}
              onSelectSubTab={setLibrarySubTab}
              offlineRecords={offlineRecords}
              likedTracks={likedTracks}
              playlists={playlists}
              historyTracks={historyTracks}
              downloadQueue={downloadQueue}
              isSyncingQueue={isSyncingQueue}
              storageStats={storageStats}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              offlineMap={offlineMap}
              downloadingIds={downloadingIds}
              downloadProgressMap={downloadProgressMap}
              onPlayTrack={(t, list) => handlePlayTrack(t, list, false)}
              onToggleLike={handleToggleLike}
              onDownload={handleDownloadTrack}
              onDownloadPlaylistTracks={enqueueBackgroundDownloads}
              onSyncPendingDownloads={handleSyncPendingDownloads}
              onSaveToDevice={handleSaveToDevice}
              onRemoveDownload={handleRemoveDownload}
              onPlayNext={handlePlayNext}
              onAddToQueue={handleAddToQueue}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onCreatePlaylist={(name) => handleCreatePlaylist(name)}
              onDeletePlaylist={handleDeletePlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onClearHistory={() => {
                setHistoryTracks([]);
                pushToast('Cleared listening history', 'info');
              }}
              onExploreClick={() => setActiveTab('explore')}
            />
          )}
        </div>
      </main>

      {/* Desktop Right Inspector Column */}
      <DesktopInspector
        currentTrack={currentTrack}
        queue={queue}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={safeDuration}
        shuffle={shuffle}
        repeatMode={repeatMode}
        bitrateLabel={bitrateLabel}
        autoPlayRadio={settings.autoPlayRadio}
        isFetchingRadio={isFetchingRadio}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={handleCycleRepeat}
        onExpandPlayer={() => setIsFullPlayerOpen(true)}
        onSelectQueueTrack={(track) => handlePlayTrack(track, queue, false)}
        onToggleAutoPlayRadio={() =>
          handleUpdateSettings({ autoPlayRadio: !settings.autoPlayRadio })
        }
        onReorderQueue={handleReorderQueue}
        onRemoveFromQueue={handleRemoveFromQueue}
      />

      {/* Mobile Floating Mini-Player */}
      <MiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        progressPercent={miniProgressPct}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onExpand={() => setIsFullPlayerOpen(true)}
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-[var(--bg-surface)]/95 backdrop-blur-xl border-t border-white/[0.08] grid grid-cols-3"
      >
        {(
          [
            { id: 'explore', label: 'Explore', Icon: Compass },
            { id: 'search', label: 'Search', Icon: SearchIcon },
            { id: 'library', label: 'Library', Icon: Library },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-[var(--accent-color)]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Expandable Full-Screen Player (Audio | Video Switch + Lyrics + Up Next + Material You) */}
      <FullScreenPlayer
        isOpen={isFullPlayerOpen}
        track={currentTrack}
        mediaMode={mediaMode}
        onChangeMediaMode={handleChangeMediaMode}
        resolvedVideo={resolvedVideo}
        isLoadingVideo={isLoadingVideo}
        videoError={videoError}
        onVideoTimestampSync={(sec) => setCurrentTime(sec)}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={safeDuration}
        shuffle={shuffle}
        repeatMode={repeatMode}
        playbackSpeed={settings.playbackSpeed}
        audioQuality={settings.audioQuality}
        skipInterval={settings.skipInterval}
        sleepTimerOption={sleepTimerOption}
        sleepSecondsLeft={sleepSecondsLeft}
        bitrateLabel={bitrateLabel}
        isLiked={currentTrack ? likedIds.has(currentTrack.id) : false}
        isDownloaded={currentTrack ? offlineMap.has(currentTrack.id) : false}
        isDownloading={currentTrack ? downloadingIds.has(currentTrack.id) : false}
        downloadProgress={currentTrack ? downloadProgressMap.get(currentTrack.id) : undefined}
        lyrics={lyrics}
        isLoadingLyrics={isLoadingLyrics}
        isSyncedLyrics={isSyncedLyrics}
        lyricsLanguage={settings.lyricsLanguage}
        onChangeLyricsLanguage={(lyricsLanguage) =>
          handleUpdateSettings({ lyricsLanguage })
        }
        onClose={() => setIsFullPlayerOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onSkipRelative={handleSkipRelative}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={handleCycleRepeat}
        onChangeSpeed={(spd) => handleUpdateSettings({ playbackSpeed: spd })}
        onChangeQuality={(quality) => {
          handleUpdateSettings({ audioQuality: quality });
          pushToast(`Audio quality set to ${quality}`, 'info');
        }}
        onToggleLike={handleToggleLike}
        onDownload={handleDownloadTrack}
        onSaveToDevice={handleSaveToDevice}
        onRemoveDownload={handleRemoveDownload}
        onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        queue={queue}
        currentIndex={currentIndex}
        autoPlayRadio={settings.autoPlayRadio}
        isFetchingRadio={isFetchingRadio}
        onToggleAutoPlayRadio={() =>
          handleUpdateSettings({ autoPlayRadio: !settings.autoPlayRadio })
        }
        onSelectQueueTrack={handleSelectQueueIndex}
        onReorderQueue={handleReorderQueue}
        onRemoveFromQueue={handleRemoveFromQueue}
      />

      {/* PIN-Free Multi-User Profile Switcher Modal */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        profiles={profiles}
        activeProfileId={activeProfile.id}
        onClose={() => setIsProfileModalOpen(false)}
        onSelectProfile={handleSelectProfile}
        onCreateProfile={handleCreateProfile}
        onDeleteProfile={handleDeleteProfile}
      />

      {/* Comprehensive Settings & Studio EQ Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        activeProfile={activeProfile}
        settings={settings}
        sleepTimerOption={sleepTimerOption}
        sleepSecondsLeft={sleepSecondsLeft}
        offlineTrackCount={offlineRecords.length}
        offlineTotalBytes={offlineTotalBytes}
        recentSearchCount={recentSearches.length}
        storageStats={storageStats}
        downloadQueue={downloadQueue}
        isSyncingQueue={isSyncingQueue}
        listenRoomCode={listenRoomCode}
        listenRole={listenRole}
        listenStatus={listenStatus}
        listenPeerCount={listenPeers.length}
        onClose={() => setIsSettingsModalOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onSelectEqPreset={handleSelectEqPreset}
        onChangeEqBand={handleChangeEqBand}
        onSelectSleepTimer={handleSelectSleepTimer}
        onSyncPendingDownloads={handleSyncPendingDownloads}
        onRetryFailedDownloads={handleRetryFailedDownloads}
        onClearDownloadQueue={handleClearDownloadQueue}
        onHostListenRoom={handleHostListenRoom}
        onJoinListenRoom={handleJoinListenRoom}
        onLeaveListenRoom={handleLeaveListenRoom}
        onClearSearchHistory={() => {
          setRecentSearches([]);
          pushToast(`Cleared search history for ${activeProfile.name}`, 'info');
        }}
        onClearOfflineCache={handleClearOfflineCache}
        onExportProfileBackup={handleExportProfileBackup}
        onWipeProfileStorage={handleWipeProfileStorage}
      />

      {/* Listen Together P2P Room Modal */}
      <ListenTogetherModal
        isOpen={isListenModalOpen}
        roomCode={listenRoomCode}
        role={listenRole}
        status={listenStatus}
        peers={listenPeers}
        hostPin={settings.listenFriendsPin}
        requireHostPin={settings.listenRequirePin}
        onUpdateHostPin={(pin) => handleUpdateSettings({ listenFriendsPin: pin })}
        onToggleRequireHostPin={(req) => handleUpdateSettings({ listenRequirePin: req })}
        onClose={() => setIsListenModalOpen(false)}
        onHostRoom={handleHostListenRoom}
        onJoinRoom={handleJoinListenRoom}
        onLeaveRoom={handleLeaveListenRoom}
      />

      {/* Listening History Drawer/Modal */}
      <ListeningHistoryModal
        isOpen={isHistoryModalOpen}
        history={historyTracks}
        currentTrackId={currentTrack?.id ?? null}
        isPlaying={isPlaying}
        offlineMap={offlineMap}
        downloadingIds={downloadingIds}
        downloadProgressMap={downloadProgressMap}
        onClose={() => setIsHistoryModalOpen(false)}
        onPlayTrack={(t, list) => {
          setIsHistoryModalOpen(false);
          handlePlayTrack(t, list, false);
        }}
        onDownload={handleDownloadTrack}
        onRemoveDownload={handleRemoveDownload}
        onClearHistory={() => {
          setHistoryTracks([]);
          pushToast('Cleared listening history', 'info');
        }}
      />

      {/* Add-to-Playlist Picker Modal */}
      <PlaylistModal
        track={playlistTargetTrack}
        playlists={playlists}
        onClose={() => setPlaylistTargetTrack(null)}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
        onCreatePlaylistWithTrack={(name, track) => handleCreatePlaylist(name, track)}
      />

      {/* Graceful Status Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-xs sm:max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl glass-surface shadow-2xl text-xs ${
              toast.tone === 'error'
                ? 'bg-rose-950/90 border-rose-500/30 text-rose-100'
                : 'bg-zinc-900/95 text-[#FAFAFA]'
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="Dismiss notification"
              className="text-zinc-400 hover:text-white shrink-0 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
