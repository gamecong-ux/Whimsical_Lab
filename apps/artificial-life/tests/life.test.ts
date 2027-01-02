import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { KINDS, shownCells } from '../src/life/cells.ts';
import { compile, DNA_SIZE, eyesOf, fromLab, traitsOf, type Dna, designErrors } from '../src/life/dna.ts';
import { forecast, larderOf, TRIAL, tryOut } from '../src/life/forecast.ts';
import { cleanParams, LIFE_DEFAULTS } from '../src/life/params.ts';
import { BREED_SAMPLES, draw, findSample, SAMPLES } from '../src/life/samples.ts';
import { buildWorld, findScenario, SCENARIOS, starterOf } from '../src/life/scenarios.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { createWorld, place, stepWorld, storedEnergy, type LifeWorld } from '../src/life/world.ts';
import { advice, birthRest, lifespan, rules, TOPICS } from '../src/life-ui/rules.ts';
import { freeColor, sameColor } from '../src/life-ui/colors.ts';
import { loadSaved, save } from '../src/life-ui/store.ts';

const dna = (name: string, ...rows: string[]): Dna => ({ name, color: '#ffffff', cells: draw(...rows) });
const small = (over = {}, seed = 1) => createWorld(cleanParams({ width: 64, height: 64, contrast: 0, ...over }), seed);
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const balance = (w: LifeWorld) => { const l = w.ledger; return l.sun + l.placed - l.upkeep - l.move - l.waste - l.decay - storedEnergy(w); };
const digest = (w: LifeWorld) => JSON.stringify([w.tick, w.species.map((s) => [s.name, s.pop, s.mass, s.births, s.deaths]), w.list.map((l) => [l.id, l.x, l.y, l.dir, l.energy])]);

/** 統計と盤面が、個体の実体と一致しているか。 */
function audit(w: LifeWorld): void {
  const pop = w.species.map(() => 0), mass = w.species.map(() => 0);
  let ground = 0, surface = 0;
  for (const o of w.list) {
    const b = w.species[o.dna].body, alive = o.hp.filter(Boolean).length;
    expect(o.count).toBe(alive);
    pop[o.dna]++;
    mass[o.dna] += alive;
    if (b.rooted) ground += alive; else surface += alive;
    for (let i = 0; i < b.n; i++) if (o.hp[i]) {
      const at = (o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i];
      if ((b.rooted ? w.ground : w.surface)[at] !== o.slot + 1 || (b.rooted ? w.groundCell : w.surfaceCell)[at] !== i) throw new Error('盤面と個体が食い違う');
    }
  }
  expect(w.species.map((s) => s.pop)).toEqual(pop);
  expect(w.species.map((s) => s.mass)).toEqual(mass);
  expect(w.ground.filter(Boolean).length).toBe(ground);
  expect(w.surface.filter(Boolean).length).toBe(surface);
}

describe('おすすめの世界', () => {
  const w = buildWorld(findScenario('showcase'), cleanParams(findScenario('showcase').params), findScenario('showcase').seed);
  it('植物・草食・肉食・分解が、生まれ・食べ・死ぬ。統計・盤面・エネルギーの収支が合う', () => {
    for (let i = 0; i < 4; i++) { run(w, 500); audit(w); expect(Math.abs(balance(w))).toBeLessThan(0.5); }
    const got = (id: string) => w.species.find((s) => s.name === findSample(id).name)!;
    expect(got('moss').gained.sun).toBeGreaterThan(0);
    expect(got('mite').gained.plant).toBeGreaterThan(0);
    expect(got('fox').gained.meat).toBeGreaterThan(0);
    expect(got('beetle').gained.carrion).toBeGreaterThan(0);
    expect(w.species.filter((s) => s.pop).length).toBeGreaterThanOrEqual(8);
    expect(w.limited).toBe(0);
    for (const s of w.species) expect(s.placed + s.births - s.deaths.aged - s.deaths.eaten - s.deaths.starved).toBe(s.pop);
  }, 60_000);
  it('写し取った世界の続きは、元の世界と同じになる', () => {
    const copy = openSnapshot(takeSnapshot(w))!;
    expect(digest(copy)).toBe(digest(w));
    run(copy, 150);
    run(w, 150);
    expect(digest(copy)).toBe(digest(w));
    expect(openSnapshot(null)).toBeNull();
  }, 60_000);
});

