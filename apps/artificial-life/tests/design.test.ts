import { describe, expect, it } from 'vitest';
import { checkDesign, sanitizeDesign } from '../src/sim/design.ts';
import { sanitizeParams } from '../src/sim/params.ts';
import { F_SAMPLES, FOUND_SAMPLES, G_SAMPLES, SAMPLES, V3_SAMPLES } from '../src/sim/samples.ts';
import { d } from './helpers.ts';

describe('設計の検査', () => {
  it('空と、つながっていない設計は投入できない', () => {
    expect(checkDesign([]).errors).toHaveLength(1);
    expect(checkDesign(d('m^ .. v^')).errors).toHaveLength(1);
    // 斜めだけの接触はつながりとみなさない
    expect(checkDesign(d('m^ ..', '.. v^')).errors).toHaveLength(1);
  });

  it('機能不足は警告だけで、投入はできる', () => {
    const r = checkDesign(d('m^'));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(2);
  });

  it('打ち消し合う推進力と、ふさがった生殖細胞を警告する', () => {
    expect(checkDesign(d('m^ gv', 'v> v<')).warnings.join()).toContain('打ち消し');
    expect(checkDesign(d('m^', 'g^', 'v^')).warnings.join()).toContain('子を出せません');
  });

  it('サンプルはすべて投入でき、警告は固着型の「移動できない」だけ', () => {
    for (const s of [...SAMPLES, ...FOUND_SAMPLES, ...V3_SAMPLES, ...F_SAMPLES, ...G_SAMPLES]) {
      const r = checkDesign(s.cells);
      expect(r.errors, s.name).toEqual([]);
      expect(r.warnings.length, s.name).toBe(s.id === 'sessile' ? 1 : 0);
    }
  });

  it('壊れた保存データを受け付けない', () => {
    expect(sanitizeDesign('x')).toBeNull();
    expect(sanitizeDesign([null])).toBeNull();
    expect(sanitizeDesign([{ x: 9, y: 0, type: 'mouth', dir: 0 }])).toBeNull();
    expect(sanitizeDesign([{ x: 0, y: 0, type: 'brain', dir: 0 }])).toBeNull();
    expect(sanitizeDesign(d('m^ v>'))).toEqual(d('m^ v>'));
    expect(sanitizeParams({ worldSize: 1e9, foodEnergy: 'a', initialFood: 10.6 })).toMatchObject({
      worldSize: 160, initialFood: 11,
    });
  });
});
