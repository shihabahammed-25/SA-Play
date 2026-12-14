export type AppTab = 'explore' | 'search' | 'library';

export type LibrarySubTab = 'downloaded' | 'liked' | 'playlists' | 'history';

export type MoodFilter =
  | 'All'
  | 'Relax'
  | 'Energize'
  | 'Feel good'
  | 'Party'
  | 'Workout'
  | 'Romance'
  | 'Commute'
  | 'Sad'
  | 'Focus';

export type PlaybackMediaMode = 'audio' | 'video';

export type TrackSource = 'jiosaavn' | 'youtube';

export type RepeatMode = 'off' | 'all' | 'one';

export type AudioQuality = 'high' | 'medium' | 'data-saver';

export type MusicSourceMode = 'all' | 'jiosaavn' | 'youtube';

export type LyricsLanguageMode = 'original' | 'romanized' | 'en' | 'bn' | 'hi';

export type EqPresetId =
  | 'flat'
  | 'bass-boost'
  | 'vocal-acoustic'
  | 'pop'
  | 'rock'
  | 'apple-spatial';

export type EqBands = [number, number, number, number, number]; // 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz

export type AccentThemeId =
  | 'emerald'
  | 'apple-rose'
  | 'ocean-blue'
  | 'amber-gold'
  | 'violet';

export type SkipIntervalSeconds = 5 | 10 | 15 | 30;

export type SleepTimerOption = 'off' | '15' | '30' | '45' | '60' | 'end-of-track';

export interface UserProfile {
  id: string;
  name: string;
  avatarEmoji: string;
  avatarColor: string;
  createdAt: number;
}

export interface LocalProfilePayload {
  liked: Track[];
  playlists: Playlist[];
  recent: string[];
  history: Track[];
  settings: UserSettings;
  updatedAt: number;
}

// Kept for optional backup export compatibility
export interface EncryptedVaultPayload extends LocalProfilePayload {}

export interface DeviceStorageStats {
  profileUsageBytes: number;
  allAppUsageBytes: number;
  deviceQuotaBytes: number;
  availableBytes: number;
  isPersistent: boolean;
  opfsSupported: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export interface UserSettings {
  audioQuality: AudioQuality;
  eqPreset: EqPresetId;
  eqBands: EqBands;
  bassBoost: boolean;
  vocalClarity: boolean;
  audioNormalization: boolean;
  crossfadeGapless: boolean;
  skipInterval: SkipIntervalSeconds;
  accentTheme: AccentThemeId;
  adaptiveAlbumTheme: boolean;
  amoledPureBlack: boolean;
  playbackSpeed: number;
  sourceMode: MusicSourceMode;
  lyricsLanguage: LyricsLanguageMode;
  autoPlayRadio: boolean;
  autoBackgroundSync: boolean;
  listenFriendsPin: string;
  listenRequirePin: boolean;
}

export interface StreamVariant {
  quality: string;
  bitrate: number;
  url: string;
  mimeType?: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  duration: number; // seconds
  thumbnail: string;
  source: TrackSource;
  streamVariants?: StreamVariant[];
  mood?: Exclude<MoodFilter, 'All'>;
  album?: string;
  videoId?: string;
  dailymotionId?: string;
  directVideoUrl?: string;
  isVideo?: boolean;
}

export interface HomeCommunityPlaylist {
  id: string;
  title: string;
  subtitle: string;
  curator: string;
  coverArt: string;
  tracks: Track[];
}

export interface HomeMoodGenreCard {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  accentHex: string;
}

export interface ExploreShelvesData {
  speedDial: Track[];
  trendingPlaylists: HomeCommunityPlaylist[];
  newMusicVideos: Track[];
  moodsAndGenres: HomeMoodGenreCard[];
  banglaSpotlight: Track[];
  hindiSufiHits: Track[];
  workoutCardio: Track[];
  classicHits: Track[];
}

export interface SearchAlbumItem {
  id: string;
  title: string;
  artist: string;
  thumbnail: string;
  query: string;
}

export interface SearchArtistItem {
  id: string;
  name: string;
  thumbnail: string;
  subtitle: string;
}

export interface RichSearchResult {
  tracks: Track[];
  videos: Track[];
  albums: SearchAlbumItem[];
  artists: SearchArtistItem[];
  sourceLabel: string;
}

export interface SearchAutocompleteResult {
  textSuggestions: string[];
  previewTracks: Track[];
}

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  downloadedAt: number;
}

export type BackgroundDownloadStatus = 'pending' | 'downloading' | 'synced' | 'error';

export interface DownloadQueueItem {
  id: string;
  track: Track;
  quality: AudioQuality;
  status: BackgroundDownloadStatus;
  progress: number;
  error?: string;
  retries: number;
  addedAt: number;
  updatedAt: number;
}

export interface PipedAudioStream {
  url: string;
  format?: string;
  quality?: string;
  mimeType?: string;
  bitrate?: number;
  codec?: string;
  audioTrackId?: string | null;
}

export interface LyricLine {
  time: number | null; // seconds if synced, null if plain
  text: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface MaterialYouPalette {
  hex: string;
  rgb: string;
  surfaceTintHex: string;
  surfaceTintRgb: string;
  pillTextHex: string;
}

export interface ListenTogetherMessage {
  type: 'sync-state' | 'request-sync' | 'peer-joined' | 'chat-ping' | 'pin-rejected';
  senderId: string;
  senderName: string;
  pin?: string;
  track?: Track | null;
  isPlaying?: boolean;
  currentTime?: number;
  sentAt: number;
}
