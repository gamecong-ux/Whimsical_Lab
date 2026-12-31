import { isEater, type CellType } from '../sim/cells.ts';
import { hasFacing } from '../sim/design.ts';
import { DIR_VEC } from '../sim/geometry.ts';
import { isReady } from '../sim/rules/predation.ts';
import { indexOf, inside, worldCell, type Organism, type World } from '../sim/world.ts';
import { CELL_COLOR, FIELD_COLOR, TEAM_COLOR } from './theme.ts';

/** '#rrggbb' を、画素の配列（リトルエンディアンの ABGR）の値に直す。 */
function pixel(hex: string): number {
  const v = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0;
}
const GROUND = pixel(FIELD_COLOR.ground);
/** 元の色と盤面の色の中間。消化中の口と、傷ついた防御細胞に使う */
const dim = (color: number) => ((((color & 0xfefefe) >>> 1) + ((GROUND & 0xfefefe) >>> 1)) | (255 << 24)) >>> 0;
const FOOD = pixel(FIELD_COLOR.food);
const MARK = pixel(FIELD_COLOR.mark);
const TEAMS = TEAM_COLOR.map(pixel);
const CELLS = Object.fromEntries(
  Object.entries(CELL_COLOR).map(([type, color]) => [type, pixel(color)]),
) as Record<CellType, number>;
const DIMMED = Object.fromEntries(Object.entries(CELLS).map(([type, color]) => [type, dim(color)])) as Record<CellType, number>;
/** 向きのない細胞の印の番号（Surface.marks の位置） */
const MARK_AT: Record<CellType, number> = { mouth: 4, motor: 4, gonad: 4, graze: 5, fang: 6, guard: 7 };

/** 盤面の画素と、1マスの大きさごとに決まる印（マス左上からの位置の一覧）。0〜3は向きの三角形、4は丸、5は＋、6は×、7は■。 */
interface Surface {
  image: ImageData;
  pixels: Uint32Array;
  marks: number[][];
}
const surfaces = new WeakMap<HTMLCanvasElement, Surface>();

function surfaceOf(canvas: HTMLCanvasElement, side: number, px: number): Surface {
  const known = surfaces.get(canvas);
  if (known?.image.width === side) return known;
  canvas.width = canvas.height = side;
  const image = new ImageData(side, side);
  const marks = DIR_VEC.map((d) => {
    const list: number[] = [];
    if (px < 6) return list;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const ux = (x + 0.5) / px - 0.5;
        const uy = (y + 0.5) / px - 0.5;
        const ahead = ux * d.x + uy * d.y;
        const across = Math.abs(ux * d.y - uy * d.x);
        if (ahead >= -0.24 && across <= (0.24 - ahead) * 0.6) list.push(y * side + x);
      }
    }
    return list;
  });
  const shape = (test: (x: number, y: number) => boolean) => {
    const list: number[] = [];
    for (let y = 0; px >= 6 && y < px; y++) {
      for (let x = 0; x < px; x++) if (test(x + 0.5 - px / 2, y + 0.5 - px / 2)) list.push(y * side + x);
    }
    return list;
  };
  const [reach, thick] = [px * 0.28, Math.max(0.5, px * 0.07)];
  marks.push(
    shape((x, y) => Math.hypot(x, y) <= px * 0.17),
    shape((x, y) => Math.min(Math.abs(x), Math.abs(y)) <= thick && Math.max(Math.abs(x), Math.abs(y)) <= reach),
    shape((x, y) => Math.abs(Math.abs(x) - Math.abs(y)) <= thick && Math.max(Math.abs(x), Math.abs(y)) <= reach),
    shape((x, y) => Math.max(Math.abs(x), Math.abs(y)) <= px * 0.19),
  );
  const surface = { image, pixels: new Uint32Array(image.data.buffer), marks };
  surfaces.set(canvas, surface);
  return surface;
}

/**
 * 世界を読むだけの描画。ここから世界を書き換えない。
 * 図形を1つずつ Canvas に渡すと個体が多いときに極端に遅くなるため、画素の配列に書いて一度に転送する。
 */
export function drawField(canvas: HTMLCanvasElement, w: World): void {
  // 1マスを画面の整数ピクセルにそろえ、引き伸ばしによるにじみを防ぐ
  const px = Math.max(1, Math.floor((canvas.parentElement!.clientWidth * devicePixelRatio) / w.size));
  const side = px * w.size;
  const { image, pixels, marks } = surfaceOf(canvas, side, px);
  canvas.style.width = `${side / devicePixelRatio}px`;

  const rect = (x: number, y: number, width: number, height: number, color: number) => {
    for (let row = y; row < y + height; row++) pixels.fill(color, row * side + x, row * side + x + width);
  };
  pixels.fill(GROUND);

  const dot = Math.max(1, Math.round(px * 0.34));
  const pad = Math.floor((px - dot) / 2);
  for (let i = 0; i < w.food.length; i++) {
    if (w.food[i] && !w.occupant[i]) {
      rect((i % w.size) * px + pad, Math.floor(i / w.size) * px + pad, dot, dot, FOOD);
    }
  }

  const markOf = Object.fromEntries(Object.keys(CELLS).map((type) =>
    [type, hasFacing(type as CellType, w.params)])) as Record<CellType, boolean>;
  const line = Math.max(1, Math.round(px * 0.2));
  for (const o of w.organisms.values()) {
    const team = TEAMS[o.team];
    for (const cell of o.cells) {
      const c = worldCell(o, cell);
      const x = c.x * px;
      const y = c.y * px;
      const same = (dir: number) => {
        const nx = c.x + DIR_VEC[dir].x;
        const ny = c.y + DIR_VEC[dir].y;
        return inside(w, nx, ny) && w.occupant[indexOf(w, nx, ny)] === o.id;
      };
      const weak = cell.struck !== undefined || (w.params.digestSteps > 0 && isEater(c.type) && !isReady(w, cell));
      rect(x, y, px, px, (weak ? DIMMED : CELLS)[c.type]);
      for (const offset of marks[markOf[c.type] ? c.dir : MARK_AT[c.type]]) pixels[y * side + x + offset] = MARK;
      if (!same(0)) rect(x, y, px, line, team);
      if (!same(1)) rect(x + px - line, y, line, px, team);
      if (!same(2)) rect(x, y + px - line, px, line, team);
      if (!same(3)) rect(x, y, line, px, team);
    }
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0);
}

export function organismAt(canvas: HTMLCanvasElement, w: World, e: MouseEvent): Organism | undefined {
  const box = canvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - box.left - canvas.clientLeft) / canvas.clientWidth) * w.size);
  const y = Math.floor(((e.clientY - box.top - canvas.clientTop) / canvas.clientHeight) * w.size);
  return inside(w, x, y) ? w.organisms.get(w.occupant[indexOf(w, x, y)]) : undefined;
}
