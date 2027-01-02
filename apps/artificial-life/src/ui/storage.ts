import { sanitizeDesign, type DesignCell } from '../sim/design.ts';
import { findLineage, fitsLineage, LINEAGES, lineageOf, type LineageId } from '../sim/lineages.ts';
import { sanitizeParams, type Params } from '../sim/params.ts';
import { findPreset, matchPreset, nearestVersion } from '../sim/presets.ts';
import { SAMPLE_GROUPS } from '../sim/samples.ts';

/** 以前の版で、口を置きかえる前に取った設計の控え。いまは増えないが、読み込めるように残す。 */
export interface Kept {
  name: string;
  cells: DesignCell[];
}

/** 系統ごとに覚えておくもの。 */
export interface Slot {
  designs: [DesignCell[], DesignCell[]];
  /** 実際に使う設定。版を選んだあとに手で変えた値も含む。 */
  params: Params;
  /** 土台にしたルールの識別子（presets.ts の id） */
  rule: string;
}

/** designs・params・rule は、いま開いている系統のもの。どの系統かは params で決まる。 */
export interface Settings extends Slot {
  /** いま開いていない系統のもの。まだ開いたことがなければ、ない。 */
  shelf: Partial<Record<LineageId, Slot>>;
  kept: Kept[];
  seed: number;
}

const KEY = 'artificial-life:v1';

type Loose = Record<string, unknown>;
const asObject = (value: unknown): Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : {};
const copy = (cells: readonly DesignCell[]): DesignCell[] => cells.map((c) => ({ ...c }));

function read(): Loose {
  try {
    return asObject(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return {}; // 読めないときは初期値で始める
  }
}

/** その系統を初めて開いたときの中身。 */
export function starter(id: LineageId): Slot {
  const { rule, samples } = findLineage(id);
  const cells = (sample: string) => copy(SAMPLE_GROUPS.flatMap((g) => g.samples).find((s) => s.id === sample)!.cells);
  return { designs: [cells(samples[0]), cells(samples[1])], params: { ...findPreset(rule)!.params }, rule };
}

/**
 * 1つの系統の分を読む。あとから増えた設定がなければ、当時と同じ動きになる値で補う。
 * ルールの記録がないか、設定と系統が食い違うときは、設定が一致するもの、なければいちばん近いものを土台とみなす。
 */
function readSlot(raw: Loose, id: LineageId): Slot {
  const designs = Array.isArray(raw.designs) ? raw.designs : [];
  const first = starter(id);
  const params = raw.params ? sanitizeParams(asObject(raw.params)) : first.params;
  const named = findPreset(raw.rule);
  const base = named && lineageOf(named.params) === lineageOf(params) ? named : matchPreset(params) ?? nearestVersion(params);
  return {
    designs: [sanitizeDesign(designs[0]) ?? first.designs[0], sanitizeDesign(designs[1]) ?? first.designs[1]],
    params, rule: base.id,
  };
}

export function loadSettings(): Settings {
  const saved = read();
  const current = lineageOf(saved.params ? sanitizeParams(asObject(saved.params)) : {});
  const slot = readSlot(saved, current);
  const shelf: Settings['shelf'] = {};
  for (const { id } of LINEAGES) {
    const raw = asObject(asObject(saved.shelf)[id]);
    if (id === current || !raw.params) continue;
    const other = readSlot(raw, id);
    if (lineageOf(other.params) === id) shelf[id] = other;
  }
  // 系統を分ける前の保存データでは、いまのルールで使えない設計が残っていることがある。合う系統へ移し、空いた所は初期の設計で埋める
  if (saved.shelf === undefined) {
    slot.designs.forEach((cells, team) => {
      const home = fitsLineage(cells, current) ? undefined : LINEAGES.find((l) => fitsLineage(cells, l.id))?.id;
      if (!home) return;
      (shelf[home] ??= starter(home)).designs[team] = cells;
      slot.designs[team] = starter(current).designs[team];
    });
  }
  const kept = (Array.isArray(saved.kept) ? saved.kept : []).flatMap((raw): Kept[] => {
    const { name, cells } = asObject(raw);
    const design = sanitizeDesign(cells);
    return typeof name === 'string' && design ? [{ name, cells: design }] : [];
  });
  return { ...slot, shelf, kept, seed: Number.isInteger(saved.seed) ? (saved.seed as number) >>> 0 : 1 };
}

/** 別の系統を開く。いまの設計・設定・ルールはしまっておき、戻ったときにそのまま出す。 */
export function openLineage(settings: Settings, id: LineageId): void {
  const current = lineageOf(settings.params);
  if (id === current) return;
  const next = settings.shelf[id] ?? starter(id);
  settings.shelf[current] = { designs: settings.designs, params: { ...settings.params }, rule: settings.rule };
  delete settings.shelf[id];
  settings.designs = next.designs;
  settings.rule = next.rule;
  Object.assign(settings.params, next.params); // 画面が同じ params を見続けるので、差し替えずに書きこむ
}

/** このバージョンが知らない項目は、消さずに残したまま上書きする。 */
export function saveSettings(settings: Settings): void {
  const saved = read();
  try {
    localStorage.setItem(KEY, JSON.stringify({
      ...saved, ...settings,
      params: { ...asObject(saved.params), ...settings.params },
      shelf: { ...asObject(saved.shelf), ...settings.shelf },
    }));
  } catch {
    // 保存できない環境でも試遊は続けられる
  }
}
