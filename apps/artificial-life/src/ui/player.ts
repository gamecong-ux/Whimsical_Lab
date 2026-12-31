import { isFinished, step } from '../sim/match.ts';
import type { World } from '../sim/world.ts';

/** 1秒あたりのステップ数。Infinity は、画面が固まらない範囲で最速。 */
export const SPEEDS = [
  { label: '5', value: 5 }, { label: '15', value: 15 }, { label: '30', value: 30 },
  { label: '60', value: 60 }, { label: '240', value: 240 }, { label: '最速', value: Infinity },
] as const;

const FRAME_BUDGET_MS = 10;

/** 再生の時間管理だけを受け持つ。世界を進めるのは必ず step() で、速度は結果に影響しない。 */
export class Player {
  world: World | null = null;
  playing = false;
  speed = 30;
  private owed = 0;
  private last = 0;
  private readonly onFrame: () => void;

  constructor(onFrame: () => void) {
    this.onFrame = onFrame;
  }

  play(): void {
    if (this.playing || !this.world || isFinished(this.world)) return;
    this.playing = true;
    this.owed = 0;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  pause(): void {
    this.playing = false;
  }

  private readonly frame = (now: number): void => {
    if (!this.playing || !this.world) return;
    const w = this.world;
    this.owed += this.speed === Infinity ? Infinity : (Math.max(0, now - this.last) / 1000) * this.speed;
    this.last = now;
    const deadline = performance.now() + FRAME_BUDGET_MS;
    while (this.owed >= 1 && !isFinished(w) && performance.now() < deadline) {
      step(w);
      this.owed--;
    }
    // 間に合わなかった分は持ち越さない（重いときは遅くなるだけで、結果は同じ）
    if (this.owed >= 1) this.owed = 0;
    if (isFinished(w)) this.playing = false;
    this.onFrame();
    if (this.playing) requestAnimationFrame(this.frame);
  };
}
