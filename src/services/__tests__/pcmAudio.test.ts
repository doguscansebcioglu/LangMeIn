import { describe, expect, it, vi } from 'vitest';
import {
  PcmStreamPlayer,
  base64ToBytes,
  bytesToBase64,
  downsampleTo16kHz,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from '../pcmAudio';

describe('pcmAudio utilities', () => {
  it('round-trips bytes through base64 accurately', () => {
    const original = new Uint8Array([0, 1, 42, 127, 128, 255]);
    const encoded = bytesToBase64(original);
    const decoded = base64ToBytes(encoded);
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('round-trips Float32 samples through 16-bit PCM base64 with clamping', () => {
    const input = new Float32Array([-1.5, -1, -0.5, 0, 0.5, 1, 1.5]);
    const b64 = float32ToPcm16Base64(input);
    const restored = pcm16Base64ToFloat32(b64);

    expect(restored).toHaveLength(input.length);
    expect(restored[0]).toBeCloseTo(-1, 3);
    expect(restored[2]).toBeCloseTo(-0.5, 3);
    expect(restored[3]).toBeCloseTo(0, 4);
    expect(restored[4]).toBeCloseTo(0.5, 3);
    expect(restored[6]).toBeCloseTo(1, 3);
  });

  it('downsamples 48kHz buffers cleanly to 16kHz', () => {
    const samples = new Float32Array(480);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((i / 480) * Math.PI * 2);
    }
    const downsampled = downsampleTo16kHz(samples, 48_000);
    expect(downsampled).toHaveLength(160);
    for (let i = 0; i < downsampled.length; i += 1) {
      expect(Number.isFinite(downsampled[i])).toBe(true);
    }

    const sameRate = downsampleTo16kHz(samples, 16_000);
    expect(sameRate).toBe(samples);
  });

  it('unlocks suspended AudioContext and schedules/interrupts 24kHz PCM chunks safely', async () => {
    const resumeMock = vi.fn().mockResolvedValue(undefined);
    const startMock = vi.fn();
    const stopMock = vi.fn();
    const connectMock = vi.fn();
    const channelData = new Float32Array(4);

    class FakeAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 1.0;
      destination = {};
      resume = resumeMock;
      close = vi.fn().mockResolvedValue(undefined);
      createBuffer(_ch: number, len: number) {
        return {
          duration: len / 24_000,
          getChannelData: () => new Float32Array(len).fill(0, 0, Math.min(len, channelData.length)),
        };
      }
      createBufferSource() {
        return {
          buffer: null,
          connect: connectMock,
          disconnect: vi.fn(),
          start: startMock,
          stop: stopMock,
          onended: null,
        };
      }
    }

    const originalAudioCtx = globalThis.AudioContext;
    (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
    try {
      const player = new PcmStreamPlayer(24_000);
      await player.unlock();
      expect(resumeMock).toHaveBeenCalledTimes(1);

      const sampleB64 = float32ToPcm16Base64(new Float32Array([0.1, -0.1]));
      const now = 10_000;
      player.enqueuePcm16Base64(sampleB64, now);
      expect(startMock).toHaveBeenCalled();
      expect(player.isOutputActive(300, now)).toBe(true);
      expect(player.isOutputActive(300, now + 200)).toBe(true);

      player.interrupt();
      expect(stopMock).toHaveBeenCalled();
      expect(player.isOutputActive(300, now)).toBe(false);
    } finally {
      (globalThis as unknown as { AudioContext: unknown }).AudioContext = originalAudioCtx;
    }
  });
});
