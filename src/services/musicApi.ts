import type {
  AudioQuality,
  LyricLine,
  LyricsLanguageMode,
  MoodFilter,
  MusicSourceMode,
  PipedAudioStream,
  StreamVariant,
  Track,
} from '../types/music';
import {
  detectLyricsScript,
  scriptToIsoLang,
} from '../utils/lyricsTransliterator';
import {
  cleanArtistNameForMatch,
  cleanTrackTitleForMatch,
  decodeHtmlEntities,
  extractVideoId,
  getMoodQuery,
  isCrossSourceMatch,
  mergeDualEngineTracks,
  parseQualityKbps,
  parseSyncedLyrics,
  selectBestAudioStream,
  selectBestStreamVariant,
} from '../utils/musicLogic';

const JIOSAAVN_SEARCH_ENDPOINTS = [
  'https://saavn.dev/api/search/songs',
  'https://jiosaavn-api-privatecvc2.vercel.app/search/songs',
] as const;

const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://yt.artemislena.eu',
] as const;

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
] as const;

const HOST_COOLDOWN_MS = 60_000;
const INSTANCE_TIMEOUT_MS = 5000;

const failedSaavnHosts = new Map<string, number>();
const failedYoutubeSearchHosts = new Map<string, number>();
const failedYoutubeStreamHosts = new Map<string, number>();
let cachedHealthySaavnEndpoint: string | null = null;

function isHostInCooldown(map: Map<string, number>, host: string): boolean {
  const failedAt = map.get(host);
  if (!failedAt) return false;
  if (Date.now() - failedAt > HOST_COOLDOWN_MS) {
    map.delete(host);
    return false;
  }
  return true;
}

function getOrderedHosts(hosts: readonly string[], cooldownMap: Map<string, number>): string[] {
  const healthy = hosts.filter((h) => !isHostInCooldown(cooldownMap, h));
  return healthy.length > 0 ? healthy : [...hosts];
}

interface SaavnImageItem {
  quality?: string;
  url?: string;
  link?: string;
}

interface SaavnDownloadItem {
  quality?: string;
  url?: string;
  link?: string;
}

interface SaavnSongItem {
  id?: string;
  name?: string;
  title?: string;
  duration?: number | string;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
  };
  album?: {
    name?: string;
  };
  image?: SaavnImageItem[];
  downloadUrl?: SaavnDownloadItem[];
}

interface PipedSearchItem {
  url?: string;
  type?: string;
  title?: string;
  thumbnail?: string;
  uploaderName?: string;
  duration?: number;
}

interface InvidiousSearchItem {
  type?: string;
  title?: string;
  videoId?: string;
  author?: string;
  lengthSeconds?: number;
  videoThumbnails?: Array<{ url?: string; width?: number }>;
}

interface PipedStreamResponse {
  audioStreams?: PipedAudioStream[];
}

interface InvidiousVideoResponse {
  adaptiveFormats?: Array<{
    url?: string;
    type?: string;
    bitrate?: string | number;
    audioQuality?: string;
  }>;
}

export interface SearchResult {
  tracks: Track[];
  sourceLabel: string;
}

export interface ResolvedStream {
  url: string;
  mimeType: string;
  bitrateLabel: string;
}

function mapSaavnSongToTrack(item: SaavnSongItem, mood?: MoodFilter): Track | null {
  const id = item.id?.trim();
  const rawTitle = item.name || item.title;
  if (!id || !rawTitle) return null;

  const images = Array.isArray(item.image) ? item.image : [];
  const highImage =
    images.find((img) => img.quality === '500x500') ||
    images[images.length - 1] ||
    images[0];
  const thumbnail = highImage?.url || highImage?.link || '';

  const downloads = Array.isArray(item.downloadUrl) ? item.downloadUrl : [];
  const streamVariants: StreamVariant[] = downloads
    .map((dl): StreamVariant | null => {
      const url = dl.url || dl.link || '';
      if (!url) return null;
      return {
        quality: dl.quality || '160kbps',
        bitrate: parseQualityKbps(dl.quality),
        url,
        mimeType: 'audio/mp4',
      };
    })
    .filter((v): v is StreamVariant => v !== null);

  if (streamVariants.length === 0) return null;

  const artistName =
    item.artists?.primary
      ?.map((a) => a.name)
      .filter(Boolean)
      .join(', ') ||
    item.primaryArtists ||
    'Unknown Artist';

  const durationNum =
    typeof item.duration === 'number'
      ? item.duration
      : Number(item.duration || 0);

  return {
    id: `saavn_${id}`,
    title: decodeHtmlEntities(rawTitle),
    artist: decodeHtmlEntities(artistName),
    duration: Number.isFinite(durationNum) && durationNum > 0 ? durationNum : 200,
    thumbnail,
    source: 'jiosaavn',
    streamVariants,
    mood: mood && mood !== 'All' ? mood : undefined,
    album: item.album?.name ? decodeHtmlEntities(item.album.name) : undefined,
  };
}

