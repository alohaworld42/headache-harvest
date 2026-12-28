import type { AppData, Attack, LegacyEntry, Settings } from './types';

const STORAGE_KEY = 'headtrack.v2';
const LEGACY_KEY = 'headacheEntries';
export const DATA_VERSION = 2;

export const defaultSettings: Settings = {
  language: 'de',
  theme: 'system',
  customTriggers: [],
  customSymptoms: [],
  customMedications: [],
  trackCycle: false,
  reminderEnabled: false,
  reminderTime: '20:00',
  onboardingDone: false,
};

export function emptyData(): AppData {
  return {
    version: DATA_VERSION,
    attacks: [],
    settings: { ...defaultSettings },
    updatedAt: new Date().toISOString(),
  };
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function legacyDurationToMinutes(duration?: LegacyEntry['duration']): number | undefined {
  switch (duration) {
    case 'short':
      return 3 * 60;
    case 'medium':
      return 9 * 60;
    case 'long':
      return 18 * 60;
    default:
      return undefined;
  }
}

function legacyEffectiveness(rating?: LegacyEntry['effectivenessRating']) {
  switch (rating) {
    case 'ja':
      return 'full' as const;
    case 'wenig':
      return 'partial' as const;
    case 'nein':
      return 'none' as const;
    default:
      return 'unknown' as const;
  }
}

/** Converts entries written by the pre-2.0 app into the current attack shape. */
export function migrateLegacyEntries(entries: LegacyEntry[]): Attack[] {
  const now = new Date().toISOString();
  return entries
    .filter((entry) => entry && typeof entry.date === 'string')
    .map((entry) => ({
      id: entry.id || newId(),
      date: entry.date.slice(0, 10),
      durationMinutes: legacyDurationToMinutes(entry.duration),
      intensity: clampIntensity(entry.intensity),
      type: 'other' as const,
      aura: false,
      locations: entry.location ?? [],
      qualities: [],
      symptoms: entry.symptoms ?? [],
      triggers: entry.triggers ?? [],
      medications: (entry.medications ?? []).map((name) => ({
        id: newId(),
        name,
        medClass: 'other' as const,
        effectiveness: legacyEffectiveness(entry.effectivenessRating),
      })),
      relief: [],
      impact: 'moderate' as const,
      notes: entry.notes,
      createdAt: now,
      updatedAt: now,
    }));
}

export function clampIntensity(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 5;
  return Math.min(10, Math.max(1, Math.round(num)));
}

function isAttackLike(value: unknown): value is Attack {
  if (typeof value !== 'object' || value === null) return false;
  const attack = value as Partial<Attack>;
  return typeof attack.id === 'string' && typeof attack.date === 'string';
}

/** Fills in fields that may be missing after an import or a partial write. */
export function normalizeAttack(raw: Attack): Attack {
  const now = new Date().toISOString();
  return {
    ...raw,
    date: raw.date.slice(0, 10),
    intensity: clampIntensity(raw.intensity),
    type: raw.type ?? 'other',
    aura: Boolean(raw.aura),
    locations: raw.locations ?? [],
    qualities: raw.qualities ?? [],
    symptoms: raw.symptoms ?? [],
    triggers: raw.triggers ?? [],
    relief: raw.relief ?? [],
    impact: raw.impact ?? 'moderate',
    medications: (raw.medications ?? []).map((med) => ({
      ...med,
      id: med.id || newId(),
      medClass: med.medClass ?? 'other',
      effectiveness: med.effectiveness ?? 'unknown',
    })),
    createdAt: raw.createdAt ?? now,
    updatedAt: raw.updatedAt ?? now,
  };
}

export function loadData(): AppData {
  if (typeof window === 'undefined') return emptyData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      return {
        version: DATA_VERSION,
        attacks: (parsed.attacks ?? []).filter(isAttackLike).map(normalizeAttack),
        settings: { ...defaultSettings, ...(parsed.settings ?? {}) },
        license: parsed.license,
        trial: parsed.trial,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as LegacyEntry[];
      if (Array.isArray(parsed)) {
        const data = emptyData();
        data.attacks = migrateLegacyEntries(parsed);
        // Mark onboarding as done so returning users are not shown the intro.
        data.settings.onboardingDone = data.attacks.length > 0;
        saveData(data);
        return data;
      }
    }
  } catch {
    // Corrupted storage should never block the app from starting.
  }
  return emptyData();
}

