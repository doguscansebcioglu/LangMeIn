import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../context/AppContext';
import { createDatabase, type LangMeInDB } from '../../db/database';
import {
  createCourse,
  createProfile,
  listItemsForCourse,
  saveGeneratedLesson,
  updateProfileApiKey,
} from '../../db/repository';
import type { GeneratedLesson } from '../../domain/types';
import type { AiService } from '../../services/geminiClient';
import { ReviewPage } from '../ReviewPage';

function makeSeedLesson(): GeneratedLesson {
  return {
    items: Array.from({ length: 8 }, (_, i) => ({
      term: `term-${i}`,
      translation: `trans-${i}`,
      example: `Example ${i}.`,
    })),
    exercises: Array.from({ length: 10 }, (_, i) => ({
      itemIndex: i < 8 ? i : i - 8,
      type: 'multiple_choice' as const,
      payload: {
        type: 'multiple_choice' as const,
        prompt: `Pick term-${i < 8 ? i : i - 8}`,
        options: [`term-${i < 8 ? i : i - 8}`, 'wrong1', 'wrong2', 'wrong3'] as [
          string,
          string,
          string,
          string,
        ],
        correctIndex: 0,
        hint: 'Hint',
        explanation: 'Explanation',
      },
    })),
  };
}

describe('ReviewPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-review-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
    window.localStorage.clear();
  });

  async function seedDueItem(db: LangMeInDB) {
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    await updateProfileApiKey(db, p.id, 'saved-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'de',
      level: 'A1',
      placementDone: true,
    });
    const saved = await saveGeneratedLesson(db, {
      courseId: c.id,
      topic: 'Basics',
      level: 'A1',
      generated: makeSeedLesson(),
    });
    // Mark item 0 as due in the past with mastery 1
    await db.items.update(saved.items[0].id, {
      mastery: 1,
      dueAt: Date.now() - 10_000,
      lastExerciseType: 'multiple_choice',
    });
    return { profile: p, course: c, item: saved.items[0] };
  }

  it('runs reviews offline from stored exercises without calling AiService and updates mastery', async () => {
    const db = freshDb();
    const { profile, course, item } = await seedDueItem(db);

    const generateReviewExercises = vi.fn();
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises,
    };

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={false}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={[`/course/${course.id}/review`]}>
          <Routes>
            <Route path="/course/:courseId/review" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    await user.click(await screen.findByRole('button', { name: 'term-0' }));
    await user.click(screen.getByRole('button', { name: /check/i }));
    await user.click(await screen.findByRole('button', { name: /continue/i }));

    expect(await screen.findByText(/review complete/i)).toBeInTheDocument();
    expect(generateReviewExercises).not.toHaveBeenCalled();

    const updated = (await listItemsForCourse(db, course.id)).find(
      (i) => i.id === item.id
    );
    expect(updated?.mastery).toBe(2);
  });

  it('silently falls back to stored exercises without error when online AI batch generation fails', async () => {
    const db = freshDb();
    const { profile, course } = await seedDueItem(db);

    const generateReviewExercises = vi
      .fn()
      .mockRejectedValue(new Error('Gemini temporarily unavailable'));
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises,
    };

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={[`/course/${course.id}/review`]}>
          <Routes>
            <Route path="/course/:courseId/review" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(generateReviewExercises).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'term-0' }));
    await user.click(screen.getByRole('button', { name: /check/i }));
    await user.click(await screen.findByRole('button', { name: /continue/i }));

    expect(await screen.findByText(/review complete/i)).toBeInTheDocument();
  });
});
