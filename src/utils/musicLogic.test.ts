import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_THEMES,
  appendSmartRadioTracks,
  buildSafeAudioFilename,
  cleanArtistNameForMatch,
  cleanTrackTitleForMatch,
  decodeHtmlEntities,
  DEFAULT_USER_SETTINGS,
  detectTrackRegionAndSeedQueries,
  diversifyTracksByArtist,
  EQ_PRESETS,
  extractVideoId,
  formatBytes,
  formatTime,
  generateFriendPin,
  generateRoomCode,
  getActiveLyricIndex,
  getGreeting,
  getMoodQuery,
  getNextTrackIndex,
  getPrimaryArtistKey,
  getSeekTargetTime,
  getTrackDedupeKey,
  interleaveNoAdjacentArtist,
  isCrossSourceMatch,
  isValidListenPin,
  mergeDualEngineTracks,
  normalizeSongTitleForDedupe,
  parseQualityKbps,
  parseSyncedLyrics,
  pickUnlimitedDiscoveryQueries,
  removeQueueItem,
  reorderQueueItem,
  sanitizeListenPin,
  selectBestAudioStream,
  selectBestStreamVariant,
  shouldHandleGlobalPlaybackShortcut,
  userOfflineDbName,
  userStorageKey,
  verifyListenRoomPin,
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

