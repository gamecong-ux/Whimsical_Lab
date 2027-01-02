import { CELL_SPECS, cellLabel, isEater, isUsable, type CellRules, type CellType } from './cells.ts';
import { DIR_VEC, DIRS, largestComponent, type Dir, type Vec } from './geometry.ts';

/** 設計データ。座標はエディタのマス（0〜DESIGN_SIZE-1）。試合中の状態は world.ts 側にある。 */
export interface DesignCell extends Vec {
  type: CellType;
  dir: Dir;
}
export type Design = readonly DesignCell[];

export const DESIGN_SIZE = 8;

export interface DesignReport {
  errors: string[];
  warnings: string[];
}

export function countType(design: Design, type: CellType): number {
  return design.filter((c) => c.type === type).length;
}

/** その種類の細胞に、向きの意味があるか。運動細胞には常にあり、採餌・捕食（分けたもの）・防御には常にない。 */
export const hasFacing = (type: CellType, rules: CellRules): boolean =>
  type === 'motor' || (type === 'mouth' ? !rules.omniMouth : type === 'gonad' && !rules.omniGonad);

/** 向きを使わないルールで置いた細胞が持つ、仮の向き。向きのあるルールに切り替えたときに使われる。 */
export const DEFAULT_DIR: Record<CellType, Dir> = { mouth: 0, motor: 0, gonad: 2, graze: 0, fang: 0, guard: 0 };

export function checkDesign(design: Design, rules: CellRules = {}): DesignReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (design.length === 0) return { errors: ['細胞がありません'], warnings };

  const used = new Set(design.map((c) => `${c.x},${c.y}`));
  if (used.size !== design.length) errors.push('同じマスに細胞が重なっています');
  if (largestComponent(design).length !== design.length) {
    errors.push('細胞が上下左右でつながっていません');
  }

  const banned = CELL_SPECS.filter((s) => !isUsable(s.type, rules) && countType(design, s.type));
  if (banned.length) {
    errors.push(`このルールでは使えない細胞があります（${banned.map((s) => `${cellLabel(s.type, rules)}${countType(design, s.type)}`).join('・')}）`);
  }

  if (!design.some((c) => isEater(c.type))) {
    warnings.push(rules.splitMouth ? '採餌細胞も捕食細胞もないため、食べられません' : '捕食細胞がないため、食べられません');
  } else if (rules.splitMouth && !design.some((c) => c.type !== 'fang' && isEater(c.type))) {
    warnings.push('採餌細胞がないため、餌を食べられません。敵を食べ続けないと餓死します');
  }
  if (countType(design, 'gonad') === 0) warnings.push('生殖細胞がないため、増えません');
  if (countType(design, 'motor') === 0) {
    warnings.push('運動細胞がないため、移動できません');
  } else {
    const push = thrustOf(design);
    if (push.x === 0 && push.y === 0) warnings.push('推進力が打ち消し合い、移動できません');
  }

  const dirsOf = (c: DesignCell) => (hasFacing(c.type, rules) ? [c.dir] : DIRS);
  const faces = (c: DesignCell, dir: Dir) => used.has(`${c.x + DIR_VEC[dir].x},${c.y + DIR_VEC[dir].y}`);
  const blockedMouths = design.filter((c) => isEater(c.type) && dirsOf(c).every((dir) => faces(c, dir))).length;
  if (blockedMouths) {
    warnings.push(rules.splitMouth ? `自分の体に囲まれて食べられない採餌・捕食細胞が${blockedMouths}個あります`
      : rules.omniMouth ? `自分の体に囲まれて食べられない捕食細胞が${blockedMouths}個あります`
      : `自分の体を向いた捕食細胞が${blockedMouths}個あります`);
  }

  const gonads = design.filter((c) => c.type === 'gonad');
  const canBear = (g: DesignCell) =>
    dirsOf(g).some((dir) => birthOffsets(design, g, dir).some((o) => fitsBeside(design, o)));
  if (gonads.length && !gonads.some(canBear)) {
    warnings.push(rules.omniGonad ? '生殖細胞のまわりが自分の体でふさがり、子を出せません'
      : '生殖細胞の正面側が自分の体でふさがり、子を出せません');
  }
  return { errors, warnings };
}

export function thrustOf(cells: Iterable<{ type: CellType; dir: Dir }>): Vec {
  let x = 0;
  let y = 0;
  for (const c of cells) {
    if (c.type !== 'motor') continue;
    x += DIR_VEC[c.dir].x;
    y += DIR_VEC[c.dir].y;
  }
  return { x, y };
}

/**
 * 子を置く候補。「子の体のうち生殖細胞にいちばん近い列」の1マスを、生殖細胞の正面1マスに
 * 合わせる。これで子の全身が必ず正面側に入る。shape・gonad は同じ座標系で渡す。
 */
export function birthOffsets(shape: readonly Vec[], gonad: Vec, dir: Dir): Vec[] {
  const d = DIR_VEC[dir];
  const depth = (c: Vec) => c.x * d.x + c.y * d.y;
  const near = Math.min(...shape.map(depth));
  return shape
    .filter((c) => depth(c) === near)
    .map((c) => ({ x: gonad.x + d.x - c.x, y: gonad.y + d.y - c.y }));
}

function fitsBeside(design: Design, offset: Vec): boolean {
  return !design.some((a) => design.some((b) => a.x + offset.x === b.x && a.y + offset.y === b.y));
}

const isCellType = (value: unknown): value is CellType => CELL_SPECS.some((s) => s.type === value);

/** 食べる細胞の置きかえ方。mix は左上から順に、採餌と捕食を交互に割り当てる。 */
export type Conversion = 'graze' | 'fang' | 'mix' | 'mouth';

/** 形を保ったまま、食べる細胞の種類だけを置きかえた写しを作る。元の設計は変えない。 */
export function convertEaters(design: Design, to: Conversion): DesignCell[] {
  let turnOf = 0;
  const next = new Map([...design].sort((a, b) => a.y - b.y || a.x - b.x).filter((c) => isEater(c.type))
    .map((c) => [c, to === 'mix' ? (turnOf++ % 2 ? 'fang' : 'graze') : to] as const));
  return design.map((c) => {
    const type = next.get(c) ?? c.type;
    return type === c.type ? { ...c } : { ...c, type, dir: DEFAULT_DIR[type] };
  });
}

/**
 * 保存データなど外から来た値を、エディタで扱える形だけに絞る。
 * 運動細胞以外の向きが欠けていれば DEFAULT_DIR で補う。運動細胞は向きが必須なので、補わずに読み込みをやめる。
 */
export function sanitizeDesign(input: unknown): DesignCell[] | null {
  if (!Array.isArray(input)) return null;
  const cells: DesignCell[] = [];
  const used = new Set<string>();
  for (const raw of input) {
    const { x, y, type, dir: saved } = (raw ?? {}) as Record<string, unknown>;
    const inside = (v: unknown): v is number =>
      Number.isInteger(v) && (v as number) >= 0 && (v as number) < DESIGN_SIZE;
    if (!inside(x) || !inside(y) || used.has(`${x},${y}`)) return null;
    if (!isCellType(type)) return null;
    const dir = saved === undefined && type !== 'motor' ? DEFAULT_DIR[type] : saved;
    if (dir !== 0 && dir !== 1 && dir !== 2 && dir !== 3) return null;
    used.add(`${x},${y}`);
    cells.push({ x, y, type, dir });
  }
  return cells;
}
