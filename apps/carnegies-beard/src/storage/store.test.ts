import { describe, expect, it } from 'vitest';
import { addChild, createProject, rename } from '../domain/tree';
import { emptyStore, mergeStores, parseStore, planImport, putProject, removeProject } from './store';

const project = (name: string, now: number) => createProject(name, '起点', now);

describe('parseStore', () => {
  it('reads the current shape and round-trips', () => {
    const p = project('A', 1);
    const s = removeProject(putProject(putProject(emptyStore(), addChild(p, p.originId, '解決策', 2).project), project('B', 3)), 'gone', 4);
    const { store, dropped } = parseStore(JSON.stringify(s));
    expect(dropped).toBe(0);
    expect(store).toEqual(s);
  });

  it("reads phase 1's bare map of projects", () => {
    const p = project('A', 1);
    const { store } = parseStore(JSON.stringify({ [p.id]: p }));
    expect(store.projects[p.id]).toEqual(p);
    expect(store.deleted).toEqual({});
  });

  it('drops projects whose tree is broken, keeps the rest', () => {
    const good = project('good', 1);
    const bad = project('bad', 1);
    bad.nodes[bad.originId] = { ...bad.nodes[bad.originId], childIds: ['missing'] };
    const { store, dropped } = parseStore(JSON.stringify({ version: 1, projects: { [good.id]: good, [bad.id]: bad }, deleted: {} }));
    expect(Object.keys(store.projects)).toEqual([good.id]);
    expect(dropped).toBe(1);
  });

  it('throws on something that is not a store', () => {
    expect(() => parseStore('[1,2]')).toThrow();
    expect(() => parseStore('{"version":2,"projects":{}}')).toThrow();
    expect(() => parseStore('not json')).toThrow();
  });
});

describe('mergeStores', () => {
  it('keeps the more recently changed copy of each project', () => {
    const p = project('A', 1);
    const older = rename(p, p.originId, '古い', 5);
    const newer = rename(p, p.originId, '新しい', 9);
    const merged = mergeStores(putProject(emptyStore(), older), putProject(emptyStore(), newer));
    expect(merged.projects[p.id].nodes[p.originId].title).toBe('新しい');
  });

  it('a deletion beats older copies from the other side', () => {
    const p = project('A', 1);
    const local = removeProject(putProject(emptyStore(), p), p.id, 10);
    const remote = putProject(emptyStore(), p);
    const merged = mergeStores(local, remote);
    expect(merged.projects[p.id]).toBeUndefined();
    expect(merged.deleted[p.id]).toBe(10);
  });

  it('a project changed after its deletion survives', () => {
    const p = project('A', 1);
    const remote = removeProject(putProject(emptyStore(), p), p.id, 10);
    const local = putProject(emptyStore(), rename(p, p.originId, '後で編集', 20));
    const merged = mergeStores(local, remote);
    expect(merged.projects[p.id]).toBeDefined();
    expect(merged.deleted[p.id]).toBeUndefined();
  });

  it('projects only on one side are kept', () => {
    const a = project('A', 1);
    const b = project('B', 2);
    const merged = mergeStores(putProject(emptyStore(), a), putProject(emptyStore(), b));
    expect(Object.keys(merged.projects).sort()).toEqual([a.id, b.id].sort());
  });
});

describe('planImport', () => {
  it('adds new, replaces older, skips newer-here', () => {
    const a = project('A', 1);
    const b = project('B', 1);
    const c = project('C', 1);
    const current = putProject(putProject(emptyStore(), rename(b, b.originId, 'B 古い', 2)), rename(c, c.originId, 'C 新しい', 9));
    const incoming = putProject(putProject(putProject(emptyStore(), a), rename(b, b.originId, 'B 新しい', 5)), rename(c, c.originId, 'C 古い', 3));
    const plan = planImport(current, incoming);
    expect([plan.added, plan.updated, plan.skipped]).toEqual([1, 1, 1]);
    expect(plan.next.projects[b.id].nodes[b.originId].title).toBe('B 新しい');
    expect(plan.next.projects[c.id].nodes[c.originId].title).toBe('C 新しい');
  });

  it('restores a deleted project in a way a later sync keeps', () => {
    const p = project('A', 1);
    const current = removeProject(putProject(emptyStore(), p), p.id, 50);
    const plan = planImport(current, putProject(emptyStore(), p), 100);
    expect(plan.added).toBe(1);
    expect(plan.next.deleted[p.id]).toBeUndefined();
    // Drive still remembers the deletion at 50; the restored copy (stamped 100) must win.
    const merged = mergeStores(plan.next, current);
    expect(merged.projects[p.id]).toBeDefined();
  });
});
