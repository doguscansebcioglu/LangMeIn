import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../context/AppContext';
import { createDatabase, type LangMeInDB } from '../../db/database';
import {
  createCourse,
  createProfile,
  getCourse,
  listItemsForCourse,
  updateProfileApiKey,
} from '../../db/repository';
import type { CefrLevel, PlacementQuestion } from '../../domain/types';
import type { AiService } from '../../services/geminiClient';
import { PlacementPage } from '../PlacementPage';

const LEVELS: CefrLevel[] = [
  'A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'C1', 'C1', 'C2', 'C2',
];

function makeMockQuestions(): PlacementQuestion[] {
  return LEVELS.map((level, i) => ({
    level,
    prompt: `Placement Q${i + 1} (${level})`,
    options: [`Right-${i}`, `WrongA-${i}`, `WrongB-${i}`, `WrongC-${i}`] as [
      string,
      string,
      string,
      string,
    ],
    correctIndex: 0,
    explanation: `Explanation ${i + 1}`,
  }));
}

describe('PlacementPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-placement-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
    window.localStorage.clear();
  });

  it('runs 12 placement questions, scores level accurately, saves level without adding review items', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    await updateProfileApiKey(db, p.id, 'valid-key');
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'fr',
      level: 'A1',
      placementDone: false,
    });

    const questions = makeMockQuestions();
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn().mockResolvedValue(questions),
      generateLesson: vi.fn(),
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
        <MemoryRouter initialEntries={[`/course/${c.id}/placement`]}>
          <Routes>
            <Route
              path="/course/:courseId/placement"
              element={<PlacementPage />}
            />
            <Route path="/course/:courseId" element={<div>Course Home</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    // Answer A1 & A2 right (indices 0..3), and B1..C2 wrong (indices 4..11) -> expected score: A2
    for (let i = 0; i < 12; i += 1) {
      await screen.findByText(questions[i].prompt);
      const optionLabel = i < 4 ? `Right-${i}` : `WrongA-${i}`;
      await user.click(screen.getByRole('button', { name: optionLabel }));
      await user.click(screen.getByRole('button', { name: /check/i }));
      await user.click(await screen.findByRole('button', { name: /next|finish/i }));
    }

    expect(
      await screen.findByText(/recommended level:\s*a2/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /accept a2/i }));

    await waitFor(() => {
      expect(screen.getByText('Course Home')).toBeInTheDocument();
    });

    const updated = await getCourse(db, c.id);
    expect(updated?.level).toBe('A2');
    expect(updated?.placementDone).toBe(true);
    expect(await listItemsForCourse(db, c.id)).toHaveLength(0);
  });
});
