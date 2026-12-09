import { GoogleGenAI, Modality, type LiveConnectParameters, type LiveServerMessage } from '@google/genai';
import { DEFAULT_TTS_VOICE, GEMINI_LIVE_MODEL } from '../domain/aiConfig';

export interface LiveSessionHandle {
  sendRealtimeInput(input: {
    audio?: { data: string; mimeType: string };
    audioStreamEnd?: boolean;
    text?: string;
  }): void;
  close(): void;
}

export interface LiveClientLike {
  live: {
    connect(params: LiveConnectParameters): Promise<LiveSessionHandle>;
  };
}

export type LiveClientFactory = (options: {
  apiKey: string;
  httpOptions: { apiVersion: 'v1beta' };
}) => LiveClientLike;

export interface LiveTeacherCallbacks {
  onOpen?: () => void;
  onAudioChunk?: (base64Pcm24k: string) => void;
  onInputTranscript?: (text: string, finished: boolean) => void;
  onOutputTranscript?: (text: string, finished: boolean) => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onError?: (message: string) => void;
  onClose?: (reason?: string) => void;
}

export interface LiveTeacherConnection {
  sendAudioChunk(base64Pcm16k: string): void;
  endAudioStream(): void;
  sendText(text: string): void;
  close(): void;
}

function defaultLiveClientFactory(options: {
  apiKey: string;
  httpOptions: { apiVersion: 'v1beta' };
}): LiveClientLike {
  return new GoogleGenAI(options) as unknown as LiveClientLike;
}

export async function connectLiveTeacher(
  params: {
    apiKey: string;
    systemInstruction: string;
    voiceName?: string;
  },
  callbacks: LiveTeacherCallbacks,
  clientFactory: LiveClientFactory = defaultLiveClientFactory
): Promise<LiveTeacherConnection> {
  const client = clientFactory({
    apiKey: params.apiKey.trim(),
    httpOptions: { apiVersion: 'v1beta' },
  });

  const voiceName = params.voiceName?.trim() || DEFAULT_TTS_VOICE;

  const session = await client.live.connect({
    model: GEMINI_LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName } },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
    callbacks: {
      onopen: () => {
        callbacks.onOpen?.();
      },
      onmessage: (message: LiveServerMessage) => {
        const content = message.serverContent;
        if (!content) return;

        if (content.interrupted) {
          callbacks.onInterrupted?.();
        }

        if (content.inputTranscription?.text) {
          callbacks.onInputTranscript?.(
            content.inputTranscription.text,
            Boolean(content.inputTranscription.finished)
          );
        }

        if (content.outputTranscription?.text) {
          callbacks.onOutputTranscript?.(
            content.outputTranscription.text,
            Boolean(content.outputTranscription.finished)
          );
        }

        const parts = content.modelTurn?.parts ?? [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            callbacks.onAudioChunk?.(part.inlineData.data);
          }
        }

        if (content.turnComplete) {
          callbacks.onTurnComplete?.();
        }
      },
      onerror: (evt: unknown) => {
        const msg =
          evt instanceof Error
            ? evt.message
            : typeof evt === 'object' &&
                evt !== null &&
                'message' in evt &&
                typeof (evt as { message?: unknown }).message === 'string'
              ? (evt as { message: string }).message
              : 'Live voice session encountered a connection error.';
        callbacks.onError?.(msg);
      },
      onclose: (evt: unknown) => {
        const reason =
          typeof evt === 'object' &&
          evt !== null &&
          'reason' in evt &&
          typeof (evt as { reason?: unknown }).reason === 'string'
            ? (evt as { reason: string }).reason
            : undefined;
        callbacks.onClose?.(reason);
      },
    },
  });

  return {
    sendAudioChunk(base64Pcm16k: string) {
      session.sendRealtimeInput({
        audio: { data: base64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
      });
    },
    endAudioStream() {
      session.sendRealtimeInput({ audioStreamEnd: true });
    },
    sendText(text: string) {
      const trimmed = text.trim();
      if (trimmed) {
        session.sendRealtimeInput({ text: trimmed });
      }
    },
    close() {
      session.close();
    },
  };
}
