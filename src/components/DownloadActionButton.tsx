import { Check, Download } from 'lucide-react';

interface DownloadActionButtonProps {
  trackTitle: string;
  isDownloaded: boolean;
  isDownloading: boolean;
  progress?: number;
  variant?: 'icon' | 'badge' | 'compact-icon';
  onDownload: () => void;
  onRemoveDownload: () => void;
  className?: string;
}

export function DownloadActionButton({
  trackTitle,
  isDownloaded,
  isDownloading,
  progress = 0,
  variant = 'icon',
  onDownload,
  onRemoveDownload,
  className = '',
}: DownloadActionButtonProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const radius = 11;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  if (variant === 'badge') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!isDownloading) {
            if (isDownloaded) onRemoveDownload();
            else onDownload();
          }
        }}
        disabled={isDownloading}
        aria-label={
          isDownloading
            ? `Downloading ${trackTitle} ${clamped}%`
            : isDownloaded
              ? `Downloaded ${trackTitle} — tap to remove offline copy`
              : `Download ${trackTitle} for offline playback`
        }
        className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] ${
          isDownloaded
            ? 'bg-[var(--accent-color)]/18 text-[var(--accent-color)] border border-[var(--accent-color)]/40'
            : isDownloading
              ? 'glass-surface text-[var(--accent-color)] border border-[var(--accent-color)]/30'
              : 'glass-surface text-zinc-200 hover:text-white hover:bg-white/10'
        } ${className}`}
      >
        {isDownloading ? (
          <>
            <svg className="w-4 h-4 -rotate-90 shrink-0" viewBox="0 0 28 28" aria-hidden="true">
              <circle
                cx="14"
                cy="14"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2.5"
              />
              <circle
                cx="14"
                cy="14"
                r={radius}
                fill="none"
                stroke="var(--accent-color)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <span className="font-mono-tabular text-[11px] font-semibold">{clamped}%</span>
          </>
        ) : isDownloaded ? (
          <>
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Downloaded</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download</span>
          </>
        )}
      </button>
    );
  }

  const sizeClass = variant === 'compact-icon' ? 'w-8 h-8' : 'min-w-[40px] min-h-[40px]';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!isDownloading) {
          if (isDownloaded) onRemoveDownload();
          else onDownload();
        }
      }}
      disabled={isDownloading}
      title={
        isDownloading
          ? `Downloading ${clamped}%`
          : isDownloaded
            ? 'Downloaded on device (tap to remove)'
            : 'Download for offline playback'
      }
      aria-label={
        isDownloading
          ? `Downloading ${trackTitle} ${clamped}%`
          : isDownloaded
            ? `Downloaded ${trackTitle} — remove offline copy`
            : `Download ${trackTitle} for offline playback`
      }
      className={`${sizeClass} relative flex items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] shrink-0 ${
        isDownloaded
          ? 'bg-[var(--accent-color)]/18 text-[var(--accent-color)] border border-[var(--accent-color)]/35'
          : isDownloading
            ? 'text-[var(--accent-color)] bg-zinc-900/80'
            : 'text-zinc-300 hover:text-white hover:bg-white/10'
      } ${className}`}
    >
      {isDownloading ? (
        <div className="relative flex items-center justify-center w-6 h-6">
          <svg className="w-6 h-6 -rotate-90" viewBox="0 0 28 28" aria-hidden="true">
            <circle
              cx="14"
              cy="14"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="2.5"
            />
            <circle
              cx="14"
              cy="14"
              r={radius}
              fill="none"
              stroke="var(--accent-color)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <span className="absolute font-mono-tabular text-[8px] font-bold text-[#FAFAFA]">
            {clamped}
          </span>
        </div>
      ) : isDownloaded ? (
        <Check className="w-4 h-4 shrink-0" />
      ) : (
        <Download className="w-4 h-4 shrink-0" />
      )}
    </button>
  );
}
