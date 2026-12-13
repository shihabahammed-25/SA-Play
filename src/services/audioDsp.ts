import { EQ_BAND_LABELS } from '../utils/musicLogic';
import type { UserSettings } from '../types/music';

const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

interface AudioDspGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  eqFilters: BiquadFilterNode[];
  bassBoostFilter: BiquadFilterNode;
  vocalClarityFilter: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  outputGain: GainNode;
}

const audioElementGraphs = new WeakMap<HTMLAudioElement, AudioDspGraph>();

export function ensureAudioDsp(audio: HTMLAudioElement): AudioDspGraph | null {
  const existing = audioElementGraphs.get(audio);
  if (existing) {
    return existing;
  }

  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);

    const eqFilters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, index) => {
      const filter = ctx.createBiquadFilter();
      if (index === 0) {
        filter.type = 'lowshelf';
      } else if (index === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.15;
      }
      filter.frequency.value = freq;
      filter.gain.value = 0;
      return filter;
    });

    const bassBoostFilter = ctx.createBiquadFilter();
    bassBoostFilter.type = 'lowshelf';
    bassBoostFilter.frequency.value = 85;
    bassBoostFilter.gain.value = 0;

    const vocalClarityFilter = ctx.createBiquadFilter();
    vocalClarityFilter.type = 'peaking';
    vocalClarityFilter.frequency.value = 2800;
    vocalClarityFilter.Q.value = 1.1;
    vocalClarityFilter.gain.value = 0;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 24;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.2;

    const outputGain = ctx.createGain();
    outputGain.gain.value = 1;

    // Chain: source -> eq0..eq4 -> bassBoost -> vocalClarity -> compressor -> outputGain -> destination
    let currentNode: AudioNode = source;
    for (const eq of eqFilters) {
      currentNode.connect(eq);
      currentNode = eq;
    }
    currentNode.connect(bassBoostFilter);
    bassBoostFilter.connect(vocalClarityFilter);
    vocalClarityFilter.connect(compressor);
    compressor.connect(outputGain);
    outputGain.connect(ctx.destination);

    const graph: AudioDspGraph = {
      ctx,
      source,
      eqFilters,
      bassBoostFilter,
      vocalClarityFilter,
      compressor,
      outputGain,
    };

    audioElementGraphs.set(audio, graph);
    return graph;
  } catch {
    return null;
  }
}

export async function resumeAudioDsp(audio: HTMLAudioElement): Promise<void> {
  const graph = audioElementGraphs.get(audio);
  if (graph && graph.ctx.state === 'suspended') {
    try {
      await graph.ctx.resume();
    } catch {
      // Ignore autoplay resume errors until user interacts
    }
  }
}

export function applyAudioDspSettings(
  audio: HTMLAudioElement,
  settings: Pick<
    UserSettings,
    'eqBands' | 'bassBoost' | 'vocalClarity' | 'audioNormalization'
  >,
): void {
  const graph = audioElementGraphs.get(audio);
  if (!graph) return;

  const now = graph.ctx.currentTime;

  EQ_BAND_LABELS.forEach((_, idx) => {
    const filter = graph.eqFilters[idx];
    const targetGain = Math.max(-12, Math.min(12, settings.eqBands[idx] ?? 0));
    if (filter) {
      filter.gain.setTargetAtTime(targetGain, now, 0.02);
    }
  });

  graph.bassBoostFilter.gain.setTargetAtTime(settings.bassBoost ? 5.5 : 0, now, 0.02);
  graph.vocalClarityFilter.gain.setTargetAtTime(
    settings.vocalClarity ? 4.0 : 0,
    now,
    0.02,
  );

  // DynamicsCompressor acts as transparent limiter when off, or active broadcast normalizer when on
  if (settings.audioNormalization) {
    graph.compressor.threshold.setTargetAtTime(-18, now, 0.02);
    graph.compressor.knee.setTargetAtTime(24, now, 0.02);
    graph.compressor.ratio.setTargetAtTime(4.5, now, 0.02);
  } else {
    graph.compressor.threshold.setTargetAtTime(-2, now, 0.02);
    graph.compressor.knee.setTargetAtTime(0, now, 0.02);
    graph.compressor.ratio.setTargetAtTime(1, now, 0.02);
  }
}

export function triggerGaplessFadeIn(audio: HTMLAudioElement, enabled: boolean): void {
  const graph = audioElementGraphs.get(audio);
  if (!graph) return;

  const now = graph.ctx.currentTime;
  graph.outputGain.gain.cancelScheduledValues(now);

  if (!enabled) {
    graph.outputGain.gain.setValueAtTime(1, now);
    return;
  }

  graph.outputGain.gain.setValueAtTime(0.05, now);
  graph.outputGain.gain.linearRampToValueAtTime(1, now + 0.45);
}
