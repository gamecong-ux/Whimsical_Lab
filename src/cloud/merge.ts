import type { Data, Task } from '../domain/tasks';
import type { FishState } from '../domain/fish';

const laterDay = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a > b ? a : b);

/**
 * Combines this device's data with the copy in Drive, so edits made elsewhere while this
 * device was away are not lost. Tasks are matched by id and the most recently updated
 * version wins; settings follow this device; the fish keeps the furthest progress of the
 * current generation.
 * Tasks deleted for good on one side may come back from the other (rare and harmless).
 */
export function mergeData(local: Data, remote: Data): Data {
  const byId = new Map<string, Task>();
  for (const t of remote.tasks) byId.set(t.id, t);
  for (const t of local.tasks) {
    const other = byId.get(t.id);
    if (!other || t.updatedAt >= other.updatedAt) byId.set(t.id, t);
  }
  return {
    version: 1,
    tasks: [...byId.values()],
    settings: local.settings,
    lastResetDay: laterDay(local.lastResetDay, remote.lastResetDay),
    fish: mergeFish(local.fish, remote.fish),
  };
}

/** A fish born later is the current one (the other died meanwhile); the same fish keeps its furthest progress. */
function mergeFish(a: FishState, b: FishState): FishState {
  if (a.bornDay !== b.bornDay) {
    if (a.bornDay === null) return b;
    if (b.bornDay === null) return a;
    return a.bornDay > b.bornDay ? a : b;
  }
  return {
    pops: Math.max(a.pops, b.pops),
    bornDay: a.bornDay,
    lastPopDay: laterDay(a.lastPopDay, b.lastPopDay),
    lastClaimDay: laterDay(a.lastClaimDay, b.lastClaimDay),
    lastTouchDay: laterDay(a.lastTouchDay, b.lastTouchDay),
  };
}
