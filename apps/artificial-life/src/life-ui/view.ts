import { CELLS, GONAD, MOTOR, WOMB } from '../life/cells.ts';
import type { Egg, Life, LifeWorld } from '../life/world.ts';

/** 世界の見せ方。計算の結果だけを描き、起きていないことは足さない。 */
export type Paint = 'dna' | 'cell';
export interface ViewOptions { paint: Paint; focus: number | null; followId: number | null; /** 選んでいる卵 */ eggId: number | null; /** 追いかける個体に合わせて、見る位置も動かす */ chase: boolean; ghost: { x: number; y: number; r: number } | null; alpha: number }

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = (r: number, g: number, b: number, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
const CELL_RGB = CELLS.map((c) => rgb(c.color));
/** これより大きく拡大したら、細胞を1つずつ描く */
const DETAIL = 8;
/** 細胞の色で世界全体を見るとき（縮小表示）に混ぜる、DNAの色の割合。0なら細胞の色だけ、1ならDNAの色だけ */
export const FAR_MIX = 0.35;
/** 細胞の色で見るときの、DNAの色の線。中心から線の外側・内側までの距離（1細胞の半分が0.5） */
export const LINE_OUT = 0.58, LINE_IN = 0.4;

export class View {
  readonly canvas: HTMLCanvasElement;
  x = 0; y = 0; scale = 1;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base = document.createElement('canvas');
  private readonly glow = document.createElement('canvas');
  private readonly soft = document.createElement('canvas');
  private image!: ImageData; private glowImage!: ImageData;
  private pixels!: Uint32Array; private glowPixels!: Uint32Array; private earth!: Uint32Array;
  private world: LifeWorld | null = null;
  private goal: { x: number; y: number; scale: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  setWorld(w: LifeWorld): void {
    const same = this.world?.width === w.width && this.world.height === w.height;
    this.world = w;
    for (const c of [this.base, this.glow, this.soft]) { c.width = w.width; c.height = w.height; }
    this.image = new ImageData(w.width, w.height);
    this.glowImage = new ImageData(w.width, w.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.glowPixels = new Uint32Array(this.glowImage.data.buffer);
    this.earth = Uint32Array.from(w.light, (v, i) => {
      const n = ((Math.imul(i, 2654435761) >>> 24) / 255 - 0.5) * 3; // 土のざらつき。計算には関係しない
      return pack(9 + v * 13 + n, 12 + v * 23 + n, 17 + v * 15 + n);
    });
    if (!same) this.fit(true);
  }

  /** 左右のパネルをよけた、世界を見せる範囲 */
  inset = { left: 0, right: 0, top: 0, bottom: 0 };
  private get center() {
    const { left, right, top, bottom } = this.inset;
    return { x: (left + this.canvas.clientWidth - right) / 2, y: (top + this.canvas.clientHeight - bottom) / 2 };
  }
  get fitScale(): number {
    const { left, right, top, bottom } = this.inset, w = this.world!;
    return Math.max(0.5, Math.min((this.canvas.clientWidth - left - right) / w.width, (this.canvas.clientHeight - top - bottom) / w.height));
  }
  /** 世界全体を見ている間は true。画面の大きさが変わったら合わせ直す */
  fitted = false;
  fit(now = false): void { const w = this.world!; this.go(w.width / 2, w.height / 2, this.fitScale, now); this.fitted = true; }
  go(x: number, y: number, scale: number, now = false): void {
    this.fitted = false;
    if (now) { this.x = x; this.y = y; this.scale = scale; this.goal = null; } else this.goal = { x, y, scale };
  }
  stopGoing(): void { this.goal = null; }
  toWorld(px: number, py: number) { const c = this.center; return { x: this.x + (px - c.x) / this.scale, y: this.y + (py - c.y) / this.scale }; }
  zoomAt(px: number, py: number, factor: number): void {
    this.goal = null;
    this.fitted = false;
    const p = this.toWorld(px, py), c = this.center;
    this.scale = Math.min(48, Math.max(this.fitScale * 0.7, this.scale * factor));
    this.x = p.x - (px - c.x) / this.scale;
    this.y = p.y - (py - c.y) / this.scale;
  }
  pan(dx: number, dy: number): void {
    const w = this.world!;
    this.goal = null;
    this.fitted = false;
    this.x = Math.min(w.width, Math.max(0, this.x - dx / this.scale));
    this.y = Math.min(w.height, Math.max(0, this.y - dy / this.scale));
  }

  /** その場所にいる個体。動く生命を先に見る。 */
  lifeAt(px: number, py: number): Life | null {
    const w = this.world!, p = this.toWorld(px, py), slack = Math.max(0, Math.ceil(6 / this.scale - 0.5));
    let best: Life | null = null, bestD = Infinity;
    for (const grid of [w.surface, w.ground]) {
      for (let dy = -slack; dy <= slack; dy++) for (let dx = -slack; dx <= slack; dx++) {
        const x = Math.floor(p.x) + dx, y = Math.floor(p.y) + dy;
        if (x < 0 || y < 0 || x >= w.width || y >= w.height) continue;
        const s = grid[y * w.width + x], d = dx * dx + dy * dy;
        if (s > 0 && d < bestD) { best = w.slots[s - 1]; bestD = d; }
      }
      if (best) return best;
    }
    return null;
  }

  /** その場所にある卵。個体より先に調べる */
  eggAt(px: number, py: number): Egg | null {
    const w = this.world!, p = this.toWorld(px, py), slack = Math.max(0, Math.ceil(4 / this.scale - 0.5));
    let best: Egg | null = null, near = slack + 0.8;
    for (const e of w.eggs.values()) { const d = Math.max(Math.abs(e.x + 0.5 - p.x), Math.abs(e.y + 0.5 - p.y)); if (d < near && d <= slack + 0.5) { best = e; near = d; } }
    return best;
  }

  draw(o: ViewOptions): void {
    const w = this.world!, { canvas, ctx } = this, dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const followed = o.followId === null ? null : w.list.find((l) => l.id === o.followId) ?? null;
    if (followed && o.chase) {
      const to = { x: followed.x + 0.5, y: followed.y + 0.5 };
      this.x += (to.x - this.x) * 0.08; this.y += (to.y - this.y) * 0.08;
      if (this.goal) this.goal = { ...this.goal, ...to };
    }
    if (this.goal) {
      this.x += (this.goal.x - this.x) * 0.12; this.y += (this.goal.y - this.y) * 0.12;
      this.scale *= (this.goal.scale / this.scale) ** 0.12;
      if (Math.abs(Math.log(this.goal.scale / this.scale)) < 0.004 && Math.hypot(this.goal.x - this.x, this.goal.y - this.y) * this.scale < 0.6) this.goal = null;
    }
    const detail = this.scale >= DETAIL;
    this.paintGrid(w, o, detail);
    const c = this.center;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#06080b';
    ctx.fillRect(0, 0, cw, ch);
    const k = this.scale * dpr;
    ctx.setTransform(k, 0, 0, k, c.x * dpr - this.x * k, c.y * dpr - this.y * k);
    ctx.imageSmoothingEnabled = detail;
    ctx.drawImage(this.base, 0, 0);
    if (!detail) {
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.38;
      ctx.drawImage(this.soft, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.strokeStyle = '#2b3a3c';
    ctx.lineWidth = 1.5 / this.scale;
    ctx.strokeRect(0, 0, w.width, w.height);
    if (detail) this.paintLives(w, o, cw / k, ch / k);
    this.paintMarks(w, o, followed, detail);
  }

  private paintGrid(w: LifeWorld, o: ViewOptions, detail: boolean): void {
    const { pixels, glowPixels, earth } = this, n = pixels.length;
    glowPixels.fill(0);
    const byDna = w.species.map((s) => rgb(s.color));
    const tone = (c: number[], f: number) => pack(c[0] * f, c[1] * f, c[2] * f);
    const table = (f: number, dimmed: number) => w.species.map((s) => {
      const g = o.focus === null || o.focus === s.id ? f : dimmed;
      return Uint32Array.from(s.body.kind, (kind) => tone(o.paint === 'dna' ? byDna[s.id] : CELL_RGB[kind].map((v, i) => v + (byDna[s.id][i] - v) * FAR_MIX), g));
    });
    const low = table(0.62, 0.17), high = table(1, 0.28);
    for (let i = 0; i < n; i++) {
      let v = earth[i];
      const rot = w.carrion[i], lit = w.litter[i];
      if (rot > 0.15 || lit > 0.3) {
        const a = Math.min(1, rot / 5), b = Math.min(0.55, lit / 9);
        const r = v & 255, g = (v >> 8) & 255, bl = (v >> 16) & 255;
        v = pack(r + 128 * a + 62 * b, g + 48 * a + 42 * b, bl + 62 * a + 18 * b);
      }
      if (!detail) {
        const s = w.surface[i], u = s || w.ground[i];
        if (u < 0) { // 卵は、親のDNAの色を白く明るくした1点
          const egg = w.eggs.get(-u)!, f = o.focus === null || o.focus === egg.dna ? 1 : 0.28;
          v = tone(byDna[egg.dna].map((c) => c + (255 - c) * 0.55), f);
          if (s) glowPixels[i] = v;
        } else if (u) {
          const life = w.slots[u - 1]!;
          v = (s ? high : low)[life.dna][(s ? w.surfaceCell : w.groundCell)[i]];
          if (s) glowPixels[i] = v;
        }
      }
      pixels[i] = v;
    }
    this.base.getContext('2d')!.putImageData(this.image, 0, 0);
    if (detail) return;
    this.glow.getContext('2d')!.putImageData(this.glowImage, 0, 0);
    const s = this.soft.getContext('2d')!;
    s.clearRect(0, 0, w.width, w.height);
    s.filter = 'blur(1.6px)';
    s.drawImage(this.glow, 0, 0);
    s.filter = 'none';
  }

  private paintLives(w: LifeWorld, o: ViewOptions, vw: number, vh: number): void {
    const { ctx } = this, seen = new Set<number>(), order: Life[] = [];
    const c = this.center, x0 = this.x - c.x / this.scale - 14, y0 = this.y - c.y / this.scale - 14;
    for (const l of w.list) if (l.x > x0 && l.y > y0 && l.x < x0 + vw + 28 && l.y < y0 + vh + 28 && !seen.has(l.id)) { seen.add(l.id); order.push(l); }
    order.sort((a, b) => Number(w.species[b.dna].body.rooted) - Number(w.species[a.dna].body.rooted));
    const marks = this.scale >= 13;
    this.paintEggs(w, o, x0, y0, vw + 28, vh + 28);
    for (const l of order) {
      const sp = w.species[l.dna], b = sp.body, t = l.moved === w.tick ? o.alpha : 1;
      const x = l.px + (l.x - l.px) * t, y = l.py + (l.y - l.py) * t;
      let spin = l.dir - l.pdir;
      if (spin === 3) spin = -1; else if (spin === -3) spin = 1;
      ctx.save();
      ctx.translate((l.moved === w.tick ? x : l.x) + 0.5, (l.moved === w.tick ? y : l.y) + 0.5);
      ctx.rotate((l.moved === w.tick ? l.pdir + spin * t : l.dir) * Math.PI / 2);
      ctx.globalAlpha = o.focus !== null && o.focus !== l.dna ? 0.25 : b.rooted ? 0.8 : 1;
      if (!b.rooted) { // 動く生命は、地面から浮いて見えるように影を敷く
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        for (let i = 0; i < b.n; i++) if (l.hp[i]) ctx.fillRect(b.rx[0][i] - 0.68, b.ry[0][i] - 0.68, 1.36, 1.36);
      }
      const half = o.paint === 'cell' ? LINE_IN : 0.46;
      if (o.paint === 'cell') { // 細胞の境目と輪郭を、DNAの色の線にする
        ctx.fillStyle = sp.color;
        for (let i = 0; i < b.n; i++) if (l.hp[i]) ctx.fillRect(b.rx[0][i] - LINE_OUT, b.ry[0][i] - LINE_OUT, LINE_OUT * 2, LINE_OUT * 2);
      }
      for (let i = 0; i < b.n; i++) {
        if (!l.hp[i]) continue;
        const kind = b.kind[i], spec = CELLS[kind], cx = b.rx[0][i], cy = b.ry[0][i];
        ctx.fillStyle = o.paint === 'dna' ? sp.color : spec.color;
        ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
        if (spec.hits > 1 && l.hp[i] < spec.hits) { ctx.fillStyle = `rgba(0,0,0,${0.2 * (spec.hits - l.hp[i])})`; ctx.fillRect(cx - half, cy - half, half * 2, half * 2); }
        const child = kind === WOMB ? l.wombs?.find((f) => f.organ === i) : undefined;
        if (child) { // 妊娠中の胎盤：明るい丸が、育った割合だけ満ちる
          ctx.fillStyle = 'rgba(255,240,214,.35)';
          ctx.beginPath(); ctx.arc(cx, cy, 0.38, 0, 7); ctx.fill();
          ctx.fillStyle = '#fff0d6';
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 0.38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (child.count / b.n)); ctx.closePath(); ctx.fill();
        } else if (marks) drawMark(ctx, kind, cx, cy, b.dir[i]);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** 卵：DNAの色の縁の殻と、中で育つ体。1回攻撃されると、ひびが入る。 */
  private paintEggs(w: LifeWorld, o: ViewOptions, x0: number, y0: number, vw: number, vh: number): void {
    const { ctx } = this;
    for (const e of w.eggs.values()) {
      if (e.x < x0 || e.y < y0 || e.x > x0 + vw || e.y > y0 + vh) continue;
      const sp = w.species[e.dna], b = sp.body;
      ctx.save();
      ctx.translate(e.x + 0.5, e.y + 0.5);
      ctx.globalAlpha = o.focus !== null && o.focus !== e.dna ? 0.25 : 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.6, 0.74, 0, 0, 7);
      ctx.fillStyle = '#f6efdd';
      ctx.fill();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 0.13;
      ctx.stroke();
      // 中の体は、かえるときの形を殻に収まる大きさで描く
      const part = b.order.subarray(0, b.hatch), xs = [...part].map((i) => b.rx[0][i]), ys = [...part].map((i) => b.ry[0][i]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, k = 0.78 / (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1);
      for (let j = 0; j < e.count; j++) {
        ctx.fillStyle = o.paint === 'dna' ? sp.color : CELLS[b.kind[part[j]]].color;
        ctx.fillRect((xs[j] - mx - 0.44) * k, (ys[j] - my - 0.44) * k, 0.88 * k, 0.88 * k);
      }
      if (e.hits < w.params.eggHits) {
        ctx.strokeStyle = '#20262a';
        ctx.lineWidth = 0.07;
        ctx.beginPath(); ctx.moveTo(-0.5, -0.2); ctx.lineTo(-0.2, -0.36); ctx.lineTo(0.02, -0.14); ctx.lineTo(0.24, -0.38); ctx.lineTo(0.5, -0.2); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private paintMarks(w: LifeWorld, o: ViewOptions, followed: Life | null, detail: boolean): void {
    const { ctx } = this, ring = (l: Life, color: string, r: number, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width / this.scale;
      ctx.beginPath();
      ctx.arc(l.x + 0.5, l.y + 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    // 自分のDNAは、見失わないよう輪で囲む
    const mine = w.list.filter((l) => w.species[l.dna].mine);
    if (mine.length <= 150 && !detail) for (const l of mine) ring(l, 'rgba(255,255,255,.75)', Math.max(w.species[l.dna].body.reach + 1.6, 5 / this.scale), 1.2);
    if (followed) ring(followed, '#ffffff', w.species[followed.dna].body.reach * 1.42 + 1.4, 1.6);
    const egg = o.eggId === null ? undefined : w.eggs.get(o.eggId);
    if (egg) ring({ x: egg.x, y: egg.y } as Life, '#ffffff', 1.5, 1.6);
    if (o.ghost) {
      ctx.setLineDash([5 / this.scale, 4 / this.scale]);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 / this.scale;
      ctx.beginPath();
      ctx.arc(o.ghost.x, o.ghost.y, o.ghost.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

/** 細胞の印。色だけに頼らず見分けられるようにする。大きさ1の正方形の中に描く。 */
export function drawMark(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number, dir: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = ctx.fillStyle = 'rgba(6,9,12,.78)';
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  const line = (...p: number[]) => { ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); };
  if (kind === MOTOR) { ctx.rotate(dir * Math.PI / 2); line(-0.22, 0.14, 0, -0.18, 0.22, 0.14); ctx.closePath(); ctx.fill(); ctx.restore(); return; }
  if (kind === GONAD) { ctx.arc(0, 0, 0.17, 0, 7); ctx.fill(); ctx.restore(); return; }
  switch (CELLS[kind].kind) {
    case 'photo': line(0, 0.24, 0, -0.08); line(-0.2, -0.14, 0, 0.06, 0.2, -0.14); break;
    case 'graze': line(-0.2, 0, 0.2, 0); line(0, -0.2, 0, 0.2); break;
    case 'fang': line(-0.18, -0.18, 0.18, 0.18); line(0.18, -0.18, -0.18, 0.18); break;
    case 'rot': line(-0.22, 0.06, -0.08, -0.1, 0.08, 0.1, 0.22, -0.06); break;
    case 'sense': ctx.arc(0, 0, 0.2, 0, 7); break;
    case 'store': line(-0.2, -0.1, 0.2, -0.1); line(-0.2, 0.1, 0.2, 0.1); break;
    case 'egg': ctx.ellipse(0, 0, 0.16, 0.22, 0, 0, 7); break;
    case 'womb': ctx.arc(0, 0, 0.24, 0.6, 5.7); ctx.moveTo(0.07, 0); ctx.arc(0, 0, 0.07, 0, 7); break;
    case 'shell': ctx.rect(-0.2, -0.2, 0.4, 0.4); break;
  }
  ctx.stroke();
  ctx.restore();
}
