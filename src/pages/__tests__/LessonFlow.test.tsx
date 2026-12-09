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

  it('guides through v2 4-stage flow (Immerse -> Explain -> Practice -> Speak) and marks completed after Stage 4', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Leo', nativeLanguage: 'en' });
    await updateProfileApiKey(db, p.id, 'valid-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A2',
      placementDone: true,
    });

    const v2Lesson: GeneratedLesson = {
      ...makeMockLesson(),
      dialogue: {
        title: 'Cafe Morning',
        setting: 'Ordering a coffee at a sunny terrace',
        lines: [
          { speaker: 'Barista', text: 'Buenos dias, w0', translation: 'Good morning, t0' },
          { speaker: 'Leo', text: 'Hola, w1 por favor', translation: 'Hello, t1 please' },
          { speaker: 'Barista', text: 'Claro, w2', translation: 'Sure, t2' },
          { speaker: 'Leo', text: 'Gracias, w3', translation: 'Thanks, t3' },
        ],
      },
      teachingNotes: {
        overview: 'Polite cafe ordering focuses on soft requests.',
        patterns: [
          {
            title: 'Using por favor at the end',
            explanation: 'Softens requests just like in English.',
            example: 'Un cafe por favor.',
          },
        ],
        culturalTip: 'Greet the barista before stating your order.',
      },
      roleplayPrompt: {
        scenario: 'Morning coffee order in Madrid',
        teacherRole: 'Friendly barista',
        learnerGoal: 'Order a coffee and ask for the bill',
      },
    };

    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn().mockResolvedValue(v2Lesson),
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
            <Route path="/settings" element={<div>Settings Screen</div>} />
            <Route path="/course/:courseId" element={<div>Course Home</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    await user.click(
      await screen.findByRole('button', { name: /ordering at a restaurant/i })
    );
    await user.click(screen.getByRole('button', { name: /generate lesson/i }));

    // Stage 1: Immerse
    expect(await screen.findByText('Cafe Morning')).toBeInTheDocument();
    expect(screen.getByText('Buenos dias, w0')).toBeInTheDocument();
    expect(screen.queryByText('Good morning, t0')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /show all translations/i }));
    expect(screen.getByText('Good morning, t0')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /continue to explanation/i }));

    // Stage 2: Explain & Notice
    expect(
      await screen.findByText(/Polite cafe ordering focuses on soft requests/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Using por favor at the end/i)).toBeInTheDocument();
    expect(screen.getByText(/Greet the barista/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /show spanish quick cheat sheet/i })
    );
    expect(await screen.findByText(/DOCTOR vs\. PLACE/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start practice/i }));

    // Stage 3: Practice (10 exercises)
    await screen.findByText(/1 \/ 10/);
    for (let idx = 0; idx < 10; idx += 1) {
      const ex = v2Lesson.exercises[idx];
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

    // Should now move to Stage 4 (Speak) while keeping status 'in_progress' until finished
    expect(
      await screen.findByText(/Morning coffee order in Madrid/i)
    ).toBeInTheDocument();
    let storedLessons = await db.lessons.toArray();
    expect(storedLessons[0].status).toBe('in_progress');
    expect(storedLessons[0].stage).toBe('speak');

    // Stepper tab allows jumping back to Explain anytime
    await user.click(screen.getByRole('button', { name: /2\. explain/i }));
    expect(
      await screen.findByText(/Polite cafe ordering focuses on soft requests/i)
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /4\. speak/i }));

    await user.click(await screen.findByRole('button', { name: /finish lesson/i }));
    storedLessons = await db.lessons.toArray();
    expect(storedLessons[0].status).toBe('completed');
    expect(storedLessons[0].stage).toBe('completed');
  });
});
