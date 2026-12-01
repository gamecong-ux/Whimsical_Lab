// The fish grows a little for every day's bubble the user pops, and dies after
// two weeks without one. Days are logical days (they start at 4 a.m., see day.ts).

export interface FishState {
  /** Days of growth collected so far. */
  pops: number;
  /** Logical day the current fish was born; null until the app first runs. */
  bornDay: string | null;
  lastPopDay: string | null;
  /** Last logical day whose bubble has been collected. Every later day adds one pending bubble. */
  lastClaimDay: string | null;
  /** Last logical day the user tapped the fish; it slowly comes apart in the days after. */
  lastTouchDay: string | null;
}

export const GROWTH_PER_POP = 0.024;
export const MAX_POPS = 50;
export const LIFESPAN_DAYS = 14;
/** Days without a tap until the fish is fully scattered. */
export const SCATTER_DAYS = 14;

export const initialFish = (): FishState => ({ pops: 0, bornDay: null, lastPopDay: null, lastClaimDay: null, lastTouchDay: null });

const toTime = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / 86_400_000);

export const prevDay = (day: string) => new Date(toTime(day) - 86_400_000).toISOString().slice(0, 10);

/** 1 for a newborn, up to 1 + MAX_POPS * GROWTH_PER_POP. */
export const fishScale = (f: FishState) => 1 + Math.min(f.pops, MAX_POPS) * GROWTH_PER_POP;

/** Days of bubbles waiting to be popped. They carry over; one bubble on screen collects them all. */
export const pendingBubbles = (f: FishState, today: string) =>
  f.lastClaimDay === null ? 0 : Math.max(0, daysBetween(f.lastClaimDay, today));

/** 0 = whole (tapped today), 1 = fully scattered (SCATTER_DAYS or more without a tap). */
export const fishScatter = (f: FishState, today: string) => {
  const since = f.lastTouchDay ?? f.bornDay;
  return since === null ? 0 : Math.min(1, Math.max(0, daysBetween(since, today) / SCATTER_DAYS));
};

/** A tap pulls the fish back together. */
export const touchFish = (f: FishState, today: string): FishState =>
  f.lastTouchDay === today ? f : { ...f, lastTouchDay: today };

const newborn = (today: string): FishState =>
  ({ pops: 0, bornDay: today, lastPopDay: null, lastClaimDay: prevDay(today), lastTouchDay: today });

/**
 * Brings the fish up to date. A fresh install gets a newborn with today's bubble
 * waiting; a fish that went LIFESPAN_DAYS without a pop dies and is reborn small.
 */
export function ageFish(f: FishState, today: string): { fish: FishState; died: boolean } {
  if (f.bornDay === null) return { fish: newborn(today), died: false };
  const since = f.lastPopDay ?? f.bornDay;
  if (daysBetween(since, today) >= LIFESPAN_DAYS) return { fish: newborn(today), died: true };
  return { fish: f, died: false };
}

/** Collects every pending day at once. */
export function popBubble(f: FishState, today: string): FishState {
  const n = pendingBubbles(f, today);
  if (n === 0) return f;
  return { ...f, pops: f.pops + n, lastPopDay: today, lastClaimDay: today };
}
