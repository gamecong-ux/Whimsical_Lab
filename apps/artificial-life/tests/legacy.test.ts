import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { runMatch } from '../src/sim/match.ts';
import { SPEC_PARAMS } from '../src/sim/params.ts';
import { RULE_PRESETS } from '../src/sim/presets.ts';
import { SAMPLES } from '../src/sim/samples.ts';

/**
 * 第2回の変更を入れる前のコードで記録した、試合終了時の状態（個体・餌・統計・推移）の指紋。
 * 第1回のルールが1か所でも変わると一致しなくなる。値を書き換えて合わせないこと。
 */
const BEFORE: Record<string, string> = {
  "initial:hunter-fortress": "937421716acfa6a3",
  "initial:fortress-forager": "e04c24bc65a31a2d",
  "initial:forager-sweeper": "d6ac7d0496ba7e53",
  "initial:sweeper-diagonal": "5a6e82cd625257b4",
  "initial:diagonal-sessile": "31214a4f28ecbeb1",
  "initial:sessile-hunter": "024703a56e788c96",
  "spec:hunter-fortress": "e64aac67b7f7ff61",
  "spec:fortress-forager": "68e4bf7fc52f356f",
  "spec:forager-sweeper": "f1bf3c852b58b101",
  "spec:sweeper-diagonal": "6bac56bc09ed7394",
  "spec:diagonal-sessile": "1deeb6eb80e9f86b",
  "spec:sessile-hunter": "811cbb10e4c45948"
};

describe('第1回（従来版）のルール', () => {
  const rules = { initial: RULE_PRESETS.find((p) => p.id === 'v1')!.params, spec: SPEC_PARAMS };
  for (const [name, params] of Object.entries(rules)) {
    SAMPLES.forEach((a, i) => {
      const b = SAMPLES[(i + 1) % SAMPLES.length];
      const key = `${name}:${a.id}-${b.id}`;
      it(`${key} が変更前と完全に一致する`, () => {
        const w = runMatch({ designs: [a.cells, b.cells], params: { ...params }, seed: 40 + i });
        const organisms = [...w.organisms.values()].map((v) => [
          v.id, v.team, v.x, v.y, v.rot, v.energy, v.bornAt, v.cells.map((c) => [c.x, c.y, c.type, c.dir]),
        ]);
        const teams = w.stats.teams.map((s) => [
          s.initial, s.births, s.starved, s.eaten, s.foodEaten, s.cellsEaten,
        ]);
        const state = JSON.stringify([w.tick, organisms, [...w.food], teams, w.stats.history]);
        expect(createHash('sha256').update(state).digest('hex').slice(0, 16)).toBe(BEFORE[key]);
      });
    });
  }
});
