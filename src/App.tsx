import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  HardDrive,
  Library,
  Search as SearchIcon,
  Settings,
  Timer,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { DesktopInspector } from './components/DesktopInspector';
import { ExploreView } from './components/ExploreView';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { LibraryView } from './components/LibraryView';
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
  fetchExploreFeed,
  fetchLyricsForTrack,
  fetchTrackAudioBlob,
  resolveTrackAudioStream,
  searchMusic,
} from './services/musicApi';
import {
  clearOfflineTracks,
  deleteOfflineTrack,
  getAllOfflineTracks,
  saveOfflineTrack,
} from './services/offlineDb';
import type {
  AppTab,
  AudioQuality,
  EqPresetId,
  LibrarySubTab,
  LyricLine,
  MoodFilter,
  MusicSourceMode,
  OfflineTrackRecord,
  Playlist,
  RepeatMode,
  SleepTimerOption,
  ToastMessage,
  Track,
  UserProfile,
  UserSettings,
} from './types/music';
import {
  ACCENT_THEMES,
  buildSafeAudioFilename,
  DEFAULT_PROFILES,
  DEFAULT_USER_SETTINGS,
  EQ_PRESETS,
  formatTime,
  getNextTrackIndex,
  getSeekTargetTime,
  MOOD_FILTERS,
  shouldHandleGlobalPlaybackShortcut,
  userStorageKey,
} from './utils/musicLogic';

const STORAGE_PROFILES = 'sa_play_profiles_v1';
const STORAGE_ACTIVE_PROFILE = 'sa_play_active_user_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readInitialProfiles(): UserProfile[] {
  const stored = readJsonStorage<UserProfile[]>(STORAGE_PROFILES, []);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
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

function loadUserData(userId: string) {
  const defaultRecent = userId === 'shihab' ? ['Meghdol', 'Arijit Singh'] : [];
  const liked = readJsonStorage<Track[]>(userStorageKey(userId, 'liked'), []);
  const playlists = readJsonStorage<Playlist[]>(userStorageKey(userId, 'playlists'), []);
  const recent = readJsonStorage<string[]>(userStorageKey(userId, 'recent'), defaultRecent);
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
  return { liked, playlists, recent, settings };
}

