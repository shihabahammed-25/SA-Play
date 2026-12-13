import type {
  AccentThemeId,
  AudioQuality,
  EqBands,
  EqPresetId,
  LyricLine,
  MoodFilter,
  PipedAudioStream,
  RepeatMode,
  StreamVariant,
  Track,
  UserProfile,
  UserSettings,
} from '../types/music';

export const MOOD_FILTERS: MoodFilter[] = [
  'All',
  'Bangla Indie',
  'Hindi & Urdu',
  'Chill & Lo-Fi',
  'Latin & Global',
];

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export const EQ_PRESETS: Record<
  EqPresetId,
  { label: string; bands: EqBands; bassBoost: boolean; vocalClarity: boolean }
> = {
  flat: {
    label: 'Flat',
    bands: [0, 0, 0, 0, 0],
    bassBoost: false,
    vocalClarity: false,
  },
  'bass-boost': {
    label: 'Bass Boost',
    bands: [7, 5, 0, 1, 2],
    bassBoost: true,
    vocalClarity: false,
  },
  'vocal-acoustic': {
    label: 'Vocal / Acoustic',
    bands: [-2, 1, 4, 5, 3],
    bassBoost: false,
    vocalClarity: true,
  },
  pop: {
    label: 'Pop',
    bands: [3, 2, 0, 3, 4],
    bassBoost: false,
    vocalClarity: true,
  },
  rock: {
    label: 'Rock',
    bands: [5, 3, -1, 3, 5],
    bassBoost: true,
    vocalClarity: false,
  },
  'apple-spatial': {
    label: 'Apple Spatial Clarity',
    bands: [4, 1, 2, 5, 6],
    bassBoost: true,
    vocalClarity: true,
  },
};

export const ACCENT_THEMES: Record<
  AccentThemeId,
  { label: string; hex: string; rgb: string }
> = {
  emerald: { label: 'Emerald', hex: '#10B981', rgb: '16, 185, 129' },
  'apple-rose': { label: 'Apple Rose', hex: '#FB3758', rgb: '251, 55, 88' },
  'ocean-blue': { label: 'Ocean Blue', hex: '#3B82F6', rgb: '59, 130, 246' },
  'amber-gold': { label: 'Amber Gold', hex: '#F59E0B', rgb: '245, 158, 11' },
  violet: { label: 'Violet', hex: '#8B5CF6', rgb: '139, 92, 246' },
};

export const DEFAULT_PROFILES: UserProfile[] = [
  {
    id: 'shihab',
    name: 'Shihab',
    avatarEmoji: '🎧',
    avatarColor: '#10B981',
    createdAt: 1700000000000,
  },
  {
    id: 'guest',
    name: 'Guest',
    avatarEmoji: '🎵',
    avatarColor: '#3B82F6',
    createdAt: 1700000001000,
  },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  audioQuality: 'high',
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0],
  bassBoost: false,
  vocalClarity: false,
  audioNormalization: true,
  crossfadeGapless: true,
  skipInterval: 10,
  accentTheme: 'emerald',
  amoledPureBlack: false,
  playbackSpeed: 1,
  sourceMode: 'all',
  lyricsLanguage: 'original',
};

export function userStorageKey(userId: string, suffix: string): string {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'guest';
  return `vespera_user_${safeId}_${suffix}`;
}

export function userOfflineDbName(userId: string): string {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'guest';
  return `vespera_user_${safeId}_offline_db`;
}

