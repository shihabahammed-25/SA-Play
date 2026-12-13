import { useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';

interface ArtworkImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  spinning?: boolean;
}

export function ArtworkImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  spinning = false,
}: ArtworkImageProps) {
  const [hasError, setHasError] = useState(!src);

  useEffect(() => {
    setHasError(!src);
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden bg-zinc-900 flex items-center justify-center shrink-0 ${className}`}
    >
      {!hasError && src ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`w-full h-full object-cover transition-transform duration-500 ${
            spinning ? 'animate-spin-slow' : ''
          } ${imgClassName}`}
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-500"
          aria-hidden="true"
        >
          <Music2 className="w-1/3 h-1/3" />
        </div>
      )}
    </div>
  );
}
