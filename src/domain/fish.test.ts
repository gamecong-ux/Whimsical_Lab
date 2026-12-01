import { describe, expect, it } from 'vitest';
import { ageFish, daysBetween, fishScale, fishScatter, initialFish, MAX_POPS, pendingBubbles, popBubble, prevDay } from './fish';
import { logicalDay } from './day';
import { parse } from './storage';
import { initialData, pickHalf, reducer, type AppState } from './tasks';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const start = (): AppState => reducer({ data: initialData(), event: null }, { type: 'dailyCheck', now: at(2026, 11, 2, 10) });

describe('day arithmetic', () => {
  it('counts days across month and year ends', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(prevDay('2027-03-01')).toBe('2027-02-28');
  });
});

describe('daily bubble', () => {
  it('a new fish has its first bubble waiting on day one', () => {
    const s = start();
    expect(s.data.fish.bornDay).toBe('2026-11-02');
    expect(pendingBubbles(s.data.fish, '2026-11-02')).toBe(1);
  });

  it('pops once per day; the next appears at 4 a.m.', () => {
    let s = reducer(start(), { type: 'popBubble', now: at(2026, 11, 2, 12) });
    expect(s.data.fish.pops).toBe(1);
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 2, 23) });
    expect(s.data.fish.pops).toBe(1);
    expect(pendingBubbles(s.data.fish, '2026-11-02')).toBe(0);
    // 3:59 still belongs to the 2nd; 4:00 is a new day.
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 3, 3, 59) });
    expect(s.data.fish.pops).toBe(1);
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 3, 4, 0) });
    expect(s.data.fish.pops).toBe(2);
  });

  it('unpopped days carry over and one bubble collects them all', () => {
    let s = reducer(start(), { type: 'popBubble', now: at(2026, 11, 2, 12) });
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 6, 9) });
    expect(pendingBubbles(s.data.fish, '2026-11-06')).toBe(4);
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 6, 9) });
    expect(s.data.fish.pops).toBe(5);
  });

  it('grows 2.4% per day, capped at MAX_POPS days', () => {
    expect(fishScale({ ...initialFish(), pops: 0 })).toBe(1);
    expect(fishScale({ ...initialFish(), pops: 10 })).toBeCloseTo(1.24);
    expect(fishScale({ ...initialFish(), pops: 500 })).toBeCloseTo(1 + MAX_POPS * 0.024);
  });
});

describe('two weeks without a pop', () => {
  const grown = () => {
    let s = start();
    for (let d = 2; d <= 6; d++) s = reducer(s, { type: 'popBubble', now: at(2026, 11, d, 12) });
    return s; // 5 pops, last on the 6th
  };

  it('day 13 is fine, day 14 the fish dies and a newborn takes its place', () => {
    let s = reducer(grown(), { type: 'dailyCheck', now: at(2026, 11, 19, 12) });
    expect(s.data.fish.pops).toBe(5);
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 20, 3, 59) });
    expect(s.data.fish.pops).toBe(5);
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 20, 4, 0) });
    expect(s.data.fish).toMatchObject({ pops: 0, bornDay: '2026-11-20', lastPopDay: null });
    expect(s.event?.message).toContain('死んで');
    // The saved-up days die with it; the newborn gets only today's bubble.
    expect(pendingBubbles(s.data.fish, '2026-11-20')).toBe(1);
  });

  it('dies while the app was closed, once', () => {
    let s = reducer(grown(), { type: 'dailyCheck', now: at(2027, 1, 15, 12) });
    expect(s.data.fish.pops).toBe(0);
    const seq = s.event?.seq;
    s = reducer(s, { type: 'dailyCheck', now: at(2027, 1, 15, 12, 1) });
    expect(s.event?.seq).toBe(seq);
  });

  it('a fish never fed dies two weeks after birth', () => {
    const s = reducer(start(), { type: 'dailyCheck', now: at(2026, 11, 16, 12) });
    expect(s.data.fish.bornDay).toBe('2026-11-16');
  });

  it('ageFish leaves a healthy fish untouched', () => {
    const f = { pops: 3, bornDay: '2026-11-01', lastPopDay: '2026-11-05', lastClaimDay: '2026-11-05', lastTouchDay: '2026-11-05' };
    expect(ageFish(f, '2026-11-10').fish).toBe(f);
    expect(popBubble(f, '2026-11-05')).toBe(f);
  });
});

