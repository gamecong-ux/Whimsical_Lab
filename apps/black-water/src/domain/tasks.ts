import { logicalDay, nextDay, DAY_BOUNDARY_HOUR, type ThemeMode } from './day';
import { ageFish, initialFish, popBubble, touchFish, type FishState } from './fish';

export type Bucket = 'inbox' | 'today' | 'later';

export interface Task {
  id: string;
  title: string;
  note: string;
  bucket: Bucket;
  order: number;
  createdAt: number;
  updatedAt: number;
  archivedAt: number | null;
  /** Marked as needing real concentration (the orange dot). */
  focus: boolean;
}

export interface Settings {
  mode: ThemeMode;
  nightStartHour: number;
}

export interface Data {
  version: 1;
  tasks: Task[];
  settings: Settings;
  /** Logical day whose reset has already happened (or was done ahead of time). */
  lastResetDay: string | null;
  fish: FishState;
}

export type Undo =
  | { kind: 'archive'; id: string; bucket: Bucket; lastResetDay: string | null }
  | { kind: 'reset'; buckets: Record<string, Placement>; lastResetDay: string | null }
  | { kind: 'bubble'; archived: { id: string; bucket: Bucket }[]; at: number; lastResetDay: string | null };

export interface Placement { bucket: Bucket; order: number }

/** The latest thing the UI should announce. Not persisted. */
export interface AppEvent {
  seq: number;
  message: string;
  undo: Undo | null;
}

export interface AppState {
  data: Data;
  event: AppEvent | null;
}

export const TITLE_MAX = 120;

export const initialData = (): Data => ({
  version: 1,
  tasks: [],
  settings: { mode: 'auto', nightStartHour: 21 },
  lastResetDay: null,
  fish: initialFish(),
});

export type Action =
  | { type: 'add'; title: string; now: number; id: string }
  | { type: 'edit'; id: string; title: string; note: string; now: number }
  | { type: 'move'; id: string; bucket: Bucket; now: number }
  | { type: 'focus'; id: string; on: boolean; now: number }
  | { type: 'archive'; id: string; now: number }
  | { type: 'restore'; id: string; now: number }
  | { type: 'remove'; id: string }
  | { type: 'manualReset'; now: number }
  | { type: 'dailyCheck'; now: number; stored?: Data }
  | { type: 'undo'; undo: Undo; now: number }
  | { type: 'settings'; settings: Partial<Settings> }
  /** `archive`: the tasks the bubble sweeps away (see pickHalf); only used if a bubble was actually waiting. */
  | { type: 'popBubble'; now: number; archive?: string[] }
  | { type: 'touchFish'; now: number }
  | { type: 'replace'; data: Data };

const nextOrder = (tasks: Task[], bucket: Bucket) =>
  tasks.reduce((m, t) => (t.bucket === bucket && t.archivedAt === null ? Math.max(m, t.order) : m), 0) + 1;

const update = (tasks: Task[], id: string, fn: (t: Task) => Task) =>
  tasks.map((t) => (t.id === id ? fn(t) : t));

/** Sends every sorted task back to the inbox. Titles, notes and archive state are untouched. */
function resetClassification(data: Data): { data: Data; buckets: Record<string, Placement> } {
  const buckets: Record<string, Placement> = {};
  let order = nextOrder(data.tasks, 'inbox');
  const tasks = data.tasks.map((t) => {
    if (t.archivedAt !== null || t.bucket === 'inbox') return t;
    buckets[t.id] = { bucket: t.bucket, order: t.order };
    return { ...t, bucket: 'inbox' as const, order: order++ };
  });
  return { data: { ...data, tasks }, buckets };
}

const laterDay = (a: string | null, b: string) => (a !== null && a > b ? a : b);

let seq = 0;
const event = (message: string, undo: Undo | null = null): AppEvent => ({ seq: ++seq, message, undo });