/**
 * Returns false when the browser refused the write — a full quota or a locked
 * private-mode store. The caller must tell the user, otherwise entries would be
 * lost without any visible sign.
 */
export function saveData(data: AppData): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const payload: AppData = { ...data, version: DATA_VERSION, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export interface BackupFile {
  app: 'headtrack';
  version: number;
  exportedAt: string;
  attacks: Attack[];
  settings?: Settings;
}

export function buildBackup(data: AppData): BackupFile {
  return {
    app: 'headtrack',
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    attacks: data.attacks,
    settings: data.settings,
  };
}

export interface ParsedBackup {
  attacks: Attack[];
  settings?: Partial<Settings>;
}

/** Import is strict and atomic; ordinary startup/migration remains tolerant. */
const UNKNOWN_TIMESTAMP = '1970-01-01T00:00:00.000Z';
type JsonRecord = Record<string, unknown>;

function invalid(): never {
  throw new Error('unsupported');
}

function record(value: unknown): JsonRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid();
  return value as JsonRecord;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const nonempty = (value: unknown): value is string => isString(value) && value.length > 0 && value.trim() === value;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);
const isTime = (value: unknown): value is string => isString(value) && (value === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
const intensityValue = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;

function day(value: unknown): string {
  if (!isString(value) || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) || value.startsWith('0000')) invalid();
  const prefix = value.slice(0, 10);
  const stamp = Date.parse(`${prefix}T00:00:00.000Z`);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== prefix
      || (value.length > 10 && !Number.isFinite(Date.parse(value)))) invalid();
  return prefix;
}

function timestamp(value: unknown): string {
  day(value);
  if (!isString(value) || !Number.isFinite(Date.parse(value))) invalid();
  return new Date(Date.parse(value)).toISOString();
}

function optional<T>(row: JsonRecord, key: string, guard: (value: unknown) => value is T): T | undefined {
  const value = row[key];
  if (value === undefined) return undefined;
  if (!guard(value)) invalid();
  return value;
}

function choice<T extends string>(row: JsonRecord, key: string, choices: readonly T[], fallback?: T): T | undefined {
  const value = row[key];
  if (value === undefined) return fallback;
  if (!isString(value) || !choices.includes(value as T)) invalid();
  return value as T;
}

// A deterministic identity for old raw exports without IDs. Include all known
// legacy values and an occurrence suffix so identical separate rows survive.
// This is an identifier, not encryption or a medical-data fingerprint service.
function stableLegacyId(value: string): string {
  const mask = (1n << 64n) - 1n;
  let first = 0xcbf29ce484222325n;
  let second = 0x84222325cbf29ce4n;
  for (let i = 0; i < value.length; i++) {
    const code = BigInt(value.charCodeAt(i));
    first = ((first ^ code) * 0x100000001b3n) & mask;
    second = ((second ^ code) * 0x100000001b3n) & mask;
  }
  return `legacy-${first.toString(16).padStart(16, '0')}${second.toString(16).padStart(16, '0')}`;
}

function isLegacyMarker(row: JsonRecord): boolean {
  return 'duration' in row || 'location' in row || 'effectivenessRating' in row
    || (Array.isArray(row.medications) && row.medications.some(isString));
}

function isCurrentMarker(row: JsonRecord): boolean {
  return ['startTime', 'durationMinutes', 'type', 'aura', 'locations', 'qualities', 'relief', 'impact',
    'menstruation', 'weatherChange', 'sleepHours', 'stressLevel', 'createdAt', 'updatedAt'].some((key) => key in row)
    || (Array.isArray(row.medications) && row.medications.some((med) => typeof med === 'object' && med !== null));
}