describe('世界の法則', () => {
  it('同じシードと同じ投入なら、結果も同じ', () => {
    const play = (seed: number) => { const w = small({}, seed); place(w, findSample('moss'), 32, 32, 30, 25); run(w, 100); place(w, findSample('mite'), 32, 32, 10, 15); return digest(run(w, 200)); };
    expect(play(5)).toBe(play(5));
    expect(play(5)).not.toBe(play(6));
  });
  it('名前や色を変えても、結果は変わらない', () => {
    const play = (name: string, color: string) => { const w = small(); place(w, findSample('moss'), 32, 32, 30, 25); place(w, { ...findSample('hopper'), name, color }, 32, 32, 8, 10); run(w, 300); return w.list.map((l) => [l.dna, l.x, l.y, l.energy]); };
    expect(play('あ', '#000000')).toEqual(play('い', '#ff0000'));
  });
  it('獲物のいない世界で、肉食は死に絶える。無断で足されることはない', () => {
    const w = small();
    place(w, findSample('fox'), 32, 32, 6, 15);
    run(w, 2500);
    expect(w.list.length).toBe(0);
    expect(w.species[0].deaths.starved).toBeGreaterThan(0);
    expect(w.events.filter((e) => e.kind === 'extinct').length).toBe(1);
    expect(run(w, 50).list.length).toBe(0);
  });
  it('捕食細胞は植物を食べず、採餌細胞は動く生命を食べない', () => {
    const w = small();
    place(w, findSample('moss'), 32, 32, 40, 25);
    place(w, findSample('fox'), 32, 32, 6, 20);
    run(w, 300);
    expect(w.species[0].deaths.eaten).toBe(0);
    const v = small();
    place(v, findSample('mite'), 32, 32, 20, 10);
    place(v, findSample('hopper'), 32, 32, 20, 10);
    run(v, 200);
    expect(v.species.map((s) => s.deaths.eaten)).toEqual([0, 0]);
  });
  it('動く生命は、根を張る生命の上を通れる', () => {
    const w = small();
    place(w, findSample('fern'), 32, 32, 60, 25);
    const blocked = w.ground.filter(Boolean).length;
    expect(place(w, findSample('tortoise'), 32, 32, 6, 15)).toBe(6);
    expect(blocked).toBeGreaterThan(0);
    audit(run(w, 100));
  });
  it('個体が傷ついても、DNAは変わらない', () => {
    const w = small(), before = JSON.stringify(findSample('hopper').cells);
    place(w, findSample('hopper'), 32, 32, 20, 12);
    place(w, findSample('tiger'), 32, 32, 6, 12);
    run(w, 200);
    expect(w.species[0].deaths.eaten).toBeGreaterThan(0);
    expect(JSON.stringify(w.species[0].cells)).toBe(before);
    expect(JSON.stringify(findSample('hopper').cells)).toBe(before);
  });
  it('個体数の上限に届いたら、出産だけを止めて知らせる', () => {
    const w = small({ maxLives: 100 });
    place(w, findSample('moss'), 32, 32, 60, 25);
    run(w, 600);
    expect(w.list.length).toBeLessThanOrEqual(100);
    expect(w.events.filter((e) => e.kind === 'limit').length).toBe(1);
  });
  it('つながっていない設計と空の設計は、放せない', () => {
    const w = small();
    expect(place(w, dna('空'), 32, 32, 3, 5)).toBe(0);
    expect(place(w, dna('離れ', 'p.o'), 32, 32, 3, 5)).toBe(0);
    expect(w.list.length).toBe(0);
  });
  it('世界いっぱいの大きさの体や、端への投入でも壊れない', () => {
    const w = small();
    const full: Dna = { name: '満員', color: '#ffffff', cells: Array.from({ length: DNA_SIZE ** 2 }, (_, i) => ({ x: i % DNA_SIZE, y: Math.floor(i / DNA_SIZE), kind: KINDS[i % KINDS.length], dir: 0 as const })) };
    place(w, full, 32, 32, 3, 20);
    place(w, findSample('fox'), 0, 0, 8, 6);
    audit(run(w, 300));
    expect(Math.abs(balance(w))).toBeLessThan(0.5);
  });
});

