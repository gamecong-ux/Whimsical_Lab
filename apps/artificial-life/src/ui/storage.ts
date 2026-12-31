import { sanitizeDesign, type DesignCell } from '../sim/design.ts';
import { sanitizeParams, type Params } from '../sim/params.ts';
import { DEFAULT_VERSION, findPreset, matchPreset, nearestVersion } from '../sim/presets.ts';
import { SAMPLES } from '../sim/samples.ts';

/** 置きかえる前の設計の控え。 */
export interface Kept {
  name: string;
  cells: DesignCell[];
}

export interface Settings {
  designs: [DesignCell[], DesignCell[]];
  kept: Kept[];
  /** 実際に使う設定。版を選んだあとに手で変えた値も含む。 */
  params: Params;
  /** 土台にしたルールの識別子（presets.ts の id） */
  rule: string;
  seed: number;
}

const KEY = 'artificial-life:v1';

type Loose = Record<string, unknown>;
const asObject = (value: unknown): Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : {};

function read(): Loose {
  try {
    return asObject(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return {}; // 読めないときは初期値で始める
  }
}

/**
 * 保存データを読む。あとから増えた設定がなければ、当時と同じ動きになる値で補う。
 * ルールの記録がない古いデータは、設定が一致するもの、なければいちばん近い版を土台とみなす。
 */
export function loadSettings(): Settings {
  const saved = read();
  const designs = Array.isArray(saved.designs) ? saved.designs : [];
  const design = (i: 0 | 1) => sanitizeDesign(designs[i]) ?? SAMPLES[i].cells.map((c) => ({ ...c }));
  const params = saved.params ? sanitizeParams(asObject(saved.params)) : { ...DEFAULT_VERSION.params };
  const kept = (Array.isArray(saved.kept) ? saved.kept : []).flatMap((raw): Kept[] => {
    const { name, cells } = asObject(raw);
    const design = sanitizeDesign(cells);
    return typeof name === 'string' && design ? [{ name, cells: design }] : [];
  });
  return {
    designs: [design(0), design(1)],
    kept,
    params,
    rule: (findPreset(saved.rule) ?? matchPreset(params) ?? nearestVersion(params)).id,
    seed: Number.isInteger(saved.seed) ? (saved.seed as number) >>> 0 : 1,
  };
}

/** このバージョンが知らない項目は、消さずに残したまま上書きする。 */
export function saveSettings(settings: Settings): void {
  const saved = read();
  try {
    localStorage.setItem(KEY, JSON.stringify({
      ...saved, ...settings, params: { ...asObject(saved.params), ...settings.params },
    }));
  } catch {
    // 保存できない環境でも試遊は続けられる
  }
}
