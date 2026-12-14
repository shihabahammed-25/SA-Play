import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  DownloadCloud,
  FileDown,
  HardDrive,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  Sliders,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  AudioQuality,
  DeviceStorageStats,
  DownloadQueueItem,
  EqPresetId,
  LyricsLanguageMode,
  SkipIntervalSeconds,
  SleepTimerOption,
  UserProfile,
  UserSettings,
} from '../types/music';
import {
  type BackgroundSyncCapabilities,
  getBackgroundSyncCapabilities,
} from '../services/downloadSync';
import {
  ACCENT_THEMES,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  formatBytes,
  formatTime,
  generateFriendPin,
  isValidListenPin,
  sanitizeListenPin,
} from '../utils/musicLogic';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  activeProfile: UserProfile;
  settings: UserSettings;
  sleepTimerOption: SleepTimerOption;
  sleepSecondsLeft: number | null;
  offlineTrackCount: number;
  offlineTotalBytes: number;
  recentSearchCount: number;
  storageStats?: DeviceStorageStats | null;
  downloadQueue: DownloadQueueItem[];
  isSyncingQueue: boolean;
  listenRoomCode: string | null;
  listenRole: 'host' | 'guest' | null;
  listenStatus: 'idle' | 'connecting' | 'connected' | 'local-only';
  listenPeerCount: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onSelectEqPreset: (presetId: EqPresetId) => void;
  onChangeEqBand: (bandIndex: number, gainDb: number) => void;
  onSelectSleepTimer: (option: SleepTimerOption) => void;
  onSyncPendingDownloads: () => void;
  onRetryFailedDownloads: () => void;
  onClearDownloadQueue: () => void;
  onHostListenRoom: (pinOverride?: string) => void;
  onJoinListenRoom: (code: string, pin?: string) => void;
  onLeaveListenRoom: () => void;
  onClearSearchHistory: () => void;
  onClearOfflineCache: () => void;
  onExportProfileBackup: () => void;
  onWipeProfileStorage: () => void;
}

const QUALITY_TIERS: { value: AudioQuality; label: string; detail: string }[] = [
  { value: 'high', label: 'Extreme (320kbps)', detail: '320 kbps AAC/MP4 · Highest OPUS' },
  { value: 'medium', label: 'High (160kbps)', detail: 'Balanced studio stream & storage' },
  { value: 'data-saver', label: 'Data Saver (96kbps)', detail: 'Minimal bandwidth & fast caching' },
];

const SKIP_INTERVALS: SkipIntervalSeconds[] = [5, 10, 15, 30];

const SLEEP_OPTIONS: { value: SleepTimerOption; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '60 min' },
  { value: 'end-of-track', label: 'End of Track' },
];

const LYRICS_MODES: { value: LyricsLanguageMode; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'romanized', label: 'Roman (EN Words)' },
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'বাংলা' },
  { value: 'hi', label: 'हिन्दी' },
];