describe('scattering until the fish is tapped', () => {
  it('a newborn starts whole and comes apart over 14 days, then stays fully scattered', () => {
    let s = start(); // born 2026-11-02
    expect(fishScatter(s.data.fish, '2026-11-02')).toBe(0);
    expect(fishScatter(s.data.fish, '2026-11-09')).toBeCloseTo(0.5);
    // 3:59 on the 16th still counts as the 15th: 13 days.
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 16, 3, 59) });
    expect(fishScatter(s.data.fish, logicalDay(at(2026, 11, 16, 3, 59)))).toBeCloseTo(13 / 14);
    expect(fishScatter({ ...s.data.fish, lastTouchDay: '2026-11-02' }, '2026-12-30')).toBe(1);
  });

  it('a tap pulls it back together and is remembered; a second tap the same day changes nothing', () => {
    let s = reducer(start(), { type: 'touchFish', now: at(2026, 11, 10, 12) });
    expect(s.data.fish.lastTouchDay).toBe('2026-11-10');
    expect(fishScatter(s.data.fish, '2026-11-10')).toBe(0);
    const same = reducer(s, { type: 'touchFish', now: at(2026, 11, 10, 20) });
    expect(same).toBe(s);
  });

  it('tapping is separate from the bubble and the lifespan', () => {
    let s = reducer(start(), { type: 'touchFish', now: at(2026, 11, 10, 12) });
    expect(s.data.fish.pops).toBe(0);
    expect(pendingBubbles(s.data.fish, '2026-11-10')).toBe(9);
    // Tapping does not keep it alive: 14 days without a bubble still kills it, and the newborn is whole.
    s = reducer(s, { type: 'dailyCheck', now: at(2026, 11, 16, 12) });
    expect(s.data.fish).toMatchObject({ bornDay: '2026-11-16', lastTouchDay: '2026-11-16' });
    expect(fishScatter(s.data.fish, '2026-11-16')).toBe(0);
  });

  it('data saved before taps existed counts from the birth day', () => {
    const f = { ...initialFish(), bornDay: '2026-11-01', lastClaimDay: '2026-11-01' };
    expect(fishScatter(f, '2026-11-08')).toBeCloseTo(0.5);
  });
});

describe('popping archives half the tasks', () => {
  const withTasks = (n: number) => {
    let s = start();
    for (let i = 0; i < n; i++) s = reducer(s, { type: 'add', id: `t${i}`, title: `t${i}`, now: at(2026, 11, 2, 10) });
    s = reducer(s, { type: 'move', id: 't0', bucket: 'today', now: at(2026, 11, 2, 10) });
    s = reducer(s, { type: 'move', id: 't1', bucket: 'later', now: at(2026, 11, 2, 10) });
    return s;
  };
  const active = (s: AppState) => s.data.tasks.filter((t) => t.archivedAt === null).map((t) => t.id);

  it('pickHalf takes a random half, rounded down, from every bucket', () => {
    const s = withTasks(5);
    const picked = pickHalf(s.data.tasks);
    expect(picked).toHaveLength(2);
    expect(new Set(picked).size).toBe(2);
    expect(pickHalf(withTasks(1).data.tasks)).toHaveLength(0);
    // Deterministic with a fixed random source; MUST/MAYBE tasks can be chosen.
    const ids = pickHalf(withTasks(4).data.tasks, () => 0);
    expect(ids).toHaveLength(2);
    expect(pickHalf(withTasks(4).data.tasks, () => 0.999)).toEqual(['t0', 't1']);
  });

  it('archives exactly the picked tasks and grows the fish', () => {
    let s = withTasks(4);
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 2, 12), archive: ['t0', 't3'] });
    expect(active(s)).toEqual(['t1', 't2']);
    expect(s.data.fish.pops).toBe(1);
    expect(s.event?.message).toContain('2件');
  });

  it('undo brings the tasks back to their trays but keeps the growth', () => {
    let s = withTasks(4);
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 2, 12), archive: ['t0', 't1'] });
    s = reducer(s, { type: 'undo', undo: s.event!.undo!, now: at(2026, 11, 2, 12) });
    expect(active(s)).toEqual(['t0', 't1', 't2', 't3']);
    expect(s.data.tasks.find((t) => t.id === 't0')?.bucket).toBe('today');
    expect(s.data.tasks.find((t) => t.id === 't1')?.bucket).toBe('later');
    expect(s.data.fish.pops).toBe(1);
  });

  it('archives nothing when no bubble is waiting', () => {
    let s = reducer(withTasks(4), { type: 'popBubble', now: at(2026, 11, 2, 12) });
    s = reducer(s, { type: 'popBubble', now: at(2026, 11, 2, 13), archive: ['t2', 't3'] });
    expect(active(s)).toHaveLength(4);
  });
});

describe('saved data', () => {
  it('data saved before the fish existed loads with a fresh fish and keeps its tasks', () => {
    const old = JSON.stringify({ version: 1, tasks: [{ id: 'a', title: 'x' }], settings: {}, lastResetDay: '2026-11-01' });
    const data = parse(old);
    expect(data.tasks).toHaveLength(1);
    expect(data.fish).toEqual(initialFish());
  });
});