async function fetchFromSaavnEndpoint(
  endpoint: string,
  query: string,
  mood?: MoodFilter,
  limit = 10,
): Promise<Track[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `${endpoint}?query=${encodeURIComponent(query)}&limit=${limit}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`${new URL(endpoint).host} HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      data?: { results?: SaavnSongItem[] };
      results?: SaavnSongItem[];
    };

    const rawResults = payload.data?.results || payload.results || [];
    cachedHealthySaavnEndpoint = endpoint;
    failedSaavnHosts.delete(endpoint);
    const tracks = rawResults
      .map((item) => mapSaavnSongToTrack(item, mood))
      .filter((t): t is Track => t !== null)
      .slice(0, limit);

    return tracks;
  } catch (err) {
    failedSaavnHosts.set(endpoint, Date.now());
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchJioSaavn(
  query: string,
  mood?: MoodFilter,
  limit = 10,
): Promise<Track[]> {
  if (cachedHealthySaavnEndpoint) {
    try {
      return await fetchFromSaavnEndpoint(cachedHealthySaavnEndpoint, query, mood, limit);
    } catch {
      cachedHealthySaavnEndpoint = null;
    }
  }

  const endpointsToTry = getOrderedHosts(JIOSAAVN_SEARCH_ENDPOINTS, failedSaavnHosts);

  const errors: string[] = [];
  for (const endpoint of endpointsToTry) {
    try {
      return await fetchFromSaavnEndpoint(endpoint, query, mood, limit);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Network error');
    }
  }

  throw new Error(`JioSaavn failed (${errors.join('; ')})`);
}

export async function searchYouTubeMusic(
  query: string,
  mood?: MoodFilter,
  limit = 10,
): Promise<Track[]> {
  const errors: string[] = [];

  // 1. Try CORS-friendly Piped search instances
  for (const baseUrl of getOrderedHosts(PIPED_INSTANCES, failedYoutubeSearchHosts)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), INSTANCE_TIMEOUT_MS);
    try {
      const res = await fetch(
        `${baseUrl}/search?q=${encodeURIComponent(query)}&filter=music_songs`,
        { signal: controller.signal },
      );

      if (!res.ok) {
        errors.push(`${new URL(baseUrl).host} HTTP ${res.status}`);
        failedYoutubeSearchHosts.set(baseUrl, Date.now());
        continue;
      }

      const data = (await res.json()) as { items?: PipedSearchItem[] };
      const items = Array.isArray(data.items) ? data.items : [];
      const tracks: Track[] = items
        .filter((it) => (!it.type || it.type === 'stream') && it.url && it.title)
        .map((it) => ({
          id: extractVideoId(it.url as string),
          title: decodeHtmlEntities(it.title as string),
          artist: decodeHtmlEntities(it.uploaderName || 'YouTube Music'),
          duration:
            typeof it.duration === 'number' && it.duration > 0 ? it.duration : 200,
          thumbnail: it.thumbnail || '',
          source: 'youtube' as const,
          mood: mood && mood !== 'All' ? mood : undefined,
        }))
        .filter((t) => Boolean(t.id))
        .slice(0, limit);

      if (tracks.length > 0) {
        failedYoutubeSearchHosts.delete(baseUrl);
        return tracks;
      }
      errors.push(`${new URL(baseUrl).host} returned 0 results`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      errors.push(`${new URL(baseUrl).host}: ${msg}`);
      failedYoutubeSearchHosts.set(baseUrl, Date.now());
    } finally {
      window.clearTimeout(timer);
    }
  }

  // 2. Fallback to multi-instance Invidious search
  for (const baseUrl of getOrderedHosts(INVIDIOUS_INSTANCES, failedYoutubeSearchHosts)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), INSTANCE_TIMEOUT_MS);
    try {
      const res = await fetch(
        `${baseUrl}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
        { signal: controller.signal },
      );

      if (!res.ok) {
        errors.push(`${new URL(baseUrl).host} HTTP ${res.status}`);
        failedYoutubeSearchHosts.set(baseUrl, Date.now());
        continue;
      }

      const items = (await res.json()) as InvidiousSearchItem[];
      if (!Array.isArray(items)) {
        errors.push(`${new URL(baseUrl).host} invalid response`);
        continue;
      }

      const tracks: Track[] = items
        .filter((it) => it.videoId && it.title)
        .map((it) => {
          const thumb =
            it.videoThumbnails?.find((t) => (t.width ?? 0) >= 320)?.url ||
            it.videoThumbnails?.[0]?.url ||
            '';
          return {
            id: it.videoId as string,
            title: decodeHtmlEntities(it.title as string),
            artist: decodeHtmlEntities(it.author || 'YouTube Music'),
            duration:
              typeof it.lengthSeconds === 'number' && it.lengthSeconds > 0
                ? it.lengthSeconds
                : 200,
            thumbnail: thumb.startsWith('//') ? `https:${thumb}` : thumb,
            source: 'youtube' as const,
            mood: mood && mood !== 'All' ? mood : undefined,
          };
        })
        .slice(0, limit);

      if (tracks.length > 0) {
        failedYoutubeSearchHosts.delete(baseUrl);
        return tracks;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      errors.push(`${new URL(baseUrl).host}: ${msg}`);
      failedYoutubeSearchHosts.set(baseUrl, Date.now());
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw new Error(`YouTube sources failed (${errors.join('; ')})`);
}

export async function searchMusic(
  query: string,
  sourceMode: MusicSourceMode = 'all',
  mood: MoodFilter = 'All',
): Promise<SearchResult> {
  const effectiveQuery = query.trim() || getMoodQuery(mood);

  if (sourceMode === 'jiosaavn') {
    const tracks = await searchJioSaavn(effectiveQuery, mood, 12);
    return { tracks, sourceLabel: 'HQ Direct (Saavn)' };
  }

  if (sourceMode === 'youtube') {
    const tracks = await searchYouTubeMusic(effectiveQuery, mood, 12);
    return { tracks, sourceLabel: 'Global (YouTube)' };
  }

  // Dual-Engine Global Search: query Engine A (JioSaavn) + Engine B (YouTube Music) simultaneously
  const [saavnResult, youtubeResult] = await Promise.allSettled([
    searchJioSaavn(effectiveQuery, mood, 10),
    searchYouTubeMusic(effectiveQuery, mood, 10),
  ]);

  const saavnTracks = saavnResult.status === 'fulfilled' ? saavnResult.value : [];
  const ytTracks = youtubeResult.status === 'fulfilled' ? youtubeResult.value : [];

  const merged = mergeDualEngineTracks(saavnTracks, ytTracks, 20);
  if (merged.length > 0) {
    return {
      tracks: merged,
      sourceLabel:
        saavnTracks.length > 0 && ytTracks.length > 0
          ? 'All Sources (HQ + Global)'
          : saavnTracks.length > 0
            ? 'HQ Direct (Saavn)'
            : 'Global (YouTube)',
    };
  }

  const reasons: string[] = [];
  if (saavnResult.status === 'rejected') {
    reasons.push(
      saavnResult.reason instanceof Error ? saavnResult.reason.message : 'JioSaavn failed',
    );
  }
  if (youtubeResult.status === 'rejected') {
    reasons.push(
      youtubeResult.reason instanceof Error ? youtubeResult.reason.message : 'YouTube failed',
    );
  }
  throw new Error(reasons.join(' · ') || 'No playable tracks returned from either music engine.');
}

export async function fetchExploreFeed(mood: MoodFilter): Promise<SearchResult> {
  const query = getMoodQuery(mood);
  return searchMusic(query, 'all', mood);
}

async function tryTier2CrossSourceMatch(
  track: Track,
  quality: AudioQuality,
  excludeUrls: Set<string>,
): Promise<ResolvedStream | null> {
  const cleanTitle = cleanTrackTitleForMatch(track.title);
  const cleanArtist = cleanArtistNameForMatch(track.artist);
  if (!cleanTitle) return null;

  const queries = Array.from(
    new Set(
      [
        cleanArtist && cleanArtist.toLowerCase() !== 'youtube music'
          ? `${cleanTitle} ${cleanArtist}`.trim()
          : cleanTitle,
        cleanTitle,
      ].filter(Boolean),
    ),
  );

  for (const query of queries) {
    try {
      const candidates = await searchJioSaavn(query, undefined, 5);
      for (const candidate of candidates) {
        if (!isCrossSourceMatch(track, candidate)) continue;
        const remaining = (candidate.streamVariants || []).filter(
          (v) => v.url && !excludeUrls.has(v.url),
        );
        const chosen = selectBestStreamVariant(remaining, quality);
        if (chosen?.url) {
          return {
            url: chosen.url,
            mimeType: chosen.mimeType || 'audio/mp4',
            bitrateLabel: `${chosen.quality} · Smart HQ Match`,
          };
        }
      }
    } catch {
      // Continue cleanly to next query or Tier 3
    }
  }

  return null;
}

async function resolveYouTubeAudioStream(
  videoId: string,
  quality: AudioQuality,
  excludeUrls: Set<string> = new Set(),
): Promise<ResolvedStream> {
  const errors: string[] = [];

  // Tier 3A: Multi-Instance Invidious /api/v1/videos/{videoId} (5s timeout per server)
  for (const baseUrl of getOrderedHosts(INVIDIOUS_INSTANCES, failedYoutubeStreamHosts)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), INSTANCE_TIMEOUT_MS);
    try {
      const res = await fetch(`${baseUrl}/api/v1/videos/${encodeURIComponent(videoId)}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        errors.push(`${new URL(baseUrl).host} HTTP ${res.status}`);
        failedYoutubeStreamHosts.set(baseUrl, Date.now());
        continue;
      }

      const data = (await res.json()) as InvidiousVideoResponse;
      const adaptive = Array.isArray(data.adaptiveFormats) ? data.adaptiveFormats : [];
      const audioOnly: PipedAudioStream[] = adaptive
        .filter(
          (f) =>
            f.url &&
            !excludeUrls.has(f.url) &&
            (f.type?.includes('audio/mp4') || f.type?.includes('audio/webm')),
        )
        .map((f) => ({
          url: f.url as string,
          mimeType: f.type,
          bitrate: Number(f.bitrate || 0),
          quality: f.audioQuality,
        }));

      const chosen = selectBestAudioStream(audioOnly, quality);
      if (chosen?.url) {
        failedYoutubeStreamHosts.delete(baseUrl);
        const kbps = chosen.bitrate
          ? `${Math.round(chosen.bitrate / 1000)} kbps`
          : 'HQ';
        return {
          url: chosen.url,
          mimeType: chosen.mimeType || 'audio/mp4',
          bitrateLabel: `${kbps} · Global HQ`,
        };
      }
      errors.push(`${new URL(baseUrl).host} returned no adaptive audio`);
    } catch (err) {
      errors.push(
        `${new URL(baseUrl).host}: ${err instanceof Error ? err.message : 'Network error'}`,
      );
      failedYoutubeStreamHosts.set(baseUrl, Date.now());
    } finally {
      window.clearTimeout(timer);
    }
  }

  // Tier 3B: Multi-Instance Piped /streams/{videoId} fallback (5s timeout per server)
  for (const baseUrl of getOrderedHosts(PIPED_INSTANCES, failedYoutubeStreamHosts)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), INSTANCE_TIMEOUT_MS);
    try {
      const res = await fetch(`${baseUrl}/streams/${encodeURIComponent(videoId)}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        errors.push(`${new URL(baseUrl).host} HTTP ${res.status}`);
        failedYoutubeStreamHosts.set(baseUrl, Date.now());
        continue;
      }

      const data = (await res.json()) as PipedStreamResponse;
      const streams = (Array.isArray(data.audioStreams) ? data.audioStreams : []).filter(
        (s) => s.url && !excludeUrls.has(s.url),
      );
      const chosen = selectBestAudioStream(streams, quality);
      if (chosen?.url) {
        failedYoutubeStreamHosts.delete(baseUrl);
        const kbps = chosen.bitrate
          ? `${Math.round(chosen.bitrate / 1000)} kbps`
          : chosen.quality || 'HQ';
        const formatTag =
          chosen.format?.includes('OPUS') || chosen.mimeType?.includes('webm')
            ? 'OPUS'
            : 'M4A';
        return {
          url: chosen.url,
          mimeType: chosen.mimeType || 'audio/mp4',
          bitrateLabel: `${kbps} · ${formatTag}`,
        };
      }
      errors.push(`${new URL(baseUrl).host} returned no audio streams`);
    } catch (err) {
      errors.push(
        `${new URL(baseUrl).host}: ${err instanceof Error ? err.message : 'Network error'}`,
      );
      failedYoutubeStreamHosts.set(baseUrl, Date.now());
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw new Error(`Unable to resolve audio stream (${errors.join('; ')})`);
}

export async function resolveTrackAudioStream(
  track: Track,
  quality: AudioQuality = 'high',
  excludeUrls: Set<string> = new Set(),
): Promise<ResolvedStream> {
  // Tier 1: Direct HQ Stream from JioSaavn
  if (track.source === 'jiosaavn' && track.streamVariants?.length) {
    const remaining = track.streamVariants.filter((v) => !excludeUrls.has(v.url));
    const chosen = selectBestStreamVariant(remaining, quality);
    if (chosen) {
      return {
        url: chosen.url,
        mimeType: chosen.mimeType || 'audio/mp4',
        bitrateLabel: `${chosen.quality} · HQ Direct`,
      };
    }

    // If direct JioSaavn variants were excluded after failure, fall back to YouTube stream
    const ytFallback = await searchYouTubeMusic(
      `${cleanTrackTitleForMatch(track.title)} ${cleanArtistNameForMatch(track.artist)}`,
      undefined,
      3,
    );
    if (ytFallback[0]) {
      return resolveYouTubeAudioStream(ytFallback[0].id, quality, excludeUrls);
    }
    throw new Error(`No stream URL available for "${track.title}".`);
  }

  // Tier 2: Smart Cross-Source Audio Match (Global/YouTube -> Reliable JioSaavn 320kbps MP4)
  const crossSource = await tryTier2CrossSourceMatch(track, quality, excludeUrls);
  if (crossSource) {
    return crossSource;
  }

  // Tier 3: Multi-Instance Invidious + Piped Fallback
  return resolveYouTubeAudioStream(track.id, quality, excludeUrls);
}

export async function fetchTrackAudioBlob(
  track: Track,
  quality: AudioQuality = 'high',
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; mimeType: string }> {
  const excluded = new Set<string>();
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const stream = await resolveTrackAudioStream(track, quality, excluded);
    excluded.add(stream.url);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35000);
    try {
      onProgress?.(2);
      const res = await fetch(stream.url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Download failed with HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || stream.mimeType || 'audio/mp4';
      const contentLengthHeader = res.headers.get('content-length');
      const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

      let blob: Blob;
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.byteLength;
            if (totalBytes > 0) {
              const pct = Math.min(99, Math.max(5, Math.round((receivedBytes / totalBytes) * 100)));
              onProgress?.(pct);
            } else {
              // Indeterminate smooth ramp capped below 95%
              const estPct = Math.min(92, Math.round(12 + Math.log10(1 + receivedBytes / 65536) * 35));
              onProgress?.(estPct);
            }
          }
        }

        blob = new Blob(chunks, { type: contentType });
      } else {
        blob = await res.blob();
      }

      if (blob.size < 1024) {
        throw new Error('Downloaded audio file was empty or invalid');
      }

      onProgress?.(100);
      return {
        blob,
        mimeType: blob.type || contentType,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Download failed');
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastError || new Error(`Could not download "${track.title}"`);
}

export async function fetchLyricsForTrack(track: Track): Promise<{
  lines: LyricLine[];
  isSynced: boolean;
}> {
  const primaryArtist = track.artist.split(',')[0].split('·')[0].trim();

  // 1. Direct exact lookup on LRCLIB
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://lrclib.net/api/get?track_name=${encodeURIComponent(track.title)}&artist_name=${encodeURIComponent(primaryArtist)}`,
      { signal: controller.signal },
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
      const raw = data.syncedLyrics || data.plainLyrics || '';
      const lines = parseSyncedLyrics(raw);
      if (lines.length > 0) {
        return {
          lines,
          isSynced: Boolean(data.syncedLyrics) && lines.some((l) => l.time !== null),
        };
      }
    }
  } catch {
    // Fall through to LRCLIB search endpoint
  }

  // 2. Fallback fuzzy search on LRCLIB
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const cleanTitle = track.title.replace(/\s*\(.*?\)\s*|\[.*?\]/g, ' ').trim();
    const res = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${primaryArtist}`)}`,
      { signal: controller.signal },
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const results = (await res.json()) as Array<{
        syncedLyrics?: string;
        plainLyrics?: string;
      }>;
      if (Array.isArray(results)) {
        const match = results.find((r) => r.syncedLyrics) || results.find((r) => r.plainLyrics);
        if (match) {
          const raw = match.syncedLyrics || match.plainLyrics || '';
          const lines = parseSyncedLyrics(raw);
          if (lines.length > 0) {
            return {
              lines,
              isSynced: Boolean(match.syncedLyrics) && lines.some((l) => l.time !== null),
            };
          }
        }
      }
    }
  } catch {
    // No lyrics found
  }

  return { lines: [], isSynced: false };
}