export function SettingsModal({
  isOpen,
  activeProfile,
  settings,
  sleepTimerOption,
  sleepSecondsLeft,
  offlineTrackCount,
  offlineTotalBytes,
  recentSearchCount,
  storageStats,
  downloadQueue,
  isSyncingQueue,
  listenRoomCode,
  listenRole,
  listenStatus,
  listenPeerCount,
  onClose,
  onUpdateSettings,
  onSelectEqPreset,
  onChangeEqBand,
  onSelectSleepTimer,
  onSyncPendingDownloads,
  onRetryFailedDownloads,
  onClearDownloadQueue,
  onHostListenRoom,
  onJoinListenRoom,
  onLeaveListenRoom,
  onClearSearchHistory,
  onClearOfflineCache,
  onExportProfileBackup,
  onWipeProfileStorage,
}: SettingsModalProps) {
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [confirmWipeStorage, setConfirmWipeStorage] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinPin, setJoinPin] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [syncCaps, setSyncCaps] = useState<BackgroundSyncCapabilities>({
    serviceWorkerReady: false,
    backgroundSyncSupported: false,
    backgroundFetchSupported: false,
  });

  const pendingCount = downloadQueue.filter((q) => q.status === 'pending').length;
  const activeDownloadingCount = downloadQueue.filter((q) => q.status === 'downloading').length;
  const failedCount = downloadQueue.filter((q) => q.status === 'error').length;
  const syncedCount = downloadQueue.filter((q) => q.status === 'synced').length;

  useEffect(() => {
    if (!isOpen) {
      setConfirmClearCache(false);
      setConfirmWipeStorage(false);
      setCopiedInvite(false);
      return;
    }
    let active = true;
    getBackgroundSyncCapabilities()
      .then((caps) => {
        if (active) setSyncCaps(caps);
      })
      .catch(() => {});
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (cleanCode.length < 4) return;
    onJoinListenRoom(cleanCode, sanitizeListenPin(joinPin));
    setJoinCode('');
    setJoinPin('');
  };

  const handleCopyInvite = () => {
    if (!listenRoomCode) return;
    const pinText =
      settings.listenRequirePin && isValidListenPin(settings.listenFriendsPin)
        ? ` | PIN: ${settings.listenFriendsPin}`
        : '';
    navigator.clipboard
      ?.writeText(`SA Play Listen Together — Code: ${listenRoomCode}${pinText}`)
      .catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="SA Play Settings"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] sm:max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-3xl glass-surface bg-zinc-950/95 shadow-2xl overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#FAFAFA]">Settings</h2>
            <p className="text-xs text-[#A1A1AA]">
              Profile: {activeProfile.avatarEmoji} {activeProfile.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sections */}
        <div className="flex-1 overflow-y-auto p-6 pb-safe space-y-7">
          <PWAInstallButton variant="card" />

          {/* 1. Streaming & Download Quality */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <Volume2 className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Streaming &amp; Download Quality</span>
            </div>
            <div className="space-y-2">
              {QUALITY_TIERS.map((tier) => {
                const active = settings.audioQuality === tier.value;
                return (
                  <button
                    key={tier.value}
                    type="button"
                    onClick={() => onUpdateSettings({ audioQuality: tier.value })}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-left transition-colors ${
                      active
                        ? 'bg-zinc-900 border border-[var(--accent-color)]'
                        : 'bg-zinc-900/50 hover:bg-zinc-900 hairline-border'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-[#FAFAFA]">{tier.label}</p>
                      <p className="text-xs text-[#A1A1AA]">{tier.detail}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-[var(--accent-color)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Real-Time 5-Band Equalizer & Studio DSP */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                <span>Studio Equalizer &amp; DSP</span>
              </div>
              <span className="font-mono-tabular text-[11px] text-[var(--accent-color)]">
                Web Audio 5-Band
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(EQ_PRESETS) as EqPresetId[]).map((presetKey) => {
                const preset = EQ_PRESETS[presetKey];
                const active = settings.eqPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => onSelectEqPreset(presetKey)}
                    aria-pressed={active}
                    className={`min-h-[34px] px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                        : 'bg-zinc-900/80 text-zinc-300 hover:text-white hairline-border'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-zinc-900/60 hairline-border p-4 space-y-3">
              {EQ_BAND_LABELS.map((freqLabel, index) => {
                const db = settings.eqBands[index] ?? 0;
                return (
                  <div key={freqLabel} className="grid grid-cols-[54px_1fr_48px] items-center gap-3">
                    <span className="font-mono-tabular text-xs text-zinc-400">{freqLabel}</span>
                    <input
                      type="range"
                      aria-label={`Equalizer ${freqLabel} gain`}
                      min={-12}
                      max={12}
                      step={1}
                      value={db}
                      onChange={(e) => onChangeEqBand(index, Number(e.target.value))}
                      className="obsidian-slider w-full h-3"
                      style={{
                        backgroundImage: `linear-gradient(to right, var(--accent-color) ${((db + 12) / 24) * 100}%, rgba(255,255,255,0.14) ${((db + 12) / 24) * 100}%)`,
                        backgroundSize: '100% 4px',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'center',
                      }}
                    />
                    <span className="font-mono-tabular text-xs text-right text-[#FAFAFA]">
                      {db > 0 ? `+${db}` : db} dB
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ToggleCard
                label="Bass Boost"
                detail="Punchy 85Hz sub-bass shelf"
                checked={settings.bassBoost}
                onToggle={() => onUpdateSettings({ bassBoost: !settings.bassBoost })}
              />
              <ToggleCard
                label="Vocal Clarity"
                detail="2.8kHz presence boost"
                checked={settings.vocalClarity}
                onToggle={() => onUpdateSettings({ vocalClarity: !settings.vocalClarity })}
              />
              <ToggleCard
                label="Audio Normalization"
                detail="Prevents loudness spikes"
                checked={settings.audioNormalization}
                onToggle={() =>
                  onUpdateSettings({ audioNormalization: !settings.audioNormalization })
                }
              />
              <ToggleCard
                label="Crossfade / Gapless"
                detail="Smooth track transitions"
                checked={settings.crossfadeGapless}
                onToggle={() =>
                  onUpdateSettings({ crossfadeGapless: !settings.crossfadeGapless })
                }
              />
            </div>
          </section>

          {/* 3. Playback Controls & Sleep Timer */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <Timer className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Playback &amp; Sleep Timer</span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-300">Skip Forward / Rewind Interval</p>
              <div className="grid grid-cols-4 gap-2">
                {SKIP_INTERVALS.map((sec) => {
                  const active = settings.skipInterval === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ skipInterval: sec })}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-xl text-xs font-mono-tabular font-medium transition-colors ${
                        active
                          ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hairline-border'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-300">Sleep Timer</p>
                {sleepTimerOption !== 'off' && (
                  <span className="font-mono-tabular text-xs text-[var(--accent-color)]">
                    {sleepTimerOption === 'end-of-track'
                      ? 'Stops after track'
                      : sleepSecondsLeft !== null
                        ? `${formatTime(sleepSecondsLeft)} left`
                        : 'Active'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SLEEP_OPTIONS.map((opt) => {
                  const active = sleepTimerOption === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onSelectSleepTimer(opt.value)}
                      aria-pressed={active}
                      className={`min-h-[38px] px-2 rounded-xl text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hairline-border'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-300">Lyrics Language &amp; Script</p>
              <div className="flex flex-wrap gap-2">
                {LYRICS_MODES.map((mode) => {
                  const active = settings.lyricsLanguage === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => onUpdateSettings({ lyricsLanguage: mode.value })}
                      aria-pressed={active}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--accent-color)] text-zinc-950 font-semibold'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hairline-border'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 4. Material You Appearance & Dynamic Album Theme */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Material You Appearance</span>
            </div>

            <ToggleCard
              label="Dynamic Album-Art Theme"
              detail="Adapts accent colors & surfaces to cover art"
              checked={settings.adaptiveAlbumTheme}
              icon={<Palette className="w-4 h-4 text-[var(--accent-color)]" />}
              onToggle={() =>
                onUpdateSettings({ adaptiveAlbumTheme: !settings.adaptiveAlbumTheme })
              }
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(ACCENT_THEMES) as AccentThemeId[]).map((themeId) => {
                const theme = ACCENT_THEMES[themeId];
                const active = settings.accentTheme === themeId && !settings.adaptiveAlbumTheme;
                return (
                  <button
                    key={themeId}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ accentTheme: themeId, adaptiveAlbumTheme: false })
                    }
                    aria-pressed={active}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                      active
                        ? 'bg-zinc-900 border border-[var(--accent-color)] text-[#FAFAFA]'
                        : 'bg-zinc-900/50 hover:bg-zinc-900 hairline-border text-zinc-300'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: theme.hex }}
                    />
                    <span className="truncate">{theme.label}</span>
                  </button>
                );
              })}
            </div>

            <ToggleCard
              label="AMOLED Pure Black"
              detail="True #000000 OLED canvas surface"
              checked={settings.amoledPureBlack}
              icon={<Moon className="w-4 h-4 text-zinc-400" />}
              onToggle={() => onUpdateSettings({ amoledPureBlack: !settings.amoledPureBlack })}
            />
          </section>

          {/* 5. Background Song Download & Sync */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <DownloadCloud className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                <span>Background Download &amp; Sync</span>
              </div>
              <span className="font-mono-tabular text-[10px] text-[var(--accent-color)] bg-[var(--accent-color)]/10 px-2 py-0.5 rounded-full border border-[var(--accent-color)]/25">
                {syncCaps.backgroundSyncSupported ? 'SW Sync Ready' : 'Queue Auto-Resume'}
              </span>
            </div>

            <ToggleCard
              label="Auto-Sync Pending Downloads"
              detail="Resumes song caching automatically in the background & when back online"
              checked={settings.autoBackgroundSync}
              icon={<RefreshCw className={`w-4 h-4 text-[var(--accent-color)] ${isSyncingQueue ? 'animate-spin' : ''}`} />}
              onToggle={() =>
                onUpdateSettings({ autoBackgroundSync: !settings.autoBackgroundSync })
              }
            />

            <div className="rounded-2xl bg-zinc-900/70 hairline-border p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300 font-medium">Background Download Queue</span>
                <span className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                  {activeDownloadingCount} active · {pendingCount} pending · {syncedCount} synced
                  {failedCount > 0 ? ` · ${failedCount} failed` : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSyncPendingDownloads}
                  disabled={pendingCount === 0 && failedCount === 0}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[var(--accent-color)] text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                  <span>Sync Pending Now</span>
                </button>

                {failedCount > 0 && (
                  <button
                    type="button"
                    onClick={onRetryFailedDownloads}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium whitespace-nowrap"
                  >
                    Retry Failed ({failedCount})
                  </button>
                )}

                {downloadQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearDownloadQueue}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 hairline-border text-zinc-400 hover:text-white text-xs font-medium whitespace-nowrap"
                  >
                    Clear Queue
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 6. Listen with Friends (Create PIN & Room) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <Users className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                <span>Listen with Friends (Create PIN)</span>
              </div>
              {listenRoomCode && (
                <span className="font-mono-tabular text-[10px] text-[var(--accent-color)] bg-[var(--accent-color)]/10 px-2 py-0.5 rounded-full border border-[var(--accent-color)]/25">
                  Room {listenRoomCode} · {listenPeerCount} online
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-zinc-900/70 hairline-border p-4 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-friend-pin"
                    className="text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    <span>Friend Room PIN (4–6 digits)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        listenFriendsPin: generateFriendPin(4),
                        listenRequirePin: true,
                      })
                    }
                    className="text-xs font-medium text-[var(--accent-color)] hover:underline whitespace-nowrap"
                  >
                    Generate PIN
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="settings-friend-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={settings.listenFriendsPin}
                    onChange={(e) => {
                      const nextPin = sanitizeListenPin(e.target.value);
                      onUpdateSettings({
                        listenFriendsPin: nextPin,
                        ...(nextPin.length >= 4 ? { listenRequirePin: true } : {}),
                      });
                    }}
                    placeholder="e.g. 2468"
                    aria-label="Create 4 to 6 digit Listen with Friends PIN"
                    className="flex-1 h-10 px-3.5 rounded-xl bg-zinc-950 hairline-border font-mono-tabular text-sm tracking-[0.22em] text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        listenRequirePin: !settings.listenRequirePin,
                      })
                    }
                    aria-pressed={settings.listenRequirePin}
                    className={`h-10 px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      settings.listenRequirePin
                        ? 'bg-[var(--accent-color)] text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {settings.listenRequirePin ? 'PIN Required' : 'PIN Optional'}
                  </button>
                </div>
              </div>

              {listenRoomCode ? (
                <div className="rounded-xl bg-zinc-950/90 hairline-border p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A1A1AA]">
                      {listenRole === 'host' ? 'Active Hosted Room' : 'Joined Room'} ({listenStatus})
                    </span>
                    {settings.listenRequirePin && isValidListenPin(settings.listenFriendsPin) && (
                      <span className="font-mono-tabular text-[var(--accent-color)] font-semibold">
                        PIN: {settings.listenFriendsPin}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-lg font-bold tracking-[0.2em] text-[#FAFAFA]">
                      {listenRoomCode}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedInvite ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Invite</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveListenRoom}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Leave</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      const activePin =
                        settings.listenRequirePin && !isValidListenPin(settings.listenFriendsPin)
                          ? generateFriendPin(4)
                          : settings.listenFriendsPin;
                      if (
                        settings.listenRequirePin &&
                        !isValidListenPin(settings.listenFriendsPin)
                      ) {
                        onUpdateSettings({ listenFriendsPin: activePin });
                      }
                      onHostListenRoom(
                        settings.listenRequirePin ? activePin : '',
                      );
                    }}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 transition-all"
                  >
                    <Radio className="w-4 h-4" />
                    <span>
                      {settings.listenRequirePin && isValidListenPin(settings.listenFriendsPin)
                        ? `Host Room with PIN (${settings.listenFriendsPin})`
                        : 'Host Listen with Friends Room'}
                    </span>
                  </button>

                  <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder="Room Code"
                      aria-label="Friend room code"
                      className="flex-1 h-10 px-3 rounded-xl bg-zinc-950 hairline-border font-mono-tabular text-xs tracking-[0.16em] uppercase text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={joinPin}
                      onChange={(e) => setJoinPin(sanitizeListenPin(e.target.value))}
                      placeholder="PIN (optional)"
                      aria-label="Friend room PIN"
                      className="w-full sm:w-28 h-10 px-3 rounded-xl bg-zinc-950 hairline-border font-mono-tabular text-xs tracking-[0.16em] text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                    />
                    <button
                      type="submit"
                      disabled={joinCode.trim().length < 4}
                      className="h-10 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      Join Room
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          {/* 5. 100% On-Device Internal Storage */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <HardDrive className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                <span>Device Internal Storage</span>
              </div>
              <span className="font-mono-tabular text-[10px] text-[var(--accent-color)] bg-[var(--accent-color)]/10 px-2 py-0.5 rounded-full border border-[var(--accent-color)]/25">
                {storageStats?.opfsSupported ? 'OPFS + IndexedDB' : '100% On-Device'}
              </span>
            </div>

            <div className="rounded-2xl bg-zinc-900/70 hairline-border p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-[#FAFAFA]">Internal Storage Meter</p>
                  <p className="text-[#A1A1AA] text-[11px]">
                    Local Space: <code className="font-mono-tabular text-[10px] text-zinc-300">vespera_vault_{activeProfile.id.slice(0, 10)}</code>
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-semibold text-[var(--accent-color)]">
                  {formatBytes(offlineTotalBytes)}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                <div
                  className="h-full bg-[var(--accent-color)] rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        1,
                        storageStats && storageStats.deviceQuotaBytes > 0
                          ? (storageStats.allAppUsageBytes / storageStats.deviceQuotaBytes) * 100
                          : 2,
                      ),
                    )}%`,
                  }}
                />
              </div>

              <div className="space-y-1 text-[11px]">
                <p className="text-zinc-200">
                  Used by Your Profile:{' '}
                  <span className="font-mono-tabular font-semibold text-[#FAFAFA]">
                    {formatBytes(offlineTotalBytes)}
                  </span>
                  {' · '}
                  <span className="text-[#A1A1AA]">
                    {offlineTrackCount} {offlineTrackCount === 1 ? 'track' : 'tracks'}
                  </span>
                </p>
                {storageStats && (
                  <p className="text-zinc-400">
                    Device Internal Storage Available:{' '}
                    <span className="font-mono-tabular font-semibold text-[var(--accent-color)]">
                      {formatBytes(storageStats.availableBytes)}
                    </span>
                  </p>
                )}
                <p className="text-zinc-400">
                  OS Storage Persistence:{' '}
                  <span className="text-[var(--accent-color)] font-medium">
                    {storageStats?.isPersistent ? 'Persistent (Protected)' : 'On-Device Cache Active'}
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportProfileBackup}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 hairline-border text-xs font-medium text-[#FAFAFA] inline-flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-2">
                  <FileDown className="w-4 h-4 text-[var(--accent-color)]" />
                  <div className="text-left">
                    <p className="font-semibold text-white">Export JSON Backup</p>
                    <p className="text-[10px] text-[#A1A1AA]">Playlists, history &amp; settings</p>
                  </div>
                </div>
                <Download className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              <button
                type="button"
                onClick={onClearSearchHistory}
                disabled={recentSearchCount === 0}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 hairline-border text-xs font-medium text-zinc-200 inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
                <span>Clear Searches ({recentSearchCount})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={offlineTrackCount === 0}
                onClick={() => {
                  if (!confirmClearCache) {
                    setConfirmClearCache(true);
                  } else {
                    onClearOfflineCache();
                    setConfirmClearCache(false);
                  }
                }}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors ${
                  confirmClearCache
                    ? 'bg-rose-600 text-white'
                    : 'bg-zinc-900 hover:bg-zinc-800 hairline-border text-rose-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmClearCache ? 'Confirm Clear Tracks' : 'Clear Offline Cache'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!confirmWipeStorage) {
                    setConfirmWipeStorage(true);
                  } else {
                    onWipeProfileStorage();
                    setConfirmWipeStorage(false);
                  }
                }}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  confirmWipeStorage
                    ? 'bg-rose-600 text-white shadow-lg'
                    : 'bg-rose-950/20 hover:bg-rose-950/40 border border-rose-500/30 text-rose-300'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {confirmWipeStorage ? 'Confirm Wipe Storage' : 'Wipe Profile Storage'}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

interface ToggleCardProps {
  label: string;
  detail: string;
  checked: boolean;
  icon?: React.ReactNode;
  onToggle: () => void;
}

function ToggleCard({ label, detail, checked, icon, onToggle }: ToggleCardProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-zinc-900/60 hover:bg-zinc-900 hairline-border text-left transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon}
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#FAFAFA] truncate">{label}</p>
          <p className="text-[11px] text-[#A1A1AA] truncate">{detail}</p>
        </div>
      </div>
      <span
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-[var(--accent-color)] justify-end' : 'bg-zinc-700 justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow" />
      </span>
    </button>
  );
}
