// Tree operations for one project. Every function is pure: it returns a new Project
// (or throws TreeError) and never mutates its input. Leaf / done / progress are never
// stored; they are derived from childIds and checked so they can't contradict the shape.

export const PROJECT_VERSION = 1;

export interface TreeNode {
  id: string;
  title: string;
  parentId: string | null; // null = the top of the tree
  childIds: string[]; // keeps display order
  checked: boolean; // meaningful only while the node is a leaf
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  originId: string; // the first node (red dot); never deleted, never moves
  nodes: Record<string, TreeNode>;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export class TreeError extends Error {}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function node(id: string, title: string, parentId: string | null, now: number): TreeNode {
  return { id, title, parentId, childIds: [], checked: false, createdAt: now, updatedAt: now };
}

function cleanTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new TreeError('タイトルが空です');
  return t;
}

function get(p: Project, id: string): TreeNode {
  const n = p.nodes[id];
  if (!n) throw new TreeError(`ノードが見つかりません: ${id}`);
  return n;
}

function touch(p: Project, nodes: Record<string, TreeNode>, now: number): Project {
  return { ...p, nodes, updatedAt: now };
}

export function createProject(name: string, originTitle: string, now = Date.now()): Project {
  const originId = newId();
  return {
    id: newId(),
    name: cleanTitle(name),
    originId,
    nodes: { [originId]: node(originId, cleanTitle(originTitle), null, now) },
    createdAt: now,
    updatedAt: now,
    version: PROJECT_VERSION,
  };
}

export function rootId(p: Project): string {
  let id = p.originId;
  for (let guard = 0; guard < 100000; guard++) {
    const parent = get(p, id).parentId;
    if (parent === null) return id;
    id = parent;
  }
  throw new TreeError('木が循環しています');
}

/** Root first, `id` last. */
export function pathTo(p: Project, id: string): string[] {
  const path: string[] = [];
  let cur: string | null = id;
  while (cur !== null) {
    path.unshift(cur);
    cur = get(p, cur).parentId;
  }
  return path;
}

export function isLeaf(n: TreeNode): boolean {
  return n.childIds.length === 0;
}

/** `id` and all its descendants. */
export function subtreeIds(p: Project, id: string): string[] {
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    stack.push(...get(p, cur).childIds);
  }
  return out;
}

/** Adds a solution under `parentId` (at the end). A checked leaf parent gets unchecked. */
export function addChild(p: Project, parentId: string, title: string, now = Date.now()): { project: Project; id: string } {
  const parent = get(p, parentId);
  const id = newId();
  const nodes = {
    ...p.nodes,
    [id]: node(id, cleanTitle(title), parentId, now),
    [parentId]: { ...parent, childIds: [...parent.childIds, id], checked: false, updatedAt: now },
  };
  return { project: touch(p, nodes, now), id };
}

/** Adds a bigger issue above the current top. The origin keeps its red dot. */
export function addAbove(p: Project, title: string, now = Date.now()): { project: Project; id: string } {
  const oldRootId = rootId(p);
  const id = newId();
  const top = { ...node(id, cleanTitle(title), null, now), childIds: [oldRootId] };
  const nodes = {
    ...p.nodes,
    [id]: top,
    [oldRootId]: { ...get(p, oldRootId), parentId: id, updatedAt: now },
  };
  return { project: touch(p, nodes, now), id };
}

export function rename(p: Project, id: string, title: string, now = Date.now()): Project {
  const n = get(p, id);
  const t = cleanTitle(title);
  if (t === n.title) return p;
  return touch(p, { ...p.nodes, [id]: { ...n, title: t, updatedAt: now } }, now);
}

export function renameProject(p: Project, name: string, now = Date.now()): Project {
  return { ...p, name: cleanTitle(name), updatedAt: now };
}

/** Leaves only; toggles `checked`. Parents' done state follows automatically. */
export function toggleCheck(p: Project, id: string, now = Date.now()): Project {
  const n = get(p, id);
  if (!isLeaf(n)) throw new TreeError('チェックできるのは端だけです');
  return touch(p, { ...p.nodes, [id]: { ...n, checked: !n.checked, updatedAt: now } }, now);
}

export function canDeleteSubtree(p: Project, id: string): string | null {
  if (subtreeIds(p, id).includes(p.originId)) {
    return id === p.originId ? '起点は削除できません' : '起点を含むため削除できません';
  }
  return null;
}

/** Deletes `id` and everything under it. A parent left with no children becomes a fresh, unchecked leaf. */
export function deleteSubtree(p: Project, id: string, now = Date.now()): Project {
  const reason = canDeleteSubtree(p, id);
  if (reason) throw new TreeError(reason);
  const n = get(p, id);
  const nodes = { ...p.nodes };
  for (const d of subtreeIds(p, id)) delete nodes[d];
  if (n.parentId !== null) {
    const parent = nodes[n.parentId];
    nodes[n.parentId] = { ...parent, childIds: parent.childIds.filter((c) => c !== id), checked: false, updatedAt: now };
  }
  return touch(p, nodes, now);
}

export function canDeleteSingle(p: Project, id: string): string | null {
  if (id === p.originId) return '起点は削除できません';
  const n = get(p, id);
  if (n.parentId === null && n.childIds.length !== 1) return '一番上の課題は、子が1つのときだけ取り除けます';
  return null;
}

/** Deletes only `id`; its children take its place under its parent (same position). */
export function deleteSingle(p: Project, id: string, now = Date.now()): Project {
  const reason = canDeleteSingle(p, id);
  if (reason) throw new TreeError(reason);
  const n = get(p, id);
  const nodes = { ...p.nodes };
  delete nodes[id];
  for (const c of n.childIds) nodes[c] = { ...nodes[c], parentId: n.parentId, updatedAt: now };
  if (n.parentId !== null) {
    const parent = nodes[n.parentId];
    const at = parent.childIds.indexOf(id);
    const childIds = [...parent.childIds.slice(0, at), ...n.childIds, ...parent.childIds.slice(at + 1)];
    nodes[n.parentId] = { ...parent, childIds, checked: false, updatedAt: now };
  }
  return touch(p, nodes, now);
}

export interface NodeStats {
  leaf: boolean;
  done: boolean;
  doneLeaves: number;
  totalLeaves: number;
}

/** Derived state for every node, computed bottom-up in one pass. */
export function computeStats(p: Project): Record<string, NodeStats> {
  const out: Record<string, NodeStats> = {};
  const visit = (id: string): NodeStats => {
    const n = get(p, id);
    let s: NodeStats;
    if (isLeaf(n)) {
      s = { leaf: true, done: n.checked, doneLeaves: n.checked ? 1 : 0, totalLeaves: 1 };
    } else {
      s = { leaf: false, done: true, doneLeaves: 0, totalLeaves: 0 };
      for (const c of n.childIds) {
        const cs = visit(c);
        s.done &&= cs.done;
        s.doneLeaves += cs.doneLeaves;
        s.totalLeaves += cs.totalLeaves;
      }
    }
    out[id] = s;
    return s;
  };
  visit(rootId(p));
  return out;
}