export function getSeekTargetTime(
  currentTime: number,
  duration: number,
  deltaSeconds: number,
): number {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const base = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const target = base + deltaSeconds;
  if (safeDuration <= 0) return Math.max(0, target);
  return Math.min(safeDuration, Math.max(0, target));
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

export function parseQualityKbps(quality?: string): number {
  if (!quality) return 128000;
  const match = quality.match(/(\d+)/);
  if (!match) return 128000;
  return Number(match[1]) * 1000;
}

export function selectBestStreamVariant(
  variants: StreamVariant[],
  quality: AudioQuality = 'high',
): StreamVariant | null {
  const valid = variants.filter((v) => Boolean(v.url));
  if (valid.length === 0) return null;

  const sortedDesc = [...valid].sort((a, b) => b.bitrate - a.bitrate);

  if (quality === 'high') {
    return sortedDesc[0];
  }

  if (quality === 'data-saver') {
    const sortedAsc = [...sortedDesc].reverse();
    return sortedAsc.find((v) => v.bitrate >= 48000) ?? sortedAsc[0];
  }

  const target = 160000;
  return [...valid].sort(
    (a, b) => Math.abs(a.bitrate - target) - Math.abs(b.bitrate - target),
  )[0];
}

export function extractVideoId(urlOrId: string): string {
  if (!urlOrId) return '';
  const trimmed = urlOrId.trim();

  if (!trimmed.includes('/') && !trimmed.includes('?') && !trimmed.includes('=')) {
    return trimmed;
  }

  try {
    const normalized = trimmed.startsWith('http')
      ? trimmed
      : `https://piped.video${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    const parsed = new URL(normalized);
    const vParam = parsed.searchParams.get('v');
    if (vParam) return vParam;

    if (parsed.hostname.includes('youtu.be')) {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      if (seg) return seg;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg !== 'watch') return lastSeg;
  } catch {
    // Fall back to regex extraction
  }

  const match = trimmed.match(/[?&]v=([^&#]+)/);
  if (match?.[1]) return match[1];

  return trimmed;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hours > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hours}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function isPreferredCodec(stream: PipedAudioStream): boolean {
  const mime = (stream.mimeType ?? '').toLowerCase();
  const format = (stream.format ?? '').toLowerCase();
  const codec = (stream.codec ?? '').toLowerCase();
  return (
    mime.includes('mp4') ||
    mime.includes('m4a') ||
    mime.includes('webm') ||
    mime.includes('opus') ||
    format.includes('m4a') ||
    format.includes('webm') ||
    codec.includes('opus') ||
    codec.includes('aac') ||
    codec.includes('mp4a')
  );
}

export function selectBestAudioStream(
  streams: PipedAudioStream[],
  quality: AudioQuality = 'high',
): PipedAudioStream | null {
  const valid = streams.filter((s) => Boolean(s.url));
  if (valid.length === 0) return null;

  const preferred = valid.filter(isPreferredCodec);
  const pool = preferred.length > 0 ? preferred : valid;

  const sortedDesc = [...pool].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

  if (quality === 'high') {
    const topBitrate = sortedDesc[0]?.bitrate ?? 0;
    const topCandidates = sortedDesc.filter(
      (s) => Math.abs((s.bitrate ?? 0) - topBitrate) <= 24000,
    );
    const m4aOrOpus = topCandidates.find((s) => {
      const m = (s.mimeType ?? s.format ?? '').toLowerCase();
      return m.includes('m4a') || m.includes('mp4') || m.includes('opus') || m.includes('webm');
    });
    return m4aOrOpus ?? sortedDesc[0];
  }

  if (quality === 'data-saver') {
    const sortedAsc = [...sortedDesc].reverse();
    const usable = sortedAsc.find((s) => (s.bitrate ?? 0) >= 48000);
    return usable ?? sortedAsc[0];
  }

  const target = 160000;
  return [...pool].sort(
    (a, b) => Math.abs((a.bitrate ?? 0) - target) - Math.abs((b.bitrate ?? 0) - target),
  )[0];
}

export function getNextTrackIndex(
  currentIndex: number,
  queueLength: number,
  shuffle: boolean,
  repeatMode: RepeatMode,
  direction: 'next' | 'prev',
  randomValue = Math.random(),
): number {
  if (queueLength <= 0) return -1;
  if (queueLength === 1) {
    return 0;
  }

  if (repeatMode === 'one' && direction === 'next') {
    return currentIndex >= 0 && currentIndex < queueLength ? currentIndex : 0;
  }

  if (shuffle) {
    const clampedRand = Math.min(0.999999, Math.max(0, randomValue));
    let candidate = Math.floor(clampedRand * queueLength);
    if (candidate === currentIndex) {
      candidate = (currentIndex + 1) % queueLength;
    }
    return candidate;
  }

  if (direction === 'next') {
    if (currentIndex + 1 < queueLength) {
      return currentIndex + 1;
    }
    return 0;
  }

  if (currentIndex - 1 >= 0) {
    return currentIndex - 1;
  }
  return queueLength - 1;
}

export function parseSyncedLyrics(raw: string): LyricLine[] {
  if (!raw || !raw.trim()) return [];

  const lines = raw.split(/\r?\n/);
  const timestampRegex = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
  const parsed: LyricLine[] = [];
  let hasTimestamps = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(timestampRegex);
    if (match) {
      hasTimestamps = true;
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const msRaw = match[3] ?? '0';
      const ms = Number(msRaw.padEnd(3, '0')) / 1000;
      const text = match[4].trim();
      if (text) {
        parsed.push({ time: mins * 60 + secs + ms, text });
      }
    } else if (!trimmed.startsWith('[')) {
      parsed.push({ time: null, text: trimmed });
    }
  }

  if (!hasTimestamps) {
    return parsed.map((p) => ({ time: null, text: p.text }));
  }

  return parsed.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
}

export function getActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  if (lines[0].time === null) return -1;

  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].time;
    if (t !== null && currentTime >= t) {
      active = i;
    } else if (t !== null && currentTime < t) {
      break;
    }
  }
  return active;
}

export function getMoodQuery(mood: MoodFilter): string {
  switch (mood) {
    case 'Bangla Indie':
      return 'Meghdol Odd Signature Shironamhin';
    case 'Hindi & Urdu':
      return 'Arijit Singh Coke Studio Pakistan';
    case 'Chill & Lo-Fi':
      return 'Chill Lo-Fi Beats';
    case 'Latin & Global':
      return 'Spanish French Pop Hits';
    case 'All':
    default:
      return 'Global Top Hits 2026';
  }
}

export function mergeDualEngineTracks(
  saavnTracks: Track[],
  youtubeTracks: Track[],
  limit = 24,
): Track[] {
  const combined: Track[] = [];
  const seenIds = new Set<string>();
  const maxLen = Math.max(saavnTracks.length, youtubeTracks.length);

  for (let i = 0; i < maxLen && combined.length < limit; i++) {
    const hq = saavnTracks[i];
    if (hq && !seenIds.has(hq.id)) {
      seenIds.add(hq.id);
      combined.push(hq);
    }
    const yt = youtubeTracks[i];
    if (yt && !seenIds.has(yt.id) && combined.length < limit) {
      seenIds.add(yt.id);
      combined.push(yt);
    }
  }

  return combined;
}

export function buildSafeAudioFilename(
  title: string,
  artist: string,
  mimeType = 'audio/mp4',
): string {
  const clean = (val: string) =>
    val
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

  const safeTitle = clean(title) || 'Track';
  const safeArtist = clean(artist);
  const lowerMime = mimeType.toLowerCase();
  const ext = lowerMime.includes('mpeg') || lowerMime.includes('mp3')
    ? 'mp3'
    : lowerMime.includes('webm') || lowerMime.includes('opus')
      ? 'webm'
      : 'm4a';

  return safeArtist ? `${safeTitle} - ${safeArtist}.${ext}` : `${safeTitle}.${ext}`;
}

export function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function cleanTrackTitleForMatch(title: string): string {
  if (!title) return '';
  let cleaned = decodeHtmlEntities(title)
    // Remove bracketed/parenthetical noise such as [Official Video], (Lyric Video), (Audio), (4K)
    .replace(
      /\s*[\[(][^\]\)]*(official|lyric|lyrics|audio|video|music\s*video|visualizer|hd|4k|8k|remaster(?:ed)?|live|explicit|clean|version|mv|full\s*song)[^\]\)]*[\])]/gi,
      ' ',
    )
    // Remove trailing pipe metadata (e.g., "Song Name | Artist | T-Series")
    .split('|')[0]
    // Remove "- Official Video" / "- Audio" suffixes
    .replace(/\s*[-–—]\s*(official.*|lyric.*|audio|music\s*video|full\s*video|hd|4k).*$/gi, '')
    // Remove featured-artist suffixes inside parens or trailing
    .replace(/\s*[\[(]?\b(feat\.?|ft\.?)\s+[^\]\)]+[\])]?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // If title is "Artist - Song Name", keep full cleaned string if short, otherwise strip obvious noise
  cleaned = cleaned.replace(/^["']+|["']+$/g, '').trim();
  return cleaned || title.trim();
}

export function cleanArtistNameForMatch(artist: string): string {
  if (!artist) return '';
  return decodeHtmlEntities(artist)
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\bOfficial\b/gi, '')
    .split(/[,&·•/]/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeForMatch(input: string): string[] {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

export function isCrossSourceMatch(
  sourceTrack: Pick<Track, 'title' | 'artist'>,
  candidate: Pick<Track, 'title' | 'artist'>,
): boolean {
  const cleanSrcTitle = cleanTrackTitleForMatch(sourceTrack.title);
  const cleanCandTitle = cleanTrackTitleForMatch(candidate.title);
  if (!cleanSrcTitle || !cleanCandTitle) return false;

  const srcTitleLower = cleanSrcTitle.toLowerCase();
  const candTitleLower = cleanCandTitle.toLowerCase();

  // Check if YouTube title uses "Artist - Song" format
  const dashSplit = cleanSrcTitle.split(/\s+[-–—]\s+/);
  const possibleSongPart = dashSplit.length >= 2 ? dashSplit.slice(1).join(' ').trim() : cleanSrcTitle;

  const srcTokens = tokenizeForMatch(possibleSongPart);
  const fullSrcTokens = tokenizeForMatch(cleanSrcTitle);
  const candTokens = tokenizeForMatch(cleanCandTitle);

  if (candTokens.length === 0 || fullSrcTokens.length === 0) return false;

  const candSet = new Set(candTokens);
  const overlapA = srcTokens.filter((t) => candSet.has(t)).length / Math.max(1, srcTokens.length);
  const overlapFull =
    fullSrcTokens.filter((t) => candSet.has(t)).length / Math.max(1, fullSrcTokens.length);

  const titleMatched =
    candTitleLower.includes(possibleSongPart.toLowerCase()) ||
    srcTitleLower.includes(candTitleLower) ||
    overlapA >= 0.6 ||
    overlapFull >= 0.6;

  if (!titleMatched) return false;

  const cleanSrcArtist = cleanArtistNameForMatch(sourceTrack.artist);
  if (
    !cleanSrcArtist ||
    cleanSrcArtist.toLowerCase() === 'youtube music' ||
    cleanSrcArtist.toLowerCase() === 'various artists'
  ) {
    return true;
  }

  const artistTokens = tokenizeForMatch(cleanSrcArtist);
  if (artistTokens.length === 0) return true;

  const candArtistAndTitle = `${cleanArtistNameForMatch(candidate.artist)} ${cleanCandTitle} ${cleanSrcTitle}`.toLowerCase();
  const candArtistTokens = new Set(
    tokenizeForMatch(`${candidate.artist} ${candidate.title}`),
  );
  const artistMatched =
    artistTokens.some((t) => candArtistTokens.has(t)) ||
    candArtistAndTitle.includes(cleanSrcArtist.toLowerCase());

  // Accept strong title matches (>= 0.8) even if YouTube uploader was a fan channel / lyric channel
  return artistMatched || overlapA >= 0.8 || overlapFull >= 0.8;
}

export function shouldHandleGlobalPlaybackShortcut(
  target: { tagName?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!target) return true;
  if (target.isContentEditable) return false;
  const tag = (target.tagName || '').toUpperCase();
  return tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT';
}

