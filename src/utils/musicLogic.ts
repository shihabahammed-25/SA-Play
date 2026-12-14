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
  'Relax',
  'Energize',
  'Feel good',
  'Party',
  'Workout',
  'Romance',
  'Commute',
  'Sad',
  'Focus',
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
    label: 'Spatial Clarity',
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
  'apple-rose': { label: 'Crimson Rose', hex: '#FB3758', rgb: '251, 55, 88' },
  'ocean-blue': { label: 'Cobalt Blue', hex: '#3B82F6', rgb: '59, 130, 246' },
  'amber-gold': { label: 'Amber Gold', hex: '#F59E0B', rgb: '245, 158, 11' },
  violet: { label: 'Electric Violet', hex: '#8B5CF6', rgb: '139, 92, 246' },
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
  adaptiveAlbumTheme: true,
  amoledPureBlack: false,
  playbackSpeed: 1,
  sourceMode: 'all',
  lyricsLanguage: 'original',
  autoPlayRadio: true,
  autoBackgroundSync: true,
  listenFriendsPin: '',
  listenRequirePin: false,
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
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) {
    return `${gb.toFixed(2)} GB`;
  }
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
    case 'Relax':
      return 'Chill Lo-Fi Acoustic Relaxing Melodies';
    case 'Energize':
      return 'Upbeat Pop Dance Hits';
    case 'Feel good':
      return 'Feel Good Indie Pop Classics';
    case 'Party':
      return 'Global Dance Club Party Hits';
    case 'Workout':
      return 'High Energy Workout Cardio Hits';
    case 'Romance':
      return 'Romantic Love Ballads Hindi Bangla English';
    case 'Commute':
      return 'Road Trip Drive Indie Hits';
    case 'Sad':
      return 'Heartbreak Sad Soulful Acoustic';
    case 'Focus':
      return 'Deep Focus Instrumental Study Beats';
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
  const ext =
    lowerMime.includes('mpeg') || lowerMime.includes('mp3')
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
    .replace(
      /\s*[\[(][^\]\)]*(official|lyric|lyrics|audio|video|music\s*video|visualizer|hd|4k|8k|remaster(?:ed)?|live|explicit|clean|version|mv|full\s*song|slowed|reverb|sped\s*up|nightcore|remix|cover|acoustic|unplugged|lofi|lo-fi|instrumental|karaoke|8d|bass\s*boosted|en\s*espa[nñ]ol|espa[nñ]ol|spanish|portugu[eê]s|french|hindi|english|perfection|from\s+[^\]\)]+)[^\]\)]*[\])]/gi,
      ' ',
    )
    .split('|')[0]
    .replace(
      /\s*[-–—]\s*(official.*|lyric.*|audio|music\s*video|full\s*video|hd|4k|slowed.*|reverb.*|remix.*|live.*|cover.*|acoustic.*|sped\s*up.*|lofi.*|lo-fi.*).*$/gi,
      '',
    )
    .replace(/\s*[\[(]?\b(feat\.?|ft\.?)\s+[^\]\)]+[\])]?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  cleaned = cleaned.replace(/^["']+|["']+$/g, '').trim();
  return cleaned || title.trim();
}

export function isEditOrVariantTrack(title: string): boolean {
  if (!title) return false;
  return /\b(slowed|reverb|sped\s*up|nightcore|8d\s+audio|lofi|lo-fi|mashup|karaoke|instrumental\s+version)\b/i.test(
    title,
  );
}

/**
 * Normalizes a song title strictly to catch duplicate copies, slowed/reverb edits,
 * live sessions, remixes, covers, language translations, or YouTube "Artist - Title" variants.
 */
export function normalizeSongTitleForDedupe(title: string, artist = ''): string {
  if (!title) return '';
  let stripped = cleanTrackTitleForMatch(title);

  // Strip trailing non-bracketed modifiers like "Song Name Slowed + Reverb"
  stripped = stripped
    .replace(
      /\b(slowed(\s*\+?\s*reverb)?(\s*down)?|reverb|sped\s*up(\s*to\s*perfection)?|nightcore|lofi|lo-fi|remix|acoustic\s+version|live\s+version|unplugged|instrumental(\s+version)?|karaoke|8d\s+audio|cover|en\s+espa[nñ]ol)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

  // If title is in "Artist - Song Title" format, extract the song title side when it matches artist or looks like Artist - Song
  const dashSplit = stripped.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const left = dashSplit[0].toLowerCase().trim();
    const artistLower = cleanArtistNameForMatch(artist).toLowerCase();
    if (
      (artistLower && (left.includes(artistLower) || artistLower.includes(left))) ||
      dashSplit.length === 2
    ) {
      stripped = dashSplit.slice(1).join(' ').trim();
    }
  }

  return stripped
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

  const dashSplit = cleanSrcTitle.split(/\s+[-–—]\s+/);
  const possibleSongPart =
    dashSplit.length >= 2 ? dashSplit.slice(1).join(' ').trim() : cleanSrcTitle;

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

export function getPrimaryArtistKey(artist: string): string {
  const cleaned = cleanArtistNameForMatch(artist)
    .replace(/\b(feat\.?|ft\.?|with|x)\b.*$/i, '')
    .trim()
    .toLowerCase();
  return cleaned || 'unknown';
}

export function getTrackDedupeKey(track: Pick<Track, 'title' | 'artist'>): string {
  const normalizedTitle = normalizeSongTitleForDedupe(track.title, track.artist);
  return normalizedTitle || cleanTrackTitleForMatch(track.title).toLowerCase();
}

export function shuffleArray<T>(items: T[], randomFn: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prevents consecutive tracks from sharing the same primary artist whenever alternative artists exist.
 */
export function interleaveNoAdjacentArtist(
  tracks: Track[],
  seedTrack?: Pick<Track, 'artist'> | null,
): Track[] {
  if (tracks.length <= 1) return [...tracks];

  const remaining = [...tracks];
  const ordered: Track[] = [];
  let lastArtistKey = seedTrack ? getPrimaryArtistKey(seedTrack.artist) : '';

  while (remaining.length > 0) {
    let pickIdx = remaining.findIndex((t) => getPrimaryArtistKey(t.artist) !== lastArtistKey);
    if (pickIdx === -1) {
      pickIdx = 0;
    }
    const [picked] = remaining.splice(pickIdx, 1);
    ordered.push(picked);
    lastArtistKey = getPrimaryArtistKey(picked.artist);
  }

  return ordered;
}

/**
 * Diversifies a list of tracks by deduplicating IDs + normalized song titles (blocking slowed/reverb/remix/cover duplicates),
 * limiting tracks per artist, and interleaving so the same artist never repeats back-to-back.
 */
export function diversifyTracksByArtist(
  tracks: Track[],
  options: {
    maxPerArtist?: number;
    limit?: number;
    excludeIds?: Set<string>;
    excludeTitles?: Set<string>;
    excludeEdits?: boolean;
    seedTrack?: Pick<Track, 'title' | 'artist'> | null;
    shuffle?: boolean;
    randomFn?: () => number;
  } = {},
): Track[] {
  const {
    maxPerArtist = 1,
    limit,
    excludeIds,
    excludeTitles,
    excludeEdits = false,
    seedTrack = null,
    shuffle = true,
    randomFn = Math.random,
  } = options;

  const pool = shuffle ? shuffleArray(tracks, randomFn) : [...tracks];
  const seenIds = new Set<string>(excludeIds ? Array.from(excludeIds) : []);
  const seenTitles = new Set<string>(excludeTitles ? Array.from(excludeTitles) : []);
  if (seedTrack) {
    const seedTitleKey = getTrackDedupeKey(seedTrack);
    if (seedTitleKey) seenTitles.add(seedTitleKey);
  }
  const blockedFragments = Array.from(seenTitles).filter((t) => t.length >= 6);

  const artistCounts = new Map<string, number>();
  const filtered: Track[] = [];

  for (const track of pool) {
    if (!track.id || seenIds.has(track.id)) continue;
    if (excludeEdits && isEditOrVariantTrack(track.title)) continue;

    const titleKey = getTrackDedupeKey(track);
    if (titleKey) {
      if (seenTitles.has(titleKey)) continue;
      if (
        blockedFragments.some(
          (frag) =>
            titleKey !== frag &&
            (titleKey.includes(frag) || (titleKey.length >= 6 && frag.includes(titleKey))),
        )
      ) {
        continue;
      }
    }

    const artistKey = getPrimaryArtistKey(track.artist);
    const count = artistCounts.get(artistKey) ?? 0;
    if (count >= maxPerArtist) continue;

    seenIds.add(track.id);
    if (titleKey) {
      seenTitles.add(titleKey);
      if (titleKey.length >= 6) blockedFragments.push(titleKey);
    }
    artistCounts.set(artistKey, count + 1);
    filtered.push(track);
  }

  const interleaved = interleaveNoAdjacentArtist(filtered, seedTrack);
  return typeof limit === 'number' ? interleaved.slice(0, limit) : interleaved;
}

const BANGLA_INDIE_ARTISTS = [
  'Meghdol',
  'Odd Signature',
  'Shironamhin',
  'Tahsan',
  'Minar Rahman',
  'Artcell',
  'Coke Studio Bangla',
  'Arnob',
  'Pritom Hasan',
  'Warfaze',
];

const HINDI_URDU_ARTISTS = [
  'Arijit Singh',
  'Atif Aslam',
  'Pritam',
  'Rahat Fateh Ali Khan',
  'Coke Studio Pakistan',
  'Shreya Ghoshal',
  'Jubin Nautiyal',
  'Vishal Mishra',
  'Mohit Chauhan',
  'Anuv Jain',
];

const INDIE_SOULFUL_ENGLISH_ARTISTS = [
  'The Irrepressibles',
  'Coldplay',
  'Lord Huron',
  'Lewis Capaldi',
  'Hozier',
  'Cigarettes After Sex',
  'Kodaline',
  'Tom Odell',
  'Passenger',
  'Sufjan Stevens',
];

const GLOBAL_POP_ARTISTS = [
  'The Weeknd',
  'Coldplay',
  'Billie Eilish',
  'Post Malone',
  'Ed Sheeran',
  'Dua Lipa',
  'Bruno Mars',
  'Hozier',
  'Arctic Monkeys',
  'Lewis Capaldi',
];

export function detectTrackRegionAndSeedQueries(
  track: Pick<Track, 'title' | 'artist' | 'mood' | 'album'>,
  randomFn: () => number = Math.random,
): string[] {
  const haystack = `${track.title} ${track.artist} ${track.album || ''} ${track.mood || ''}`.toLowerCase();
  const currentArtist = getPrimaryArtistKey(track.artist);

  let pool: string[];
  const hasBanglaCue =
    /[\u0980-\u09FF]/.test(haystack) ||
    /(meghdol|odd signature|shironamhin|tahsan|minar|artcell|arnob|bangla|coke studio bangla|pritom hasan|habib|warfaze|james|nagar baul|highway|chirkutt|shunno)/.test(
      haystack,
    );

  const hasHindiUrduCue =
    /[\u0900-\u097F\u0600-\u06FF]/.test(haystack) ||
    /(arijit|atif|pritam|rahat|coke studio pakistan|shreya|jubin|bollywood|hindi|urdu|mohit|kk|sonu|ar rahman|darshan|kaifi|anuv jain|talha)/.test(
      haystack,
    );

  const hasIndieSoulfulCue =
    track.mood === 'Sad' ||
    track.mood === 'Relax' ||
    /(another love|tom odell|lord huron|hozier|lewis capaldi|cigarettes after sex|irrepressibles|kodaline|night we met|someone you loved|take me to church)/.test(
      haystack,
    );

  if (hasBanglaCue) {
    pool = BANGLA_INDIE_ARTISTS;
  } else if (hasHindiUrduCue) {
    pool = HINDI_URDU_ARTISTS;
  } else if (hasIndieSoulfulCue) {
    pool = INDIE_SOULFUL_ENGLISH_ARTISTS;
  } else {
    pool = GLOBAL_POP_ARTISTS;
  }

  const others = pool.filter(
    (name) =>
      !currentArtist.includes(name.toLowerCase()) && !name.toLowerCase().includes(currentArtist),
  );
  const shuffled = shuffleArray(others.length >= 4 ? others : pool, randomFn);
  return shuffled.slice(0, 6);
}

export function appendSmartRadioTracks(
  existingQueue: Track[],
  candidates: Track[],
  playedHistory: Set<string>,
  currentTrack: Track | null,
  maxToAdd = 20,
  playedTitleKeys?: Set<string>,
): Track[] {
  const excludeIds = new Set<string>(playedHistory);
  const excludeTitles = new Set<string>(playedTitleKeys ? Array.from(playedTitleKeys) : []);

  for (const q of existingQueue) {
    excludeIds.add(q.id);
    const key = getTrackDedupeKey(q);
    if (key) excludeTitles.add(key);
  }
  if (currentTrack) {
    excludeIds.add(currentTrack.id);
    const curKey = getTrackDedupeKey(currentTrack);
    if (curKey) excludeTitles.add(curKey);
  }

  const tailSeed = existingQueue[existingQueue.length - 1] ?? currentTrack;
  const seedIsEdit = currentTrack ? isEditOrVariantTrack(currentTrack.title) : false;
  const fresh = diversifyTracksByArtist(candidates, {
    maxPerArtist: 2,
    limit: maxToAdd,
    excludeIds,
    excludeTitles,
    excludeEdits: !seedIsEdit,
    seedTrack: tailSeed,
    shuffle: true,
  });

  return [...existingQueue, ...fresh];
}

export function reorderQueueItem(
  queue: Track[],
  fromIndex: number,
  toIndex: number,
): { queue: Track[]; indexShiftFromTo?: [number, number] } {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length ||
    fromIndex === toIndex
  ) {
    return { queue };
  }
  const copy = [...queue];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return { queue: copy, indexShiftFromTo: [fromIndex, toIndex] };
}

export function removeQueueItem(
  queue: Track[],
  removeIndex: number,
  currentIndex: number,
): { queue: Track[]; currentIndex: number } {
  if (removeIndex < 0 || removeIndex >= queue.length) {
    return { queue, currentIndex };
  }
  const copy = [...queue];
  copy.splice(removeIndex, 1);

  let nextCurrentIndex = currentIndex;
  if (copy.length === 0) {
    nextCurrentIndex = -1;
  } else if (removeIndex < currentIndex) {
    nextCurrentIndex = currentIndex - 1;
  } else if (removeIndex === currentIndex) {
    nextCurrentIndex = Math.min(currentIndex, copy.length - 1);
  }
  return { queue: copy, currentIndex: nextCurrentIndex };
}

export function generateRoomCode(length = 8, randomFn: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * alphabet.length);
    code += alphabet[idx];
  }
  return code;
}

