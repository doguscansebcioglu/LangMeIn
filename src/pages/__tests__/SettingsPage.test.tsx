import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createDatabase, type LangMeInDB } from '../../db/database';
import { createProfile, getProfile, listProfiles } from '../../db/repository';
import { AiClientError, type AiService } from '../../services/geminiClient';
import { AppProvider } from '../../context/AppContext';
import { SettingsPage } from '../SettingsPage';

describe('SettingsPage', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-settings-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
    window.localStorage.clear();
  });

  it('validates and saves a valid API key, and rejects an invalid key without saving', async () => {
    const db = freshDb();
    const profile = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });

    const validateApiKey = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        error: new AiClientError('UNAUTHORIZED', 'Invalid Gemini API key.'),
      })
      .mockResolvedValueOnce({ ok: true });

    const aiService: AiService = {
      validateApiKey,
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };

    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const keyInput = await screen.findByLabelText(/gemini api key/i);
    await user.type(keyInput, 'bad-key');
    await user.click(screen.getByRole('button', { name: /validate & save/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid gemini api key/i);
    expect((await getProfile(db, profile.id))?.apiKey).toBeNull();

    await user.clear(keyInput);
    await user.type(keyInput, 'good-key');
    await user.click(screen.getByRole('button', { name: /validate & save/i }));

    await waitFor(async () => {
      expect((await getProfile(db, profile.id))?.apiKey).toBe('good-key');
    });
    expect(
      await screen.findByText(/key saved on this device/i)
    ).toBeInTheDocument();
  });

  it('allows cancelling an in-flight API key validation', async () => {
    const db = freshDb();
    const profile = await createProfile(db, { name: 'Sam', nativeLanguage: 'en' });

    const validateApiKey = vi.fn(
      (_key: string, opts?: { signal?: AbortSignal }) =>
        new Promise<{ ok: true } | { ok: false; error: AiClientError }>((resolve) => {
          opts?.signal?.addEventListener('abort', () => {
            resolve({
              ok: false,
              error: new AiClientError('NETWORK', 'Request cancelled.'),
            });
          });
        })
    );

    const aiService: AiService = {
      validateApiKey,
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };
    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const keyInput = await screen.findByLabelText(/gemini api key/i);
    await user.type(keyInput, 'slow-key');
    await user.click(screen.getByRole('button', { name: /validate & save/i }));

    expect(
      await screen.findByRole('button', { name: /validating/i })
    ).toBeDisabled();
    const cancelBtn = await screen.findByRole('button', { name: /cancel/i });
    await user.click(cancelBtn);

    expect(
      await screen.findByRole('button', { name: /validate & save/i })
    ).toBeEnabled();
    expect(await screen.findByRole('alert')).toHaveTextContent(/cancelled/i);
  });

  it('switches to OpenRouter, saves a custom model ID, and validates & saves an OpenRouter API key', async () => {
    const db = freshDb();
    const profile = await createProfile(db, { name: 'OrUser', nativeLanguage: 'en' });

    const validateApiKey = vi.fn().mockResolvedValue({ ok: true });
    const aiService: AiService = {
      validateApiKey,
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };
    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const openRouterBtn = await screen.findByRole('button', {
      name: /openrouter/i,
    });
    await user.click(openRouterBtn);

    const modelInput = await screen.findByLabelText(/openrouter model id/i);
    expect(modelInput).toHaveValue('openrouter/auto');

    await user.clear(modelInput);
    await user.type(modelInput, 'openrouter/free');

    const keyInput = screen.getByLabelText(/openrouter api key/i);
    await user.type(keyInput, 'sk-or-valid');
    await user.click(screen.getByRole('button', { name: /validate & save/i }));

    await waitFor(async () => {
      const updated = await getProfile(db, profile.id);
      expect(updated?.aiProvider).toBe('openrouter');
      expect(updated?.openRouterModel).toBe('openrouter/free');
      expect(updated?.openRouterApiKey).toBe('sk-or-valid');
    });
    expect(
      await screen.findByText(/key saved on this device/i)
    ).toBeInTheDocument();
  });

  it('requires typing the exact profile name before enabling Delete profile', async () => {
    const db = freshDb();
    const profile = await createProfile(db, { name: 'Taylor', nativeLanguage: 'en' });
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };
    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/onboarding" element={<div>Onboarding Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const deleteBtn = await screen.findByRole('button', { name: /delete profile/i });
    expect(deleteBtn).toBeDisabled();

    const confirmInput = screen.getByLabelText(/confirm profile name to delete/i);
    await user.type(confirmInput, 'taylor');
    expect(deleteBtn).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'Taylor');
    expect(deleteBtn).toBeEnabled();

    await user.click(deleteBtn);
    await waitFor(() => {
      expect(screen.getByText('Onboarding Screen')).toBeInTheDocument();
    });
    expect(await listProfiles(db)).toHaveLength(0);
  });

  it('imports a valid backup JSON file without overwriting the existing profile', async () => {
    const db = freshDb();
    const existing = await createProfile(db, { name: 'Existing', nativeLanguage: 'en' });
    const aiService: AiService = {
      validateApiKey: vi.fn(),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };
    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={existing.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const backupPayload = JSON.stringify({
      formatVersion: 1,
      exportedAt: 1700000000000,
      profile: { id: 'old-p', name: 'Restored', nativeLanguage: 'fr', createdAt: 1000 },
      courses: [],
      lessons: [],
      items: [],
      exercises: [],
      attempts: [],
    });

    const fileInput = await screen.findByLabelText(/import profile/i);
    const file = new File([backupPayload], 'backup.json', { type: 'application/json' });
    await user.upload(fileInput, file);

    await waitFor(async () => {
      const profiles = await listProfiles(db);
      expect(profiles).toHaveLength(2);
      expect(profiles.map((p) => p.name)).toContain('Restored');
    });
  });

  it('saves Gemini Free Tier model choice, HD TTS toggle/voice, and optional Gemini voice key under OpenRouter', async () => {
    const db = freshDb();
    const profile = await createProfile(db, { name: 'Mia', nativeLanguage: 'en' });
    const aiService: AiService = {
      validateApiKey: vi.fn().mockResolvedValue({ ok: true }),
      generatePlacementTest: vi.fn(),
      generateLesson: vi.fn(),
      generateReviewExercises: vi.fn(),
    };
    const user = userEvent.setup();

    render(
      <AppProvider
        db={db}
        aiService={aiService}
        initialOnline={true}
        initialActiveProfileId={profile.id}
      >
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    const modelSelect = await screen.findByLabelText(/gemini lesson model/i);
    await user.selectOptions(modelSelect, 'gemini-3.5-flash-lite');
    await user.click(screen.getByRole('button', { name: /save gemini model/i }));

    await waitFor(async () => {
      expect((await getProfile(db, profile.id))?.geminiModel).toBe(
        'gemini-3.5-flash-lite'
      );
    });

    const ttsToggle = screen.getByLabelText(/use gemini hd voice/i);
    await user.click(ttsToggle);
    const voiceSelect = screen.getByLabelText(/teacher voice/i);
    await user.selectOptions(voiceSelect, 'Kore');

    await waitFor(async () => {
      const p = await getProfile(db, profile.id);
      expect(p?.ttsEnabled).toBe(false);
      expect(p?.ttsVoice).toBe('Kore');
    });

    await user.click(screen.getByRole('button', { name: /openrouter/i }));
    const voiceKeyInput = await screen.findByLabelText(/gemini voice & audio key/i);
    await user.type(voiceKeyInput, 'gem-voice-123');
    await user.click(screen.getByRole('button', { name: /save voice key/i }));

    await waitFor(async () => {
      expect((await getProfile(db, profile.id))?.apiKey).toBe('gem-voice-123');
    });
  });
});
