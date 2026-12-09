import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { exportProfileBackup, importProfileBackup } from '../db/backup';
import {
  createProfile,
  deleteProfile,
  updateProfileAiSettings,
} from '../db/repository';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_TTS_VOICE,
  GEMINI_LIVE_MODEL,
  GEMINI_PRESET_MODELS,
  GEMINI_TTS_MODEL,
  OPENROUTER_PRESET_MODELS,
  TTS_VOICE_PRESETS,
  getProfileAiProvider,
  getProfileGeminiModel,
  getProfileOpenRouterModel,
  getProfileTtsVoice,
  isProfileTtsEnabled,
} from '../domain/aiConfig';
import { LANGUAGES, getLanguageInfo } from '../domain/languages';
import type { AiProvider, LanguageCode } from '../domain/types';
import { downloadJsonFile, readUploadedFileText } from '../utils/fileIo';

export function SettingsPage() {
  const {
    db,
    getAiServiceForProvider,
    profiles,
    activeProfile,
    setActiveProfileId,
    refreshProfiles,
    isOnline,
    setStorageError,
  } = useApp();
  const navigate = useNavigate();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [geminiModelInput, setGeminiModelInput] = useState(
    DEFAULT_GEMINI_MODEL
  );
  const [geminiVoiceKeyInput, setGeminiVoiceKeyInput] = useState('');
  const [openRouterModelInput, setOpenRouterModelInput] = useState(
    DEFAULT_OPENROUTER_MODEL
  );
  const [validatingKey, setValidatingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileLang, setNewProfileLang] = useState<LanguageCode>('en');
  const [profileNotice, setProfileNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState('');
  const [busyProfileAction, setBusyProfileAction] = useState(false);
  const validationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      validationAbortRef.current?.abort();
    };
  }, []);

  const activeProfileId = activeProfile?.id;
  const activeSavedGeminiModel = activeProfile?.geminiModel;
  const activeSavedModel = activeProfile?.openRouterModel;
  useEffect(() => {
    if (activeProfileId) {
      setGeminiModelInput(
        activeSavedGeminiModel?.trim() || DEFAULT_GEMINI_MODEL
      );
      setOpenRouterModelInput(
        activeSavedModel?.trim() || DEFAULT_OPENROUTER_MODEL
      );
      setGeminiVoiceKeyInput('');
    }
  }, [activeProfileId, activeSavedGeminiModel, activeSavedModel]);

  if (!activeProfile) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center">
        <p className="text-slate-600 mb-4">No active profile found.</p>
        <button
          type="button"
          onClick={() => navigate('/onboarding')}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Create a profile
        </button>
      </div>
    );
  }

  const profile = activeProfile;
  const activeProvider = getProfileAiProvider(profile);
  const currentSavedKey =
    activeProvider === 'openrouter'
      ? (profile.openRouterApiKey ?? null)
      : profile.apiKey;
  const matchedGeminiPreset = GEMINI_PRESET_MODELS.some(
    (m) => m.id === geminiModelInput.trim()
  )
    ? geminiModelInput.trim()
    : '__custom__';
  const matchedPreset = OPENROUTER_PRESET_MODELS.some(
    (m) => m.id === openRouterModelInput.trim()
  )
    ? openRouterModelInput.trim()
    : '__custom__';
  const ttsEnabled = isProfileTtsEnabled(profile);
  const ttsVoice = getProfileTtsVoice(profile);

  async function handleSwitchProvider(nextProvider: AiProvider) {
    if (nextProvider === activeProvider) return;
    validationAbortRef.current?.abort();
    setKeyStatus(null);
    setApiKeyInput('');
    try {
      await updateProfileAiSettings(db, profile.id, {
        aiProvider: nextProvider,
      });
      await refreshProfiles(profile.id);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not switch AI provider.'
      );
    }
  }

  async function handleSaveGeminiModel() {
    const resolvedModel = geminiModelInput.trim() || DEFAULT_GEMINI_MODEL;
    setGeminiModelInput(resolvedModel);
    try {
      await updateProfileAiSettings(db, profile.id, {
        geminiModel: resolvedModel,
      });
      await refreshProfiles(profile.id);
      setKeyStatus({
        kind: 'success',
        message: `Gemini model saved: ${resolvedModel}`,
      });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not save Gemini model.'
      );
    }
  }

  async function handleSaveHybridVoiceKey() {
    const trimmed = geminiVoiceKeyInput.trim();
    try {
      await updateProfileAiSettings(db, profile.id, {
        apiKey: trimmed || null,
      });
      await refreshProfiles(profile.id);
      setGeminiVoiceKeyInput('');
      setKeyStatus({
        kind: 'success',
        message: trimmed
          ? 'Gemini voice & audio key saved on this device.'
          : 'Gemini voice key cleared.',
      });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not save Gemini voice key.'
      );
    }
  }

  async function handleToggleTts(enabled: boolean) {
    try {
      await updateProfileAiSettings(db, profile.id, { ttsEnabled: enabled });
      await refreshProfiles(profile.id);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not update audio setting.'
      );
    }
  }

  async function handleChangeTtsVoice(voice: string) {
    try {
      await updateProfileAiSettings(db, profile.id, {
        ttsVoice: voice || DEFAULT_TTS_VOICE,
      });
      await refreshProfiles(profile.id);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not update teacher voice.'
      );
    }
  }

  async function handleSaveOpenRouterModel() {
    const resolvedModel =
      openRouterModelInput.trim() || DEFAULT_OPENROUTER_MODEL;
    setOpenRouterModelInput(resolvedModel);
    try {
      await updateProfileAiSettings(db, profile.id, {
        openRouterModel: resolvedModel,
      });
      await refreshProfiles(profile.id);
      setKeyStatus({
        kind: 'success',
        message: `OpenRouter model saved: ${resolvedModel}`,
      });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not save model.'
      );
    }
  }

  async function handleValidateAndSaveKey(e: FormEvent) {
    e.preventDefault();
    validationAbortRef.current?.abort();
    const controller = new AbortController();
    validationAbortRef.current = controller;

    const resolvedModel =
      activeProvider === 'openrouter'
        ? openRouterModelInput.trim() || getProfileOpenRouterModel(profile)
        : geminiModelInput.trim() || getProfileGeminiModel(profile);
    const service = getAiServiceForProvider(activeProvider, resolvedModel);

    setValidatingKey(true);
    setKeyStatus(null);
    try {
      const result = await service.validateApiKey(apiKeyInput, {
        signal: controller.signal,
      });
      if (!result.ok) {
        setKeyStatus({ kind: 'error', message: result.error.userMessage });
        return;
      }
      if (controller.signal.aborted) {
        return;
      }
      if (activeProvider === 'openrouter') {
        await updateProfileAiSettings(db, profile.id, {
          aiProvider: 'openrouter',
          openRouterApiKey: apiKeyInput.trim(),
          openRouterModel: resolvedModel,
        });
      } else {
        await updateProfileAiSettings(db, profile.id, {
          aiProvider: 'gemini',
          apiKey: apiKeyInput.trim(),
        });
      }
      await refreshProfiles(profile.id);
      setApiKeyInput('');
      setKeyStatus({
        kind: 'success',
        message: 'API key validated and saved on this device.',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to save API key.';
      setKeyStatus({ kind: 'error', message: msg });
      setStorageError(msg);
    } finally {
      if (validationAbortRef.current === controller) {
        validationAbortRef.current = null;
      }
      setValidatingKey(false);
    }
  }

  function handleCancelValidation() {
    validationAbortRef.current?.abort();
  }

  async function handleRemoveKey() {
    setKeyStatus(null);
    try {
      if (activeProvider === 'openrouter') {
        await updateProfileAiSettings(db, profile.id, {
          openRouterApiKey: null,
        });
      } else {
        await updateProfileAiSettings(db, profile.id, { apiKey: null });
      }
      await refreshProfiles(profile.id);
      setKeyStatus({ kind: 'success', message: 'API key removed.' });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not remove API key.'
      );
    }
  }

  async function handleCreateSiblingProfile(e: FormEvent) {
    e.preventDefault();
    const trimmed = newProfileName.trim();
    if (!trimmed) {
      setProfileNotice({
        kind: 'error',
        message: 'Enter a name for the new profile.',
      });
      return;
    }
    setBusyProfileAction(true);
    setProfileNotice(null);
    try {
      const created = await createProfile(db, {
        name: trimmed,
        nativeLanguage: newProfileLang,
      });
      await refreshProfiles(created.id);
      setNewProfileName('');
      setConfirmDeleteName('');
      setProfileNotice({
        kind: 'success',
        message: `Switched to new profile "${created.name}".`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not create profile.';
      setProfileNotice({ kind: 'error', message: msg });
      setStorageError(msg);
    } finally {
      setBusyProfileAction(false);
    }
  }

  async function handleExportBackup() {
    setBusyProfileAction(true);
    setProfileNotice(null);
    try {
      const backup = await exportProfileBackup(db, profile.id);
      const slug =
        profile.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'profile';
      downloadJsonFile(`langmein-${slug}-backup.json`, backup);
      setProfileNotice({
        kind: 'success',
        message: 'Backup exported (your API key is never included).',
      });
    } catch (err) {
      setProfileNotice({
        kind: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to export backup.',
      });
    } finally {
      setBusyProfileAction(false);
    }
  }

  async function handleImportBackup(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setBusyProfileAction(true);
    setProfileNotice(null);
    try {
      const rawText = await readUploadedFileText(file);
      const imported = await importProfileBackup(db, rawText);
      await refreshProfiles(imported.id);
      setConfirmDeleteName('');
      setProfileNotice({
        kind: 'success',
        message: `Imported profile "${imported.name}" without overwriting existing profiles.`,
      });
    } catch (err) {
      setProfileNotice({
        kind: 'error',
        message:
          err instanceof Error ? err.message : 'Could not import backup file.',
      });
    } finally {
      setBusyProfileAction(false);
      e.target.value = '';
    }
  }

  async function handleDeleteProfile() {
    if (confirmDeleteName !== profile.name) return;
    setBusyProfileAction(true);
    try {
      await deleteProfile(db, profile.id);
      const remaining = await refreshProfiles(null);
      setConfirmDeleteName('');
      if (remaining.length === 0) {
        navigate('/onboarding');
      } else {
        setProfileNotice({
          kind: 'success',
          message: `Deleted profile "${profile.name}".`,
        });
      }
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to delete profile.'
      );
    } finally {
      setBusyProfileAction(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
          <p className="text-sm text-slate-600">
            Active profile: <strong>{profile.name}</strong> (native:{' '}
            {getLanguageInfo(profile.nativeLanguage).name})
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Back to courses
        </button>
      </div>

      {/* AI Provider & API Key */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-indigo-600" />
              <span>AI Provider &amp; API Key</span>
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              LangMeIn calls your chosen AI provider directly from your device.
              Keys are stored only in local IndexedDB and excluded from backups.
            </p>
          </div>
          {currentSavedKey && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-medium shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Key saved on this device</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={activeProvider === 'gemini'}
            onClick={() => void handleSwitchProvider('gemini')}
            className={`rounded-xl border p-3 text-left transition ${
              activeProvider === 'gemini'
                ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              Google Gemini
            </div>
            <div className="text-xs text-slate-500">
              Uses <code>{getProfileGeminiModel(profile)}</code>
            </div>
          </button>

          <button
            type="button"
            aria-pressed={activeProvider === 'openrouter'}
            onClick={() => void handleSwitchProvider('openrouter')}
            className={`rounded-xl border p-3 text-left transition ${
              activeProvider === 'openrouter'
                ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="text-sm font-semibold text-slate-900">
              OpenRouter
            </div>
            <div className="text-xs text-slate-500">
              100+ models · defaults to <code>openrouter/auto</code>
            </div>
          </button>
        </div>

        {activeProvider === 'gemini' ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-3">
            <div className="space-y-1">
              <p className="font-medium text-slate-900">
                How to get a free Gemini key:
              </p>
              <p>
                1. Open{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 underline inline-flex items-center gap-0.5"
                >
                  Google AI Studio
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                and sign in with your Google account.
              </p>
              <p>2. Click &ldquo;Create API key&rdquo; and paste it below.</p>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="gemini-model-preset"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Gemini lesson model (Free Tier)
                </label>
                <select
                  id="gemini-model-preset"
                  aria-label="Gemini lesson model"
                  value={matchedGeminiPreset}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setGeminiModelInput(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  disabled={validatingKey}
                >
                  {GEMINI_PRESET_MODELS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                  <option value="__custom__">Custom Gemini model ID</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="gemini-model-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Gemini model ID
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="gemini-model-id"
                    aria-label="Gemini model ID"
                    type="text"
                    value={geminiModelInput}
                    onChange={(e) => setGeminiModelInput(e.target.value)}
                    placeholder={DEFAULT_GEMINI_MODEL}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    disabled={validatingKey}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveGeminiModel()}
                    disabled={validatingKey}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Save Gemini model
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Live AI Teacher automatically uses{' '}
              <code>{GEMINI_LIVE_MODEL}</code> (Free Tier) for real-time voice
              sessions.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-3">
            <div className="space-y-1">
              <p className="font-medium text-slate-900">
                How to connect OpenRouter:
              </p>
              <p>
                1. Create a key at{' '}
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 underline inline-flex items-center gap-0.5"
                >
                  OpenRouter Keys
                  <ExternalLink className="w-3 h-3" />
                </a>
                .
              </p>
              <p>
                2. Pick a model below (<code>openrouter/auto</code> works out
                of the box, or enter any OpenRouter model ID).
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="openrouter-model-preset"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  OpenRouter model preset
                </label>
                <select
                  id="openrouter-model-preset"
                  aria-label="OpenRouter model preset"
                  value={matchedPreset}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setOpenRouterModelInput(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  disabled={validatingKey}
                >
                  {OPENROUTER_PRESET_MODELS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} ({preset.id})
                    </option>
                  ))}
                  <option value="__custom__">Custom model ID</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="openrouter-model-id"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  OpenRouter model ID
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="openrouter-model-id"
                    aria-label="OpenRouter model ID"
                    type="text"
                    value={openRouterModelInput}
                    onChange={(e) => setOpenRouterModelInput(e.target.value)}
                    placeholder="openrouter/auto"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    disabled={validatingKey}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveOpenRouterModel()}
                    disabled={validatingKey}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Save model
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <label
                htmlFor="hybrid-gemini-voice-key"
                className="block text-xs font-medium text-slate-700"
              >
                Optional Gemini Voice &amp; Audio key (for Live AI Teacher &amp; HD TTS)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="hybrid-gemini-voice-key"
                  type="password"
                  value={geminiVoiceKeyInput}
                  onChange={(e) => setGeminiVoiceKeyInput(e.target.value)}
                  placeholder={
                    profile.apiKey
                      ? 'Gemini voice key saved (enter to replace)'
                      : 'Paste a free Gemini key for voice'
                  }
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveHybridVoiceKey()}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Save voice key
                </button>
              </div>
            </div>
          </div>
        )}

        {keyStatus && (
          <div
            role={keyStatus.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl px-3.5 py-2.5 text-sm border ${
              keyStatus.kind === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {keyStatus.message}
          </div>
        )}

        <form onSubmit={handleValidateAndSaveKey} className="space-y-3">
          <div>
            <label
              htmlFor="provider-api-key"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              {activeProvider === 'openrouter'
                ? 'OpenRouter API key'
                : 'Gemini API key'}
            </label>
            <input
              id="provider-api-key"
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                currentSavedKey
                  ? 'Enter a new key to replace saved key'
                  : activeProvider === 'openrouter'
                    ? 'Paste your OpenRouter key (sk-or-v1-...)'
                    : 'Paste your Gemini API key'
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={validatingKey}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={validatingKey || !isOnline}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {validatingKey ? 'Validating...' : 'Validate & Save'}
            </button>

            {validatingKey && (
              <button
                type="button"
                onClick={handleCancelValidation}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}

            {currentSavedKey && (
              <button
                type="button"
                onClick={handleRemoveKey}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Remove key
              </button>
            )}

            {!isOnline && (
              <span className="text-xs text-amber-700">
                Connect to the internet to validate a new key.
              </span>
            )}
          </div>
        </form>

        <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-2 gap-3 items-center">
          <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={ttsEnabled}
              onChange={(e) => void handleToggleTts(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              <span className="font-medium block">
                Use Gemini HD Voice ({GEMINI_TTS_MODEL})
              </span>
              <span className="text-xs text-slate-500">
                Caches WAV audio locally; falls back to browser speech offline.
              </span>
            </span>
          </label>

          <div>
            <label
              htmlFor="tts-voice-select"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Teacher voice
            </label>
            <select
              id="tts-voice-select"
              value={ttsVoice}
              onChange={(e) => void handleChangeTtsVoice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {TTS_VOICE_PRESETS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Profiles & Backups */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <h2 className="text-lg font-semibold text-slate-900">
          Local Profiles & Backups
        </h2>

        {profileNotice && (
          <div
            role={profileNotice.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl px-3.5 py-2.5 text-sm border ${
              profileNotice.kind === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {profileNotice.message}
          </div>
        )}

        {profiles.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saved profiles on this device
            </p>
            <div className="flex flex-wrap gap-2">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActiveProfileId(p.id);
                    setConfirmDeleteName('');
                  }}
                  className={`rounded-xl px-3.5 py-2 text-sm font-medium border transition ${
                    p.id === profile.id
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p.name} ({getLanguageInfo(p.nativeLanguage).shortCode})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={busyProfileAction}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export profile (.json)</span>
          </button>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Import profile (.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleImportBackup}
              className="sr-only"
              disabled={busyProfileAction}
            />
          </label>
        </div>

        <form
          onSubmit={handleCreateSiblingProfile}
          className="pt-4 border-t border-slate-200 space-y-3"
        >
          <p className="text-sm font-medium text-slate-800">
            Add another local profile
          </p>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              aria-label="New profile name"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="Profile name"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              disabled={busyProfileAction}
            />
            <select
              aria-label="New profile native language"
              value={newProfileLang}
              onChange={(e) =>
                setNewProfileLang(e.target.value as LanguageCode)
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              disabled={busyProfileAction}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busyProfileAction}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add profile</span>
            </button>
          </div>
        </form>

        <div className="pt-4 border-t border-rose-100 space-y-2.5">
          <p className="text-sm font-semibold text-rose-700">Delete profile</p>
          <p className="text-xs text-slate-600">
            Permanently deletes <strong>{profile.name}</strong> and all local
            courses, vocabulary, and attempts. Type{' '}
            <code className="bg-slate-100 px-1 py-0.5 rounded">
              {profile.name}
            </code>{' '}
            to confirm.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Confirm profile name to delete"
              value={confirmDeleteName}
              onChange={(e) => setConfirmDeleteName(e.target.value)}
              placeholder={`Type "${profile.name}"`}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              disabled={busyProfileAction}
            />
            <button
              type="button"
              onClick={handleDeleteProfile}
              disabled={
                busyProfileAction || confirmDeleteName !== profile.name
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete profile</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
