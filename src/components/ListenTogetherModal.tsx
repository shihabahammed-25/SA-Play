import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, LogOut, Radio, Users, X } from 'lucide-react';
import {
  generateFriendPin,
  isValidListenPin,
  sanitizeListenPin,
} from '../utils/musicLogic';

interface ListenTogetherModalProps {
  isOpen: boolean;
  roomCode: string | null;
  role: 'host' | 'guest' | null;
  status: 'idle' | 'connecting' | 'connected' | 'local-only';
  peers: string[];
  hostPin: string;
  requireHostPin: boolean;
  onUpdateHostPin: (pin: string) => void;
  onToggleRequireHostPin: (require: boolean) => void;
  onClose: () => void;
  onHostRoom: (pinOverride?: string) => void;
  onJoinRoom: (code: string, pin?: string) => void;
  onLeaveRoom: () => void;
}

export function ListenTogetherModal({
  isOpen,
  roomCode,
  role,
  status,
  peers,
  hostPin,
  requireHostPin,
  onUpdateHostPin,
  onToggleRequireHostPin,
  onClose,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
}: ListenTogetherModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [joinPin, setJoinPin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyCode = () => {
    if (!roomCode) return;
    const pinSuffix =
      requireHostPin && isValidListenPin(hostPin) ? ` | PIN: ${hostPin}` : '';
    navigator.clipboard?.writeText(`${roomCode}${pinSuffix}`).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (cleaned.length >= 4) {
      onJoinRoom(cleaned, sanitizeListenPin(joinPin));
      setJoinCode('');
      setJoinPin('');
    }
  };

  const statusText =
    status === 'connected'
      ? 'Peer-to-Peer WebRTC Live'
      : status === 'local-only'
        ? 'Local Same-Device Tab Sync Active'
        : status === 'connecting'
          ? 'Connecting to Peers…'
          : 'Ready';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Listen Together room"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl glass-surface bg-zinc-950/95 p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[var(--accent-color)]/15 text-[var(--accent-color)] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#FAFAFA] truncate">
                Listen Together
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">
                Sync playback live via P2P WebRTC &amp; local tabs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Listen Together"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {roomCode ? (
          <div className="space-y-4">
            <div className="rounded-2xl material-surface p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>{role === 'host' ? 'Hosting Room' : 'Joined Room'}</span>
                <span className="text-[var(--accent-color)] font-medium">{statusText}</span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <span
                    aria-label={`Room code ${roomCode}`}
                    className="font-mono-tabular text-2xl font-bold tracking-[0.22em] text-[#FAFAFA]"
                  >
                    {roomCode}
                  </span>
                  {role === 'host' && requireHostPin && isValidListenPin(hostPin) && (
                    <p className="text-xs font-mono-tabular text-[var(--accent-color)] mt-0.5">
                      Friend PIN: {hostPin}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  aria-label="Copy room code"
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#A1A1AA]">
                Listeners in Room ({peers.length})
              </p>
              <div className="rounded-2xl bg-zinc-900/70 hairline-border p-3 space-y-1.5 max-h-36 overflow-y-auto">
                {peers.map((peerLabel, idx) => (
                  <div
                    key={`${peerLabel}-${idx}`}
                    className="flex items-center justify-between text-xs text-zinc-200 py-1"
                  >
                    <span className="truncate">{peerLabel}</span>
                    <span className="text-[11px] text-[var(--accent-color)] shrink-0">Synced</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="w-full min-h-[42px] rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave Room</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-zinc-900/70 hairline-border p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-200 inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>Room Friend PIN (Optional)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateHostPin(generateFriendPin(4));
                    onToggleRequireHostPin(true);
                  }}
                  className="text-[11px] font-medium text-[var(--accent-color)] hover:underline"
                >
                  Generate PIN
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={hostPin}
                  onChange={(e) => onUpdateHostPin(sanitizeListenPin(e.target.value))}
                  placeholder="4–6 digit PIN"
                  aria-label="Host Friend PIN"
                  className="flex-1 h-9 px-3 rounded-xl bg-zinc-950 hairline-border font-mono-tabular text-xs tracking-[0.2em] text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
                <button
                  type="button"
                  onClick={() => onToggleRequireHostPin(!requireHostPin)}
                  aria-pressed={requireHostPin}
                  className={`h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    requireHostPin
                      ? 'bg-[var(--accent-color)] text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {requireHostPin ? 'PIN On' : 'PIN Off'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const pin =
                  requireHostPin && !isValidListenPin(hostPin)
                    ? generateFriendPin(4)
                    : hostPin;
                if (requireHostPin && !isValidListenPin(hostPin)) {
                  onUpdateHostPin(pin);
                }
                onHostRoom(requireHostPin ? pin : '');
              }}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[var(--accent-color)] text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <Radio className="w-4 h-4" />
              <span>Host a Room (Generate 8-Char Code)</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span>OR JOIN BY CODE</span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="8-CHAR CODE"
                  aria-label="Enter 8-character room code"
                  className="flex-1 h-11 px-4 rounded-2xl bg-zinc-900 hairline-border font-mono-tabular text-sm tracking-[0.18em] uppercase text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={joinPin}
                  onChange={(e) => setJoinPin(sanitizeListenPin(e.target.value))}
                  placeholder="PIN"
                  aria-label="Friend room PIN if required"
                  className="w-24 h-11 px-3 rounded-2xl bg-zinc-900 hairline-border font-mono-tabular text-sm tracking-[0.18em] text-[#FAFAFA] placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
                />
              </div>
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="w-full h-11 px-5 rounded-2xl glass-surface hover:bg-zinc-800 text-xs font-semibold text-[#FAFAFA] disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                Join Friend Room
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
