import type { MaterialYouPalette } from '../types/music';

const DEFAULT_PALETTE: MaterialYouPalette = {
  hex: '#10B981',
  rgb: '16, 185, 129',
  surfaceTintHex: '#0F1B17',
  surfaceTintRgb: '15, 27, 23',
  pillTextHex: '#051B11',
};

// Curated Material You vibrant palette fallbacks for non-CORS CDN thumbnails
const MATERIAL_YOU_PRESETS: Array<[number, number, number]> = [
  [16, 185, 129],  // Emerald tonal
  [244, 114, 182], // Rose bloom
  [96, 165, 250],  // Sky cobalt
  [251, 191, 36],  // Amber sunlight
  [167, 139, 250], // Soft lavender
  [45, 212, 191],  // Mint teal
  [251, 146, 60],  // Coral peach
  [129, 140, 248], // Periwinkle indigo
];

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function buildMaterialPalette(r: number, g: number, b: number): MaterialYouPalette {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;

  if (saturation < 0.16) {
    return DEFAULT_PALETTE;
  }

  // Lift dark pixels so Material You primary accent remains vibrant on dark surfaces
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let nr = r;
  let ng = g;
  let nb = b;

  if (luminance < 118) {
    const scale = 136 / Math.max(luminance, 28);
    nr = Math.min(242, r * scale);
    ng = Math.min(242, g * scale);
    nb = Math.min(242, b * scale);
  } else if (luminance > 215) {
    const scale = 200 / luminance;
    nr = r * scale;
    ng = g * scale;
    nb = b * scale;
  }

  const ri = Math.round(nr);
  const gi = Math.round(ng);
  const bi = Math.round(nb);

  // Subtle Material You tonal dark surface container (blend 12% accent into #0E0E12)
  const tintR = Math.round(14 * 0.88 + ri * 0.12);
  const tintG = Math.round(14 * 0.88 + gi * 0.12);
  const tintB = Math.round(18 * 0.88 + bi * 0.12);

  const liftedLum = 0.2126 * ri + 0.7152 * gi + 0.0722 * bi;
  const pillTextHex = liftedLum > 125 ? '#09090B' : '#FAFAFA';

  return {
    hex: rgbToHex(ri, gi, bi),
    rgb: `${ri}, ${gi}, ${bi}`,
    surfaceTintHex: rgbToHex(tintR, tintG, tintB),
    surfaceTintRgb: `${tintR}, ${tintG}, ${tintB}`,
    pillTextHex,
  };
}

function deterministicSeedPalette(seed: string): MaterialYouPalette {
  if (!seed) return DEFAULT_PALETTE;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const [r, g, b] = MATERIAL_YOU_PRESETS[hash % MATERIAL_YOU_PRESETS.length];
  return buildMaterialPalette(r, g, b);
}

export async function extractDominantColor(
  imageUrl: string,
  fallbackSeed = '',
): Promise<MaterialYouPalette> {
  if (!imageUrl || typeof document === 'undefined') {
    return deterministicSeedPalette(fallbackSeed);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timeout = window.setTimeout(() => {
      resolve(deterministicSeedPalette(fallbackSeed || imageUrl));
    }, 2400);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(deterministicSeedPalette(fallbackSeed || imageUrl));
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);

        let bestScore = -1;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;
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
          if (lum < 32 || lum > 235) continue;

          if (sat >= 0.2) {
            sumR += r;
            sumG += g;
            sumB += b;
            count += 1;
          }

          const score = sat * 2.4 + (lum / 255) * 0.55;
          if (score > bestScore) {
            bestScore = score;
            bestR = r;
            bestG = g;
            bestB = b;
          }
        }

        if (bestScore < 0 && count === 0) {
          resolve(deterministicSeedPalette(fallbackSeed || imageUrl));
          return;
        }

        if (count >= 4) {
          const avgR = Math.round((sumR / count) * 0.45 + bestR * 0.55);
          const avgG = Math.round((sumG / count) * 0.45 + bestG * 0.55);
          const avgB = Math.round((sumB / count) * 0.45 + bestB * 0.55);
          resolve(buildMaterialPalette(avgR, avgG, avgB));
        } else {
          resolve(buildMaterialPalette(bestR, bestG, bestB));
        }
      } catch {
        // Non-CORS CDN image — smoothly use deterministic Material You palette for this artwork
        resolve(deterministicSeedPalette(fallbackSeed || imageUrl));
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(deterministicSeedPalette(fallbackSeed || imageUrl));
    };

    img.src = imageUrl;
  });
}
