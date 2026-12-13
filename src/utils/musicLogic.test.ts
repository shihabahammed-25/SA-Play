import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_THEMES,
  buildSafeAudioFilename,
  cleanArtistNameForMatch,
  cleanTrackTitleForMatch,
  decodeHtmlEntities,
  EQ_PRESETS,
  extractVideoId,
  formatBytes,
  formatTime,
  getActiveLyricIndex,
  getGreeting,
  getMoodQuery,
  getNextTrackIndex,
  getSeekTargetTime,
  isCrossSourceMatch,
  mergeDualEngineTracks,
  parseQualityKbps,
  parseSyncedLyrics,
  selectBestAudioStream,
  selectBestStreamVariant,
  shouldHandleGlobalPlaybackShortcut,
  userOfflineDbName,
  userStorageKey,
} from './musicLogic';
import type { PipedAudioStream, StreamVariant, Track } from '../types/music';

test('decodeHtmlEntities decodes JioSaavn HTML entities cleanly', () => {
  assert.equal(
    decodeHtmlEntities('Tu Mil Jaaye (From &quot;KING&quot;) &amp; More &#039;26'),
    'Tu Mil Jaaye (From "KING") & More \'26',
  );
});

test('selectBestStreamVariant picks matching quality for JioSaavn variants', () => {
  const variants: StreamVariant[] = [
    { quality: '48kbps', bitrate: 48000, url: 'https://cdn.test/48.mp4' },
    { quality: '160kbps', bitrate: 160000, url: 'https://cdn.test/160.mp4' },
    { quality: '320kbps', bitrate: 320000, url: 'https://cdn.test/320.mp4' },
  ];
  assert.equal(parseQualityKbps('320kbps'), 320000);
  assert.equal(selectBestStreamVariant(variants, 'high')?.url, 'https://cdn.test/320.mp4');
  assert.equal(selectBestStreamVariant(variants, 'medium')?.url, 'https://cdn.test/160.mp4');
  assert.equal(selectBestStreamVariant(variants, 'data-saver')?.url, 'https://cdn.test/48.mp4');
  assert.equal(selectBestStreamVariant([], 'high'), null);
});

test('extractVideoId handles Piped relative watch URLs, full URLs, and raw IDs', () => {
  assert.equal(extractVideoId('/watch?v=jfKfPfyJRdk'), 'jfKfPfyJRdk');
  assert.equal(extractVideoId('https://www.youtube.com/watch?v=5qap5aO4i9A&t=12'), '5qap5aO4i9A');
  assert.equal(extractVideoId('https://youtu.be/DWcJFNfaw9c'), 'DWcJFNfaw9c');
  assert.equal(extractVideoId('abc123XYZ90'), 'abc123XYZ90');
});

test('formatTime handles seconds, minutes, hours, and edge values', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(9), '0:09');
  assert.equal(formatTime(185), '3:05');
  assert.equal(formatTime(3661), '1:01:01');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('formatBytes formats KB and MB cleanly', () => {
  assert.equal(formatBytes(512 * 1024), '512 KB');
  assert.equal(formatBytes(3.5 * 1024 * 1024), '3.5 MB');
});

test('selectBestAudioStream respects quality and prefers m4a/opus codecs', () => {
  const streams: PipedAudioStream[] = [
    { url: 'https://a.test/low', mimeType: 'audio/mp4', bitrate: 48000, format: 'M4A' },
    { url: 'https://a.test/med', mimeType: 'audio/webm', bitrate: 160000, format: 'WEBMA_OPUS' },
    { url: 'https://a.test/high', mimeType: 'audio/mp4', bitrate: 256000, format: 'M4A' },
  ];

  assert.equal(selectBestAudioStream(streams, 'high')?.url, 'https://a.test/high');
  assert.equal(selectBestAudioStream(streams, 'medium')?.url, 'https://a.test/med');
  assert.equal(selectBestAudioStream(streams, 'data-saver')?.url, 'https://a.test/low');
  assert.equal(selectBestAudioStream([], 'high'), null);
});

test('getNextTrackIndex handles sequential, repeat-one, and shuffle modes', () => {
  assert.equal(getNextTrackIndex(0, 5, false, 'off', 'next'), 1);
  assert.equal(getNextTrackIndex(4, 5, false, 'all', 'next'), 0);
  assert.equal(getNextTrackIndex(0, 5, false, 'all', 'prev'), 4);
  assert.equal(getNextTrackIndex(2, 5, false, 'one', 'next'), 2);
  const shuffled = getNextTrackIndex(1, 5, true, 'off', 'next', 0.25);
  assert.notEqual(shuffled, 1);
  assert.ok(shuffled >= 0 && shuffled < 5);
});

test('parseSyncedLyrics and getActiveLyricIndex parse LRC timestamps and track active line', () => {
  const lrc = `
[00:05.00] Rain falls softly on the glass
[00:12.50] Neon shadows drift away
[00:20.00] Midnight echoes stay
`;
  const lines = parseSyncedLyrics(lrc);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].time, 5);
  assert.equal(lines[1].time, 12.5);
  assert.equal(getActiveLyricIndex(lines, 3), -1);
  assert.equal(getActiveLyricIndex(lines, 6), 0);
  assert.equal(getActiveLyricIndex(lines, 15), 1);
  assert.equal(getActiveLyricIndex(lines, 25), 2);
});