const lyricsTranslationCache = new Map<string, LyricLine[]>();

export async function translateLyricsLines(
  trackId: string,
  lines: LyricLine[],
  targetLang: Exclude<LyricsLanguageMode, 'original' | 'romanized'>,
): Promise<LyricLine[]> {
  if (lines.length === 0) return [];

  const detectedScript = detectLyricsScript(lines);
  const sourceLang = scriptToIsoLang(detectedScript);
  if (sourceLang === targetLang) {
    return lines;
  }

  const cacheKey = `${trackId}:${targetLang}:${lines.length}`;
  const cached = lyricsTranslationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  // Deduplicate repeated lines (chorus lines repeat often) and batch by <= 420 raw chars
  const uniqueTexts = Array.from(new Set(lines.map((l) => l.text.trim()).filter(Boolean)));
  const batches: string[][] = [];
  let currentBatch: string[] = [];
  let currentCharLen = 0;

  for (const text of uniqueTexts) {
    const lineLen = text.length + 1;
    if (
      currentBatch.length > 0 &&
      (currentCharLen + lineLen > 420 || currentBatch.length >= 12)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentCharLen = 0;
    }
    currentBatch.push(text);
    currentCharLen += lineLen;
  }
  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  const translatedByOriginal = new Map<string, string>();
  const CONCURRENCY = 2;

  for (let start = 0; start < batches.length; start += CONCURRENCY) {
    const slice = batches.slice(start, start + CONCURRENCY);
    await Promise.all(
      slice.map(async (batch) => {
        const joined = batch.join('\n');
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 7000);
        try {
          const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(joined)}&langpair=${encodeURIComponent(`${sourceLang}|${targetLang}`)}`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) {
            throw new Error(`Translation service HTTP ${res.status}`);
          }
          const data = (await res.json()) as {
            responseStatus?: number;
            responseData?: { translatedText?: string };
          };
          if (data.responseStatus && data.responseStatus !== 200) {
            throw new Error('Lyrics translation limit reached temporarily');
          }
          const translatedText = decodeHtmlEntities(
            data.responseData?.translatedText || '',
          );
          const splitLines = translatedText
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);

          for (let i = 0; i < batch.length; i++) {
            translatedByOriginal.set(batch[i], splitLines[i] || batch[i]);
          }
        } finally {
          window.clearTimeout(timer);
        }
      }),
    );
  }

  const translatedAll = lines.map((line) => ({
    time: line.time,
    text: translatedByOriginal.get(line.text.trim()) || line.text,
  }));

  if (translatedAll.length > 0) {
    lyricsTranslationCache.set(cacheKey, translatedAll);
  }
  return translatedAll;
}
