import type {
  EncryptedVaultPayload,
  OfflineTrackRecord,
  Playlist,
  Track,
  UserProfile,
  UserSettings,
} from '../types/music';

const AUTH_SENTINEL = 'SA_PLAY_VAULT_V1';
const PBKDF2_ITERATIONS = 100_000;

function getCrypto(): Crypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is not available in this environment');
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateCryptoUUID(): string {
  const crypto = getCrypto();
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltBase64(): string {
  const crypto = getCrypto();
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function deriveKeyFromPin(pin: string, saltBase64: string): Promise<CryptoKey> {
  const crypto = getCrypto();
  const salt = base64ToBytes(saltBase64);
  const encoder = new TextEncoder();
  const pinKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    pinKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false, // Never extractable from RAM
    ['encrypt', 'decrypt'],
  );
}

export const deriveVaultKey = deriveKeyFromPin;

export async function encryptJson<T>(data: T, key: CryptoKey): Promise<string> {
  const crypto = getCrypto();
  const encoder = new TextEncoder();
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const rawJson = JSON.stringify(data);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    encoder.encode(rawJson),
  );

  const payload = {
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(ciphertextBuffer)),
  };

  return JSON.stringify(payload);
}

export async function decryptJson<T>(packed: string, key: CryptoKey): Promise<T> {
  const crypto = getCrypto();
  const parsed = JSON.parse(packed) as { iv: string; data: string };
  if (!parsed.iv || !parsed.data) {
    throw new Error('Invalid encrypted envelope structure');
  }

  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.data);

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv as unknown as BufferSource,
    },
    key,
    ciphertext as unknown as BufferSource,
  );

  const decoder = new TextDecoder();
  const rawJson = decoder.decode(decryptedBuffer);
  return JSON.parse(rawJson) as T;
}

export async function createAuthCheck(key: CryptoKey): Promise<string> {
  return await encryptJson(AUTH_SENTINEL, key);
}

export async function verifyAndDeriveKey(
  pin: string,
  saltBase64: string,
  authCheckBase64: string,
): Promise<CryptoKey | null> {
  try {
    const key = await deriveKeyFromPin(pin, saltBase64);
    const sentinel = await decryptJson<string>(authCheckBase64, key);
    if (sentinel === AUTH_SENTINEL) {
      return key;
    }
    return null;
  } catch {
    return null;
  }
}

export async function createProfileCredentials(pin: string): Promise<{
  salt: string;
  authCheck: string;
  key: CryptoKey;
}> {
  const salt = generateSaltBase64();
  const key = await deriveKeyFromPin(pin, salt);
  const authCheck = await createAuthCheck(key);
  return { salt, authCheck, key };
}

export interface EncryptedProfileMeta extends UserProfile {
  salt?: string;
  authCheck?: string;
  isEncrypted?: boolean;
}

export interface EncryptedVaultExportPackage {
  format: 'SA_PLAY_ENCRYPTED_VAULT_V1';
  profile: EncryptedProfileMeta;
  encryptedVaultPayload: string; // encryptedJson(payload)
  tracks: Array<{
    id: string;
    encryptedMeta: string; // encryptedJson(track)
    encryptedBlobBase64: string; // encrypted audio file
    mimeType: string;
    sizeBytes: number;
    downloadedAt: number;
  }>;
  exportedAt: number;
}

export interface ExportVaultFileOptions {
  profile: EncryptedProfileMeta;
  payload?: EncryptedVaultPayload;
  liked?: Track[];
  playlists?: Playlist[];
  recent?: string[];
  history?: Track[];
  settings?: UserSettings;
  offlineTracks: OfflineTrackRecord[];
  key?: CryptoKey | null;
}

