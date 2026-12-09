import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../context/AppContext';
import { createDatabase, type LangMeInDB } from '../../db/database';
import {
  createCourse,
  createProfile,
  updateProfileAiSettings,
  updateProfileApiKey,
} from '../../db/repository';
import type { AiService } from '../../services/geminiClient';
import * as liveClient from '../../services/geminiLiveClient';
import { LiveTeacherPage } from '../LiveTeacherPage';
import { shouldGateMicAudio } from '../../components/LiveTeacherRoom';

describe('LiveTeacherPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-live-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
  });

  const noopAiService: AiService = {
    validateApiKey: vi.fn(),
    generatePlacementTest: vi.fn(),
    generateLesson: vi.fn(),
    generateReviewExercises: vi.fn(),
  };

  it('prompts for Gemini key when none is saved and links to Settings', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Ada', nativeLanguage: 'en' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A1',
      placementDone: true,
    });

    render(
      <AppProvider
        db={db}
        aiService={noopAiService}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/live-teacher`]}>
          <Routes>
            <Route
              path="/course/:courseId/live-teacher"
              element={<LiveTeacherPage />}
            />
            <Route path="/settings" element={<div>Settings Page</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    expect(await screen.findByText(/gemini api key required/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open settings/i })).toHaveAttribute(
      'href',
      '/settings'
    );
  });

  it('connects live teacher in Bilingual Coach vs Immersion mode and supports text replies without mic', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Ada', nativeLanguage: 'tr' });
    await updateProfileApiKey(db, p.id, 'gem-live-test');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A2',
      placementDone: true,
    });

    const sendTextMock = vi.fn();
    const closeMock = vi.fn();
    const connectSpy = vi
      .spyOn(liveClient, 'connectLiveTeacher')
      .mockImplementation(async (_params, callbacks) => {
        callbacks.onOpen?.();
        callbacks.onOutputTranscript?.('¡Hola! ¿Cómo estás hoy?', true);
        return {
          sendAudioChunk: vi.fn(),
          endAudioStream: vi.fn(),
          sendText: sendTextMock,
          close: closeMock,
        };
      });

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={noopAiService}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/live-teacher`]}>
          <Routes>
            <Route
              path="/course/:courseId/live-teacher"
              element={<LiveTeacherPage />}
            />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    expect(
      await screen.findByRole('button', { name: /guided bilingual coach/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /full immersion roleplay/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /free roleplay/i }));
    await user.click(screen.getByRole('button', { name: /ordering coffee/i }));
    await user.click(
      screen.getByRole('button', { name: /start live teacher/i })
    );

    await waitFor(() => {
      expect(connectSpy).toHaveBeenCalledTimes(1);
    });
    expect(connectSpy.mock.calls[0][0].systemInstruction).toContain('Turkish');
    expect(connectSpy.mock.calls[0][0].systemInstruction).toContain(
      'Ordering coffee'
    );

    expect(
      await screen.findByText('¡Hola! ¿Cómo estás hoy?')
    ).toBeInTheDocument();
    // In jsdom navigator.mediaDevices is unavailable, so HTTP/mic warning + text fallback should appear
    expect(
      screen.getByText(/microphone capture requires https/i)
    ).toBeInTheDocument();

    const textBox = screen.getByLabelText(/reply to teacher/i);
    await user.type(textBox, 'Un cafe por favor');
    await user.click(screen.getByRole('button', { name: /send/i }));
    expect(sendTextMock).toHaveBeenCalledWith('Un cafe por favor');
    expect(await screen.findByText('Un cafe por favor')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /simpler & slower/i })
    );
    expect(sendTextMock).toHaveBeenCalledWith(
      expect.stringMatching(/slow down/i)
    );
    const savedNotes = await db.teacherNotes.toArray();
    expect(
      savedNotes.some(
        (n) => n.category === 'preference' && /slower/i.test(n.content)
      )
    ).toBe(true);
  });

  it('starts topic-free adaptive grammar lesson by default, updates Dexie notebook/progress via live tools, and renders Teacher Whiteboard cards', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Deniz', nativeLanguage: 'tr' });
    await updateProfileApiKey(db, p.id, 'gem-live-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'de',
      level: 'A2',
      placementDone: true,
    });

    const connectSpy = vi
      .spyOn(liveClient, 'connectLiveTeacher')
      .mockImplementation(async (_params, callbacks) => {
        callbacks.onOpen?.();
        await callbacks.onToolCall?.({
          id: 't-1',
          name: 'show_whiteboard_card',
          args: {
            title: 'Perfekt Auxiliary Rule',
            explanation: 'Use sein with motion verbs like gehen.',
            incorrectExample: 'Ich habe gegangen.',
            correctExample: 'Ich bin gegangen.',
          },
        });
        await callbacks.onToolCall?.({
          id: 't-2',
          name: 'record_teacher_note',
          args: {
            category: 'mistake',
            note: 'Remember sein + Partizip II for motion verbs.',
            unitId: 'de-a2-perfekt-haben-sein',
          },
        });
        await callbacks.onToolCall?.({
          id: 't-3',
          name: 'update_grammar_status',
          args: {
            unitId: 'de-a2-perfekt-haben-sein',
            status: 'deferred',
            reason: 'Learner asked to revisit auxiliary choice next time.',
          },
        });
        return {
          sendAudioChunk: vi.fn(),
          endAudioStream: vi.fn(),
          sendText: vi.fn(),
          close: vi.fn(),
        };
      });

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={noopAiService}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/live-teacher`]}>
          <Routes>
            <Route
              path="/course/:courseId/live-teacher"
              element={<LiveTeacherPage />}
            />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    // Defaults to topic-free Adaptive Curriculum showing first A2 unit
    expect(
      await screen.findByRole('heading', {
        name: /Next Lesson: Perfekt Conversational Past/i,
      })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /start live teacher/i })
    );

    await waitFor(() => {
      expect(connectSpy).toHaveBeenCalledTimes(1);
    });
    expect(connectSpy.mock.calls[0][0].systemInstruction).toContain(
      'de-a2-perfekt-haben-sein'
    );

    // Whiteboard panel renders the card emitted by show_whiteboard_card
    expect(await screen.findByText('Perfekt Auxiliary Rule')).toBeInTheDocument();
    expect(screen.getByText('Ich bin gegangen.')).toBeInTheDocument();
    expect(screen.getByText('Ich habe gegangen.')).toBeInTheDocument();

    // Dexie notebook & grammar progress persisted in real time
    expect(
      await screen.findByText(/Remember sein \+ Partizip II/i)
    ).toBeInTheDocument();
    const storedProgress = await db.grammarProgress.toArray();
    expect(storedProgress).toHaveLength(1);
    expect(storedProgress[0].status).toBe('deferred');
  });

  it('gates outgoing mic audio while teacher output is playing unless echo shield is disabled', () => {
    const activePlayer = { isOutputActive: () => true };
    const idlePlayer = { isOutputActive: () => false };

    expect(shouldGateMicAudio(activePlayer, true)).toBe(true);
    expect(shouldGateMicAudio(activePlayer, false)).toBe(false);
    expect(shouldGateMicAudio(idlePlayer, true)).toBe(false);
    expect(shouldGateMicAudio(null, true)).toBe(false);
  });

  it('offers Turn-by-Turn Coach fallback for OpenRouter-only profiles and saves whiteboard + vocab', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Nora', nativeLanguage: 'en' });
    await updateProfileAiSettings(db, p.id, {
      aiProvider: 'openrouter',
      openRouterApiKey: 'or-key-123',
      ttsEnabled: false,
    });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'fr',
      level: 'A1',
      placementDone: true,
    });

    const chatSpy = vi.fn().mockResolvedValue({
      reply: 'Bonjour ! Comment ça va ?',
      whiteboardCard: {
        title: 'Greeting in French',
        explanation: 'Use Bonjour during the day.',
        correctExample: 'Bonjour ! Comment ça va ?',
      },
      saveVocab: {
        term: 'Bonjour',
        translation: 'Hello',
        example: 'Bonjour, madame.',
      },
    });

    const aiWithTurn: AiService = {
      ...noopAiService,
      chatTutorTurn: chatSpy,
    };

    const user = userEvent.setup();
    render(
      <AppProvider
        db={db}
        aiService={aiWithTurn}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/live-teacher`]}>
          <Routes>
            <Route
              path="/course/:courseId/live-teacher"
              element={<LiveTeacherPage />}
            />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const startBtn = await screen.findByRole('button', {
      name: /start turn-by-turn coach/i,
    });
    await user.click(startBtn);

    expect(chatSpy).toHaveBeenCalledTimes(1);
    expect(
      (await screen.findAllByText('Bonjour ! Comment ça va ?')).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Greeting in French')).toBeInTheDocument();

    const items = await db.items.toArray();
    expect(items.some((i) => i.term === 'Bonjour')).toBe(true);
  });
});
