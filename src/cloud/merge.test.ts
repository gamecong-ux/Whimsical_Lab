import { describe, expect, it } from 'vitest';
import { mergeData } from './merge';
import { initialData, type Task } from '../domain/tasks';

const task = (id: string, updatedAt: number, title = id): Task => ({
  id, title, note: '', bucket: 'inbox', order: 0, createdAt: 1, updatedAt, archivedAt: null, focus: false,
});

describe('mergeData', () => {
  it('keeps the newer version of each task and the tasks only one side has', () => {
    const local = { ...initialData(), tasks: [task('a', 5, 'local a'), task('b', 1)] };
    const remote = { ...initialData(), tasks: [task('a', 3, 'remote a'), task('c', 2)] };
    const merged = mergeData(local, remote);
    expect(merged.tasks.map((t) => [t.id, t.title]).sort()).toEqual([['a', 'local a'], ['b', 'b'], ['c', 'c']]);
  });

  it('takes the remote task when it was edited later', () => {
    const merged = mergeData({ ...initialData(), tasks: [task('a', 1, 'old')] }, { ...initialData(), tasks: [task('a', 9, 'new')] });
    expect(merged.tasks[0].title).toBe('new');
  });

  it('keeps the current fish generation and its furthest progress', () => {
    const base = initialData();
    const older = { ...base, fish: { pops: 9, bornDay: '2026-11-01', lastPopDay: '2026-11-05', lastClaimDay: '2026-11-05', lastTouchDay: '2026-11-06' } };
    const reborn = { ...base, fish: { pops: 0, bornDay: '2026-11-20', lastPopDay: null, lastClaimDay: '2026-11-19', lastTouchDay: '2026-11-20' } };
    expect(mergeData(older, reborn).fish.bornDay).toBe('2026-11-20');
    const ahead = { ...base, fish: { ...older.fish, pops: 11, lastPopDay: '2026-11-07', lastClaimDay: '2026-11-07', lastTouchDay: '2026-11-04' } };
    expect(mergeData(older, ahead).fish).toMatchObject({ pops: 11, lastPopDay: '2026-11-07' });
  });

  it('keeps the latest tap, so a tap on any device pulls the fish together everywhere', () => {
    const fish = { pops: 2, bornDay: '2026-11-01', lastPopDay: '2026-11-02', lastClaimDay: '2026-11-02' };
    const a = { ...initialData(), fish: { ...fish, lastTouchDay: '2026-11-03' } };
    const b = { ...initialData(), fish: { ...fish, lastTouchDay: '2026-11-09' } };
    expect(mergeData(a, b).fish.lastTouchDay).toBe('2026-11-09');
    expect(mergeData(b, a).fish.lastTouchDay).toBe('2026-11-09');
  });

  it('keeps the later reset day', () => {
    const merged = mergeData({ ...initialData(), lastResetDay: '2026-11-02' }, { ...initialData(), lastResetDay: '2026-11-03' });
    expect(merged.lastResetDay).toBe('2026-11-03');
  });
});
