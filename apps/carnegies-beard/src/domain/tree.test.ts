import { describe, expect, it } from 'vitest';
import {
  addAbove, addChild, canDeleteSingle, computeStats, createProject, deleteSingle, deleteSubtree,
  pathTo, rename, rootId, subtreeIds, toggleCheck, TreeError,
} from './tree';

// サーブ → トス → 高く投げる / 回転をかける
function serve() {
  let p = createProject('テニス', 'サーブがうまくなる', 1);
  const origin = p.originId;
  const toss = addChild(p, origin, 'トスをうまくなる', 2); p = toss.project;
  const high = addChild(p, toss.id, '高く投げれるようにする', 3); p = high.project;
  const spin = addChild(p, toss.id, '回転をかけない', 4); p = spin.project;
  const swing = addChild(p, origin, 'スイングを固める', 5); p = swing.project;
  return { p, origin, toss: toss.id, high: high.id, spin: spin.id, swing: swing.id };
}

describe('tree', () => {
  it('creates a project whose origin is the top', () => {
    const p = createProject(' テニス ', 'サーブ');
    expect(p.name).toBe('テニス');
    expect(rootId(p)).toBe(p.originId);
    expect(() => createProject('x', '  ')).toThrow(TreeError);
  });

  it('derives leaves, done and progress', () => {
    const t = serve();
    let s = computeStats(t.p);
    expect(s[t.toss].leaf).toBe(false);
    expect(s[t.high].leaf).toBe(true);
    expect(s[t.origin]).toMatchObject({ done: false, doneLeaves: 0, totalLeaves: 3 });

    let p = toggleCheck(t.p, t.high);
    p = toggleCheck(p, t.spin);
    s = computeStats(p);
    expect(s[t.toss].done).toBe(true);
    expect(s[t.origin]).toMatchObject({ done: false, doneLeaves: 2, totalLeaves: 3 });

    p = toggleCheck(p, t.swing);
    expect(computeStats(p)[t.origin].done).toBe(true);
    expect(() => toggleCheck(p, t.toss)).toThrow(TreeError);
  });

  it('unchecks a checked leaf when a child is added to it', () => {
    const t = serve();
    let p = toggleCheck(t.p, t.swing);
    p = addChild(p, t.swing, 'フォームを撮影する').project;
    expect(p.nodes[t.swing].checked).toBe(false);
    expect(computeStats(p)[t.swing].leaf).toBe(false);
  });

  it('adds above without moving the origin', () => {
    const t = serve();
    const up = addAbove(t.p, '試合に勝つ');
    expect(rootId(up.project)).toBe(up.id);
    expect(up.project.originId).toBe(t.origin);
    expect(up.project.nodes[t.origin].parentId).toBe(up.id);
    expect(pathTo(up.project, t.high)).toEqual([up.id, t.origin, t.toss, t.high]);
  });

  it('deletes a subtree and turns an emptied parent into an unchecked leaf', () => {
    const t = serve();
    let p = deleteSubtree(t.p, t.toss);
    expect(p.nodes[t.toss]).toBeUndefined();
    expect(p.nodes[t.high]).toBeUndefined();
    expect(p.nodes[t.origin].childIds).toEqual([t.swing]);

    p = deleteSubtree(p, t.swing);
    expect(computeStats(p)[t.origin]).toMatchObject({ leaf: true, done: false });
  });

  it('refuses to delete anything containing the origin', () => {
    const t = serve();
    const up = addAbove(t.p, '試合に勝つ');
    expect(() => deleteSubtree(up.project, t.origin)).toThrow(TreeError);
    expect(() => deleteSubtree(up.project, up.id)).toThrow(TreeError);
    expect(() => deleteSingle(up.project, t.origin)).toThrow(TreeError);
  });

  it('deletes a single node and splices its children into its place', () => {
    const t = serve();
    const p = deleteSingle(t.p, t.toss);
    expect(p.nodes[t.origin].childIds).toEqual([t.high, t.spin, t.swing]);
    expect(p.nodes[t.high].parentId).toBe(t.origin);
  });

  it('undoes an add-above by deleting the new top alone', () => {
    const t = serve();
    const up = addAbove(t.p, '試合に勝つ');
    const p = deleteSingle(up.project, up.id);
    expect(rootId(p)).toBe(t.origin);
    expect(p.nodes[t.origin].parentId).toBeNull();

    const wide = addChild(up.project, up.id, 'ボレー').project;
    expect(canDeleteSingle(wide, up.id)).not.toBeNull();
  });

  it('renames without touching structure and never mutates its input', () => {
    const t = serve();
    const before = JSON.stringify(t.p);
    const p = rename(t.p, t.toss, 'トスを安定させる');
    expect(p.nodes[t.toss].title).toBe('トスを安定させる');
    expect(p.nodes[t.toss].childIds).toEqual(t.p.nodes[t.toss].childIds);
    expect(JSON.stringify(t.p)).toBe(before);
    expect(subtreeIds(p, t.toss)).toHaveLength(3);
  });
});