function parseLegacyRow(row: JsonRecord, counts: Map<string, number>, allowMissingId: boolean): Attack {
  if (isCurrentMarker(row)) invalid();
  const date = day(row.date);
  const intensity = isString(row.intensity) && /^(?:[1-9]|10)$/.test(row.intensity)
    ? Number(row.intensity) : row.intensity;
  if (!intensityValue(intensity)) invalid();
  const duration = choice(row, 'duration', ['short', 'medium', 'long'] as const);
  const effectivenessRating = choice(row, 'effectivenessRating', ['ja', 'nein', 'wenig'] as const);
  const locations = optional(row, 'location', isStrings) ?? [];
  const symptoms = optional(row, 'symptoms', isStrings) ?? [];
  const triggers = optional(row, 'triggers', isStrings) ?? [];
  const medicines = optional(row, 'medications', isStrings) ?? [];
  if (medicines.some((name) => !name.trim())) invalid();
  const notes = optional(row, 'notes', isString);
  let id: string;
  if (nonempty(row.id)) id = row.id;
  else {
    if (!allowMissingId || (row.id !== undefined && row.id !== '')) invalid();
    const basis = stableLegacyId(JSON.stringify([date, intensity, duration, effectivenessRating, locations, symptoms, triggers, medicines, notes]));
    const occurrence = (counts.get(basis) ?? 0) + 1;
    counts.set(basis, occurrence);
    id = `${basis}-${occurrence}`;
  }
  return {
    id, date, intensity, durationMinutes: legacyDurationToMinutes(duration), type: 'other', aura: false,
    locations, qualities: [], symptoms, triggers, relief: [], impact: 'moderate', notes,
    medications: medicines.map((name, index) => ({
      id: `${id}-legacy-med-${index}`, name, medClass: 'other', effectiveness: legacyEffectiveness(effectivenessRating),
    })),
    createdAt: UNKNOWN_TIMESTAMP, updatedAt: UNKNOWN_TIMESTAMP,
  };
}

function parseCurrentRow(row: JsonRecord): Attack {
  if (isLegacyMarker(row) || !nonempty(row.id) || !intensityValue(row.intensity)) invalid();
  const id = row.id;
  const date = day(row.date);
  const createdAt = row.createdAt === undefined ? UNKNOWN_TIMESTAMP : timestamp(row.createdAt);
  // Missing edit timestamps must not pretend this backup is a newer write.
  const updatedAt = row.updatedAt === undefined ? UNKNOWN_TIMESTAMP : timestamp(row.updatedAt);
  if (row.medications !== undefined && !Array.isArray(row.medications)) invalid();
  const medications = (row.medications as unknown[] | undefined ?? []).map((value, index) => {
    const med = record(value);
    if (!isString(med.name) || !med.name.trim()) invalid();
    return {
      id: optional(med, 'id', nonempty) ?? `${id}-import-med-${index}`, name: med.name,
      doseMg: optional(med, 'doseMg', nonnegative), time: optional(med, 'time', isTime),
      medClass: choice(med, 'medClass', ['triptan','analgesic','nsaid','combination','ergot','opioid','antiemetic','preventive','cgrp','other'] as const, 'other')!,
      effectiveness: choice(med, 'effectiveness', ['none','partial','full','unknown'] as const, 'unknown')!,
    };
  });
  if (new Set(medications.map((med) => med.id)).size !== medications.length) invalid();
  const stressLevel = optional(row, 'stressLevel', nonnegative);
  if (stressLevel !== undefined && stressLevel > 10) invalid();
  return {
    id, date, intensity: row.intensity, createdAt, updatedAt,
    startTime: optional(row, 'startTime', isTime), durationMinutes: optional(row, 'durationMinutes', nonnegative),
    type: choice(row, 'type', ['migraine','migraine_aura','tension','cluster','sinus','medication_overuse','other'] as const, 'other')!,
    aura: optional(row, 'aura', isBoolean) ?? false,
    locations: optional(row, 'locations', isStrings) ?? [], qualities: optional(row, 'qualities', isStrings) ?? [],
    symptoms: optional(row, 'symptoms', isStrings) ?? [], triggers: optional(row, 'triggers', isStrings) ?? [],
    relief: optional(row, 'relief', isStrings) ?? [], medications,
    impact: choice(row, 'impact', ['none','mild','moderate','severe'] as const, 'moderate')!,
    menstruation: optional(row, 'menstruation', isBoolean), weatherChange: optional(row, 'weatherChange', isBoolean),
    sleepHours: optional(row, 'sleepHours', nonnegative), stressLevel, notes: optional(row, 'notes', isString),
  };
}

