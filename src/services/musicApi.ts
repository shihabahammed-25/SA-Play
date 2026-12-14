import type {
  AudioQuality,
  ExploreShelvesData,
  HomeCommunityPlaylist,
  HomeMoodGenreCard,
  LyricLine,
  LyricsLanguageMode,
  MoodFilter,
  MusicSourceMode,
  PipedAudioStream,
  RichSearchResult,
  SearchAlbumItem,
  SearchArtistItem,
  SearchAutocompleteResult,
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
  detectTrackRegionAndSeedQueries,
  diversifyTracksByArtist,
  extractVideoId,
  getMoodQuery,
  getPrimaryArtistKey,
  getTrackDedupeKey,
  isCrossSourceMatch,
  mergeDualEngineTracks,
  parseQualityKbps,
  parseSyncedLyrics,
  pickUnlimitedDiscoveryQueries,
  selectBestAudioStream,
  selectBestStreamVariant,
  shuffleArray,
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
  videoStreams?: Array<{
    url?: string;
    format?: string;
    quality?: string;
    mimeType?: string;
    videoOnly?: boolean;
  }>;
}

interface InvidiousVideoResponse {
  adaptiveFormats?: Array<{
    url?: string;
    type?: string;
    bitrate?: string | number;
    audioQuality?: string;
  }>;
  formatStreams?: Array<{
    url?: string;
    type?: string;
    qualityLabel?: string;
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

export interface ResolvedMusicVideo {
  videoId?: string;
  dailymotionId?: string;
  directVideoUrl?: string;
  title: string;
  sourceLabel: string;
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
  filter: 'music_songs' | 'videos' = 'music_songs',
): Promise<Track[]> {
  const errors: string[] = [];

  for (const baseUrl of getOrderedHosts(PIPED_INSTANCES, failedYoutubeSearchHosts)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), INSTANCE_TIMEOUT_MS);
    try {
      const res = await fetch(
        `${baseUrl}/search?q=${encodeURIComponent(query)}&filter=${filter}`,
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
        .map((it) => {
          const vid = extractVideoId(it.url as string);
          return {
            id: vid,
            videoId: vid,
            isVideo: filter === 'videos',
            title: decodeHtmlEntities(it.title as string),
            artist: decodeHtmlEntities(it.uploaderName || 'YouTube Music'),
            duration:
              typeof it.duration === 'number' && it.duration > 0 ? it.duration : 200,
            thumbnail: it.thumbnail || '',
            source: 'youtube' as const,
            mood: mood && mood !== 'All' ? mood : undefined,
          };
        })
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
            videoId: it.videoId as string,
            isVideo: filter === 'videos',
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
    const tracks = await searchYouTubeMusic(effectiveQuery, mood, 12, 'music_songs');
    return { tracks, sourceLabel: 'Global (YouTube)' };
  }

  const [saavnResult, youtubeResult] = await Promise.allSettled([
    searchJioSaavn(effectiveQuery, mood, 10),
    searchYouTubeMusic(effectiveQuery, mood, 10, 'music_songs'),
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

interface ItunesMusicVideoItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
}

interface DailymotionVideoItem {
  id?: string;
  title?: string;
  duration?: number;
  thumbnail_720_url?: string;
  'owner.screenname'?: string;
}

export async function searchItunesMusicVideos(
  query: string,
  limit = 8,
  mood?: MoodFilter,
): Promise<Track[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=musicVideo&limit=${limit}`,
      { signal: controller.signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesMusicVideoItem[] };
    const results = Array.isArray(data.results) ? data.results : [];
    return results
      .filter((item) => item.trackId && item.trackName && item.previewUrl)
      .map((item): Track => ({
        id: `itunes_mv_${item.trackId}`,
        title: decodeHtmlEntities(item.trackName as string),
        artist: decodeHtmlEntities(item.artistName || 'Official Music Video'),
        duration:
          typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
            ? Math.round(item.trackTimeMillis / 1000)
            : 210,
        thumbnail: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
        source: 'youtube',
        album: item.collectionName ? decodeHtmlEntities(item.collectionName) : undefined,
        directVideoUrl: item.previewUrl,
        isVideo: true,
        mood: mood && mood !== 'All' ? mood : undefined,
      }))
      .slice(0, limit);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchDailymotionVideos(
  query: string,
  limit = 6,
  mood?: MoodFilter,
): Promise<Track[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.dailymotion.com/videos?search=${encodeURIComponent(
        query,
      )}&limit=${limit}&fields=id,title,duration,thumbnail_720_url,owner.screenname`,
      { signal: controller.signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { list?: DailymotionVideoItem[] };
    const list = Array.isArray(data.list) ? data.list : [];
    return list
      .filter((item) => item.id && item.title)
      .map((item): Track => ({
        id: `dm_${item.id}`,
        dailymotionId: item.id,
        title: decodeHtmlEntities(item.title as string),
        artist: decodeHtmlEntities(item['owner.screenname'] || 'Music Video'),
        duration:
          typeof item.duration === 'number' && item.duration > 0 ? item.duration : 210,
        thumbnail: item.thumbnail_720_url || '',
        source: 'youtube',
        isVideo: true,
        mood: mood && mood !== 'All' ? mood : undefined,
      }))
      .slice(0, limit);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchMusicRich(
  query: string,
  sourceMode: MusicSourceMode = 'all',
): Promise<RichSearchResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { tracks: [], videos: [], albums: [], artists: [], sourceLabel: '' };
  }

  const [musicRes, itunesVidRes, ytVidRes] = await Promise.allSettled([
    searchMusic(trimmed, sourceMode, 'All'),
    searchItunesMusicVideos(trimmed, 6, 'All').catch(() => []),
    sourceMode === 'jiosaavn'
      ? Promise.resolve([])
      : searchYouTubeMusic(`${trimmed} official music video`, 'All', 6, 'videos').catch(() => []),
  ]);

  const rawTracks = musicRes.status === 'fulfilled' ? musicRes.value.tracks : [];
  const sourceLabel = musicRes.status === 'fulfilled' ? musicRes.value.sourceLabel : 'Search';
  const itunesVideos = itunesVidRes.status === 'fulfilled' ? itunesVidRes.value : [];
  const ytVideos = ytVidRes.status === 'fulfilled' ? ytVidRes.value : [];

  if (musicRes.status === 'rejected' && itunesVideos.length === 0 && ytVideos.length === 0) {
    throw musicRes.reason;
  }

  // Deduplicate repeated identical copies returned by dual-engine search
  const seenSearchKeys = new Set<string>();
  const tracks: Track[] = [];
  for (const t of rawTracks) {
    const exactTitleKey = cleanTrackTitleForMatch(t.title).toLowerCase();
    const artistKey = getPrimaryArtistKey(t.artist);
    const key = `${exactTitleKey}::${artistKey}`;
    if (seenSearchKeys.has(key)) continue;
    seenSearchKeys.add(key);
    tracks.push(t);
  }

  // Extract unique Albums carousel from returned tracks
  const albumMap = new Map<string, SearchAlbumItem>();
  for (const t of tracks) {
    if (t.album && t.album.trim().length > 1) {
      const key = t.album.toLowerCase();
      if (!albumMap.has(key)) {
        albumMap.set(key, {
          id: `alb_${key.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`,
          title: t.album,
          artist: cleanArtistNameForMatch(t.artist) || t.artist,
          thumbnail: t.thumbnail,
          query: `${t.album} ${cleanArtistNameForMatch(t.artist)}`.trim(),
        });
      }
    }
  }

  // Extract unique Artists carousel from returned tracks
  const artistMap = new Map<string, SearchArtistItem>();
  for (const t of tracks) {
    const primary = cleanArtistNameForMatch(t.artist);
    const key = getPrimaryArtistKey(primary);
    if (primary && key !== 'unknown' && !artistMap.has(key)) {
      artistMap.set(key, {
        id: `art_${key.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`,
        name: primary,
        thumbnail: t.thumbnail,
        subtitle: t.source === 'jiosaavn' ? 'Artist · HQ Direct' : 'Artist · Global',
      });
    }
  }

  const combinedVideos: Track[] = [];
  const seenVideoKeys = new Set<string>();
  for (const v of [...itunesVideos, ...ytVideos]) {
    const vKey = `${cleanTrackTitleForMatch(v.title).toLowerCase()}::${getPrimaryArtistKey(v.artist)}`;
    if (seenVideoKeys.has(vKey)) continue;
    seenVideoKeys.add(vKey);
    combinedVideos.push(v);
  }

  const fallbackVideos =
    combinedVideos.length > 0
      ? combinedVideos
      : tracks
          .filter((t) => t.source === 'youtube')
          .slice(0, 6)
          .map((t) => ({ ...t, videoId: t.videoId || t.id, isVideo: true }));

  return {
    tracks,
    videos: fallbackVideos.slice(0, 10),
    albums: Array.from(albumMap.values()).slice(0, 8),
    artists: Array.from(artistMap.values()).slice(0, 8),
    sourceLabel,
  };
}

export async function resolveMusicVideoForTrack(
  track: Track,
): Promise<ResolvedMusicVideo> {
  const cleanTitle = cleanTrackTitleForMatch(track.title);
  const cleanArtist = cleanArtistNameForMatch(track.artist);
  const searchQuery = `${cleanTitle} ${cleanArtist}`.trim();

  let directVideoUrl = track.directVideoUrl;
  let dailymotionId = track.dailymotionId;
  let videoId =
    track.videoId ||
    (track.source === 'youtube' &&
    !track.id.startsWith('itunes_mv_') &&
    !track.id.startsWith('dm_')
      ? track.id
      : '');
  let title = track.title;

  // Query missing real video sources in parallel (Direct iTunes HD M4V + Dailymotion + YouTube)
  const [itunesRes, dmRes, ytRes] = await Promise.allSettled([
    directVideoUrl
      ? Promise.resolve<Track[]>([])
      : searchItunesMusicVideos(searchQuery, 4).catch(() => []),
    dailymotionId
      ? Promise.resolve<Track[]>([])
      : searchDailymotionVideos(searchQuery, 3).catch(() => []),
    videoId
      ? Promise.resolve<Track[]>([])
      : searchYouTubeMusic(`${searchQuery} official music video`, undefined, 3, 'videos').catch(
          () => [],
        ),
  ]);

  if (!directVideoUrl && itunesRes.status === 'fulfilled' && itunesRes.value[0]?.directVideoUrl) {
    directVideoUrl = itunesRes.value[0].directVideoUrl;
    if (!title) title = itunesRes.value[0].title;
  }

  if (!dailymotionId && dmRes.status === 'fulfilled' && dmRes.value[0]?.dailymotionId) {
    dailymotionId = dmRes.value[0].dailymotionId;
  }

  if (!videoId && ytRes.status === 'fulfilled' && ytRes.value[0]) {
    videoId = ytRes.value[0].videoId || ytRes.value[0].id;
    if (!directVideoUrl) title = ytRes.value[0].title;
  }

  // Opportunistic Invidious progressive MP4 lookup only when no direct iTunes M4V was found
  if (videoId && !directVideoUrl) {
    for (const baseUrl of getOrderedHosts(INVIDIOUS_INSTANCES, failedYoutubeStreamHosts).slice(0, 1)) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 1800);
      try {
        const res = await fetch(`${baseUrl}/api/v1/videos/${encodeURIComponent(videoId)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as InvidiousVideoResponse;
          const progressive = (data.formatStreams || []).find(
            (f) => f.url && f.type?.includes('video/mp4'),
          );
          if (progressive?.url) {
            directVideoUrl = progressive.url;
            break;
          }
        }
      } catch {
        // Ignore & fall back to Dailymotion / YouTube embed
      } finally {
        window.clearTimeout(timer);
      }
    }
  }

  if (!directVideoUrl && !dailymotionId && !videoId) {
    throw new Error(`No music video found for "${track.title}".`);
  }

  const sourceLabel = directVideoUrl
    ? 'Direct HD Video'
    : dailymotionId
      ? 'Dailymotion Video'
      : 'YouTube Embed';

  return { videoId: videoId || undefined, dailymotionId, directVideoUrl, title, sourceLabel };
}

const HOME_MOOD_CARDS: HomeMoodGenreCard[] = [
  { id: 'relax', title: 'Relax & Chill', subtitle: 'Lo-fi, soft acoustic & rain vibes', query: 'Chill Lo-Fi Acoustic Melodies', accentHex: '#2DD4BF' },
  { id: 'workout', title: 'Workout & Cardio', subtitle: 'High-BPM gym & running anthems', query: 'Workout Gym High Energy Hits', accentHex: '#FB7185' },
  { id: 'romance', title: 'Romance & Duets', subtitle: 'Warm love songs across Bangla, Hindi & Global', query: 'Romantic Love Songs Hindi Bangla English', accentHex: '#F472B6' },
  { id: 'focus', title: 'Focus & Deep Work', subtitle: 'Instrumental beats & study electronics', query: 'Deep Focus Instrumental Study Beats', accentHex: '#60A5FA' },
  { id: 'bangla', title: 'Dhaka Indie Rock', subtitle: 'Meghdol, Artcell, Shironamhin & Coke Studio', query: 'Meghdol Shironamhin Coke Studio Bangla', accentHex: '#34D399' },
  { id: 'classic', title: 'Classic Evergreen', subtitle: '90s & 2000s timeless favorites', query: '90s Evergreen Classics Hits', accentHex: '#FBBF24' },
];

async function fetchDiverseShelfPool(
  queries: string[],
  maxPerArtist: number,
  limit: number,
  mood?: MoodFilter,
): Promise<Track[]> {
  const settled = await Promise.allSettled(
    queries.map((q) => searchMusic(q, 'all', mood ?? 'All').then((r) => r.tracks)),
  );
  const raw: Track[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      raw.push(...res.value);
    }
  }
  return diversifyTracksByArtist(raw, {
    maxPerArtist,
    limit,
    shuffle: true,
  });
}

async function fetchRealHomeMusicVideos(queries: string[], mood: MoodFilter): Promise<Track[]> {
  const [itunesResults, dmResults, ytResults] = await Promise.allSettled([
    Promise.allSettled(queries.slice(0, 2).map((q) => searchItunesMusicVideos(q, 5, mood))),
    searchDailymotionVideos(`${queries[0]} official music video`, 4, mood),
    searchYouTubeMusic(`${queries[0]} official music video`, mood, 5, 'videos').catch(() => []),
  ]);

  const pool: Track[] = [];
  if (itunesResults.status === 'fulfilled') {
    for (const item of itunesResults.value) {
      if (item.status === 'fulfilled') pool.push(...item.value);
    }
  }
  if (dmResults.status === 'fulfilled') {
    pool.push(...dmResults.value);
  }
  if (ytResults.status === 'fulfilled') {
    pool.push(...ytResults.value);
  }

  return diversifyTracksByArtist(pool, { maxPerArtist: 1, limit: 10, shuffle: false });
}

export async function fetchMultiShelfExploreFeed(
  mood: MoodFilter,
  _seedNonce = 0,
): Promise<ExploreShelvesData> {
  if (mood !== 'All') {
    const moodQueryMap: Record<Exclude<MoodFilter, 'All'>, string[]> = {
      Relax: ['Chill Lo-Fi Acoustic', 'Anuv Jain', 'Minar Rahman', 'Cigarettes After Sex'],
      Energize: ['The Weeknd Blinding Lights', 'Dua Lipa', 'Pritom Hasan', 'Badshah'],
      'Feel good': ['Coldplay', 'Ed Sheeran', 'Bruno Mars', 'Coke Studio Bangla'],
      Party: ['Global Dance Party Hits', 'Pritam Dance Hits', 'Pitbull', 'Dua Lipa'],
      Workout: ['High Energy Workout Hits', 'Eminem', 'Imagine Dragons', 'Workout Gym Bass'],
      Romance: ['Arijit Singh Love Songs', 'Atif Aslam', 'Tahsan', 'Ed Sheeran Perfect'],
      Commute: ['Indie Road Trip Hits', 'Meghdol', 'Post Malone', 'Lord Huron'],
      Sad: ['Tom Odell Another Love', 'Arijit Singh Sad', 'Odd Signature', 'Lewis Capaldi'],
      Focus: ['Lo-Fi Study Beats', 'Instrumental Piano Ambient', 'Chillhop Focus'],
    };

    const queries = shuffleArray(moodQueryMap[mood]);
    const [poolA, poolB, poolC, videosRes] = await Promise.all([
      fetchDiverseShelfPool(queries.slice(0, 2), 1, 12, mood),
      fetchDiverseShelfPool(queries.slice(2), 1, 12, mood),
      fetchDiverseShelfPool([`${mood} Bangla Hindi`, queries[0]], 1, 10, mood),
      fetchRealHomeMusicVideos([queries[0], `${mood} music`], mood),
    ]);

    const combined = diversifyTracksByArtist([...poolA, ...poolB, ...poolC], {
      maxPerArtist: 1,
      limit: 24,
    });
    if (combined.length === 0) {
      throw new Error(`Could not load ${mood} tracks from music sources.`);
    }

    const playlists: HomeCommunityPlaylist[] = [
      {
        id: `pl_${mood}_1`,
        title: `${mood} Essential Mix`,
        subtitle: `${poolA.slice(0, 3).map((t) => cleanArtistNameForMatch(t.artist)).join(', ')}`,
        curator: 'SA Play Editorial',
        coverArt: poolA[0]?.thumbnail || combined[0]?.thumbnail || '',
        tracks: poolA.slice(0, 10),
      },
      {
        id: `pl_${mood}_2`,
        title: `Deep ${mood} Sessions`,
        subtitle: `${poolB.slice(0, 3).map((t) => cleanArtistNameForMatch(t.artist)).join(', ')}`,
        curator: 'Community Picks',
        coverArt: poolB[0]?.thumbnail || combined[1]?.thumbnail || '',
        tracks: poolB.slice(0, 10),
      },
      {
        id: `pl_${mood}_3`,
        title: `${mood} Late Hours Radio`,
        subtitle: `${poolC.slice(0, 3).map((t) => cleanArtistNameForMatch(t.artist)).join(', ')}`,
        curator: 'Auto Radio',
        coverArt: poolC[0]?.thumbnail || combined[2]?.thumbnail || '',
        tracks: poolC.slice(0, 10),
      },
    ].filter((pl) => pl.tracks.length > 0);

    return {
      speedDial: combined.slice(0, 9),
      trendingPlaylists: playlists,
      newMusicVideos: videosRes.slice(0, 8),
      moodsAndGenres: HOME_MOOD_CARDS,
      banglaSpotlight: poolC.slice(0, 10),
      hindiSufiHits: poolB.slice(0, 10),
      workoutCardio: poolA.slice(0, 10),
      classicHits: poolB.slice(0, 10),
    };
  }

  const banglaQueries = shuffleArray([
    'Meghdol',
    'Odd Signature',
    'Coke Studio Bangla',
    'Shironamhin',
    'Tahsan',
  ]).slice(0, 2);
  const hindiQueries = shuffleArray([
    'Arijit Singh',
    'Atif Aslam',
    'Pritam',
    'Coke Studio Pakistan',
    'Vishal Mishra',
  ]).slice(0, 2);
  const globalQueries = shuffleArray([
    'The Weeknd',
    'Coldplay',
    'Billie Eilish',
    'Ed Sheeran',
    'Dua Lipa',
    'Bruno Mars',
    'Hozier',
  ]).slice(0, 3);
  const workoutQueries = ['High Energy Workout Hits', 'Imagine Dragons'];
  const classicQueries = ['90s Evergreen Hindi Classics', 'Queen Coldplay Classics'];
  const acousticQueries = shuffleArray(['Anuv Jain', 'Tom Odell', 'Kodaline', 'Lord Huron']).slice(0, 2);
  const multilingualQueries = shuffleArray(['BTS', 'Bad Bunny', 'Amr Diab', 'Fujii Kaze']).slice(0, 2);
  const sufiQueries = ['Rahat Fateh Ali Khan', 'Coke Studio Pakistan'];

  const [
    banglaRes,
    hindiRes,
    globalRes,
    workoutRes,
    classicRes,
    acousticRes,
    multilingualRes,
    sufiRes,
    videosRes,
  ] = await Promise.allSettled([
    fetchDiverseShelfPool(banglaQueries, 1, 10, 'Relax'),
    fetchDiverseShelfPool(hindiQueries, 1, 10, 'Romance'),
    fetchDiverseShelfPool(globalQueries, 1, 12, 'Feel good'),
    fetchDiverseShelfPool(workoutQueries, 1, 10, 'Workout'),
    fetchDiverseShelfPool(classicQueries, 1, 10, 'Commute'),
    fetchDiverseShelfPool(acousticQueries, 1, 10, 'Sad'),
    fetchDiverseShelfPool(multilingualQueries, 1, 10, 'Party'),
    fetchDiverseShelfPool(sufiQueries, 1, 10, 'Focus'),
    fetchRealHomeMusicVideos(['The Weeknd Blinding Lights', 'Coldplay Hymn for the Weekend'], 'All'),
  ]);

  const banglaTracks = banglaRes.status === 'fulfilled' ? banglaRes.value : [];
  const hindiTracks = hindiRes.status === 'fulfilled' ? hindiRes.value : [];
  const globalTracks = globalRes.status === 'fulfilled' ? globalRes.value : [];
  const workoutCardio = workoutRes.status === 'fulfilled' ? workoutRes.value : [];
  const classicHits = classicRes.status === 'fulfilled' ? classicRes.value : [];
  const acousticTracks = acousticRes.status === 'fulfilled' ? acousticRes.value : [];
  const multilingualTracks = multilingualRes.status === 'fulfilled' ? multilingualRes.value : [];
  const sufiTracks = sufiRes.status === 'fulfilled' ? sufiRes.value : [];
  const newMusicVideos = videosRes.status === 'fulfilled' ? videosRes.value : [];

  const allCombined = [
    ...banglaTracks,
    ...hindiTracks,
    ...globalTracks,
    ...workoutCardio,
    ...classicHits,
  ];

  if (allCombined.length === 0) {
    throw new Error('Unable to fetch live recommendations from music engines.');
  }

  const speedDialCandidates = diversifyTracksByArtist(
    [
      ...banglaTracks.slice(0, 4),
      ...hindiTracks.slice(0, 4),
      ...globalTracks.slice(0, 5),
      ...classicHits.slice(0, 4),
    ],
    { maxPerArtist: 1, excludeEdits: true, limit: 16 },
  );
  const seenSpeedDialThumbs = new Set<string>();
  const speedDial: Track[] = [];
  for (const t of speedDialCandidates) {
    const thumbKey = (t.thumbnail || '').split('?')[0];
    if (thumbKey && seenSpeedDialThumbs.has(thumbKey)) continue;
    if (thumbKey) seenSpeedDialThumbs.add(thumbKey);
    speedDial.push(t);
    if (speedDial.length >= 9) break;
  }
  void getTrackDedupeKey;

  const trendingPlaylists: HomeCommunityPlaylist[] = [
    {
      id: 'cp_bangla_indie',
      title: 'Dhaka Indie & Folk Radio',
      subtitle: 'Meghdol, Odd Signature, Shironamhin & Coke Studio Bangla',
      curator: 'SA Play Community',
      coverArt: banglaTracks[0]?.thumbnail || speedDial[0]?.thumbnail || '',
      tracks: banglaTracks,
    },
    {
      id: 'cp_south_asia',
      title: 'Soulful Bollywood & Sufi',
      subtitle: 'Arijit Singh, Atif Aslam, Pritam & Vishal Mishra',
      curator: 'Curated Mix',
      coverArt: hindiTracks[0]?.thumbnail || speedDial[1]?.thumbnail || '',
      tracks: hindiTracks,
    },
    {
      id: 'cp_global_top',
      title: 'Global Pop & Indie Wave',
      subtitle: 'The Weeknd, Coldplay, Billie Eilish, Hozier & Dua Lipa',
      curator: 'Global Charts',
      coverArt: globalTracks[0]?.thumbnail || speedDial[2]?.thumbnail || '',
      tracks: globalTracks,
    },
    {
      id: 'cp_cardio_boost',
      title: 'Cardio & Gym Pulse',
      subtitle: 'High-energy beats for intense training',
      curator: 'Workout Club',
      coverArt: workoutCardio[0]?.thumbnail || speedDial[3]?.thumbnail || '',
      tracks: workoutCardio,
    },
    {
      id: 'cp_evergreen',
      title: 'Evergreen Gold Archive',
      subtitle: 'Timeless classics that never age',
      curator: 'Retro Archive',
      coverArt: classicHits[0]?.thumbnail || speedDial[4]?.thumbnail || '',
      tracks: classicHits,
    },
    {
      id: 'cp_late_night',
      title: 'Late Night Acoustic & Sad',
      subtitle: 'Anuv Jain, Tom Odell, Kodaline & Lord Huron',
      curator: 'Midnight Club',
      coverArt: acousticTracks[0]?.thumbnail || speedDial[5]?.thumbnail || '',
      tracks: acousticTracks,
    },
    {
      id: 'cp_world_vibes',
      title: 'Arabic, K-Pop & Latin Global',
      subtitle: 'K-Pop, Latin urban & Tokyo city pop mix',
      curator: 'World Stage',
      coverArt: multilingualTracks[0]?.thumbnail || speedDial[6]?.thumbnail || '',
      tracks: multilingualTracks,
    },
    {
      id: 'cp_sufi_coke',
      title: 'Sufi & Coke Studio Sessions',
      subtitle: 'Rahat Fateh Ali Khan & live studio classics',
      curator: 'Acoustic Heritage',
      coverArt: sufiTracks[0]?.thumbnail || speedDial[7]?.thumbnail || '',
      tracks: sufiTracks,
    },
  ].filter((pl) => pl.tracks.length > 0);

  return {
    speedDial,
    trendingPlaylists,
    newMusicVideos: newMusicVideos.slice(0, 8),
    moodsAndGenres: HOME_MOOD_CARDS,
    banglaSpotlight: banglaTracks.slice(0, 10),
    hindiSufiHits: hindiTracks.slice(0, 10),
    workoutCardio: workoutCardio.slice(0, 10),
    classicHits: classicHits.slice(0, 10),
  };
}

export async function fetchUnlimitedExploreBatch(
  mood: MoodFilter,
  page: number,
  seenIds: Set<string>,
  seenTitleKeys: Set<string>,
): Promise<Track[]> {
  const queries = pickUnlimitedDiscoveryQueries(mood, page, 3);
  const settled = await Promise.allSettled(
    queries.map((q) => searchMusic(q, 'all', mood).then((r) => r.tracks)),
  );
  const pool: Track[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      pool.push(...res.value);
    }
  }
  return diversifyTracksByArtist(pool, {
    maxPerArtist: 1,
    limit: 15,
    excludeIds: seenIds,
    excludeTitles: seenTitleKeys,
    excludeEdits: true,
    shuffle: true,
  });
}

export async function fetchSmartRadioBatch(
  seedTrack: Track,
  playedIds: Set<string>,
  playedTitleKeys?: Set<string>,
): Promise<Track[]> {
  const queries = detectTrackRegionAndSeedQueries(seedTrack);
  const settled = await Promise.allSettled(
    queries.map((q) => searchMusic(q, 'all', seedTrack.mood ?? 'All').then((r) => r.tracks)),
  );
  const pool: Track[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      pool.push(...res.value);
    }
  }
  return diversifyTracksByArtist(pool, {
    maxPerArtist: 2,
    limit: 20,
    excludeIds: playedIds,
    excludeTitles: playedTitleKeys,
    seedTrack,
    shuffle: true,
  });
}

function fetchYouTubeSuggestJsonp(query: string): Promise<string[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      resolve([]);
      return;
    }
    const cbName = `__sa_yt_suggest_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        (window as unknown as Record<string, unknown>)[cbName] = undefined;
      }
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve([]);
      }
    }, 2500);

    (window as unknown as Record<string, unknown>)[cbName] = (data: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      try {
        if (Array.isArray(data) && Array.isArray(data[1])) {
          const list = data[1]
            .map((item: unknown) => (Array.isArray(item) ? String(item[0] ?? '') : String(item ?? '')))
            .filter(Boolean)
            .slice(0, 6);
          resolve(list);
          return;
        }
      } catch {
        // Ignore
      }
      resolve([]);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve([]);
    };

    script.src = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(query)}&callback=${cbName}`;
    document.head.appendChild(script);
  });
}

export async function fetchSearchAutocompleteSuggestions(
  query: string,
): Promise<SearchAutocompleteResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { textSuggestions: [], previewTracks: [] };
  }

  const [ytSuggestRes, tracksRes] = await Promise.allSettled([
    fetchYouTubeSuggestJsonp(trimmed),
    searchJioSaavn(trimmed, undefined, 4).catch(() => []),
  ]);

  const ytSuggestions = ytSuggestRes.status === 'fulfilled' ? ytSuggestRes.value : [];
  const mergedTexts = Array.from(
    new Set(ytSuggestions.map((s) => s.trim()).filter(Boolean)),
  ).slice(0, 6);

  const previewTracks = tracksRes.status === 'fulfilled' ? tracksRes.value.slice(0, 4) : [];

  return {
    textSuggestions: mergedTexts,
    previewTracks,
  };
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
      // Continue cleanly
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

  const crossSource = await tryTier2CrossSourceMatch(track, quality, excludeUrls);
  if (crossSource) {
    return crossSource;
  }

  return resolveYouTubeAudioStream(track.videoId || track.id, quality, excludeUrls);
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
    // Fall through
  }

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
