export type AppTab = 'explore' | 'search' | 'library';

export type LibrarySubTab = 'downloaded' | 'liked' | 'playlists';

export type MoodFilter =
  | 'All'
  | 'Bangla Indie'
  | 'Hindi & Urdu'
  | 'Chill & Lo-Fi'
  | 'Latin & Global';

export type RepeatMode = 'off' | 'all' | 'one';

export type AudioQuality = 'high' | 'medium' | 'data-saver';

export type MusicSourceMode = 'all' | 'jiosaavn' | 'youtube';

export type TrackSource = 'jiosaavn' | 'youtube';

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
  amoledPureBlack: boolean;
  playbackSpeed: number;
  sourceMode: MusicSourceMode;
  lyricsLanguage: LyricsLanguageMode;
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
}

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  downloadedAt: number;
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
