import { describe, expect, it } from 'vitest';
import { logicalDay, nextDay, isNight } from './day';
import { load, save, STORAGE_KEY } from './storage';
import { initialData, reducer, visible, type Action, type AppState } from './tasks';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOV2_10 = at(2026, 11, 2, 10);

const run = (actions: Action[], state: AppState = { data: initialData(), event: null }) =>
  actions.reduce(reducer, state);

const add = (id: string, title = id): Action => ({ type: 'add', id, title, now: NOV2_10 });
const move = (id: string, bucket: 'inbox' | 'today' | 'later'): Action => ({ type: 'move', id, bucket, now: NOV2_10 });
const bucketOf = (s: AppState, id: string) => s.data.tasks.find((t) => t.id === id)?.bucket;

class MemoryStorage implements Storage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.get(k) ?? null; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

describe('add / edit', () => {
  it('adds trimmed tasks to the inbox and ignores blanks', () => {
    const s = run([add('a', '  牛乳を買う  '), add('b', '   ')]);
    expect(s.data.tasks).toHaveLength(1);
    expect(s.data.tasks[0]).toMatchObject({ title: '牛乳を買う', bucket: 'inbox', archivedAt: null });
  });

  it('edits title and note, rejects an empty title', () => {
    const s = run([add('a'), { type: 'edit', id: 'a', title: 'new', note: 'memo', now: NOV2_10 }]);
    expect(s.data.tasks[0]).toMatchObject({ title: 'new', note: 'memo' });
    const s2 = reducer(s, { type: 'edit', id: 'a', title: ' ', note: '', now: NOV2_10 });
    expect(s2.data.tasks[0].title).toBe('new');
  });
});

describe('focus mark', () => {
  it('starts off, toggles, and survives a save and load', () => {
    const on = run([add('a'), { type: 'focus', id: 'a', on: true, now: NOV2_10 }]);
    expect(run([add('a')]).data.tasks[0].focus).toBe(false);
    expect(on.data.tasks[0].focus).toBe(true);
    expect(run([{ type: 'focus', id: 'a', on: false, now: NOV2_10 }], on).data.tasks[0].focus).toBe(false);
    const mem = new MemoryStorage();
    save(on.data, mem);
    expect(load(mem).tasks[0].focus).toBe(true);
  });
});

describe('classification', () => {
  it('moves tasks between inbox, TODAY and LATER, appending to the end', () => {
    const s = run([add('a'), add('b'), move('b', 'today'), move('a', 'today'), move('b', 'later')]);
    expect(visible(s.data.tasks, 'today').map((t) => t.id)).toEqual(['a']);
    expect(visible(s.data.tasks, 'later').map((t) => t.id)).toEqual(['b']);
  });
});

describe('archive / restore', () => {
  it('archives, undoes back to the original bucket, restores to inbox', () => {
    let s = run([add('a'), move('a', 'today'), { type: 'archive', id: 'a', now: NOV2_10 }]);
    expect(visible(s.data.tasks, 'today')).toHaveLength(0);
    expect(s.event?.undo).toMatchObject({ kind: 'archive', id: 'a', bucket: 'today' });

    const undone = reducer(s, { type: 'undo', undo: s.event!.undo!, now: NOV2_10 });
    expect(undone.data.tasks[0]).toMatchObject({ bucket: 'today', archivedAt: null });

    s = reducer(s, { type: 'restore', id: 'a', now: NOV2_10 });
    expect(s.data.tasks[0]).toMatchObject({ bucket: 'inbox', archivedAt: null });
  });

  it('undo after a reset brings the task back unsorted', () => {
    let s = run([add('a'), move('a', 'today'), { type: 'dailyCheck', now: NOV2_10 }, { type: 'archive', id: 'a', now: NOV2_10 }]);
    const undo = s.event!.undo!;
    s = reducer(s, { type: 'manualReset', now: at(2026, 11, 2, 22) });
    s = reducer(s, { type: 'undo', undo, now: at(2026, 11, 2, 22) });
    expect(s.data.tasks[0]).toMatchObject({ bucket: 'inbox', archivedAt: null });
  });

  it('cannot move or delete a task that is not archived', () => {
    let s = run([add('a'), { type: 'remove', id: 'a' }]);
    expect(s.data.tasks).toHaveLength(1);
    s = run([{ type: 'archive', id: 'a', now: NOV2_10 }, move('a', 'today')], s);
    expect(bucketOf(s, 'a')).toBe('inbox');
  });
});

describe('4 a.m. boundary', () => {
  it('treats 00:00-03:59 as the previous day', () => {
    expect(logicalDay(at(2026, 11, 3, 3, 59))).toBe('2026-11-02');
    expect(logicalDay(at(2026, 11, 3, 4, 0))).toBe('2026-11-03');
    expect(logicalDay(at(2026, 1, 1, 1))).toBe('2025-12-31');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
  });

  it('decides night by mode and start hour', () => {
    expect(isNight(at(2026, 11, 2, 21), 'auto', 21)).toBe(true);
    expect(isNight(at(2026, 11, 3, 3), 'auto', 21)).toBe(true);
    expect(isNight(at(2026, 11, 3, 4), 'auto', 21)).toBe(false);
    expect(isNight(at(2026, 11, 3, 10), 'night', 21)).toBe(true);
  });
});

