import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToBytes,
  bytesToBase64,
  createProfileCredentials,
  decryptJson,
  encryptJson,
  exportEncryptedVaultFile,
  generateCryptoUUID,
  generateSaltBase64,
  importEncryptedVaultFile,
  verifyAndDeriveKey,
} from './vaultCrypto';
import { DEFAULT_PROFILES } from '../utils/musicLogic';
import type {
  EncryptedVaultPayload,
  OfflineTrackRecord,
} from '../types/music';
import type { EncryptedProfileMeta } from './vaultCrypto';

test('bytesToBase64 and base64ToBytes roundtrip Uint8Array exactly', () => {
  const original = new Uint8Array([0, 15, 255, 128, 42, 73, 200]);
  const b64 = bytesToBase64(original);
  const restored = base64ToBytes(b64);
  assert.deepEqual(restored, original);
});

test('generateCryptoUUID creates valid unique strings and generateSaltBase64 produces 16-byte salt', () => {
  const u1 = generateCryptoUUID();
  const u2 = generateCryptoUUID();
  assert.notEqual(u1, u2);
  assert.ok(u1.length >= 16);

  const saltB64 = generateSaltBase64();
  const saltBytes = base64ToBytes(saltB64);
  assert.equal(saltBytes.length, 16);
});

test('createProfileCredentials and verifyAndDeriveKey verify correct PIN and reject wrong PIN', async () => {
  const pin = '4829';
  const { salt, authCheck, key } = await createProfileCredentials(pin);
  assert.ok(salt);
  assert.ok(authCheck);
  assert.ok(key);

  const verifiedKey = await verifyAndDeriveKey(pin, salt, authCheck);
  assert.ok(verifiedKey !== null);

  const wrongKey = await verifyAndDeriveKey('9999', salt, authCheck);
  assert.equal(wrongKey, null);

  const anotherWrong = await verifyAndDeriveKey('4828', salt, authCheck);
  assert.equal(anotherWrong, null);
});

test('encryptJson and decryptJson preserve complex vault payloads using AES-GCM 256-bit', async () => {
  const { key } = await createProfileCredentials('7162');
  const payload: EncryptedVaultPayload = {
    liked: [
      {
        id: 'track_1',
        title: 'Amar Shohore',
        artist: 'Meghdol',
        duration: 240,
        thumbnail: 'https://test/thumb.jpg',
        source: 'jiosaavn',
      },
    ],
    playlists: [
      {
        id: 'pl_1',
        name: 'Late Night Chill',
        tracks: [],
        createdAt: 1700000000,
        updatedAt: 1700000000,
      },
    ],
    recent: ['Meghdol', 'Arijit Singh'],
    history: [],
    settings: {
      audioQuality: 'high',
      eqPreset: 'apple-spatial',
      eqBands: [4, 1, 2, 5, 6],
      bassBoost: true,
      vocalClarity: true,
      audioNormalization: true,
      crossfadeGapless: true,
      skipInterval: 10,
      accentTheme: 'emerald',
      adaptiveAlbumTheme: true,
      amoledPureBlack: true,
      playbackSpeed: 1,
      sourceMode: 'all',
      lyricsLanguage: 'original',
      autoPlayRadio: true,
      autoBackgroundSync: true,
      listenFriendsPin: '',
      listenRequirePin: false,
    },
    updatedAt: Date.now(),
  };

  const encrypted = await encryptJson(payload, key);
  assert.ok(typeof encrypted === 'string');
  assert.ok(encrypted.includes('"iv":'));
  assert.ok(encrypted.includes('"data":'));

  const decrypted = await decryptJson<EncryptedVaultPayload>(encrypted, key);
  assert.deepEqual(decrypted.liked, payload.liked);
  assert.equal(decrypted.playlists[0]?.name, 'Late Night Chill');
  assert.equal(decrypted.settings.accentTheme, 'emerald');
});

test('tampered ciphertext or IV fails AES-GCM authentication check', async () => {
  const { key } = await createProfileCredentials('3344');
  const encrypted = await encryptJson({ secret: 'data' }, key);
  const parsed = JSON.parse(encrypted);

  const tamperedData = base64ToBytes(parsed.data);
  tamperedData[0] ^= 0x01;
  const tamperedEnvelope = JSON.stringify({
    iv: parsed.iv,
    data: bytesToBase64(tamperedData),
  });

  await assert.rejects(
    async () => {
      await decryptJson(tamperedEnvelope, key);
    },
    /operation failed|integrity|MAC/i,
  );
});

test('exportEncryptedVaultFile and importEncryptedVaultFile roundtrip encrypted .vespera backup', async () => {
  const pin = '5678';
  const { salt, authCheck, key } = await createProfileCredentials(pin);
  const profile: EncryptedProfileMeta = {
    id: 'test_user_uuid_123',
    name: 'Shihab Vault',
    avatarEmoji: '🎧',
    avatarColor: '#10B981',
    createdAt: 1700000000000,
    salt,
    authCheck,
    isEncrypted: true,
  };

  const payload: EncryptedVaultPayload = {
    liked: [],
    playlists: [{ id: 'pl_01', name: 'Roadtrip', tracks: [], createdAt: 1, updatedAt: 1 }],
    recent: ['Bangla Indie'],
    history: [],
    settings: {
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
    },
    updatedAt: Date.now(),
  };

  const dummyAudioBlob = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], {
    type: 'audio/mp4',
  });
  const offlineTracks: OfflineTrackRecord[] = [
    {
      id: 'song_1',
      track: {
        id: 'song_1',
        title: 'Boba Tunnel',
        artist: 'Anupam Roy',
        duration: 210,
        thumbnail: '',
        source: 'jiosaavn',
      },
      blob: dummyAudioBlob,
      mimeType: 'audio/mp4',
      sizeBytes: 8,
      downloadedAt: Date.now(),
    },
  ];

  const backupBlob = await exportEncryptedVaultFile(profile, payload, offlineTracks, key);
  assert.ok(backupBlob.size > 0);

  const restored = await importEncryptedVaultFile(backupBlob, pin);
  assert.equal(restored.profile.id, profile.id);
  assert.equal(restored.profile.name, 'Shihab Vault');
  assert.equal(restored.payload.playlists[0]?.name, 'Roadtrip');
  assert.equal(restored.offlineTracks.length, 1);
  assert.equal(restored.offlineTracks[0]?.track.title, 'Boba Tunnel');
  assert.equal(restored.offlineTracks[0]?.blob.size, 8);

  await assert.rejects(
    async () => {
      await importEncryptedVaultFile(backupBlob, '0000');
    },
    /Incorrect PIN/i,
  );
});

test('DEFAULT_PROFILES are PIN-free instant profiles', () => {
  const shihab = DEFAULT_PROFILES.find((p) => p.id === 'shihab');
  const guest = DEFAULT_PROFILES.find((p) => p.id === 'guest');
  assert.ok(shihab && guest);
  assert.equal(shihab.name, 'Shihab');
  assert.equal(guest.name, 'Guest');
  assert.equal('salt' in shihab, false);
  assert.equal('authCheck' in shihab, false);
});

