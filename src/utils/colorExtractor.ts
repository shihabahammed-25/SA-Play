const DEFAULT_ACCENT = '#10B981';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function boostForDarkSurface(r: number, g: number, b: number): { hex: string; rgb: string } {
  // Ensure readable vibrant accent on #09090B obsidian surface
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;

  if (saturation < 0.18) {
    return { hex: DEFAULT_ACCENT, rgb: '16, 185, 129' };
  }

  // Lift dark colors so they stay crisp on #09090B
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let nr = r;
  let ng = g;
  let nb = b;
  if (luminance < 110) {
    const scale = 130 / Math.max(luminance, 24);
    nr = Math.min(245, r * scale);
    ng = Math.min(245, g * scale);
    nb = Math.min(245, b * scale);
  }

  const ri = Math.round(nr);
  const gi = Math.round(ng);
  const bi = Math.round(nb);
  return {
    hex: rgbToHex(ri, gi, bi),
    rgb: `${ri}, ${gi}, ${bi}`,
  };
}

export async function extractDominantColor(
  imageUrl: string,
): Promise<{ hex: string; rgb: string }> {
  if (!imageUrl || typeof document === 'undefined') {
    return { hex: DEFAULT_ACCENT, rgb: '16, 185, 129' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timeout = window.setTimeout(() => {
      resolve({ hex: DEFAULT_ACCENT, rgb: '16, 185, 129' });
    }, 2500);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ hex: DEFAULT_ACCENT, rgb: '16, 185, 129' });
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);

        let bestScore = -1;
        let bestR = 16;
        let bestG = 185;
        let bestB = 129;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (r + g + b) / 3;
          // Prefer saturated mid-bright colors
          if (lum < 35 || lum > 235) continue;
          const score = sat * 2.2 + (lum / 255) * 0.6;
          if (score > bestScore) {
            bestScore = score;
            bestR = r;
            bestG = g;
            bestB = b;
          }
        }

        resolve(boostForDarkSurface(bestR, bestG, bestB));
      } catch {
        resolve({ hex: DEFAULT_ACCENT, rgb: '16, 185, 129' });
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve({ hex: DEFAULT_ACCENT, rgb: '16, 185, 129' });
    };

    img.src = imageUrl;
  });
}