describe('daily reset', () => {
  const sorted = () =>
    run([add('a'), add('b'), add('c'), move('a', 'today'), move('b', 'later'),
      { type: 'dailyCheck', now: NOV2_10 }, { type: 'archive', id: 'c', now: NOV2_10 }]);

  it('first launch only records the day', () => {
    const s = sorted();
    expect(s.data.lastResetDay).toBe('2026-11-02');
    expect(bucketOf(s, 'a')).toBe('today');
  });

  it('does nothing before 4 a.m. and resets once after it (restart across days)', () => {
    let s = reducer(sorted(), { type: 'dailyCheck', now: at(2026, 11, 3, 3, 59) });
    expect(bucketOf(s, 'a')).toBe('today');

    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 3, 4, 0) });
    expect(bucketOf(s, 'a')).toBe('inbox');
    expect(bucketOf(s, 'b')).toBe('inbox');
    expect(s.data.tasks.find((t) => t.id === 'c')?.archivedAt).not.toBeNull();
    expect(s.data.tasks.map((t) => t.title)).toEqual(['a', 'b', 'c']);
    expect(s.data.lastResetDay).toBe('2026-11-03');

    // Sorting again the same day survives further checks.
    s = run([move('a', 'today'), { type: 'dailyCheck', now: at(2026, 11, 3, 23) }], s);
    expect(bucketOf(s, 'a')).toBe('today');
  });

  it('a restart several days later resets once', () => {
    const s = reducer(sorted(), { type: 'dailyCheck', now: at(2026, 11, 9, 12) });
    expect(bucketOf(s, 'a')).toBe('inbox');
    expect(s.data.lastResetDay).toBe('2026-11-09');
  });

  it('skips when another tab already reset', () => {
    const other = reducer(sorted(), { type: 'dailyCheck', now: at(2026, 11, 3, 5) });
    const resorted = reducer(other, move('a', 'later'));
    const s = reducer(sorted(), { type: 'dailyCheck', now: at(2026, 11, 3, 5), stored: resorted.data });
    expect(bucketOf(s, 'a')).toBe('later');
  });

  it('undo of the automatic reset does not trigger another reset', () => {
    let s = reducer(sorted(), { type: 'dailyCheck', now: at(2026, 11, 3, 5) });
    s = reducer(s, { type: 'undo', undo: s.event!.undo!, now: at(2026, 11, 3, 5) });
    expect(bucketOf(s, 'a')).toBe('today');
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 3, 5, 1) });
    expect(bucketOf(s, 'a')).toBe('today');
  });
});

describe('night bubble reset', () => {
  it('keeps tasks, clears sorting, and protects sorting done afterwards from the 4 a.m. reset', () => {
    let s = run([add('a'), add('b'), move('a', 'today'), move('b', 'later'), { type: 'dailyCheck', now: NOV2_10 }]);
    s = reducer(s, { type: 'manualReset', now: at(2026, 11, 2, 22) });
    expect(visible(s.data.tasks, 'inbox')).toHaveLength(2);
    expect(s.data.lastResetDay).toBe('2026-11-03');

    s = run([move('b', 'today'), { type: 'dailyCheck', now: at(2026, 11, 3, 4, 1) }], s);
    expect(bucketOf(s, 'b')).toBe('today');
  });

  it('after midnight it still counts for the coming morning', () => {
    const s = run([{ type: 'dailyCheck', now: NOV2_10 }, { type: 'manualReset', now: at(2026, 11, 3, 1) }]);
    expect(s.data.lastResetDay).toBe('2026-11-03');
  });

  it('repeating it is harmless and undo restores sorting', () => {
    let s = run([add('a'), move('a', 'today'), { type: 'dailyCheck', now: NOV2_10 }]);
    s = reducer(s, { type: 'manualReset', now: at(2026, 11, 2, 22) });
    const undo = s.event!.undo!;
    s = reducer(s, { type: 'manualReset', now: at(2026, 11, 2, 22, 1) });
    expect(s.data.lastResetDay).toBe('2026-11-03');
    s = reducer(s, { type: 'undo', undo, now: at(2026, 11, 2, 22, 2) });
    expect(bucketOf(s, 'a')).toBe('today');
  });

  it('undo keeps the original order', () => {
    let s = run([add('a'), add('b'), move('b', 'today'), move('a', 'today'), { type: 'dailyCheck', now: NOV2_10 }]);
    s = reducer(s, { type: 'manualReset', now: at(2026, 11, 2, 22) });
    s = reducer(s, { type: 'undo', undo: s.event!.undo!, now: at(2026, 11, 2, 22) });
    expect(visible(s.data.tasks, 'today').map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('storage', () => {
  it('round-trips through localStorage', () => {
    const mem = new MemoryStorage();
    const s = run([add('a'), move('a', 'today')]);
    expect(save(s.data, mem)).toBe(true);
    expect(load(mem)).toEqual(s.data);
  });

  it('backs up corrupt data instead of discarding it', () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, '{broken');
    expect(load(mem)).toEqual(initialData());
    const backup = [...mem.map.keys()].find((k) => k.startsWith(`${STORAGE_KEY}:backup-`));
    expect(backup && mem.getItem(backup)).toBe('{broken');
  });

  it('backs up before dropping unreadable records', () => {
    const mem = new MemoryStorage();
    const raw = JSON.stringify({ ...initialData(), tasks: [{ id: 'x', title: '' }, { id: 'y', title: 'ok' }] });
    mem.setItem(STORAGE_KEY, raw);
    expect(load(mem).tasks.map((t) => t.id)).toEqual(['y']);
    expect([...mem.map.values()]).toContain(raw);
    expect(mem.map.size).toBe(2);
  });
});
