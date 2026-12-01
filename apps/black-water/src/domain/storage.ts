import { initialData, type Bucket, type Data, type Task } from './tasks';
import { initialFish, type FishState } from './fish';

export const STORAGE_KEY = 'blackwater:v1';

const BUCKETS: Bucket[] = ['inbox', 'today', 'later'];

function toTask(v: unknown): Task | null {
  if (typeof v !== 'object' || v === null) return null;
  const t = v as Record<string, unknown>;
  if (typeof t.id !== 'string' || typeof t.title !== 'string' || !t.title.trim()) return null;
  const now = Date.now();
  return {
    id: t.id,
    title: t.title,
    note: typeof t.note === 'string' ? t.note : '',
    bucket: BUCKETS.includes(t.bucket as Bucket) ? (t.bucket as Bucket) : 'inbox',
    order: typeof t.order === 'number' ? t.order : 0,
    createdAt: typeof t.createdAt === 'number' ? t.createdAt : now,
    updatedAt: typeof t.updatedAt === 'number' ? t.updatedAt : now,
    archivedAt: typeof t.archivedAt === 'number' ? t.archivedAt : null,
    focus: t.focus === true,
  };
}

/** Throws if the stored shape is unusable. */
export function parse(raw: string): Data {
  const v = JSON.parse(raw) as Record<string, unknown>;
  if (typeof v !== 'object' || v === null || v.version !== 1 || !Array.isArray(v.tasks)) {
    throw new Error('unrecognized data');
  }
  const base = initialData();
  const s = (typeof v.settings === 'object' && v.settings) || {};
  const { mode, nightStartHour } = s as Record<string, unknown>;
  return {
    version: 1,
    tasks: v.tasks.map(toTask).filter((t): t is Task => t !== null),
    settings: {
      mode: mode === 'morning' || mode === 'night' || mode === 'auto' ? mode : base.settings.mode,
      nightStartHour:
        typeof nightStartHour === 'number' && nightStartHour >= 12 && nightStartHour <= 23
          ? nightStartHour
          : base.settings.nightStartHour,
    },
    lastResetDay: typeof v.lastResetDay === 'string' ? v.lastResetDay : null,
    fish: toFish(v.fish),
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: unknown) => (typeof v === 'string' && DAY.test(v) ? v : null);

/** Data saved before the fish existed has none; it simply starts a newborn. */
function toFish(v: unknown): FishState {
  if (typeof v !== 'object' || v === null) return initialFish();
  const f = v as Record<string, unknown>;
  return {
    pops: typeof f.pops === 'number' && f.pops >= 0 ? Math.floor(f.pops) : 0,
    bornDay: day(f.bornDay),
    lastPopDay: day(f.lastPopDay),
    lastClaimDay: day(f.lastClaimDay),
    lastTouchDay: day(f.lastTouchDay),
  };
}

/** Where a Google account's data is cached on this device (the guest keeps STORAGE_KEY). */
export const accountKey = (accountId: string) => `${STORAGE_KEY}:google:${accountId}`;

const backup = (storage: Storage, raw: string, key: string) => {
  try {
    storage.setItem(`${key}:backup-${Date.now()}`, raw);
  } catch {
    // Nothing more we can do; the original key is left untouched either way.
  }
};

/**
 * Used once at startup. Never throws. Unreadable data, or data with records that had
 * to be dropped, is copied to a backup key first so the next save can't lose it.
 */
export function load(storage: Storage = localStorage, key: string = STORAGE_KEY): Data {
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
    if (raw === null) return initialData();
    const data = parse(raw);
    if (data.tasks.length < (JSON.parse(raw) as { tasks: unknown[] }).tasks.length) backup(storage, raw, key);
    return data;
  } catch {
    if (raw !== null) backup(storage, raw, key);
    return initialData();
  }
}

/** For syncing while running: null when there is nothing usable, with no side effects. */
export function peek(storage: Storage = localStorage, key: string = STORAGE_KEY): Data | null {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : parse(raw);
  } catch {
    return null;
  }
}

export function save(data: Data, storage: Storage = localStorage, key: string = STORAGE_KEY): boolean {
  try {
    storage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
