import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
} from 'react';
import { toast } from 'sonner';
import { de as deLocale, enUS } from 'date-fns/locale';
import type { Locale } from 'date-fns';
import { LOCATIONS, RELIEF, SYMPTOMS, TRIGGERS, resolveLabel } from '@/lib/catalog';
import { detectLanguage, translate, type Lang, type TranslationKey } from '@/lib/i18n';
import {
  BackupWriteError,
  emptyData,
  loadData,
  mergeAttacks,
  newId,
  normalizeAttack,
  saveData,
} from '@/lib/storage';
import type { AppData, Attack, Settings } from '@/lib/types';

type AttackDraft = Omit<Attack, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };
type CustomSuggestions = Partial<Pick<Settings, 'customTriggers' | 'customSymptoms' | 'customMedications'>>;

interface AppStore {
  data: AppData;
  attacks: Attack[];
  settings: Settings;
  lang: Lang;
  locale: Locale;
  t: (key: TranslationKey, ...args: (string | number)[]) => string;
  labelFor: (kind: 'trigger' | 'symptom' | 'location' | 'relief', id: string) => string;
  saveAttack: (draft: AttackDraft, suggestions?: CustomSuggestions) => Attack | null;
  deleteAttack: (id: string) => boolean;
  importAttacks: (attacks: Attack[], settings?: Partial<Settings>) => number;
  clearAttacks: () => boolean;
  updateSettings: (patch: Partial<Settings>) => boolean;
}

const AppStoreContext = createContext<AppStore | null>(null);

function applyTheme(theme: Settings['theme']): void {
  if (typeof document === 'undefined') return;
  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => {
    if (typeof window === 'undefined') return emptyData();
    const loaded = loadData();
    // A fresh install follows the browser language instead of defaulting to German.
    if (!loaded.attacks.length && !loaded.settings.onboardingDone) {
      loaded.settings.language = detectLanguage();
    }
    return loaded;
  });
  // The ref is updated synchronously by every writer. This avoids side
  // effects in a deferred/possibly repeated React state updater.
  const dataRef = useRef(data);
  const persist = useCallback((updater: (current: AppData) => AppData) => {
    const next = updater(dataRef.current);
    if (!saveData(next)) {
      toast.error(translate(dataRef.current.settings.language, 'toast.saveFailed'), { duration: 10_000 });
      return false;
    }
    dataRef.current = next;
    setData(next);
    return true;
  }, []);

  useEffect(() => {
    applyTheme(data.settings.theme);
    if (data.settings.theme !== 'system' || typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme('system');
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [data.settings.theme]);

  useEffect(() => {
    document.documentElement.lang = data.settings.language;
  }, [data.settings.language]);

  const lang = data.settings.language;

  const t = useCallback(
    (key: TranslationKey, ...args: (string | number)[]) => translate(lang, key, ...args),
    [lang],
  );

  const labelFor = useCallback(
    (kind: 'trigger' | 'symptom' | 'location' | 'relief', id: string) => {
      const catalog =
        kind === 'trigger' ? TRIGGERS : kind === 'symptom' ? SYMPTOMS : kind === 'location' ? LOCATIONS : RELIEF;
      return resolveLabel(catalog, id, lang);
    },
    [lang],
  );

  const saveAttack = useCallback(
    (draft: AttackDraft, suggestions?: CustomSuggestions) => {
      const now = new Date().toISOString();
      const previous = dataRef.current.attacks.find((item) => item.id === draft.id);
      const attack = normalizeAttack({
        ...draft,
        id: draft.id ?? newId(),
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      } as Attack);
      const saved = persist((current) => {
        const attacks = previous
          ? current.attacks.map((item) => item.id === attack.id ? attack : item)
          : [attack, ...current.attacks];
        // Custom picker options from this draft belong to the same write as
        // the entry. A failed save must not partly update its metadata.
        const settings = suggestions ? {
          ...current.settings,
          customTriggers: [...new Set([...current.settings.customTriggers, ...(suggestions.customTriggers ?? [])])],
          customSymptoms: [...new Set([...current.settings.customSymptoms, ...(suggestions.customSymptoms ?? [])])],
          customMedications: [...new Set([...current.settings.customMedications, ...(suggestions.customMedications ?? [])])],
        } : current.settings;
        return { ...current, settings, attacks: attacks.sort((a, b) => b.date.localeCompare(a.date)) };
      });
      return saved ? attack : null;
    },
    [persist],
  );

  const deleteAttack = useCallback(
    (id: string) => persist((current) => ({ ...current, attacks: current.attacks.filter((item) => item.id !== id) })),
    [persist],
  );

  const importAttacks = useCallback((incoming: Attack[], settings?: Partial<Settings>) => {
    const current = dataRef.current;
    const merged = mergeAttacks(current.attacks, incoming);
    const next = {
      ...current,
      attacks: merged,
      settings: settings ? { ...current.settings, ...settings, onboardingDone: true } : current.settings,
    };
    const prior = new Map(current.attacks.map((attack) => [attack.id, attack]));
    const changed = merged.filter((attack) => prior.get(attack.id) !== attack).length;
    // Replaying the same backup is a genuine no-op, including disk writes.
    if (changed === 0 && JSON.stringify(next.settings) === JSON.stringify(current.settings)) return 0;
    // The localStorage write is synchronous. Do not change the in-memory
    // diary, settings or count until the entire backup has been saved.
    if (!saveData(next)) throw new BackupWriteError();
    dataRef.current = next;
    setData(next);
    return changed;
  }, []);

  const clearAttacks = useCallback(() =>
    persist((current) => ({ ...current, attacks: [] })), [persist]);

  const updateSettings = useCallback(
    (patch: Partial<Settings>) =>
      persist((current) => ({ ...current, settings: { ...current.settings, ...patch } })),
    [persist],
  );

  const value = useMemo<AppStore>(
    () => ({
      data,
      attacks: data.attacks,
      settings: data.settings,
      lang,
      locale: lang === 'de' ? deLocale : enUS,
      t,
      labelFor,
      saveAttack,
      deleteAttack,
      importAttacks,
      clearAttacks,
      updateSettings,
    }),
    [data, lang, t, labelFor, saveAttack, deleteAttack, importAttacks, clearAttacks, updateSettings],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useApp(): AppStore {
  const store = useContext(AppStoreContext);
  if (!store) throw new Error('useApp must be used inside AppStoreProvider');
  return store;
}
