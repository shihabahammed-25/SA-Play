import { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  const iosModal = showIOSGuide ? (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={() => setShowIOSGuide(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Install SA Play on iPhone or iPad"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl glass-surface bg-zinc-950/95 p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/apple-touch-icon.png"
              alt="SA Play app icon"
              className="w-12 h-12 rounded-2xl hairline-border shrink-0"
            />
            <div>
              <h3 className="text-base font-semibold text-[#FAFAFA]">
                Install SA Play
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                No App Store required · iOS &amp; iPadOS
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="Close iOS install instructions"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-xs text-zinc-200">
          <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-zinc-900/80 hairline-border">
            <span className="w-7 h-7 rounded-xl bg-[var(--accent-color)]/15 text-[var(--accent-color)] flex items-center justify-center shrink-0">
              <Share className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-[#FAFAFA]">1. Tap the Share button</p>
              <p className="text-[#A1A1AA] mt-0.5">
                Tap the Share icon <span className="font-mono-tabular">[↑]</span> in your Safari toolbar.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-zinc-900/80 hairline-border">
            <span className="w-7 h-7 rounded-xl bg-[var(--accent-color)]/15 text-[var(--accent-color)] flex items-center justify-center shrink-0">
              <PlusSquare className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-[#FAFAFA]">2. Add to Home Screen</p>
              <p className="text-[#A1A1AA] mt-0.5">
                Scroll down, tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
              </p>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full min-h-[44px] rounded-2xl bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold hover:opacity-95 transition-opacity"
        >
          Got it
        </button>
      </div>
    </div>
  ) : null;

  if (isInstallable) {
    if (variant === 'card') {
      return (
        <button
          type="button"
          onClick={install}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[var(--accent-color)]/12 border border-[var(--accent-color)]/40 hover:bg-[var(--accent-color)]/20 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-color)] text-zinc-950 flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#FAFAFA]">Install SA Play App</p>
              <p className="text-xs text-[#A1A1AA] truncate">
                Full-screen standalone player &amp; offline library
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold shrink-0">
            Install
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install SA Play App"
        className="h-9 px-3 rounded-full bg-[var(--accent-color)] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  if (isIOS) {
    if (variant === 'card') {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-zinc-900/80 hover:bg-zinc-900 hairline-border text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--accent-color)]/15 text-[var(--accent-color)] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#FAFAFA]">Install on iPhone / iPad</p>
                <p className="text-xs text-[#A1A1AA] truncate">
                  Direct browser install via Safari Share menu
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-zinc-800 text-[#FAFAFA] text-xs font-medium shrink-0">
              Guide
            </span>
          </button>
          {iosModal}
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install SA Play on iOS"
          className="h-9 px-3 rounded-full glass-surface hover:bg-zinc-900 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Share className="w-3.5 h-3.5 text-[var(--accent-color)]" />
          <span className="hidden sm:inline">Install iOS</span>
          <span className="sm:hidden">Install</span>
        </button>
        {iosModal}
      </>
    );
  }

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-2xl bg-zinc-900/60 hairline-border p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white/[0.05] text-[var(--accent-color)] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FAFAFA]">Install SA Play on Your Device</p>
              <p className="text-[11px] text-[#A1A1AA]">
                Use your browser&apos;s Install App / Add to Home Screen option anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="px-3 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-[#FAFAFA] shrink-0"
          >
            iOS Guide
          </button>
        </div>
        {iosModal}
      </>
    );
  }

  return null;
}
