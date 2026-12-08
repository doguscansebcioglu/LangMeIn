import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createDatabase, type LangMeInDB } from '../../db/database';
import { listProfiles } from '../../db/repository';
import type { AiService } from '../../services/geminiClient';
import { AppProvider } from '../../context/AppContext';
import { OnboardingPage } from '../OnboardingPage';

function makeMockAi(): AiService {
  return {
    validateApiKey: vi.fn(),
    generatePlacementTest: vi.fn(),
    generateLesson: vi.fn(),
    generateReviewExercises: vi.fn(),
  };
}

describe('OnboardingPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-onboarding-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
    window.localStorage.clear();
  });

  it('creates a local profile in IndexedDB and navigates to add-language', async () => {
    const db = freshDb();
    const user = userEvent.setup();

    render(
      <AppProvider db={db} aiService={makeMockAi()} initialOnline={true}>
        <MemoryRouter initialEntries={['/onboarding']}>
          <Routes>
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/add-language" element={<div>Add Language Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const nameInput = await screen.findByLabelText(/display name/i);
    const nativeSelect = screen.getByLabelText(/native language/i);

    await user.type(nameInput, 'Dogus');
    await user.selectOptions(nativeSelect, 'tr');
    await user.click(screen.getByRole('button', { name: /create profile/i }));

    await waitFor(() => {
      expect(screen.getByText('Add Language Screen')).toBeInTheDocument();
    });

    const profiles = await listProfiles(db);
    expect(profiles).toHaveLength(1);
    expect(profiles[0].name).toBe('Dogus');
    expect(profiles[0].nativeLanguage).toBe('tr');
  });
});
