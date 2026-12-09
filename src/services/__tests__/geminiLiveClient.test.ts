import { describe, expect, it, vi } from 'vitest';
import { Modality, type LiveConnectParameters } from '@google/genai';
import { GEMINI_LIVE_MODEL } from '../../domain/aiConfig';
import { connectLiveTeacher } from '../geminiLiveClient';

describe('geminiLiveClient', () => {
  it('connects to gemini-3.8-live with Modality.AUDIO, transcriptions, and forwards realtime input and events', async () => {
    const sendRealtimeInputMock = vi.fn();
    const closeMock = vi.fn();
    let capturedParams: LiveConnectParameters | undefined;
    let capturedClientOptions: Record<string, unknown> | undefined;

    const connectMock = vi.fn(async (params: LiveConnectParameters) => {
      capturedParams = params;
      return {
        sendRealtimeInput: sendRealtimeInputMock,
        close: closeMock,
      };
    });

    const onOpen = vi.fn();
    const onAudioChunk = vi.fn();
    const onInputTranscript = vi.fn();
    const onOutputTranscript = vi.fn();
    const onInterrupted = vi.fn();
    const onTurnComplete = vi.fn();

    const connection = await connectLiveTeacher(
      {
        apiKey: 'gem-live-key',
        systemInstruction: 'Teach Spanish warmly.',
        voiceName: 'Sulafat',
      },
      {
        onOpen,
        onAudioChunk,
        onInputTranscript,
        onOutputTranscript,
        onInterrupted,
        onTurnComplete,
      },
      (clientOpts) => {
        capturedClientOptions = clientOpts as unknown as Record<string, unknown>;
        return {
          live: { connect: connectMock },
        };
      }
    );

    expect(capturedClientOptions).toEqual({
      apiKey: 'gem-live-key',
      httpOptions: { apiVersion: 'v1beta' },
    });
    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(capturedParams?.model).toBe(GEMINI_LIVE_MODEL);
    expect(capturedParams?.config).toEqual({
      responseModalities: [Modality.AUDIO],
      systemInstruction: { parts: [{ text: 'Teach Spanish warmly.' }] },
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Sulafat' } },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    });

    const callbacks = capturedParams?.callbacks as {
      onopen?: () => void;
      onmessage?: (msg: unknown) => void;
    };

    callbacks.onopen?.();
    expect(onOpen).toHaveBeenCalledTimes(1);

    callbacks.onmessage?.({
      serverContent: {
        inputTranscription: { text: 'Hola', finished: true },
        outputTranscription: { text: '¡Hola! ¿Cómo estás?', finished: false },
        modelTurn: {
          parts: [{ inlineData: { data: 'PCM_CHUNK', mimeType: 'audio/pcm' } }],
        },
      },
    });
    expect(onInputTranscript).toHaveBeenCalledWith('Hola', true);
    expect(onOutputTranscript).toHaveBeenCalledWith('¡Hola! ¿Cómo estás?', false);
    expect(onAudioChunk).toHaveBeenCalledWith('PCM_CHUNK');

    callbacks.onmessage?.({
      serverContent: {
        interrupted: true,
        turnComplete: true,
      },
    });
    expect(onInterrupted).toHaveBeenCalledTimes(1);
    expect(onTurnComplete).toHaveBeenCalledTimes(1);

    connection.sendAudioChunk('AUDIO_16K');
    expect(sendRealtimeInputMock).toHaveBeenCalledWith({
      audio: { data: 'AUDIO_16K', mimeType: 'audio/pcm;rate=16000' },
    });

    connection.endAudioStream();
    expect(sendRealtimeInputMock).toHaveBeenCalledWith({
      audioStreamEnd: true,
    });

    connection.sendText('Explain in English');
    expect(sendRealtimeInputMock).toHaveBeenCalledWith({
      text: 'Explain in English',
    });

    connection.close();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});