export function reducer(state: AppState, action: Action): AppState {
  const { data } = state;
  const set = (d: Data, ev: AppEvent | null = state.event): AppState => ({ data: d, event: ev });

  switch (action.type) {
    case 'add': {
      const title = action.title.trim().slice(0, TITLE_MAX);
      if (!title) return state;
      const task: Task = {
        id: action.id,
        title,
        note: '',
        bucket: 'inbox',
        order: nextOrder(data.tasks, 'inbox'),
        createdAt: action.now,
        updatedAt: action.now,
        archivedAt: null,
        focus: false,
      };
      return set({ ...data, tasks: [...data.tasks, task] });
    }
    case 'edit': {
      const title = action.title.trim().slice(0, TITLE_MAX);
      if (!title) return state;
      return set({
        ...data,
        tasks: update(data.tasks, action.id, (t) => ({ ...t, title, note: action.note, updatedAt: action.now })),
      });
    }
    case 'move': {
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.archivedAt !== null || task.bucket === action.bucket) return state;
      const order = nextOrder(data.tasks, action.bucket);
      return set({
        ...data,
        tasks: update(data.tasks, action.id, (t) => ({ ...t, bucket: action.bucket, order, updatedAt: action.now })),
      });
    }
    case 'focus': {
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.focus === action.on) return state;
      return set({ ...data, tasks: update(data.tasks, action.id, (t) => ({ ...t, focus: action.on, updatedAt: action.now })) });
    }
    case 'archive': {
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.archivedAt !== null) return state;
      return set(
        { ...data, tasks: update(data.tasks, action.id, (t) => ({ ...t, archivedAt: action.now, updatedAt: action.now })) },
        event('アーカイブしました', { kind: 'archive', id: task.id, bucket: task.bucket, lastResetDay: data.lastResetDay }),
      );
    }
    case 'restore': {
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.archivedAt === null) return state;
      const order = nextOrder(data.tasks, 'inbox');
      return set(
        {
          ...data,
          tasks: update(data.tasks, action.id, (t) => ({
            ...t, archivedAt: null, bucket: 'inbox', order, updatedAt: action.now,
          })),
        },
        event('復元しました'),
      );
    }
    case 'remove': {
      // Only archived tasks can be deleted.
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.archivedAt === null) return state;
      return set({ ...data, tasks: data.tasks.filter((t) => t.id !== action.id) });
    }
    case 'manualReset': {
      // At night the reset counts for the coming day, so the 4 a.m. reset won't
      // undo whatever is sorted afterwards. In the morning it counts for today.
      const today = logicalDay(action.now);
      const h = new Date(action.now).getHours();
      const target = h >= DAY_BOUNDARY_HOUR && h < 12 ? today : nextDay(today);
      const { data: reset, buckets } = resetClassification(data);
      return set(
        { ...reset, lastResetDay: laterDay(data.lastResetDay, target) },
        event('整理をリセットしました', { kind: 'reset', buckets, lastResetDay: data.lastResetDay }),
      );
    }
    case 'dailyCheck': {
      // Another tab may already have done today's reset; trust whichever is further along.
      const stored =
        action.stored && (action.stored.lastResetDay ?? '') > (data.lastResetDay ?? '') ? action.stored : data;
      const today = logicalDay(action.now);
      const aged = ageFish(stored.fish, today);
      const base = aged.fish === stored.fish ? stored : { ...stored, fish: aged.fish };
      const ev = aged.died ? event('魚が死んでしまいました。小さな魚が生まれました') : state.event;
      if (base.lastResetDay === null) return set({ ...base, lastResetDay: today }, ev);
      if (base.lastResetDay >= today) return base === data ? state : set(base, ev);
      const { data: reset, buckets } = resetClassification(base);
      const sorted = Object.keys(buckets).length > 0;
      // Undo keeps lastResetDay at today, or the next check would reset again.
      return set(
        { ...reset, lastResetDay: today },
        aged.died || !sorted ? ev : event('新しい一日。整理をリセットしました', { kind: 'reset', buckets, lastResetDay: today }),
      );
    }
    case 'touchFish': {
      const fish = touchFish(data.fish, logicalDay(action.now));
      return fish === data.fish ? state : set({ ...data, fish });
    }
    case 'popBubble': {
      const fish = popBubble(data.fish, logicalDay(action.now));
      if (fish === data.fish) return state;
      const ids = new Set(action.archive ?? []);
      const hit = (t: Task) => ids.has(t.id) && t.archivedAt === null;
      const archived = data.tasks.filter(hit).map((t) => ({ id: t.id, bucket: t.bucket }));
      if (archived.length === 0) return set({ ...data, fish });
      const tasks = data.tasks.map((t) => (hit(t) ? { ...t, archivedAt: action.now, updatedAt: action.now } : t));
      return set(
        { ...data, fish, tasks },
        event(`泡が割れて、タスクを${archived.length}件アーカイブしました`, {
          kind: 'bubble', archived, at: action.now, lastResetDay: data.lastResetDay,
        }),
      );
    }
    case 'undo': {
      const { undo } = action;
      if (undo.kind === 'archive') {
        const task = data.tasks.find((t) => t.id === undo.id);
        if (!task || task.archivedAt === null) return state;
        // If a reset happened in between, the old bucket is stale: come back unsorted.
        const bucket = data.lastResetDay === undo.lastResetDay ? undo.bucket : 'inbox';
        const order = nextOrder(data.tasks, bucket);
        return set(
          {
            ...data,
            tasks: update(data.tasks, undo.id, (t) => ({ ...t, archivedAt: null, bucket, order, updatedAt: action.now })),
          },
          null,
        );
      }
      if (undo.kind === 'bubble') {
        // Bring back only tasks still archived by that pop (not restored or re-archived since).
        // The fish keeps its growth; undo is about the tasks.
        const back = new Map(undo.archived.map((a) => [a.id, a.bucket]));
        const stale = data.lastResetDay !== undo.lastResetDay;
        const tasks = data.tasks.map((t) => {
          const b = back.get(t.id);
          return b && t.archivedAt === undo.at
            ? { ...t, archivedAt: null, bucket: stale ? ('inbox' as const) : b, updatedAt: action.now }
            : t;
        });
        return set({ ...data, tasks }, null);
      }
      // Only put back tasks that are still unsorted; anything moved since stays where the user put it.
      const tasks = data.tasks.map((t) => {
        const p = undo.buckets[t.id];
        return p && t.bucket === 'inbox' && t.archivedAt === null ? { ...t, ...p } : t;
      });
      return set({ ...data, tasks, lastResetDay: undo.lastResetDay }, null);
    }
    case 'settings':
      return set({ ...data, settings: { ...data.settings, ...action.settings } });
    case 'replace':
      return set(action.data);
  }
}

/** A random half (rounded down) of the active tasks, across every bucket. */
export function pickHalf(tasks: Task[], random: () => number = Math.random): string[] {
  const ids = tasks.filter((t) => t.archivedAt === null).map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, Math.floor(ids.length / 2));
}

export const visible = (tasks: Task[], bucket: Bucket) =>
  tasks.filter((t) => t.archivedAt === null && t.bucket === bucket).sort((a, b) => a.order - b.order);
