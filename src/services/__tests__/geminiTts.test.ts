import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type LangMeInDB } from '../../db/database';
import { putCachedAudio } from '../../db/repository';
import { GEMINI_TTS_MODEL } from '../../domain/aiConfig';
import { speakWithFallback } from '../geminiTts';

describe('geminiTts service', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-tts-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
  });

  it('plays cached IndexedDB audio without calling Gemini API', async () => {
    const db = freshDb();
    await putCachedAudio(db, {
      key: 'es:Sulafat:Hola amigo',
      mimeType: 'audio/wav',
      base64Data: 'QUJDRA==',
      createdAt: 1000,
    });

    const createMock = vi.fn();
    const playClipMock = vi.fn().mockResolvedValue(true);
    const webSpeechMock = vi.fn().mockReturnValue(true);

    const usedSource = await speakWithFallback(
      db,
      {
        text: 'Hola amigo',
        langCode: 'es',
        geminiApiKey: 'test-key',
        ttsEnabled: true,
        ttsVoice: 'Sulafat',
        isOnline: true,
      },
      {
        clientFactory: () => ({ interactions: { create: createMock } }),
        playAudioClip: playClipMock,
        speakFallback: webSpeechMock,
      }
    );

    expect(usedSource).toBe('cache');
    expect(createMock).not.toHaveBeenCalled();
    expect(playClipMock).toHaveBeenCalledWith('audio/wav', 'QUJDRA==');
    expect(webSpeechMock).not.toHaveBeenCalled();
  });

  it('calls gemini-3.8-flash-lite-tts on cache miss, caches clip, and plays audio', async () => {
    const db = freshDb();
    const createMock = vi.fn().mockResolvedValue({
      output_audio: {
        mime_type: 'audio/wav',
        data: 'V0FWX0RBVEE=',
      },
    });
    const playClipMock = vi.fn().mockResolvedValue(true);
    const webSpeechMock = vi.fn().mockReturnValue(true);

    const usedSource = await speakWithFallback(
      db,
      {
        text: 'Buenos dias',
        langCode: 'es',
        geminiApiKey: 'test-key',
        ttsEnabled: true,
        ttsVoice: 'Kore',
        isOnline: true,
      },
      {
        clientFactory: () => ({ interactions: { create: createMock } }),
        playAudioClip: playClipMock,
        speakFallback: webSpeechMock,
      }
    );

    expect(usedSource).toBe('gemini-tts');
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: GEMINI_TTS_MODEL,
        input: 'Buenos dias',
        store: false,
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: 'Kore' }] },
      })
    );
    expect(playClipMock).toHaveBeenCalledWith('audio/wav', 'V0FWX0RBVEE=');
    expect(await db.audioCache.get('es:Kore:Buenos dias')).toBeDefined();
    expect(webSpeechMock).not.toHaveBeenCalled();
  });

  it('falls back silently to browser speechSynthesis when offline, missing key, or TTS fails', async () => {
    const db = freshDb();
    const createMock = vi.fn().mockRejectedValue(new Error('quota exceeded'));
    const playClipMock = vi.fn();
    const webSpeechMock = vi.fn().mockReturnValue(true);

    const offlineRes = await speakWithFallback(
      db,
      {
        text: 'Gracias',
        langCode: 'es',
        geminiApiKey: 'test-key',
        ttsEnabled: true,
        ttsVoice: 'Sulafat',
        isOnline: false,
        rate: 0.9,
      },
      {
        clientFactory: () => ({ interactions: { create: createMock } }),
        playAudioClip: playClipMock,
        speakFallback: webSpeechMock,
      }
    );
    expect(offlineRes).toBe('web-speech');
    expect(createMock).not.toHaveBeenCalled();
    expect(webSpeechMock).toHaveBeenCalledWith('Gracias', 'es', 0.9);

    const errorRes = await speakWithFallback(
      db,
      {
        text: 'Adios',
        langCode: 'es',
        geminiApiKey: 'test-key',
        ttsEnabled: true,
        ttsVoice: 'Sulafat',
        isOnline: true,
      },
      {
        clientFactory: () => ({ interactions: { create: createMock } }),
        playAudioClip: playClipMock,
        speakFallback: webSpeechMock,
      }
    );
    expect(errorRes).toBe('web-speech');
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(webSpeechMock).toHaveBeenCalledWith('Adios', 'es', 1);
  });
});
