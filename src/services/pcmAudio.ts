export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function downsampleTo16kHz(
  samples: Float32Array,
  inputSampleRate: number
): Float32Array {
  const targetRate = 16_000;
  if (inputSampleRate === targetRate || samples.length === 0) {
    return samples;
  }
  const ratio = inputSampleRate / targetRate;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += samples[j];
      count += 1;
    }
    result[i] = count > 0 ? sum / count : samples[Math.min(start, samples.length - 1)];
  }
  return result;
}

export function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, Math.round(int16), true);
  }
  return bytesToBase64(new Uint8Array(buffer));
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const bytes = base64ToBytes(base64);
  const sampleCount = Math.floor(bytes.length / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const output = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const int16 = view.getInt16(i * 2, true);
    output[i] = int16 / (int16 < 0 ? 0x8000 : 0x7fff);
  }
  return output;
}

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSquares += samples[i] * samples[i];
  }
  return Math.sqrt(sumSquares / samples.length);
}

/**
 * Queues 24kHz mono PCM chunks from Gemini Live API onto Web Audio API cleanly
 * and stops all queued chunks immediately when the model is interrupted.
 */
export class PcmStreamPlayer {
  private readonly context: AudioContext;
  private nextStartTime = 0;
  private playbackEndMs = 0;
  private activeSources = new Set<AudioBufferSourceNode>();

  constructor(sampleRate = 24_000) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    try {
      this.context = new AudioCtx({ sampleRate });
    } catch {
      this.context = new AudioCtx();
    }
  }

  async unlock(): Promise<void> {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    try {
      const silent = this.context.createBuffer(1, 1, 24_000);
      const source = this.context.createBufferSource();
      source.buffer = silent;
      source.connect(this.context.destination);
      source.start(0);
    } catch {
      // Ignore if AudioContext cannot schedule a silent warm-up buffer.
    }
  }

  enqueuePcm16Base64(base64: string, nowMs = Date.now()): void {
    if (this.context.state === 'suspended') {
      void this.context.resume();
    }
    const samples = pcm16Base64ToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = this.context.createBuffer(1, samples.length, 24_000);
    buffer.getChannelData(0).set(samples);

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);

    const now = this.context.currentTime;
    const startTime =
      this.nextStartTime > now ? this.nextStartTime : now + 0.015;
    this.nextStartTime = startTime + buffer.duration;
    const delayUntilEndMs = Math.max(0, (this.nextStartTime - now) * 1000);
    this.playbackEndMs = Math.max(this.playbackEndMs, nowMs + delayUntilEndMs);

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
    source.start(startTime);
  }

  isOutputActive(tailMs = 300, nowMs = Date.now()): boolean {
    return this.activeSources.size > 0 || nowMs < this.playbackEndMs + tailMs;
  }

  interrupt(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeSources.clear();
    this.playbackEndMs = 0;
    this.nextStartTime = this.context.currentTime;
  }

  async close(): Promise<void> {
    this.interrupt();
    if (this.context.state !== 'closed') {
      await this.context.close();
    }
  }
}