export default function App() {
  const initialProfiles = useMemo(() => readInitialProfiles(), []);
  const initialActiveId = useMemo(
    () => readInitialActiveProfileId(initialProfiles),
    [initialProfiles],
  );
  const initialUserData = useMemo(() => loadUserData(initialActiveId), [initialActiveId]);

  const [profiles, setProfiles] = useState<UserProfile[]>(initialProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(initialActiveId);
  const hydratedUserIdRef = useRef<string>(initialActiveId);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? DEFAULT_PROFILES[0],
    [profiles, activeProfileId],
  );

  // Per-user isolated states
  const [likedTracks, setLikedTracks] = useState<Track[]>(initialUserData.liked);
  const [playlists, setPlaylists] = useState<Playlist[]>(initialUserData.playlists);
  const [recentSearches, setRecentSearches] = useState<string[]>(initialUserData.recent);
  const [settings, setSettings] = useState<UserSettings>(initialUserData.settings);
  const [offlineRecords, setOfflineRecords] = useState<OfflineTrackRecord[]>([]);

  // Navigation & Modal state
  const [activeTab, setActiveTab] = useState<AppTab>('explore');
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('downloaded');
  const [selectedMood, setSelectedMood] = useState<MoodFilter>('All');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<Track | null>(null);

  // Live API Explore & Search state (zero hardcoded demo tracks)
  const [exploreTracks, setExploreTracks] = useState<Track[]>([]);
  const [isLoadingExplore, setIsLoadingExplore] = useState<boolean>(true);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [exploreReloadNonce, setExploreReloadNonce] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isLoadingSearch, setIsLoadingSearch] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [downloadProgressMap, setDownloadProgressMap] = useState<Map<string, number>>(new Map());
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Audio player refs (Primary DSP-routed CORS element + silent-guard non-CORS fallback)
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

  // Apply Accent Theme & AMOLED Pure Black live
  useEffect(() => {
    const theme = ACCENT_THEMES[settings.accentTheme] ?? ACCENT_THEMES.emerald;
    document.documentElement.style.setProperty('--accent-color', theme.hex);
    document.documentElement.style.setProperty('--accent-rgb', theme.rgb);
    document.documentElement.style.setProperty(
      '--bg-surface',
      settings.amoledPureBlack ? '#000000' : '#09090B',
    );
  }, [settings.accentTheme, settings.amoledPureBlack]);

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

  // Persist profiles list & active profile selection
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
      localStorage.setItem(STORAGE_ACTIVE_PROFILE, activeProfileId);
    } catch {
      // Ignore
    }
  }, [profiles, activeProfileId]);

  // Persist per-user isolated states ONLY when hydratedUserIdRef matches activeProfileId
  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    try {
      localStorage.setItem(
        userStorageKey(activeProfileId, 'liked'),
        JSON.stringify(likedTracks),
      );
    } catch {
      // Ignore
    }
  }, [activeProfileId, likedTracks]);

  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    try {
      localStorage.setItem(
        userStorageKey(activeProfileId, 'playlists'),
        JSON.stringify(playlists),
      );
    } catch {
      // Ignore
    }
  }, [activeProfileId, playlists]);

  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    try {
      localStorage.setItem(
        userStorageKey(activeProfileId, 'recent'),
        JSON.stringify(recentSearches),
      );
    } catch {
      // Ignore
    }
  }, [activeProfileId, recentSearches]);

  useEffect(() => {
    if (hydratedUserIdRef.current !== activeProfileId) return;
    try {
      localStorage.setItem(
        userStorageKey(activeProfileId, 'settings'),
        JSON.stringify(settings),
      );
    } catch {
      // Ignore
    }
  }, [activeProfileId, settings]);

  // Hydrate per-user offline IndexedDB tracks when activeProfileId changes
  useEffect(() => {
    let cancelled = false;
    getAllOfflineTracks(activeProfileId).then((records) => {
      if (!cancelled) {
        setOfflineRecords(records);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  // Switch active user profile safely with strict isolation
  const handleSelectProfile = useCallback(
    (nextUserId: string) => {
      if (nextUserId === activeProfileId) return;
      const targetProfile = profiles.find((p) => p.id === nextUserId);
      if (!targetProfile) return;

      // Clear transient download progress & load target user's isolated state
      const nextData = loadUserData(nextUserId);
      hydratedUserIdRef.current = nextUserId;
      setActiveProfileId(nextUserId);
      setLikedTracks(nextData.liked);
      setPlaylists(nextData.playlists);
      setRecentSearches(nextData.recent);
      setSettings(nextData.settings);
      setOfflineRecords([]);
      setSearchQuery('');
      setSearchResults([]);
      setHasSearched(false);
      pushToast(`Switched to ${targetProfile.avatarEmoji} ${targetProfile.name}`, 'info');
    },
    [activeProfileId, profiles, pushToast],
  );

  const handleCreateProfile = useCallback(
    (name: string, emoji: string, color: string) => {
      const id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const created: UserProfile = {
        id,
        name: name.trim(),
        avatarEmoji: emoji,
        avatarColor: color,
        createdAt: Date.now(),
      };
      setProfiles((prev) => [...prev, created]);

      const nextData = loadUserData(id);
      hydratedUserIdRef.current = id;
      setActiveProfileId(id);
      setLikedTracks(nextData.liked);
      setPlaylists(nextData.playlists);
      setRecentSearches(nextData.recent);
      setSettings(nextData.settings);
      setOfflineRecords([]);
      pushToast(`Created profile "${created.name}"`, 'success');
    },
    [pushToast],
  );

  const handleDeleteProfile = useCallback(
    async (userId: string) => {
      if (profiles.length <= 1) return;
      const target = profiles.find((p) => p.id === userId);
      if (!target) return;

      // Purge isolated storage for deleted profile
      try {
        localStorage.removeItem(userStorageKey(userId, 'liked'));
        localStorage.removeItem(userStorageKey(userId, 'playlists'));
        localStorage.removeItem(userStorageKey(userId, 'recent'));
        localStorage.removeItem(userStorageKey(userId, 'settings'));
      } catch {
        // Ignore
      }
      await clearOfflineTracks(userId).catch(() => {});

      const remaining = profiles.filter((p) => p.id !== userId);
      setProfiles(remaining);
      if (activeProfileId === userId && remaining[0]) {
        const nextData = loadUserData(remaining[0].id);
        hydratedUserIdRef.current = remaining[0].id;
        setActiveProfileId(remaining[0].id);
        setLikedTracks(nextData.liked);
        setPlaylists(nextData.playlists);
        setRecentSearches(nextData.recent);
        setSettings(nextData.settings);
      }
      pushToast(`Deleted profile "${target.name}"`, 'info');
    },
    [activeProfileId, profiles, pushToast],
  );

  // Network listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      pushToast('Back online — global streaming restored', 'success');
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

  // Fetch dynamic global Explore feed on initial load and category change
  useEffect(() => {
    let cancelled = false;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsLoadingExplore(false);
      setExploreError('Offline — switch to Library → Offline to play saved tracks.');
      return;
    }

    setIsLoadingExplore(true);
    setExploreError(null);

    fetchExploreFeed(selectedMood)
      .then((res) => {
        if (cancelled) return;
        setExploreTracks(res.tracks);
        setQueue((prev) => (prev.length === 0 ? res.tracks : prev));
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Unable to fetch trending tracks.';
        setExploreTracks([]);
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

  // Dual-Engine Global Search
  const runSearch = useCallback(
    async (term: string, recordRecent = false, modeOverride?: MusicSourceMode) => {
      const trimmed = term.trim();
      if (!trimmed) {
        setSearchResults([]);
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
        setSearchResults([]);
        setHasSearched(true);
        setSearchError('You are offline. Connect to the internet to search.');
        pushToast('Offline — search unavailable', 'warning');
        return;
      }

      setIsLoadingSearch(true);
      setSearchError(null);
      setHasSearched(true);
      try {
        const res = await searchMusic(trimmed, modeOverride ?? settings.sourceMode, 'All');
        setSearchResults(res.tracks);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Search failed.';
        setSearchResults([]);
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
      setSearchResults([]);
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

  // Play real stream URL or offline IndexedDB Blob via Web Audio Studio DSP + CORS fallback
  const startTrackPlayback = useCallback(
    async (
      track: Track,
      qualityOverride?: AudioQuality,
      isRetry = false,
      forceNonCorsFallback = false,
      presetStreamUrl?: string,
      presetBitrateLabel?: string,
    ) => {
      const primaryAudio = audioRef.current;
      const fallbackAudio = fallbackAudioRef.current;
      if (!primaryAudio) return;

      const reqId = ++playbackRequestIdRef.current;
      if (!isRetry && !forceNonCorsFallback) {
        failedStreamUrlsRef.current = new Set();
        retryCountForTrackRef.current = 0;
        setCurrentTime(0);
      }

      // Pause both audio elements before switching sources
      primaryAudio.pause();
      fallbackAudio?.pause();

      usingFallbackAudioRef.current = Boolean(forceNonCorsFallback && fallbackAudio);
      const activeAudio = usingFallbackAudioRef.current && fallbackAudio ? fallbackAudio : primaryAudio;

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
            label = 'Offline Ready · Local Cache';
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

        await activeAudio.play();
        if (reqId === playbackRequestIdRef.current) {
          setIsPlaying(true);
        }
      } catch (err) {
        if (reqId !== playbackRequestIdRef.current) return;
        const offlineEntry = offlineMap.get(track.id);

        // If CORS-enabled DSP element failed to load a remote URL, retry once on non-CORS fallback audio
        if (!usingFallbackAudioRef.current && !offlineEntry && srcUrl && fallbackAudio) {
          startTrackPlayback(track, qualityOverride, isRetry, true, srcUrl, label);
          return;
        }

        if (!offlineEntry && retryCountForTrackRef.current < 1 && navigator.onLine) {
          if (srcUrl) failedStreamUrlsRef.current.add(srcUrl);
          retryCountForTrackRef.current += 1;
          startTrackPlayback(track, qualityOverride, true, false);
          return;
        }

        setIsPlaying(false);
        const msg =
          err instanceof Error
            ? err.message
            : `Failed to play "${track.title}".`;
        pushToast(`Playback failed: ${msg}`, 'error');
      } finally {
        if (reqId === playbackRequestIdRef.current) {
          setIsBuffering(false);
        }
      }
    },
    [offlineMap, pushToast, settings],
  );

  const handleAudioElementError = useCallback(
    (isFallbackElement: boolean) => {
      if (isFallbackElement !== usingFallbackAudioRef.current) return;
      const activeAudio = getActiveAudio();
      if (!currentTrack) return;

      // If primary CORS DSP element errored on remote stream, fall back seamlessly to non-CORS element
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

  const handlePlayTrack = useCallback(
    (track: Track, list?: Track[]) => {
      const activeAudio = getActiveAudio();
      if (currentTrack?.id === track.id && activeAudio?.src) {
        if (isPlaying) {
          activeAudio.pause();
          setIsPlaying(false);
        } else {
          if (!usingFallbackAudioRef.current) {
            resumeAudioDsp(activeAudio);
          }
          activeAudio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              startTrackPlayback(track);
            });
        }
        return;
      }

      const nextQueue = list && list.length > 0 ? list : queue.length > 0 ? queue : [track];
      const idx = nextQueue.findIndex((item) => item.id === track.id);
      if (idx >= 0) {
        setQueue(nextQueue);
        setCurrentIndex(idx);
      } else {
        setQueue([track, ...nextQueue]);
        setCurrentIndex(0);
      }
      startTrackPlayback(track);
    },
    [currentTrack, getActiveAudio, isPlaying, queue, startTrackPlayback],
  );

  const handleTogglePlay = useCallback(() => {
    const activeAudio = getActiveAudio();
    if (!currentTrack) {
      if (exploreTracks.length > 0) {
        handlePlayTrack(exploreTracks[0], exploreTracks);
      }
      return;
    }
    if (!activeAudio) return;
    if (isPlaying) {
      activeAudio.pause();
      setIsPlaying(false);
    } else if (activeAudio.src) {
      if (!usingFallbackAudioRef.current) {
        resumeAudioDsp(activeAudio);
      }
      activeAudio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          startTrackPlayback(currentTrack);
        });
    } else {
      startTrackPlayback(currentTrack);
    }
  }, [currentTrack, exploreTracks, getActiveAudio, handlePlayTrack, isPlaying, startTrackPlayback]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const activeAudio = getActiveAudio();
    if (repeatMode === 'one' && activeAudio) {
      activeAudio.currentTime = 0;
      activeAudio.play().then(() => setIsPlaying(true)).catch(() => {});
      return;
    }
    const nextIdx = getNextTrackIndex(currentIndex, queue.length, shuffle, repeatMode, 'next');
    if (nextIdx >= 0 && queue[nextIdx]) {
      setCurrentIndex(nextIdx);
      startTrackPlayback(queue[nextIdx]);
    }
  }, [currentIndex, getActiveAudio, queue, repeatMode, shuffle, startTrackPlayback]);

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
    if (activeAudio && activeAudio.currentTime > 4) {
      activeAudio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = getNextTrackIndex(currentIndex, queue.length, shuffle, repeatMode, 'prev');
    if (prevIdx >= 0 && queue[prevIdx]) {
      setCurrentIndex(prevIdx);
      startTrackPlayback(queue[prevIdx]);
    }
  }, [currentIndex, getActiveAudio, queue, repeatMode, shuffle, startTrackPlayback]);

  const handleSeek = useCallback(
    (seconds: number) => {
      const activeAudio = getActiveAudio();
      if (!activeAudio) return;
      activeAudio.currentTime = seconds;
      setCurrentTime(seconds);
    },
    [getActiveAudio],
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
      const baseTime = activeAudio ? activeAudio.currentTime : currentTime;
      const target = getSeekTargetTime(baseTime, total, deltaSeconds);
      handleSeek(target);
    },
    [currentTime, currentTrack?.duration, duration, getActiveAudio, handleSeek],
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
          !offlineMap.has(currentTrack.id)
        ) {
          startTrackPlayback(currentTrack, patch.audioQuality);
        }
        return next;
      });
    },
    [currentTrack, offlineMap, startTrackPlayback],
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
      return {
        ...prev,
        eqBands: nextBands,
      };
    });
  }, []);

  // MediaSession API true background playback + lock-screen seek controls
  useEffect(() => {
    if (!currentTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'SA Play Audio',
        artwork: currentTrack.thumbnail
          ? [
              {
                src: currentTrack.thumbnail,
                sizes: '500x500',
                type: 'image/jpeg',
              },
            ]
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
        const offset = details.seekOffset || settings.skipInterval;
        handleSkipRelative(-offset);
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || settings.skipInterval;
        handleSkipRelative(offset);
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

  // Keep lock-screen playbackState & positionState synced for iOS/Android background play
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (
        currentTrack &&
        typeof navigator.mediaSession.setPositionState === 'function'
      ) {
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
  }, [
    currentTime,
    currentTrack,
    duration,
    getActiveAudio,
    isPlaying,
    settings.playbackSpeed,
  ]);

  // Desktop & Tablet Keyboard Shortcuts: Space (Play/Pause), Left/Right Arrows (-/+ skipInterval)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isProfileModalOpen || isSettingsModalOpen || playlistTargetTrack) return;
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

  // Like / Unlike (strictly per user)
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

  // Playlists CRUD (strictly per user)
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

  // Real Offline Download with live % progress & user-isolated IndexedDB
  const handleDownloadTrack = useCallback(
    async (track: Track) => {
      if (downloadingIds.has(track.id) || offlineMap.has(track.id)) return;
      const targetUserId = activeProfileId;
      setDownloadingIds((prev) => new Set(prev).add(track.id));
      setDownloadProgressMap((prev) => new Map(prev).set(track.id, 1));
      try {
        const { blob, mimeType } = await fetchTrackAudioBlob(
          track,
          settings.audioQuality,
          (pct) => {
            setDownloadProgressMap((prev) => new Map(prev).set(track.id, pct));
          },
        );
        const saved = await saveOfflineTrack(targetUserId, track, blob, mimeType);
        if (hydratedUserIdRef.current === targetUserId) {
          setOfflineRecords((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        }
        pushToast(`"${track.title}" cached offline for ${activeProfile.name}`, 'success');
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Download failed';
        pushToast(`Could not cache "${track.title}": ${reason}`, 'error');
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
    [activeProfile.name, activeProfileId, downloadingIds, offlineMap, pushToast, settings.audioQuality],
  );

  // Save Audio File directly to device storage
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
        await deleteOfflineTrack(activeProfileId, trackId);
        setOfflineRecords((prev) => prev.filter((r) => r.id !== trackId));
        pushToast('Removed offline track from storage', 'info');
      } catch {
        pushToast('Failed to remove offline track', 'error');
      }
    },
    [activeProfileId, pushToast],
  );

  const handleClearOfflineCache = useCallback(async () => {
    try {
      await clearOfflineTracks(activeProfileId);
      setOfflineRecords([]);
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
  }, [activeProfile, likedTracks, offlineRecords, playlists, pushToast, recentSearches, settings]);

  const offlineTotalBytes = useMemo(
    () => offlineRecords.reduce((acc, rec) => acc + rec.sizeBytes, 0),
    [offlineRecords],
  );

  const safeDuration = duration > 0 ? duration : currentTrack?.duration || 1;
  const miniProgressPct = (currentTime / safeDuration) * 100;

  return (
    <div className="min-h-screen bg-[var(--bg-surface)] text-[#FAFAFA] flex flex-col md:grid md:grid-cols-[88px_minmax(0,1fr)] md:h-screen md:overflow-hidden lg:grid-cols-[248px_minmax(0,1fr)_340px] transition-colors duration-300">
      {/* Primary Studio DSP Audio Engine (CORS-enabled for Web Audio EQ & Compression) */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        playsInline
        preload="auto"
        onTimeUpdate={() => {
          if (!usingFallbackAudioRef.current && audioRef.current) {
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
          if (!usingFallbackAudioRef.current) setIsPlaying(false);
        }}
      />

      {/* Transparent Fallback Audio Engine (handles non-CORS third-party mirrors without silence) */}
      <audio
        ref={fallbackAudioRef}
        playsInline
        preload="auto"
        onTimeUpdate={() => {
          if (usingFallbackAudioRef.current && fallbackAudioRef.current) {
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
          if (usingFallbackAudioRef.current) setIsPlaying(false);
        }}
      />

      {/* Tablet / iPad Persistent Side Rail (768px - 1024px) */}
      <aside
        aria-label="Tablet navigation"
        className="hidden md:flex lg:hidden flex-col items-center justify-between border-r border-white/[0.08] bg-[var(--bg-surface)] py-5 px-2 overflow-y-auto"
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
                      ? 'bg-zinc-900 text-[var(--accent-color)] hairline-border'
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
        className="hidden lg:flex flex-col justify-between border-r border-white/[0.08] bg-[var(--bg-surface)] p-6 overflow-y-auto"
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
                      ? 'bg-zinc-900 text-[var(--accent-color)] hairline-border'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Quick Global Category Shortcuts */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
            <p className="text-xs font-medium text-[#A1A1AA] px-1">Discover</p>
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

        {/* Offline Cache + Founder Credit Footer */}
        <div className="space-y-3 pt-4">
          <button
            type="button"
            onClick={() => {
              setLibrarySubTab('downloaded');
              setActiveTab('library');
            }}
            className="w-full flex items-center gap-3 p-3.5 rounded-2xl glass-surface text-left hover:bg-zinc-900 transition-colors"
          >
            <HardDrive className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#FAFAFA]">Offline Ready</p>
              <p className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                {offlineRecords.length} {offlineRecords.length === 1 ? 'track' : 'tracks'} cached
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
          {/* Top Utility Header Bar (Mobile/Tablet Brand + Install + Settings & Profile Switcher) */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="md:hidden">
                <BrandLogo size={28} />
              </div>
              <div className="hidden md:block lg:hidden">
                <BrandLogo size={26} />
              </div>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Offline
                </span>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.06] font-mono-tabular">
                EQ: {EQ_PRESETS[settings.eqPreset]?.label || 'Custom'}
              </span>
              {settings.amoledPureBlack && (
                <span className="px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.06]">
                  AMOLED
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton variant="header" />

              {sleepTimerOption !== 'off' && (
                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(true)}
                  aria-label="Sleep timer active, open settings"
                  className="h-9 px-2.5 rounded-full glass-surface text-[11px] font-mono-tabular text-[var(--accent-color)] inline-flex items-center gap-1.5"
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
                onClick={() => setIsSettingsModalOpen(true)}
                aria-label="Open settings"
                className="w-9 h-9 rounded-full glass-surface flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsProfileModalOpen(true)}
                aria-label={`Switch user profile (active: ${activeProfile.name})`}
                className="h-9 pl-1.5 pr-3 rounded-full glass-surface hover:bg-zinc-900 flex items-center gap-2 transition-colors"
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
                <span className="text-xs font-medium text-[#FAFAFA] max-w-[84px] truncate">
                  {activeProfile.name}
                </span>
              </button>
            </div>
          </div>

          {activeTab === 'explore' && (
            <ExploreView
              selectedMood={selectedMood}
              onSelectMood={setSelectedMood}
              tracks={exploreTracks}
              isLoading={isLoadingExplore}
              errorMessage={exploreError}
              onRetry={() => setExploreReloadNonce((n) => n + 1)}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              offlineMap={offlineMap}
              downloadingIds={downloadingIds}
              downloadProgressMap={downloadProgressMap}
              onPlayTrack={handlePlayTrack}
              onToggleLike={handleToggleLike}
              onDownload={handleDownloadTrack}
              onSaveToDevice={handleSaveToDevice}
              onRemoveDownload={handleRemoveDownload}
              onPlayNext={handlePlayNext}
              onAddToQueue={handleAddToQueue}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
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
              results={searchResults}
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
              onPlayTrack={handlePlayTrack}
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
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              offlineMap={offlineMap}
              downloadingIds={downloadingIds}
              downloadProgressMap={downloadProgressMap}
              onPlayTrack={handlePlayTrack}
              onToggleLike={handleToggleLike}
              onDownload={handleDownloadTrack}
              onSaveToDevice={handleSaveToDevice}
              onRemoveDownload={handleRemoveDownload}
              onPlayNext={handlePlayNext}
              onAddToQueue={handleAddToQueue}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onCreatePlaylist={(name) => handleCreatePlaylist(name)}
              onDeletePlaylist={handleDeletePlaylist}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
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
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={handleCycleRepeat}
        onExpandPlayer={() => setIsFullPlayerOpen(true)}
        onSelectQueueTrack={(track) => handlePlayTrack(track, queue)}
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

      {/* Mobile Bottom Navigation Bar (< 768px only) */}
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

      {/* Expandable Full-Screen Now Playing Sheet */}
      <FullScreenPlayer
        isOpen={isFullPlayerOpen}
        track={currentTrack}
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
      />

      {/* Multi-User Profile Switcher Modal */}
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
        onClose={() => setIsSettingsModalOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onSelectEqPreset={handleSelectEqPreset}
        onChangeEqBand={handleChangeEqBand}
        onSelectSleepTimer={handleSelectSleepTimer}
        onClearSearchHistory={() => {
          setRecentSearches([]);
          pushToast(`Cleared search history for ${activeProfile.name}`, 'info');
        }}
        onClearOfflineCache={handleClearOfflineCache}
        onExportProfileBackup={handleExportProfileBackup}
      />

      {/* Add-to-Playlist Picker Modal */}
      <PlaylistModal
        track={playlistTargetTrack}
        playlists={playlists}
        onClose={() => setPlaylistTargetTrack(null)}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
        onCreatePlaylistWithTrack={(name, track) => handleCreatePlaylist(name, track)}
      />

      {/* Graceful Error / Status Toast Stack */}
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