test('getGreeting, getMoodQuery, mergeDualEngineTracks, and buildSafeAudioFilename work as expected', () => {
  assert.equal(getGreeting(8), 'Good morning');
  assert.equal(getGreeting(14), 'Good afternoon');
  assert.equal(getGreeting(21), 'Good evening');
  assert.equal(getMoodQuery('All'), 'Global Top Hits 2026');
  assert.equal(getMoodQuery('Bangla Indie'), 'Meghdol Odd Signature Shironamhin');
  assert.equal(getMoodQuery('Hindi & Urdu'), 'Arijit Singh Coke Studio Pakistan');
  assert.equal(getMoodQuery('Chill & Lo-Fi'), 'Chill Lo-Fi Beats');
  assert.equal(getMoodQuery('Latin & Global'), 'Spanish French Pop Hits');

  const saavn: Track[] = [
    { id: 's1', title: 'Track S1', artist: 'A', duration: 200, thumbnail: '', source: 'jiosaavn' },
    { id: 's2', title: 'Track S2', artist: 'B', duration: 200, thumbnail: '', source: 'jiosaavn' },
  ];
  const yt: Track[] = [
    { id: 'y1', title: 'Track Y1', artist: 'C', duration: 200, thumbnail: '', source: 'youtube' },
  ];
  const merged = mergeDualEngineTracks(saavn, yt);
  assert.deepEqual(
    merged.map((t) => t.id),
    ['s1', 'y1', 's2'],
  );

  assert.equal(
    buildSafeAudioFilename('Esho He? / Barsha', 'Shironamhin', 'audio/mp4'),
    'Esho He Barsha - Shironamhin.m4a',
  );
  assert.equal(
    buildSafeAudioFilename('Despacito', 'Luis Fonsi', 'audio/webm'),
    'Despacito - Luis Fonsi.webm',
  );
});

test('user isolation keys, EQ presets, accent themes, and seek target clamping behave strictly', () => {
  assert.equal(userStorageKey('shihab', 'playlists'), 'vespera_user_shihab_playlists');
  assert.equal(userStorageKey('guest', 'playlists'), 'vespera_user_guest_playlists');
  assert.notEqual(userStorageKey('u1', 'liked'), userStorageKey('u2', 'liked'));
  assert.equal(userOfflineDbName('u1'), 'vespera_user_u1_offline_db');
  assert.equal(userOfflineDbName('u2'), 'vespera_user_u2_offline_db');

  assert.equal(EQ_PRESETS['apple-spatial'].bands.length, 5);
  assert.equal(ACCENT_THEMES['apple-rose'].hex, '#FB3758');

  assert.equal(getSeekTargetTime(5, 200, -10), 0);
  assert.equal(getSeekTargetTime(45, 200, 10), 55);
  assert.equal(getSeekTargetTime(195, 200, 10), 200);
});

test('Tier 2 cross-source title cleaning, matching, and keyboard shortcut guards work accurately', () => {
  assert.equal(
    cleanTrackTitleForMatch('Meghdol - Esho Amar Shohore [Official Music Video] (4K) | Label'),
    'Meghdol - Esho Amar Shohore',
  );
  assert.equal(
    cleanTrackTitleForMatch('Tum Hi Ho (Lyric Video) feat. Arijit Singh'),
    'Tum Hi Ho',
  );
  assert.equal(cleanArtistNameForMatch('Arijit Singh - Topic'), 'Arijit Singh');
  assert.equal(cleanArtistNameForMatch('LuisFonsiVEVO'), 'LuisFonsi');

  assert.equal(
    isCrossSourceMatch(
      { title: 'Arijit Singh - Kesariya (Official Video)', artist: 'SonyMusicIndiaVEVO' },
      { title: 'Kesariya (From "Brahmastra")', artist: 'Pritam, Arijit Singh' },
    ),
    true,
  );
  assert.equal(
    isCrossSourceMatch(
      { title: 'Despacito (Official Video)', artist: 'Luis Fonsi' },
      { title: 'Completely Unrelated Instrumental', artist: 'Random Band' },
    ),
    false,
  );

  assert.equal(shouldHandleGlobalPlaybackShortcut({ tagName: 'INPUT' }), false);
  assert.equal(shouldHandleGlobalPlaybackShortcut({ tagName: 'TEXTAREA' }), false);
  assert.equal(shouldHandleGlobalPlaybackShortcut({ tagName: 'SELECT' }), false);
  assert.equal(shouldHandleGlobalPlaybackShortcut({ tagName: 'DIV', isContentEditable: true }), false);
  assert.equal(shouldHandleGlobalPlaybackShortcut({ tagName: 'BODY' }), true);
  assert.equal(shouldHandleGlobalPlaybackShortcut(null), true);
});

