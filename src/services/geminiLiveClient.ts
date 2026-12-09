import {
  Behavior,
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveConnectParameters,
  type LiveSendToolResponseParameters,
  type LiveServerMessage,
} from '@google/genai';
import { DEFAULT_TTS_VOICE, GEMINI_LIVE_MODEL } from '../domain/aiConfig';

export interface LiveSessionHandle {
  sendRealtimeInput(input: {
    audio?: { data: string; mimeType: string };
    audioStreamEnd?: boolean;
    text?: string;
  }): void;
  sendClientContent?(params: {
    turns?: Array<{ role: string; parts: Array<{ text: string }> }>;
    turnComplete?: boolean;
  }): void;
  sendToolResponse?(params: LiveSendToolResponseParameters): void;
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

export interface LiveToolCallRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LiveTeacherCallbacks {
  onOpen?: () => void;
  onAudioChunk?: (base64Pcm24k: string) => void;
  onInputTranscript?: (text: string, finished: boolean) => void;
  onOutputTranscript?: (text: string, finished: boolean) => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onToolCall?: (
    call: LiveToolCallRequest
  ) => Promise<Record<string, unknown>> | Record<string, unknown>;
  onError?: (message: string) => void;
  onClose?: (reason?: string) => void;
}

export interface LiveTeacherConnection {
  sendAudioChunk(base64Pcm16k: string): void;
  endAudioStream(): void;
  sendText(text: string): void;
  sendClientTurn?(text: string): void;
  close(): void;
}

export const LIVE_TEACHER_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'update_grammar_status',
    description:
      'Updates the learner mastery status for a CEFR grammar unit. Mark "mastered" ONLY after the learner produces 2-3 unassisted correct examples. Mark "deferred" ONLY if the learner gets stuck 3+ consecutive times and agrees to revisit later.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        unitId: { type: Type.STRING, description: 'Exact grammar unit ID.' },
        status: {
          type: Type.STRING,
          enum: ['in_progress', 'mastered', 'deferred'],
          description: 'Updated mastery status.',
        },
        reason: {
          type: Type.STRING,
          description: 'Brief pedagogical reason for deferral or mastery note.',
        },
      },
      required: ['unitId', 'status'],
    },
  },
  {
    name: 'record_teacher_note',
    description:
      'Saves a persistent private teacher observation across sessions (e.g., recurring mistakes, strengths, personal context, or lesson wrap-up summary).',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: ['mistake', 'strength', 'preference', 'session_summary'],
        },
        note: {
          type: Type.STRING,
          description: 'Concise actionable teacher note remembered next lesson.',
        },
        unitId: {
          type: Type.STRING,
          description: 'Optional related grammar unit ID.',
        },
      },
      required: ['category', 'note'],
    },
  },
  {
    name: 'show_whiteboard_card',
    description:
      'Displays a visual grammar rule or correction card on the learner Whiteboard next to the conversation.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Short rule or contrast title.' },
        explanation: {
          type: Type.STRING,
          description: 'Clear 1-2 sentence explanation (in nativeLanguage in Coach mode).',
        },
        correctExample: {
          type: Type.STRING,
          description: 'Natural target-language example sentence.',
        },
        incorrectExample: {
          type: Type.STRING,
          description: 'Optional incorrect phrasing to contrast and fix.',
        },
      },
      required: ['title', 'explanation', 'correctExample'],
    },
  },
  {
    name: 'save_vocab_to_review',
    description:
      'Adds a useful target-language word or chunk taught during the session directly to the learner spaced-repetition Review deck.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        term: { type: Type.STRING, description: 'Target language word or chunk.' },
        translation: {
          type: Type.STRING,
          description: 'Meaning in learner native language.',
        },
        example: {
          type: Type.STRING,
          description: 'Short natural sentence using the term.',
        },
      },
      required: ['term', 'translation', 'example'],
    },
  },
];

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
    enableTools?: boolean;
  },
  callbacks: LiveTeacherCallbacks,
  clientFactory: LiveClientFactory = defaultLiveClientFactory
): Promise<LiveTeacherConnection> {
  const client = clientFactory({
    apiKey: params.apiKey.trim(),
    httpOptions: { apiVersion: 'v1beta' },
  });

  const voiceName = params.voiceName?.trim() || DEFAULT_TTS_VOICE;
  const includeTools = params.enableTools !== false;
  let sessionHandle: LiveSessionHandle | null = null;

  sessionHandle = await client.live.connect({
    model: GEMINI_LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName } },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      ...(includeTools
        ? { tools: [{ functionDeclarations: LIVE_TEACHER_FUNCTION_DECLARATIONS }] }
        : {}),
    },
    callbacks: {
      onopen: () => {
        callbacks.onOpen?.();
      },
      onmessage: async (message: LiveServerMessage) => {
        const content = message.serverContent;
        if (content) {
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
        }

        const functionCalls = message.toolCall?.functionCalls ?? [];
        if (functionCalls.length > 0 && callbacks.onToolCall) {
          const functionResponses = [];
          for (const call of functionCalls) {
            const callName = call.name ?? 'unknown';
            const callId = call.id ?? `${callName}-${Date.now()}`;
            const args =
              call.args && typeof call.args === 'object'
                ? (call.args as Record<string, unknown>)
                : {};
            let output: Record<string, unknown> = { ok: true };
            try {
              output = await callbacks.onToolCall({
                id: callId,
                name: callName,
                args,
              });
            } catch (err) {
              output = {
                ok: false,
                error: err instanceof Error ? err.message : 'Tool execution error',
              };
            }
            functionResponses.push({
              id: callId,
              name: callName,
              response: { output },
            });
          }

          sessionHandle?.sendToolResponse?.({ functionResponses });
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
      sessionHandle.sendRealtimeInput({
        audio: { data: base64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
      });
    },
    endAudioStream() {
      sessionHandle.sendRealtimeInput({ audioStreamEnd: true });
    },
    sendText(text: string) {
      const trimmed = text.trim();
      if (trimmed) {
        sessionHandle.sendRealtimeInput({ text: trimmed });
      }
    },
    sendClientTurn(text: string) {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (sessionHandle.sendClientContent) {
        sessionHandle.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: trimmed }] }],
          turnComplete: true,
        });
      } else {
        sessionHandle.sendRealtimeInput({ text: trimmed });
      }
    },
    close() {
      sessionHandle.close();
    },
  };
}