export function generateFriendPin(length = 4, randomFn: () => number = Math.random): string {
  const digits = '0123456789';
  let pin = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * digits.length);
    pin += digits[idx];
  }
  return pin;
}

export function sanitizeListenPin(pin: string): string {
  return pin.replace(/\D/g, '').slice(0, 6);
}

export function isValidListenPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function verifyListenRoomPin(expectedPin: string, providedPin?: string): boolean {
  const cleanExpected = sanitizeListenPin(expectedPin);
  if (!cleanExpected) return true;
  return sanitizeListenPin(providedPin || '') === cleanExpected;
}

const UNLIMITED_DISCOVERY_POOLS: Record<MoodFilter, string[]> = {
  All: [
    'Coke Studio Bangla', 'Meghdol', 'Odd Signature', 'Shironamhin', 'Tahsan',
    'Arijit Singh', 'Atif Aslam', 'Pritam', 'Coke Studio Pakistan', 'Vishal Mishra',
    'The Weeknd', 'Coldplay', 'Billie Eilish', 'Ed Sheeran', 'Dua Lipa',
    'Hozier', 'Lord Huron', 'Lewis Capaldi', 'Cigarettes After Sex', 'Arctic Monkeys',
    'Anuv Jain', 'Minar Rahman', 'Arnob', 'Mohit Chauhan', 'Shreya Ghoshal',
    'Bruno Mars', 'Post Malone', 'Tears For Fears', 'Queen', 'Imagine Dragons',
    'Sufjan Stevens', 'Kodaline', 'Passenger', 'Pritom Hasan', 'Rahat Fateh Ali Khan',
  ],
  Relax: ['Chill Lo-Fi Acoustic', 'Anuv Jain', 'Minar Rahman', 'Cigarettes After Sex', 'Arnob', 'Passenger', 'Sufjan Stevens', 'Prateek Kuhad'],
  Energize: ['The Weeknd', 'Dua Lipa', 'Pritom Hasan', 'Badshah', 'Bruno Mars', 'Calvin Harris', 'Imagine Dragons', 'Fuad'],
  'Feel good': ['Coldplay', 'Ed Sheeran', 'Bruno Mars', 'Coke Studio Bangla', 'Pritam', 'Jason Mraz', 'OneRepublic', 'Habib Wahid'],
  Party: ['Global Dance Hits', 'Pritam Dance Hits', 'Pitbull', 'Dua Lipa', 'Badshah', 'Sean Paul', 'Diljit Dosanjh', 'Neha Kakkar'],
  Workout: ['High Energy Workout Hits', 'Eminem', 'Imagine Dragons', 'Linkin Park', 'Workout Gym Bass', 'Sidhu Moose Wala', 'Alan Walker', 'David Guetta'],
  Romance: ['Arijit Singh Love Songs', 'Atif Aslam', 'Tahsan', 'Ed Sheeran', 'Shreya Ghoshal', 'Vishal Mishra', 'Armaan Malik', 'Balam Pichkari'],
  Commute: ['Indie Road Trip Hits', 'Meghdol', 'Post Malone', 'Lord Huron', 'Shironamhin', 'Artcell', 'John Mayer', 'The Lumineers'],
  Sad: ['Tom Odell Another Love', 'Arijit Singh Sad', 'Odd Signature', 'Lewis Capaldi', 'Kodaline', 'Rahat Fateh Ali Khan', 'Jubin Nautiyal', 'Bayaan'],
  Focus: ['Lo-Fi Study Beats', 'Instrumental Piano Ambient', 'Chillhop Focus', 'Ludovico Einaudi', 'Synthwave Chill', 'Rain Acoustic Guitar'],
};

export function pickUnlimitedDiscoveryQueries(mood: MoodFilter, page: number, batchSize = 3): string[] {
  const pool = UNLIMITED_DISCOVERY_POOLS[mood] || UNLIMITED_DISCOVERY_POOLS.All;
  const safePage = Math.max(0, Math.floor(page));
  const queries: string[] = [];
  for (let i = 0; i < batchSize; i++) {
    const idx = (safePage * batchSize + i) % pool.length;
    queries.push(pool[idx]);
  }
  return queries;
}
