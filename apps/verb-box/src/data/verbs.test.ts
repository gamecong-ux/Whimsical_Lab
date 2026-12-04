import { describe, expect, it } from 'vitest';
import { VERBS, groupVerbs, parseVerbs } from './verbs';

describe('verb list', () => {
  it('reads every verb in the list', () => {
    // 239 verbs in the table, plus a second 伸ばす (VARIANTS).
    expect(VERBS.length).toBe(240);
    expect(groupVerbs(VERBS).length).toBe(25);
  });

  it('gives every entry its own id', () => {
    expect(new Set(VERBS.map((v) => v.id)).size).toBe(VERBS.length);
  });

  it('keeps a repeated verb as a second entry (decided: separate toys)', () => {
    const pull = VERBS.filter((v) => v.verb === '引き寄せる');
    expect(pull.map((v) => [v.id, v.major])).toEqual([
      ['引き寄せる', '収集'],
      ['引き寄せる-2', '物理'],
    ]);
    expect(VERBS.filter((v) => v.verb === '広げる').map((v) => v.id)).toEqual(['広げる', '広げる-2']);
  });

  it('adds variants next to the verb, numbered in the label', () => {
    expect(VERBS.filter((v) => v.verb === '伸ばす').map((v) => [v.id, v.label, v.minor])).toEqual([
      ['伸ばす', '伸ばす１', '形状'],
      ['伸ばす-2', '伸ばす２', '形状'],
    ]);
    expect(VERBS.find((v) => v.id === '広げる-2')?.label).toBe('広げる');
  });

  it('keeps similar verbs apart', () => {
    for (const v of ['反転させる', '反転する', '繋ぐ', '繋げる', '覚える', '記憶する']) {
      expect(VERBS.some((x) => x.id === v)).toBe(true);
    }
  });

  it('ignores blank lines and spaces', () => {
    expect(parseVerbs('\n 移動 \t 基本 \t 歩く 、 走る \n\n').map((v) => v.verb)).toEqual(['歩く', '走る']);
  });
});
