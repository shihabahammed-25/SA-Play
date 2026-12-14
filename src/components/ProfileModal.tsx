import { FormEvent, useEffect, useState } from 'react';
import { Check, HardDrive, Plus, Trash2, UserPlus, X } from 'lucide-react';
import type { UserProfile } from '../types/music';

interface ProfileModalProps {
  isOpen: boolean;
  profiles: UserProfile[];
  activeProfileId: string;
  onClose: () => void;
  onSelectProfile: (userId: string) => void;
  onCreateProfile: (name: string, emoji: string, color: string) => void;
  onDeleteProfile: (userId: string) => void;
}

const AVATAR_EMOJIS = ['🎧', '🎵', '🎸', '🎹', '🌙', '⚡', '🔥', '💿'] as const;
const AVATAR_COLORS = ['#10B981', '#FB3758', '#3B82F6', '#F59E0B', '#8B5CF6'] as const;

export function ProfileModal({
  isOpen,
  profiles,
  activeProfileId,
  onClose,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
}: ProfileModalProps) {
  const [showCreator, setShowCreator] = useState(false);
  const [newName, setNewName] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState<string>(AVATAR_EMOJIS[0]);
  const [selectedColor, setSelectedColor] = useState<string>(AVATAR_COLORS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a profile name.');
      return;
    }

    onCreateProfile(trimmed, selectedEmoji, selectedColor);
    setNewName('');
    setErrorMsg(null);
    setShowCreator(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Switch or create user profile"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl glass-surface bg-zinc-950/95 p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#FAFAFA]">Profiles</h2>
            <p className="text-xs text-[#A1A1AA]">
              Instant switching · Isolated on-device libraries
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profiles modal"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pure On-Device Isolation Note */}
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-white/[0.03] border border-white/[0.06] text-xs text-zinc-300">
          <HardDrive className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
          <span>
            Each profile keeps its own downloads, playlists, history, and settings on your device.
          </span>
        </div>

        {/* Profile List */}
        <div className="space-y-2">
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfileId;
            const isDeleting = confirmDeleteId === profile.id;
            return (
              <div
                key={profile.id}
                className={`p-2.5 rounded-2xl transition-colors ${
                  isActive
                    ? 'bg-zinc-900 border border-[var(--accent-color)]'
                    : 'bg-zinc-900/50 hover:bg-zinc-900 hairline-border'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) {
                        onSelectProfile(profile.id);
                      }
                      onClose();
                    }}
                    aria-label={`Switch to profile ${profile.name}`}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-inner"
                      style={{
                        backgroundColor: `${profile.avatarColor}22`,
                        border: `1px solid ${profile.avatarColor}55`,
                      }}
                    >
                      {profile.avatarEmoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#FAFAFA] truncate">
                        {profile.name}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {isActive ? 'Active Profile' : 'Tap to switch instantly'}
                      </p>
                    </div>
                    {isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--accent-color)]/15 text-[var(--accent-color)] text-[11px] font-medium inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    )}
                  </button>

                  {profiles.length > 1 && profile.id !== 'shihab' && profile.id !== 'guest' && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isDeleting ? null : profile.id)}
                      aria-label={`Delete profile ${profile.name}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {isDeleting && (
                  <div className="mt-2.5 pt-2.5 border-t border-rose-500/20 flex items-center justify-between gap-2 text-xs">
                    <span className="text-rose-400 font-medium">Remove this profile &amp; its local files?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteProfile(profile.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-500"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Create New Profile */}
        {!showCreator ? (
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowCreator(true);
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 hairline-border text-sm font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4 text-[var(--accent-color)]" />
            <span>Create New Profile</span>
          </button>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-zinc-900/90 hairline-border p-4 space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="new-profile-name" className="text-xs font-medium text-[#A1A1AA]">
                Profile Name
              </label>
              <input
                id="new-profile-name"
                type="text"
                maxLength={24}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Studio, Alex, Personal…"
                autoFocus
                className="w-full h-10 px-3.5 rounded-xl bg-zinc-950 hairline-border text-sm text-[#FAFAFA] placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-xl">
                {errorMsg}
              </p>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#A1A1AA]">Avatar Icon</p>
              <div className="flex flex-wrap gap-2">
                {AVATAR_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setSelectedEmoji(emoji)}
                    aria-label={`Select emoji ${emoji}`}
                    className={`w-9 h-9 rounded-xl text-base flex items-center justify-center transition-all ${
                      selectedEmoji === emoji
                        ? 'bg-[var(--accent-color)]/20 border border-[var(--accent-color)] scale-105'
                        : 'bg-zinc-950 hairline-border hover:bg-zinc-800'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#A1A1AA]">Badge Color</p>
              <div className="flex items-center gap-2.5">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    aria-label={`Select badge color ${color}`}
                    className={`w-7 h-7 rounded-full transition-transform ${
                      selectedColor === color
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900 scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setShowCreator(false);
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-zinc-800 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="flex-1 min-h-[40px] rounded-xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Profile</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