describe('設計', () => {
  it('サンプルはどれも投入でき、警告がない', () => {
    for (const s of SAMPLES) expect({ name: s.name, ...pickNotes(traitsOf(s.cells, LIFE_DEFAULTS)) }).toEqual({ name: s.name, errors: [], warnings: [] });
    for (const c of SCENARIOS) for (const h of [...c.herds, ...(c.lead?.herds ?? [])]) expect(designErrors(starterOf(c)(h.id).cells)).toEqual([]);
  });
  it('子は、親が持つ種類の細胞をすべて持って生まれる', () => {
    for (const s of SAMPLES) { const b = compile(s.cells); expect(new Set([...b.order.slice(0, b.seed)].map((i) => b.kind[i])).size).toBe(new Set(b.kind).size); }
  });
  it('実験室の設計を持ってこられる', () => {
    const got = fromLab([{ x: 2, y: 2, type: 'mouth', dir: 0 }, { x: 3, y: 2, type: 'mouth', dir: 0 }, { x: 2, y: 3, type: 'motor', dir: 1 }, { x: 3, y: 3, type: 'guard', dir: 0 }]);
    expect(got.map((c) => c.kind)).toEqual(['graze', 'fang', 'motor', 'shell']);
    expect(got[2].dir).toBe(1);
  });
});
const pickNotes = ({ errors, warnings }: { errors: string[]; warnings: string[] }) => ({ errors, warnings });

describe('感覚細胞', () => {
  const inside = draw('.ggg.', 'ggsgg', '.^o^.'), seen = (...rows: string[]) => eyesOf(compile(draw(...rows))).length;
  it('体の外まで開いた方向が1つでもあれば見え、囲まれると見えない', () => {
    expect(seen('gs', '^o')).toBe(1);
    expect(seen('.g.', 'gsg', '.o.')).toBe(0);
    expect(seen('ggggg', 'g.s.g', 'ggggg')).toBe(0); // 中の空きは、外ではない
    expect(traitsOf(inside, LIFE_DEFAULTS).sight).toBe(0);
    expect(traitsOf(inside, LIFE_DEFAULTS).warnings.join()).toContain('囲まれ');
    for (const s of SAMPLES) expect(eyesOf(compile(s.cells)).length).toBe(s.cells.filter((c) => c.kind === 'sense').length);
  });
  it('さえぎっていた細胞を失うと見えるようになる', () => {
    const b = compile(inside), hp = new Uint8Array(b.n).fill(1), top = inside.findIndex((c) => c.x === inside.find((s) => s.kind === 'sense')!.x && c.kind === 'graze');
    expect(eyesOf(b, hp)).toEqual([]);
    hp[top] = 0;
    expect(eyesOf(b, hp).length).toBe(1);
  });
  it('感覚細胞の記録がない、前に保存した世界も開ける', () => {
    const w = small();
    place(w, findSample('mite'), 32, 32, 5, 10);
    const old = takeSnapshot(w) as { rest: { list: { eyes?: number[] }[] } };
    for (const o of old.rest.list) delete o.eyes;
    expect(digest(run(openSnapshot(old)!, 50))).toBe(digest(run(w, 50)));
  });
  it('感覚細胞の位置から見る。体の中心からは届かない植物に気づく', () => {
    // 目を体の端に置き、見える距離を短くして、目の先だけに植物を置く
    const finds = (rows: string[]) => {
      let hit = 0;
      for (let seed = 0; seed < 20; seed++) {
        const w = small({ sight: 3 }, seed);
        place(w, dna('長い', ...rows), 32, 32, 1, 1);
        const o = w.list[0], b = w.species[0].body, far = [...b.kind.keys()].reduce((m, i) => (Math.hypot(b.rx[o.dir][i], b.ry[o.dir][i]) > Math.hypot(b.rx[o.dir][m], b.ry[o.dir][m]) ? i : m), 0);
        const dx = Math.sign(b.rx[o.dir][far]), dy = Math.sign(b.ry[o.dir][far]);
        place(w, dna('草', 'p'), o.x + b.rx[o.dir][far] + dx * 2, o.y + b.ry[o.dir][far] + dy * 2, 1, 1);
        run(w, 3);
        if (o.until > w.tick) hit++;
      }
      return hit;
    };
    expect(finds(['s', 'b', 'b', 'b', 'b', 'g', '^'])).toBeGreaterThan(finds(['b', 'b', 'b', 's', 'b', 'g', '^']));
  });
});

