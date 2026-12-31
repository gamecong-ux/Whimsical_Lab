import type { CellType } from '../sim/cells.ts';

/** 色はここだけで決める。CSS へは main.ts が変数として渡す。 */
export const CELL_COLOR: Record<CellType, string> = { mouth: '#e66767', motor: '#3987e5', gonad: '#c98500', graze: '#8cbf26', fang: '#e66767', guard: '#a3abb5' };
/** 向きのない細胞の印。色だけに頼らず区別できるよう、形を変える。 */
export const CELL_MARK: Record<CellType, string> = { mouth: '●', motor: '●', gonad: '●', graze: '＋', fang: '✕', guard: '■' };
export const TEAM_COLOR = ['#f2f4f7', '#1fc98b'] as const;
export const TEAM_NAME = ['チームA', 'チームB'] as const;
export const FIELD_COLOR = { ground: '#0d0f12', food: '#7d8590', wall: '#4a515b', mark: '#0d0f12' };
