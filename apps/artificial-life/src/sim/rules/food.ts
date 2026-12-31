import type { World } from '../world.ts';

/** 餌：生物も餌もないマスから重複なく選んで置く。空きが足りなければ置ける分だけ。 */
export function scatterFood(w: World, amount: number): void {
  if (amount <= 0) return;
  const empty: number[] = [];
  for (let i = 0; i < w.food.length; i++) {
    if (!w.food[i] && !w.occupant[i]) empty.push(i);
  }
  const count = Math.min(amount, empty.length);
  for (let i = 0; i < count; i++) {
    const j = i + w.rng.int(empty.length - i);
    [empty[i], empty[j]] = [empty[j], empty[i]];
    w.food[empty[i]] = 1;
  }
  w.foodCount += count;
}

export function growFood(w: World): void {
  w.foodCarry += w.params.foodPerStep;
  const amount = Math.floor(w.foodCarry);
  w.foodCarry -= amount;
  scatterFood(w, amount);
}