export async function exportEncryptedVaultFile(
  profileOrOptions: EncryptedProfileMeta | ExportVaultFileOptions,
  maybePayload?: EncryptedVaultPayload,
  maybeOfflineTracks?: OfflineTrackRecord[],
  maybeKey?: CryptoKey,
): Promise<Blob> {
  let profile: EncryptedProfileMeta;
  let payload: EncryptedVaultPayload;
  let offlineTracks: OfflineTrackRecord[];
  let key: CryptoKey;

  if ('format' in profileOrOptions || 'avatarEmoji' in profileOrOptions) {
    profile = profileOrOptions as EncryptedProfileMeta;
    payload = maybePayload!;
    offlineTracks = maybeOfflineTracks || [];
    key = maybeKey!;
  } else {
    const opts = profileOrOptions as ExportVaultFileOptions;
    profile = opts.profile;
    offlineTracks = opts.offlineTracks || [];
    if (!opts.key) {
      throw new Error('Active vault encryption key is required to export backup container.');
    }
    key = opts.key;
    payload =
      opts.payload || {
        liked: opts.liked || [],
        playlists: opts.playlists || [],
        recent: opts.recent || [],
        history: opts.history || [],
        settings: opts.settings || ({} as unknown as EncryptedVaultPayload['settings']),
        updatedAt: Date.now(),
      };
  }

  const crypto = getCrypto();
  const encryptedVaultPayload = await encryptJson(payload, key);

  const exportedTracks: EncryptedVaultExportPackage['tracks'] = [];
  for (const item of offlineTracks) {
    const encryptedMeta = await encryptJson(item.track, key);
    const arrayBuffer = await item.blob.arrayBuffer();
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const encryptedAudio = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      arrayBuffer,
    );
    const packedAudio = JSON.stringify({
      iv: bytesToBase64(iv),
      data: bytesToBase64(new Uint8Array(encryptedAudio)),
    });

    exportedTracks.push({
      id: item.id,
      encryptedMeta,
      encryptedBlobBase64: packedAudio,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      downloadedAt: item.downloadedAt,
    });
  }

  const exportObj: EncryptedVaultExportPackage = {
    format: 'SA_PLAY_ENCRYPTED_VAULT_V1',
    profile,
    encryptedVaultPayload,
    tracks: exportedTracks,
    exportedAt: Date.now(),
  };

  const json = JSON.stringify(exportObj);
  return new Blob([json], { type: 'application/octet-stream' });
}

export async function importEncryptedVaultFile(
  fileBlob: Blob,
  pin: string,
): Promise<{
  profile: UserProfile;
  payload: EncryptedVaultPayload;
  offlineTracks: OfflineTrackRecord[];
}> {
  const crypto = getCrypto();
  const text = await fileBlob.text();
  const pkg = JSON.parse(text) as EncryptedVaultExportPackage;

  if (
    pkg.format !== 'SA_PLAY_ENCRYPTED_VAULT_V1' ||
    !pkg.profile ||
    !pkg.encryptedVaultPayload ||
    !pkg.profile.salt ||
    !pkg.profile.authCheck
  ) {
    throw new Error('Invalid SA Play encrypted backup format.');
  }

  const key = await verifyAndDeriveKey(pin, pkg.profile.salt, pkg.profile.authCheck);
  if (!key) {
    throw new Error('Incorrect PIN. Unable to decrypt this backup file.');
  }

  const payload = await decryptJson<EncryptedVaultPayload>(pkg.encryptedVaultPayload, key);

  const restoredTracks: OfflineTrackRecord[] = [];
  for (const tr of pkg.tracks || []) {
    try {
      const trackMeta = await decryptJson<OfflineTrackRecord['track']>(tr.encryptedMeta, key);
      const parsedAudio = JSON.parse(tr.encryptedBlobBase64) as { iv: string; data: string };
      const iv = base64ToBytes(parsedAudio.iv);
      const ct = base64ToBytes(parsedAudio.data);
      const decryptedAudioBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as unknown as BufferSource },
        key,
        ct as unknown as BufferSource,
      );
      const blob = new Blob([decryptedAudioBuf], { type: tr.mimeType });

      restoredTracks.push({
        id: tr.id,
        track: trackMeta,
        blob,
        mimeType: tr.mimeType,
        sizeBytes: blob.size,
        downloadedAt: tr.downloadedAt || Date.now(),
      });
    } catch {
      // If individual track decryption fails, keep others
    }
  }

  return {
    profile: pkg.profile,
    payload,
    offlineTracks: restoredTracks,
  };
}
