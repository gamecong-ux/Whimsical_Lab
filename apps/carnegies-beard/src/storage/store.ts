import type { Project, TreeNode } from '../domain/tree';

// Everything one person keeps: their projects, plus when projects were deleted (so a deletion
// made on one device isn't undone by an older copy from another device or from Drive).
// The same shape is cached on this device, saved to Google Drive and used for JSON export.
export interface Store {
  version: 1;
  projects: Record<string, Project>;
  deleted: Record<string, number>; // project id -> when it was deleted
}

export const emptyStore = (): Store => ({ version: 1, projects: {}, deleted: {} });

/** Where the guest's data lives on this device (the phase 1 key; its old shape is still read). */
export const GUEST_KEY = 'carnegies-beard:projects:v1';
/** Where a Google account's data is cached on this device. */
export const accountKey = (accountId: string) => `carnegies-beard:google:${accountId}`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function toNode(v: unknown, now: number): TreeNode | null {
  if (!isObj(v)) return null;
  const { id, title, parentId, childIds } = v;
  if (typeof id !== 'string' || typeof title !== 'string' || !title.trim()) return null;
  if (parentId !== null && typeof parentId !== 'string') return null;
  if (!Array.isArray(childIds) || childIds.some((c) => typeof c !== 'string')) return null;
  return {
    id, title, parentId, childIds: [...childIds] as string[], checked: v.checked === true,
    createdAt: num(v.createdAt, now), updatedAt: num(v.updatedAt, now),
  };
}

/** A project is kept only if its tree is whole: one top, the origin present, links agreeing both ways. */
function toProject(v: unknown, now: number): Project | null {
  if (!isObj(v) || !isObj(v.nodes)) return null;
  const { id, name, originId } = v;
  if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || typeof originId !== 'string') return null;
  const nodes: Record<string, TreeNode> = {};
  for (const [key, raw] of Object.entries(v.nodes)) {
    const n = toNode(raw, now);
    if (!n || n.id !== key) return null;
    nodes[key] = n;
  }
  if (!nodes[originId]) return null;
  let tops = 0;
  for (const n of Object.values(nodes)) {
    if (n.parentId === null) tops++;
    else if (!nodes[n.parentId]?.childIds.includes(n.id)) return null;
    if (n.childIds.some((c) => nodes[c]?.parentId !== n.id)) return null;
  }
  if (tops !== 1) return null;
  return { id, name, originId, nodes, createdAt: num(v.createdAt, now), updatedAt: num(v.updatedAt, now), version: 1 };
}

/**
 * Reads a saved store. Throws if the text is not a store at all; broken projects inside are dropped
 * (`dropped` says how many). Also accepts phase 1's shape (a bare map of projects).
 */
export function parseStore(raw: string, now = Date.now()): { store: Store; dropped: number } {
  const v: unknown = JSON.parse(raw);
  if (!isObj(v)) throw new Error('unrecognized data');
  const legacy = v.version === undefined && v.projects === undefined;
  if (!legacy && (v.version !== 1 || !isObj(v.projects))) throw new Error('unrecognized data');
  const source = (legacy ? v : v.projects) as Record<string, unknown>;
  const store = emptyStore();
  let dropped = 0;
  for (const [key, p] of Object.entries(source)) {
    const project = toProject(p, now);
    if (project && project.id === key) store.projects[key] = project;
    else dropped++;
  }
  if (!legacy && isObj(v.deleted)) {
    for (const [id, at] of Object.entries(v.deleted)) if (typeof at === 'number') store.deleted[id] = at;
  }
  return { store, dropped };
}

/** Used at startup. Never throws; unreadable data is copied aside first so the next save can't lose it. */
export function loadStore(key: string, storage: Storage = localStorage): Store {
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
    if (!raw) return emptyStore();
    const { store, dropped } = parseStore(raw);
    if (dropped) backup(storage, key, raw);
    return store;
  } catch {
    if (raw) backup(storage, key, raw);
    return emptyStore();
  }
}

function backup(storage: Storage, key: string, raw: string) {
  try { storage.setItem(`${key}:backup-${Date.now()}`, raw); } catch { /* nothing more we can do */ }
}

export function saveStore(key: string, store: Store, storage: Storage = localStorage) {
  try {
    storage.setItem(key, JSON.stringify(store));
  } catch (e) {
    console.warn('保存に失敗しました', e);
  }
}

export function putProject(store: Store, p: Project): Store {
  const { [p.id]: _, ...deleted } = store.deleted;
  return { ...store, projects: { ...store.projects, [p.id]: p }, deleted };
}

export function removeProject(store: Store, id: string, now = Date.now()): Store {
  const { [id]: _, ...projects } = store.projects;
  return { ...store, projects, deleted: { ...store.deleted, [id]: now } };
}

/**
 * Combines this device's copy with Drive's. Projects are matched by id and the more recently
 * changed one wins (this device on a tie). A deletion wins over any copy older than it.
 * Edits to the same project on two devices before they sync: only the later edit survives.
 */
export function mergeStores(local: Store, remote: Store): Store {
  const deleted: Record<string, number> = { ...remote.deleted };
  for (const [id, at] of Object.entries(local.deleted)) deleted[id] = Math.max(at, deleted[id] ?? 0);
  const projects: Record<string, Project> = { ...remote.projects };
  for (const p of Object.values(local.projects)) {
    const other = projects[p.id];
    if (!other || p.updatedAt >= other.updatedAt) projects[p.id] = p;
  }
  for (const p of Object.values(projects)) {
    if (deleted[p.id] === undefined) continue;
    if (deleted[p.id] >= p.updatedAt) delete projects[p.id];
    else delete deleted[p.id]; // changed again after the deletion (restored): keep it
  }
  return { version: 1, projects, deleted };
}

export interface ImportPlan { added: number; updated: number; skipped: number; next: Store }

/**
 * Brings projects from an exported file into the current data. New projects are added, newer copies
 * replace older ones, older copies are skipped. Projects deleted here come back (the file is a
 * backup to restore from) and are stamped as changed now, so the deletion record can't win later.
 */
export function planImport(current: Store, incoming: Store, now = Date.now()): ImportPlan {
  let next = current;
  let added = 0, updated = 0, skipped = 0;
  for (const p of Object.values(incoming.projects)) {
    const mine = current.projects[p.id];
    if (!mine) {
      added++;
      next = putProject(next, current.deleted[p.id] !== undefined ? { ...p, updatedAt: Math.max(now, p.updatedAt) } : p);
    } else if (p.updatedAt > mine.updatedAt) {
      updated++;
      next = putProject(next, p);
    } else {
      skipped++;
    }
  }
  return { added, updated, skipped, next };
}