test('formatBytes formats KB, MB, and GB cleanly', () => {
  assert.equal(formatBytes(512 * 1024), '512 KB');
  assert.equal(formatBytes(3.5 * 1024 * 1024), '3.5 MB');
  assert.equal(formatBytes(1.5 * 1024 * 1024 * 1024), '1.50 GB');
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
  assert.equal(getMoodQuery('Relax'), 'Chill Lo-Fi Acoustic Relaxing Melodies');
  assert.equal(getMoodQuery('Energize'), 'Upbeat Pop Dance Hits');
  assert.equal(getMoodQuery('Feel good'), 'Feel Good Indie Pop Classics');
  assert.equal(getMoodQuery('Party'), 'Global Dance Club Party Hits');
  assert.equal(getMoodQuery('Workout'), 'High Energy Workout Cardio Hits');
  assert.equal(getMoodQuery('Romance'), 'Romantic Love Ballads Hindi Bangla English');
  assert.equal(getMoodQuery('Commute'), 'Road Trip Drive Indie Hits');
  assert.equal(getMoodQuery('Sad'), 'Heartbreak Sad Soulful Acoustic');
  assert.equal(getMoodQuery('Focus'), 'Deep Focus Instrumental Study Beats');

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

test('Smart Radio diversity prevents same-artist back-to-back and limits per artist', () => {
  const tracks: Track[] = [
    { id: '1', title: 'Song A1', artist: 'Arijit Singh', duration: 200, thumbnail: '', source: 'jiosaavn' },
    { id: '2', title: 'Song A2', artist: 'Arijit Singh, Pritam', duration: 210, thumbnail: '', source: 'jiosaavn' },
    { id: '3', title: 'Song A3', artist: 'Arijit Singh', duration: 220, thumbnail: '', source: 'jiosaavn' },
    { id: '4', title: 'Song B1', artist: 'Meghdol', duration: 230, thumbnail: '', source: 'jiosaavn' },
    { id: '5', title: 'Song C1', artist: 'Atif Aslam', duration: 240, thumbnail: '', source: 'jiosaavn' },
    { id: '6', title: 'Song D1', artist: 'Coldplay', duration: 250, thumbnail: '', source: 'youtube' },
  ];

  const diverse = diversifyTracksByArtist(tracks, { maxPerArtist: 1, shuffle: false });
  assert.equal(diverse.length, 4);

  const interleaved = interleaveNoAdjacentArtist(
    [tracks[0], tracks[1], tracks[3], tracks[4]],
    null,
  );
  for (let i = 1; i < interleaved.length; i++) {
    assert.notEqual(
      getPrimaryArtistKey(interleaved[i].artist),
      getPrimaryArtistKey(interleaved[i - 1].artist),
    );
  }
});

test('detectTrackRegionAndSeedQueries picks culturally relevant regional peers', () => {
  const banglaSeeds = detectTrackRegionAndSeedQueries({
    title: 'Esho Amar Shohore',
    artist: 'Meghdol',
    mood: 'Relax',
  });
  assert.ok(banglaSeeds.length >= 4);
  assert.ok(!banglaSeeds.some((s) => s.toLowerCase().includes('meghdol')));

  const hindiSeeds = detectTrackRegionAndSeedQueries({
    title: 'Kesariya',
    artist: 'Arijit Singh',
    mood: 'Romance',
  });
  assert.ok(hindiSeeds.length >= 4);
  assert.ok(!hindiSeeds.some((s) => s.toLowerCase().includes('arijit')));

  const soulfulSeeds = detectTrackRegionAndSeedQueries({
    title: 'Another Love',
    artist: 'Tom Odell',
    mood: 'Sad',
  });
  assert.ok(soulfulSeeds.length >= 4);
  assert.ok(!soulfulSeeds.some((s) => s.toLowerCase().includes('tom odell')));
});

test('appendSmartRadioTracks never duplicates playedHistory or existing queue tracks', () => {
  const existing: Track[] = [
    { id: 't1', title: 'Track 1', artist: 'Meghdol', duration: 200, thumbnail: '', source: 'jiosaavn' },
  ];
  const played = new Set(['t1', 't2']);
  const candidates: Track[] = [
    { id: 't1', title: 'Track 1', artist: 'Meghdol', duration: 200, thumbnail: '', source: 'jiosaavn' },
    { id: 't2', title: 'Track 2', artist: 'Artcell', duration: 200, thumbnail: '', source: 'jiosaavn' },
    { id: 't3', title: 'Track 3', artist: 'Shironamhin', duration: 210, thumbnail: '', source: 'jiosaavn' },
    { id: 't4', title: 'Track 4', artist: 'Odd Signature', duration: 220, thumbnail: '', source: 'jiosaavn' },
  ];

  const next = appendSmartRadioTracks(existing, candidates, played, existing[0], 10);
  const ids = next.map((t) => t.id);
  assert.deepEqual(ids.includes('t2'), false);
  assert.equal(ids.filter((id) => id === 't1').length, 1);
  assert.ok(ids.includes('t3') && ids.includes('t4'));
});

test('reorderQueueItem and removeQueueItem adjust queue and currentIndex safely', () => {
  const q: Track[] = [
    { id: 'a', title: 'A', artist: '1', duration: 100, thumbnail: '', source: 'jiosaavn' },
    { id: 'b', title: 'B', artist: '2', duration: 100, thumbnail: '', source: 'jiosaavn' },
    { id: 'c', title: 'C', artist: '3', duration: 100, thumbnail: '', source: 'jiosaavn' },
  ];

  const reordered = reorderQueueItem(q, 2, 1).queue;
  assert.deepEqual(
    reordered.map((t) => t.id),
    ['a', 'c', 'b'],
  );

  const removedBefore = removeQueueItem(reordered, 0, 2);
  assert.equal(removedBefore.queue.length, 2);
  assert.equal(removedBefore.currentIndex, 1);
});

test('normalizeSongTitleForDedupe and getTrackDedupeKey strip slowed/reverb/cover/remix duplicates', () => {
  const expected = 'another love';
  assert.equal(normalizeSongTitleForDedupe('Another Love', 'Tom Odell'), expected);
  assert.equal(
    normalizeSongTitleForDedupe('Another Love (Slowed + Reverb)', 'Tom Odell'),
    expected,
  );
  assert.equal(
    normalizeSongTitleForDedupe('Another Love (Acoustic)', 'Tom Odell'),
    expected,
  );
  assert.equal(
    normalizeSongTitleForDedupe('Tom Odell - Another Love [Official Video]', 'Tom Odell'),
    expected,
  );
  assert.equal(
    getTrackDedupeKey({ title: 'Another Love (Remix)', artist: 'Tom Odell' }),
    expected,
  );
});

test('diversifyTracksByArtist and appendSmartRadioTracks block slowed/reverb/remix duplicates of seed track', () => {
  const seed: Track = {
    id: 'seed-1',
    title: 'Another Love',
    artist: 'Tom Odell',
    duration: 244,
    thumbnail: '',
    source: 'youtube',
  };
  const candidates: Track[] = [
    {
      id: 'dup-1',
      title: 'Another Love (Slowed + Reverb)',
      artist: 'Slowed Vibes',
      duration: 280,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'dup-2',
      title: 'Tom Odell - Another Love [Official Video]',
      artist: 'Tom Odell',
      duration: 245,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'dup-3',
      title: 'Another Love (Acoustic)',
      artist: 'Cover Artist',
      duration: 220,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'dup-4',
      title: 'Memories x Another Love (sped up to perfection)',
      artist: 'TommyMuzzic',
      duration: 203,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'dup-5',
      title: 'Apocalypse (Slowed + Reverb)',
      artist: 'cloud9ine',
      duration: 395,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'ok-1',
      title: 'The Night We Met',
      artist: 'Lord Huron',
      duration: 208,
      thumbnail: '',
      source: 'youtube',
    },
    {
      id: 'ok-2',
      title: 'Someone You Loved',
      artist: 'Lewis Capaldi',
      duration: 182,
      thumbnail: '',
      source: 'youtube',
    },
  ];

  const diverse = diversifyTracksByArtist(candidates, {
    seedTrack: seed,
    excludeEdits: true,
    shuffle: false,
  });
  assert.deepEqual(
    diverse.map((t) => t.id),
    ['ok-1', 'ok-2'],
  );

  const appended = appendSmartRadioTracks(
    [seed],
    candidates,
    new Set([seed.id]),
    seed,
    10,
    new Set([getTrackDedupeKey(seed)]),
  );
  assert.equal(appended[0]?.id, 'seed-1');
  assert.deepEqual(
    appended.map((t) => t.id).sort(),
    ['ok-1', 'ok-2', 'seed-1'],
  );
});

test('generateRoomCode returns an 8-character uppercase alphanumeric code', () => {
  const code = generateRoomCode(8);
  assert.equal(code.length, 8);
  assert.match(code, /^[A-Z0-9]{8}$/);
});

test('Listen with Friends PIN helpers validate, sanitize, and verify correctly', () => {
  const pin = generateFriendPin(4);
  assert.match(pin, /^\d{4}$/);
  assert.equal(sanitizeListenPin('ab12-34567'), '123456');
  assert.equal(isValidListenPin('2468'), true);
  assert.equal(isValidListenPin('123'), false);
  assert.equal(isValidListenPin('246810'), true);

  assert.equal(verifyListenRoomPin('', ''), true);
  assert.equal(verifyListenRoomPin('2468', '2468'), true);
  assert.equal(verifyListenRoomPin('2468', '9999'), false);
  assert.equal(verifyListenRoomPin('2468', ''), false);
});

test('pickUnlimitedDiscoveryQueries rotates across pages without empty results', () => {
  const page0 = pickUnlimitedDiscoveryQueries('All', 0, 3);
  const page1 = pickUnlimitedDiscoveryQueries('All', 1, 3);
  const page2 = pickUnlimitedDiscoveryQueries('Relax', 4, 3);

  assert.equal(page0.length, 3);
  assert.equal(page1.length, 3);
  assert.equal(page2.length, 3);
  assert.notDeepEqual(page0, page1);
  assert.equal(DEFAULT_USER_SETTINGS.autoBackgroundSync, true);
  assert.equal(DEFAULT_USER_SETTINGS.listenRequirePin, false);
});



