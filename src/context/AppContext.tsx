import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { db as defaultDb, type LangMeInDB } from '../db/database';
import { listProfiles } from '../db/repository';
import {
  getGeminiVoiceKey,
  getProfileAiProvider,
  getProfileGeminiModel,
  getProfileOpenRouterModel,
  getProfileTtsVoice,
  isProfileTtsEnabled,
} from '../domain/aiConfig';
import type { AiProvider, LanguageCode, Profile } from '../domain/types';
import { createGeminiService, type AiService } from '../services/geminiClient';
import { speakWithFallback } from '../services/geminiTts';
import { createOpenRouterService } from '../services/openRouterClient';

const ACTIVE_PROFILE_STORAGE_KEY = 'langmein:activeProfileId';

function readStoredProfileId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredProfileId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode restrictions for UI preference
  }
}

export interface AppContextValue {
  db: LangMeInDB;
  aiService: AiService;
  getAiServiceForProvider: (
    provider: AiProvider,
    modelOverride?: string
  ) => AiService;
  speakLessonAudio: (
    text: string,
    langCode: LanguageCode,
    rate?: number
  ) => Promise<void>;
  profiles: Profile[];
  activeProfile: Profile | null;
  activeProfileId: string | null;
  loading: boolean;
  isOnline: boolean;
  storageError: string | null;
  setActiveProfileId: (id: string | null) => void;
  refreshProfiles: (preferredActiveId?: string | null) => Promise<Profile[]>;
  setStorageError: (message: string | null) => void;
  clearStorageError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  children: ReactNode;
  db?: LangMeInDB;
  aiService?: AiService;
  initialOnline?: boolean;
  initialActiveProfileId?: string | null;
}

export function AppProvider({
  children,
  db = defaultDb,
  aiService: providedAiService,
  initialOnline,
  initialActiveProfileId,
}: AppProviderProps) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(
    () =>
      initialActiveProfileId !== undefined
        ? initialActiveProfileId
        : readStoredProfileId()
  );
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    initialOnline !== undefined
      ? initialOnline
      : typeof navigator !== 'undefined'
        ? navigator.onLine
        : true
  );

  const setActiveProfileId = useCallback((id: string | null) => {
    setActiveProfileIdState(id);
    writeStoredProfileId(id);
  }, []);

  const refreshProfiles = useCallback(
    async (preferredActiveId?: string | null): Promise<Profile[]> => {
      try {
        const list = await listProfiles(db);
        setProfiles(list);

        setActiveProfileIdState((current) => {
          const candidate =
            preferredActiveId !== undefined ? preferredActiveId : current;
          const resolved =
            candidate && list.some((p) => p.id === candidate)
              ? candidate
              : (list[0]?.id ?? null);
          writeStoredProfileId(resolved);
          return resolved;
        });

        return list;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not read local IndexedDB storage.';
        setStorageError(`Local storage error: ${msg}`);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [db]
  );

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  useEffect(() => {
    if (initialOnline !== undefined || typeof window === 'undefined') {
      return;
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [initialOnline]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId]
  );

  const activeProvider = getProfileAiProvider(activeProfile);
  const activeGeminiModel = getProfileGeminiModel(activeProfile);
  const activeOpenRouterModel = getProfileOpenRouterModel(activeProfile);

  const getAiServiceForProvider = useCallback(
    (provider: AiProvider, modelOverride?: string): AiService => {
      if (providedAiService) {
        return providedAiService;
      }
      if (provider === 'openrouter') {
        return createOpenRouterService(undefined, {
          model: modelOverride ?? activeOpenRouterModel,
        });
      }
      return createGeminiService(undefined, {
        model: modelOverride ?? activeGeminiModel,
      });
    },
    [providedAiService, activeGeminiModel, activeOpenRouterModel]
  );

  const aiService = useMemo(
    () =>
      getAiServiceForProvider(
        activeProvider,
        activeProvider === 'openrouter'
          ? activeOpenRouterModel
          : activeGeminiModel
      ),
    [
      getAiServiceForProvider,
      activeProvider,
      activeGeminiModel,
      activeOpenRouterModel,
    ]
  );

  const speakLessonAudio = useCallback(
    async (text: string, langCode: LanguageCode, rate = 1) => {
      await speakWithFallback(db, {
        text,
        langCode,
        geminiApiKey: getGeminiVoiceKey(activeProfile),
        ttsEnabled: isProfileTtsEnabled(activeProfile),
        ttsVoice: getProfileTtsVoice(activeProfile),
        isOnline,
        rate,
      });
    },
    [db, activeProfile, isOnline]
  );

  const clearStorageError = useCallback(() => setStorageError(null), []);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      aiService,
      getAiServiceForProvider,
      speakLessonAudio,
      profiles,
      activeProfile,
      activeProfileId,
      loading,
      isOnline,
      storageError,
      setActiveProfileId,
      refreshProfiles,
      setStorageError,
      clearStorageError,
    }),
    [
      db,
      aiService,
      getAiServiceForProvider,
      speakLessonAudio,
      profiles,
      activeProfile,
      activeProfileId,
      loading,
      isOnline,
      storageError,
      setActiveProfileId,
      refreshProfiles,
      clearStorageError,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
