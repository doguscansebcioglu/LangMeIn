import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../../context/AppContext';
import { createDatabase, type LangMeInDB } from '../../db/database';
import { createCourse, createProfile } from '../../db/repository';
import type { AiService } from '../../services/geminiClient';
import { StudyGuidesPage } from '../StudyGuidesPage';

describe('StudyGuidesPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-guides-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
  });

  const noopAi: AiService = {
    validateApiKey: vi.fn(),
    generatePlacementTest: vi.fn(),
    generateLesson: vi.fn(),
    generateReviewExercises: vi.fn(),
  };

  it('renders Quick Cheat Sheet, Curriculum Guide, and Learning Playbook tabs cleanly offline', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Ada', nativeLanguage: 'tr' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'de',
      level: 'A2',
      placementDone: true,
    });

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={noopAi}
        initialOnline={false}
        initialActiveProfileId={p.id}
      >
        <MemoryRouter initialEntries={[`/course/${c.id}/guides`]}>
          <Routes>
            <Route
              path="/course/:courseId/guides"
              element={<StudyGuidesPage />}
            />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    expect(
      await screen.findByText(/German Cheat Sheet & Study Guides/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Your active level:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Nominativ/i).length).toBeGreaterThan(0);

    await user.click(
      screen.getByRole('button', { name: /Phonetics & Script/i })
    );
    expect(
      (await screen.findAllByText(/Umlauts/i)).length
    ).toBeGreaterThan(0);

    await user.click(
      screen.getByRole('button', { name: /Verbs & Patterns/i })
    );
    expect(
      (await screen.findAllByText(/Satzklammer/i)).length
    ).toBeGreaterThan(0);

    await user.click(
      screen.getByRole('button', { name: /A1–C2 Curriculum Guide/i })
    );
    expect(
      (await screen.findAllByText(/A2 — Waystage/i)).length
    ).toBeGreaterThan(0);

    await user.click(
      screen.getByRole('button', { name: /Method & False Friends/i })
    );
    expect(
      (await screen.findAllByText(/Comprehensible Input/i)).length
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText(/bekommen/i)).length
    ).toBeGreaterThan(0);
  });
});
