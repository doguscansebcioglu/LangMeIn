import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../context/AppContext';
import { createDatabase, type LangMeInDB } from '../../db/database';
import {
  createCourse,
  createProfile,
  listItemsForCourse,
  updateProfileApiKey,
} from '../../db/repository';
import type { GeneratedLesson } from '../../domain/types';
import { AiClientError, type AiService } from '../../services/geminiClient';
import { LessonPage } from '../LessonPage';
import { NewLessonPage } from '../NewLessonPage';

function makeMockLesson(): GeneratedLesson {
  const items = Array.from({ length: 8 }, (_, i) => ({
    term: `w${i}`,
    translation: `t${i}`,
    example: `Example w${i}.`,
  }));
  const types = [
    'multiple_choice',
    'type_translation',
    'fill_blank',
    'listening',
    'multiple_choice',
    'type_translation',
    'fill_blank',
    'listening',
    'multiple_choice',
    'type_translation',
  ] as const;
  const exercises = types.map((type, idx) => {
    const itemIndex = idx < 8 ? idx : idx - 8;
    if (type === 'multiple_choice') {
      return {
        itemIndex,
        type,
        payload: {
          type,
          prompt: `MC ${idx}`,
          options: [`w${itemIndex}`, 'x1', 'x2', 'x3'] as [
            string,
            string,
            string,
            string,
          ],
          correctIndex: 0,
          hint: 'Hint',
          explanation: 'Exp',
        },
      };
    }
    if (type === 'type_translation') {
      return {
        itemIndex,
        type,
        payload: {
          type,
          prompt: `Type ${idx}`,
          direction: 'native_to_target' as const,
          acceptedAnswers: [`w${itemIndex}`],
          hint: 'Hint',
          explanation: 'Exp',
        },
      };
    }
    if (type === 'fill_blank') {
      return {
        itemIndex,
        type,
        payload: {
          type,
          prompt: `Fill ${idx}`,
          sentenceWithBlank: 'Say ___ now.',
          acceptedAnswers: [`w${itemIndex}`],
          hint: 'Hint',
          explanation: 'Exp',
        },
      };
    }
    return {
      itemIndex,
      type,
      payload: {
        type,
        spokenText: `w${itemIndex}`,
        fallbackPrompt: `Listen fallback ${idx}`,
        acceptedAnswers: [`w${itemIndex}`],
        hint: 'Hint',
        explanation: 'Exp',
      },
    };
  });
  return { items, exercises };
}

describe('NewLessonPage + LessonPage flow', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-lesson-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
    window.localStorage.clear();
  });

  it('saves nothing and shows Try again on failed lesson generation', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    await updateProfileApiKey(db, p.id, 'valid-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A1',
      placementDone: true,
    });

    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi
        .fn()
        .mockRejectedValue(
          new AiClientError('INVALID_RESPONSE', 'Bad format, please retry.')
        ),
      generateReviewExercises: vi.fn(),
    };

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/new-lesson`]}>
          <Routes>
            <Route
              path="/course/:courseId/new-lesson"
              element={<NewLessonPage />}
            />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    await user.click(
      await screen.findByRole('button', { name: /greetings & introductions/i })
    );
    await user.click(screen.getByRole('button', { name: /generate lesson/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /bad format, please retry/i
    );
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(await db.lessons.toArray()).toHaveLength(0);
    expect(await listItemsForCourse(db, c.id)).toHaveLength(0);
  });

  it('generates a lesson, runs all 10 exercises, updates mastery in Dexie, and marks lesson completed', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    await updateProfileApiKey(db, p.id, 'valid-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A1',
      placementDone: true,
    });

    const mockLesson = makeMockLesson();
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn().mockResolvedValue(mockLesson),
      generateReviewExercises: vi.fn(),
    };

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/new-lesson`]}>
          <Routes>
            <Route
              path="/course/:courseId/new-lesson"
              element={<NewLessonPage />}
            />
            <Route path="/lesson/:lessonId" element={<LessonPage />} />
            <Route path="/course/:courseId" element={<div>Course Home</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    await user.click(
      await screen.findByRole('button', { name: /food & drink/i })
    );
    await user.click(screen.getByRole('button', { name: /generate lesson/i }));

    // Wait for lesson runner to load first exercise
    await screen.findByText(/1 \/ 10/);

    // Complete all 10 exercises cleanly (listening will auto-fallback in jsdom where speechSynthesis lacks voices)
    for (let idx = 0; idx < 10; idx += 1) {
      const ex = mockLesson.exercises[idx];
      if (ex.payload.type === 'multiple_choice') {
        await user.click(
          screen.getByRole('button', { name: ex.payload.options[0] })
        );
      } else {
        const input = screen.getByLabelText(/your answer/i);
        await user.type(input, ex.payload.acceptedAnswers[0]);
      }
      await user.click(screen.getByRole('button', { name: /check/i }));
      await user.click(await screen.findByRole('button', { name: /continue/i }));
    }

    expect(await screen.findByText(/lesson complete/i)).toBeInTheDocument();

    const items = await listItemsForCourse(db, c.id);
    expect(items).toHaveLength(8);
    expect(items.every((item) => item.mastery === 1 && item.dueAt !== null)).toBe(
      true
    );

    const lessons = await db.lessons.toArray();
    expect(lessons).toHaveLength(1);
    expect(lessons[0].status).toBe('completed');
  });
});