function parseRows(values: unknown[], allowLegacy: boolean): Attack[] {
  const rows = values.map(record);
  const legacy = allowLegacy && (rows.some(isLegacyMarker)
    || rows.some((row) => !nonempty(row.id) && !isCurrentMarker(row)));
  const counts = new Map<string, number>();
  const attacks = rows.map((row) => legacy ? parseLegacyRow(row, counts, true) : parseCurrentRow(row));
  if (new Set(attacks.map((attack) => attack.id)).size !== attacks.length) invalid();
  return attacks;
}

function parseSettings(value: unknown): Partial<Settings> {
  const input = record(value);
  const result: Partial<Settings> = {};
  for (const [key, val] of Object.entries(input)) {
    switch (key) {
      case 'language': case 'theme':
        if (key === 'language') result.language = choice(input, key, ['de', 'en'] as const);
        else result.theme = choice(input, key, ['light', 'dark', 'system'] as const);
        break;
      case 'customTriggers': case 'customSymptoms': case 'customMedications':
        if (!isStrings(val)) invalid(); result[key] = val; break;
      case 'trackCycle': case 'reminderEnabled': case 'onboardingDone':
        if (!isBoolean(val)) invalid(); result[key] = val; break;
      case 'reminderTime':
        if (!isTime(val)) invalid(); result[key] = val; break;
      case 'patientBirthDate':
        if (!isString(val)) invalid(); result[key] = val === '' ? '' : day(val); break;
      case 'lastBackupAt': case 'backupReminderDismissedAt':
        result[key] = timestamp(val); break;
      case 'patientName': case 'historySince': case 'historyConditions': case 'historyPreventive':
      case 'historyWork': case 'historyFamily':
        if (!isString(val)) invalid(); result[key] = val; break;
      default: invalid();
    }
  }
  return result;
}

/** Accepts supported current backups and genuine raw legacy exports. Rejects any bad row. */
export function parseBackup(text: string): ParsedBackup {
  const parsed = JSON.parse(text) as unknown;
  if (Array.isArray(parsed)) return { attacks: parseRows(parsed, true) };
  const file = record(parsed);
  if (!Array.isArray(file.attacks) || (file.app !== undefined && file.app !== 'headtrack')
      || (file.version !== undefined && (typeof file.version !== 'number' || !Number.isInteger(file.version)
        || file.version < 1 || file.version > DATA_VERSION))) invalid();
  if (file.exportedAt !== undefined) timestamp(file.exportedAt);
  const settings = file.settings === undefined ? undefined : parseSettings(file.settings);
  return { attacks: parseRows(file.attacks, file.version !== DATA_VERSION), settings };
}

/** Update only an exact, stable ID with a strictly newer timestamp. Distinct entries never coalesce. */
export function mergeAttacks(current: Attack[], incoming: Attack[]): Attack[] {
  const byId = new Map(current.map((attack) => [attack.id, attack]));
  // Refuse ambiguous existing data rather than losing a row during import.
  if (byId.size !== current.length) invalid();
  for (const attack of incoming) {
    const existing = byId.get(attack.id);
    const oldTime = existing ? Date.parse(existing.updatedAt) : NaN;
    const newTime = Date.parse(attack.updatedAt);
    if (!Number.isFinite(newTime)) invalid();
    if (!existing || !Number.isFinite(oldTime) || newTime > oldTime) {
      byId.set(attack.id, attack);
    }
  }
  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export class BackupWriteError extends Error {
  constructor() {
    super('backup_not_saved');
    this.name = 'BackupWriteError';
  }
}
