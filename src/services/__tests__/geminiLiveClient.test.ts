import { describe, expect, it, vi } from 'vitest';
import {
  Behavior,
  Modality,
  type FunctionDeclaration,
  type LiveConnectParameters,
} from '@google/genai';
import { GEMINI_LIVE_MODEL } from '../../domain/aiConfig';
import { connectLiveTeacher } from '../geminiLiveClient';

describe('geminiLiveClient', () => {
  it('connects to gemini-3.8-live with Modality.AUDIO, transcriptions, and forwards realtime input and events', async () => {
    const sendRealtimeInputMock = vi.fn();
    const sendToolResponseMock = vi.fn();
    const closeMock = vi.fn();
    let capturedParams: LiveConnectParameters | undefined;
    let capturedClientOptions: Record<string, unknown> | undefined;

    const connectMock = vi.fn(async (params: LiveConnectParameters) => {
      capturedParams = params;
      return {
        sendRealtimeInput: sendRealtimeInputMock,
        sendToolResponse: sendToolResponseMock,
        close: closeMock,
      };
    });

    const onOpen = vi.fn();
    const onAudioChunk = vi.fn();
    const onInputTranscript = vi.fn();
    const onOutputTranscript = vi.fn();
    const onInterrupted = vi.fn();
    const onTurnComplete = vi.fn();
    const onToolCall = vi.fn(async () => ({ ok: true }));

    const connection = await connectLiveTeacher(
      {
        apiKey: 'gem-live-key',
        systemInstruction: 'Teach Spanish warmly.',
        voiceName: 'Sulafat',
        enableTools: true,
      },
      {
        onOpen,
        onAudioChunk,
        onInputTranscript,
        onOutputTranscript,
        onInterrupted,
        onTurnComplete,
        onToolCall,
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
    expect(capturedParams?.config?.responseModalities).toEqual([Modality.AUDIO]);
    const toolObj = capturedParams?.config?.tools?.[0] as
      | { functionDeclarations?: FunctionDeclaration[] }
      | undefined;
    expect(toolObj?.functionDeclarations).toHaveLength(4);
    expect(
      toolObj?.functionDeclarations?.every(
        (fn) => fn.behavior === Behavior.NON_BLOCKING
      )
    ).toBe(true);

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

    await callbacks.onmessage?.({
      toolCall: {
        functionCalls: [
          {
            id: 'call-1',
            name: 'show_whiteboard_card',
            args: {
              title: 'Dativ Reminder',
              explanation: 'Use mir after kalt.',
              correctExample: 'Mir ist kalt.',
              incorrectExample: 'Ich bin kalt.',
            },
          },
        ],
      },
    });
    expect(onToolCall).toHaveBeenCalledWith({
      id: 'call-1',
      name: 'show_whiteboard_card',
      args: {
        title: 'Dativ Reminder',
        explanation: 'Use mir after kalt.',
        correctExample: 'Mir ist kalt.',
        incorrectExample: 'Ich bin kalt.',
      },
    });
    expect(sendToolResponseMock).toHaveBeenCalledWith({
      functionResponses: [
        {
          id: 'call-1',
          name: 'show_whiteboard_card',
          response: { output: { ok: true } },
        },
      ],
    });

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
