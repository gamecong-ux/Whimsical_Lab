import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isUsable } from '../src/sim/cells.ts';
import { checkDesign, convertEaters } from '../src/sim/design.ts';
import { findLineage, fitsLineage, LINEAGES, lineageOf } from '../src/sim/lineages.ts';
import { findPreset, isPast, nearestVersion, RULE_PRESETS, VERSIONS } from '../src/sim/presets.ts';
import { parseDesign, SAMPLE_GROUPS } from '../src/sim/samples.ts';
import { loadSettings, openLineage, saveSettings, starter } from '../src/ui/storage.ts';

const samples = SAMPLE_GROUPS.flatMap((g) => g.samples);
const mouthed = parseDesign(['m^', 'v^', 'gv']);
const split = parseDesign(['e^ k^', 'v^ g^']);
const both = parseDesign(['e^ m^', 'v^ g^']);

let data: string | null;
beforeEach(() => {
  data = null;
  vi.stubGlobal('localStorage', { getItem: () => data, setItem: (_: string, v: string) => { data = v; } });
});
afterEach(() => vi.unstubAllGlobals());

describe('系統の振り分け', () => {
  it('分離のあるルールだけが生態系に入り、ほかは基本に入る', () => {
    const ids = (lineage: string) => RULE_PRESETS.filter((p) => lineageOf(p.params) === lineage).map((p) => p.id);
    expect(ids('basic')).toEqual(['v1', 'v2', 'v3', 'v4', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'i']);
    expect(ids('ecology')).toEqual(['h', 'hi', 'hi11']);
    expect(VERSIONS.some(isPast)).toBe(false);
  });

  it('最初の中身は、その系統のルールでそのまま投入できる', () => {
    for (const { id } of LINEAGES) {
      const slot = starter(id);
      expect(lineageOf(slot.params)).toBe(id);
      for (const cells of slot.designs) expect(checkDesign(cells, slot.params)).toEqual({ errors: [], warnings: [] });
    }
    expect(starter('basic').designs).toEqual([samples[0].cells, samples[1].cells]);
  });

  it('サンプルはどちらか一方の系統に入り、変換すると相手の系統で使える', () => {
    for (const { cells } of samples) {
      const home = LINEAGES.filter((l) => fitsLineage(cells, l.id));
      expect(home.length).toBe(1);
      const other = LINEAGES.find((l) => l !== home[0])!;
      const next = convertEaters(cells, other.id === 'basic' ? 'mouth' : 'mix');
      expect(fitsLineage(next, other.id)).toBe(true);
      const rules = { splitMouth: other.id === 'ecology', guardHits: 2 };
      expect(next.every((c) => isUsable(c.type, rules))).toBe(true);
    }
  });

  it('土台の分からない設定には、同じ系統のルールを当てる', () => {
    expect(nearestVersion({ ...findPreset('hi11')!.params, foodEnergy: 9 }).id).toBe('hi11');
    expect(nearestVersion({ ...findPreset('i')!.params, foodEnergy: 9 }).id).toBe('v4');
  });
});

describe('系統ごとの保存', () => {
  it('行き来しても、それぞれの設計・設定・ルールが戻る', () => {
    const s = loadSettings();
    s.designs[0] = mouthed;
    s.rule = 'v4';
    Object.assign(s.params, findPreset('v4')!.params, { foodEnergy: 7 });
    const params = s.params;
    const before = structuredClone({ designs: s.designs, params: s.params, rule: s.rule });
    openLineage(s, 'ecology');
    expect(s).toMatchObject({ ...starter('ecology'), shelf: { basic: before } });
    expect(s.params).toBe(params);
    s.designs[1] = split;
    s.params.preyEnergy = 5;
    saveSettings(s);

    const again = loadSettings();
    expect(again).toEqual(s);
    openLineage(again, 'basic');
    expect(again).toMatchObject(before);
    saveSettings(again);
    const last = loadSettings();
    expect(last).toEqual(again);
    openLineage(last, 'ecology');
    expect(last.designs[1]).toEqual(split);
    expect(last.params.preyEnergy).toBe(5);
    expect(last.shelf).toEqual({ basic: before });
  });

  it('系統を分ける前のデータは、合わない設計だけを合う系統へ移す', () => {
    data = JSON.stringify({ designs: [mouthed, split], rule: 'hi', params: findPreset('hi')!.params });
    const s = loadSettings();
    expect(s.rule).toBe('hi');
    expect(s.designs).toEqual([starter('ecology').designs[0], split]);
    expect(s.shelf.basic).toEqual({ ...starter('basic'), designs: [mouthed, starter('basic').designs[1]] });
  });

  it('どちらの系統にも合わない設計は、移さずに残す', () => {
    data = JSON.stringify({ designs: [both, []], rule: 'v4', params: findPreset('v4')!.params });
    const s = loadSettings();
    expect(s.designs).toEqual([both, []]);
    expect(s.shelf).toEqual({});
  });

  it('設定と食い違うルールの記録は、設定に合わせて直す', () => {
    data = JSON.stringify({ rule: 'v4', params: { ...findPreset('h')!.params, foodEnergy: 5 } });
    expect(loadSettings().rule).toBe('h');
  });

  it('壊れた控え場所は読み飛ばし、知らない系統は消さない', () => {
    data = JSON.stringify({ shelf: { ecology: { params: findPreset('v1')!.params }, future: { a: 1 } } });
    const s = loadSettings();
    expect(s.shelf).toEqual({});
    expect(s.designs).toEqual(starter(findLineage('basic').id).designs);
    saveSettings(s);
    expect(JSON.parse(data!).shelf.future).toEqual({ a: 1 });
  });
});