describe('生殖細胞', () => {
  const births = (...rows: string[]) => { const w = small({ sun: 0.4 }); place(w, dna('植物', ...rows), 32, 32, 3, 20); run(w, 600); return w.species[0].births; };
  it('外に面していれば産み、囲まれると産めない', () => {
    expect(births('.p.', 'ppp', '.o.')).toBeGreaterThan(0);
    expect(births('.p.', 'pop', '.p.')).toBe(0);
    expect(traitsOf(draw('.p.', 'pop', '.p.'), LIFE_DEFAULTS).warnings.join()).toContain('子を産めません');
    expect(forecast(draw('.p.', 'pop', '.p.'), LIFE_DEFAULTS, { plant: 0, meat: 0, corpse: 0 }).child).toBeNull();
    for (const s of SAMPLES) expect(compile(s.cells).vents).toBe(s.cells.filter((c) => c.kind === 'gonad').length);
  });
});

describe('食べていけるか', () => {
  const none = { plant: 0, meat: 0, corpse: 0 };
  it('食べずに耐えられる長さが、実際に進めた結果とほぼ同じ', () => {
    for (const id of ['moss', 'mite', 'tortoise', 'tiger']) {
      const w = small({ width: 200, height: 200, sun: 0, lifespan: 20000 }), cells = findSample(id).cells.map((c) => (c.kind === 'gonad' ? { ...c, kind: 'store' as const } : c));
      place(w, { name: id, color: '#ffffff', cells }, 100, 100, 1, 1);
      w.list[0].energy = w.list[0].capacity;
      while (w.list.length) stepWorld(w);
      const guess = forecast(cells, w.params, none).adult;
      expect(Math.abs(w.tick - guess) / guess).toBeLessThan(0.06);
    }
  });
  it('生まれた子は大人より早く餓死し、相手がいない食事は「なし」になる', () => {
    const f = forecast(findSample('hopper').cells, LIFE_DEFAULTS, none);
    expect(f.child!.lasts).toBeLessThan(f.adult / 3);
    expect(f.meals).toMatchObject([{ kind: 'plant', need: null }]);
    expect(forecast([], LIFE_DEFAULTS, none)).toMatchObject({ adult: 0, child: null, meals: [] });
  });
  it('子の姿と、育つのに要る量が、実際の子と一致する', () => {
    for (const id of ['moss', 'mite', 'hopper', 'tortoise', 'tiger']) {
      // 維持費と移動の費用をなくし、産まれた子に少しずつ与えて育てる
      const w = small({ width: 200, height: 200, upkeep: 0, moveCost: 0, sun: 0, lifespan: 20000 }), dna = findSample(id);
      place(w, dna, 100, 100, 1, 1);
      const parent = w.list[0], f = forecast(dna.cells, w.params, none).child!;
      while (w.list.length < 2) { parent.energy = parent.capacity; stepWorld(w); }
      const baby = w.list[1], n = w.species[0].body.n;
      expect([...baby.hp.keys()].filter((i) => baby.hp[i]).sort()).toEqual([...f.cells].sort());
      parent.nextBirth = baby.nextBirth = 1e9;
      let given = 0, first = 0;
      while (baby.count < n) { const c = baby.count; baby.energy += 0.05; given += 0.05; for (let i = 0; i < 4; i++) stepWorld(w); if (!first && baby.count > c) first = given; if (given > 500) break; }
      expect(Math.abs(first - f.first)).toBeLessThan(0.2);
      expect(Math.abs(given - f.full)).toBeLessThan(0.2);
    }
  });
  it('ばらばらに離れた設計でも、見積もりが止まらない', () => {
    const t = traitsOf(draw('o.p.p', '.....', 'p.p.p'), LIFE_DEFAULTS);
    expect(t.errors.length).toBe(1);
    expect(() => forecast(draw('o.p.p', '.....', 'p.p.p'), LIFE_DEFAULTS, none)).not.toThrow();
  });
  it('試しても元の世界は変わらず、同じ回なら同じ結果になる', () => {
    const w = small();
    place(w, findSample('moss'), 32, 32, 40, 28);
    run(w, 100);
    expect(larderOf(w).plant).toBeGreaterThan(1.6);
    const before = digest(w), snap = takeSnapshot(w), a = tryOut(snap, findSample('mite'), 1);
    expect(digest(w)).toBe(before);
    expect(tryOut(snap, findSample('mite'), 1)).toEqual(a);
    expect(a.placed).toBeLessThanOrEqual(TRIAL.spots * TRIAL.each);
    expect(a.placed + a.births - a.starved - a.eaten - a.aged).toBe(a.left);
  });
});

describe('ルールとコツ', () => {
  it('細胞以外の全項目に文章があり、数字は世界の設定に従う', () => {
    for (const [id] of TOPICS) if (id !== 'cell') for (const r of rules(id, LIFE_DEFAULTS)) { expect(r.title && r.text).toBeTruthy(); expect(r.text).not.toMatch(/NaN|undefined/); }
    const text = (p = LIFE_DEFAULTS) => rules('eat', p).map((r) => r.text).join();
    expect(text()).toContain('採餌で21ステップ、捕食で9ステップ');
    expect(text(cleanParams({ fangRest: 33 }))).toContain('捕食で33ステップ');
  });
  it('ルール文書の数字が、実際の初期設定と合っている', () => {
    const doc = readFileSync('docs/rules-life.md', 'utf8'), p = LIFE_DEFAULTS;
    for (const c of shownCells()) expect(doc).toMatch(new RegExp(`\\| ${c.label} \\|.*\\| ${c.cost} \\| ${(c.upkeep * p.upkeep).toFixed(3)} \\| ${c.capacity} \\|`));
    for (const n of [5, 10, 20]) expect(doc).toContain(`${n}細胞で約${birthRest(n, 1, p)}`);
    expect(doc).toContain(`10細胞で${lifespan(10, p)}`);
    for (const v of [`最大${p.sun}`, `採餌で${p.grazeRest}ステップ、捕食で${p.fangRest}ステップ`, `「${p.thrust}×`, `${p.moveCost}の`, `${p.sight}マス先`, `${p.maxLives}体`]) expect(doc).toContain(v);
  });
  it('助言は記録に合わせて変わり、記録が少ないうちは出ない', () => {
    const w = small();
    place(w, { ...findSample('hopper'), mine: true }, 32, 32, 8, 10);
    const s = w.species[0];
    expect(advice(w, s)).toBeNull();
    s.births = 9; s.deaths.starved = 9;
    expect(advice(w, s)!.text).toContain('餓死が最多');
    s.deaths.eaten = 20;
    expect(advice(w, s)!.text).toContain('殻');
    s.deaths.aged = 40;
    expect(advice(w, s)!.text).toContain('寿命');
    s.births = 0;
    expect(advice(w, s)!.topic).toBe('grow');
  });
});

describe('色', () => {
  it('ほぼ同じ色を見つけ、使われていない色を選ぶ。サンプルどうしは重ならない', () => {
    expect(sameColor('#ffffff', '#FAFAFA')).toBe(true);
    expect(sameColor('#ffffff', '#ff0000')).toBe(false);
    const used = [...SAMPLES, ...BREED_SAMPLES].map((s) => s.color);
    used.forEach((a, i) => used.slice(i + 1).forEach((b) => expect(sameColor(a, b)).toBe(false)));
    for (let i = 0; i < 8; i++) { const c = freeColor(used); expect(used.some((u) => sameColor(u, c))).toBe(false); used.push(c); }
  });
});

describe('保存', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('設計と設定を読み直せる。実験室のデータには触れず、壊れたデータは読み飛ばす', () => {
    const data = new Map<string, string>([['artificial-life:v1', '{"seed":4}']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } });
    const first = { ...findSample('mite'), mine: true }, s = loadSaved(first);
    expect(s.seed).toBe(SCENARIOS[0].seed);
    expect(s.skip).toBe(500);
    s.mine.push({ name: '自作', color: '#123456', cells: findSample('fox').cells, mine: true, bests: { D0: 3.2, D2: 1.5 } });
    s.params.sun = 0.3;
    expect(save(s)).toBe(true);
    const again = loadSaved(first);
    expect(again.mine).toEqual(s.mine);
    expect(again.params.sun).toBe(0.3);
    expect(data.get('artificial-life:v1')).toBe('{"seed":4}');
    data.set('artificial-life:biosphere:v2', JSON.stringify({ mine: [1, { name: 'x', cells: [{ x: 99 }] }], params: { sun: 'a' }, seed: -1.5 }));
    expect(loadSaved(first)).toMatchObject({ mine: [], params: LIFE_DEFAULTS, seed: SCENARIOS[0].seed });
  });
});
