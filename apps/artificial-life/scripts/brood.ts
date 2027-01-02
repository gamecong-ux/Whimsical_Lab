/**
 * 第11回の比較実験。繁殖のしかたと、いつ動くかを、別々に測る。
 *   node --experimental-strip-types scripts/brood.ts run base          実験の組を、並列で全部測る（JOBS=並列数）
 *   組：base（繁殖・シード11〜16）／check（有望なもの・17〜28）／even（放す体数をそろえた組）／womb・womblong（妊娠で親に残す量を50%にした、いまの設定）／pace（独立までの時間。baseと同じ試行に、指標を足して測り直す）／long（30,000ステップ）／now（今の14種の世界）／trap（ハエトリの多少と殻）／scarce（獲物の少ない大型肉食）／keep（親に残す量）／move（いつ動くか）
 * 途中で止めても、同じコマンドで続きから再開する。結果は survey-out/r11/。集計は scripts/brood-report.ts
 */
import { spawn } from 'node:child_process';
import { FEATURES } from '../src/life/features.ts';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { FANG, GRAZE, MOTOR } from '../src/life/cells.ts';
import { DIRECT, traitsOf, type Dna, type MoveRule } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { draw } from '../src/life/samples.ts';
import { buildWorld, OLD_SHOWCASE, SHOWCASE_13, type Scenario } from '../src/life/scenarios.ts';
import { dnaOf, percentOf, PRESETS, totalTally } from '../src/life/score.ts';
import { fetusState, lives, place, stepWorld, type Egg, type Fetus, type Life, type LifeWorld } from '../src/life/world.ts';

FEATURES.brood = FEATURES.moves = true; // 第11回のしくみは、通常版では使えない

export const DESIGNS: Record<string, string[]> = {
  狐直: ['fsf', '^^^', '.o.'], 狐卵: ['fsf', '^^^', 'eo.'], 狐胎: ['fsf', '^^^', 'wo.'],
  虎直: ['f.s.f', 'ffbff', '^^b^^', '.^o^.'], 虎卵: ['f.s.f', 'ffbff', '^^b^^', '.^oe^'], 虎胎: ['f.s.f', 'ffbff', '^^b^^', '.^ow^'],
  虫直: ['gsg.', '^o^.'], 虫卵: ['gsg.', '^oe^'], 虫胎: ['gsg.', '^ow^'],
  殻虫直: ['hgsgh', '.^o^.'], 殻虫卵: ['hgsgh', '.^oe^'], 殻虫胎: ['hgsgh', '.^ow^'],
};
/** 「重」は、卵生の体のまま直接出生にした内部実験用の対照。ふだんの設計では作れない */
const shapeOf = (id: string) => DESIGNS[id.replace('重', '卵')];
const LEAD = 1000, CELLS_IN = 120, SPOTS = 5, WATCH = 500, D2 = PRESETS[2].weights;
const herds = (f: (id: string, groups: number, each: number) => [number, number]): Scenario => ({ ...OLD_SHOWCASE, herds: OLD_SHOWCASE.herds.map((h) => { const [groups, each] = f(h.id, h.groups, h.each); return { ...h, groups, each }; }) });
/** 環境。通常の世界とは平均を混ぜない */
const PLACES: Record<string, Scenario> = {
  通常: OLD_SHOWCASE, 今: SHOWCASE_13,
  罠多: herds((id, g, e) => (id === 'trap' ? [40, 8] : [g, e])), 罠無: herds((id, g, e) => (id === 'trap' ? [0, 0] : [g, e])),
  獲物少: herds((id, g, e) => (['mite', 'hopper'].includes(id) ? [2, e] : id === 'tortoise' ? [2, e] : [g, e])),
};
export interface Job { set: string; id: string; seed: number; steps: number; place: string; move?: MoveRule; /** 放す場所。省くと、シードで決まる5か所 */ spot?: '濃' | '薄'; /** 「親に残す量」の感度を見るときの値 */ keep?: number; /** 妊娠で親に残す量。省くと、最初に測ったときの20% */ womb?: number; /** 1か所に放す体数。省くと、合計が約120細胞になる数 */ each?: number }
const nameOf = (j: Job) => [j.set, j.id || '無', j.place, j.spot ?? '', j.move ?? '', ...(j.keep ? [j.keep] : []), ...(j.womb ? [`w${j.womb}`] : []), ...(j.each ? [`x${j.each}`] : []), j.seed, j.steps].join('_');

/** 草食の濃い（薄い）場所を5か所選ぶ。24マス四方の区画ごとに、動く草食の細胞を数える */
function pickSpots(w: LifeWorld, spot: '濃' | '薄'): [number, number][] {
  const cols = Math.floor(w.width / 24), rows = Math.floor(w.height / 24), sum = new Array<number>(cols * rows).fill(0);
  for (const o of w.list) if (o.kinds[GRAZE] && o.kinds[MOTOR] && !o.kinds[FANG]) { const c = Math.floor(o.x / 24), r = Math.floor(o.y / 24); if (c < cols && r < rows) sum[r * cols + c] += o.count; }
  return sum.map((v, i) => [v, i]).sort((a, b) => (spot === '濃' ? b[0] - a[0] : a[0] - b[0]) || a[1] - b[1]).slice(0, SPOTS).map(([, i]) => [i % cols * 24 + 12, Math.floor(i / cols) * 24 + 12]);
}
interface Track {
  born: number; parent: number; root: boolean; e0: number; end: number; cause: string; killer: string; kids: number; grandkids: number;
  began: number; spot: number; ate: number; first: string; live: number; dist: number; walk: number; low: number[]; events: number[]; pregnantAtDeath: boolean;
}
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export function measure(j: Job): unknown {
  const w = buildWorld(PLACES[j.place], { ...P, broodKeep: j.keep ?? 0.2, wombKeep: j.womb ?? j.keep ?? 0.2 }, j.seed), start = w.tick;
  while (w.tick < start + LEAD) stepWorld(w);
  const role = (s: LifeWorld['species'][number]) => traitsOf(s.cells, P).role, roles = new Map(w.species.map((s) => [s.id, role(s)]));
  const before = Object.fromEntries(w.species.map((s) => [s.name, s.pop]));
  const kin = new Map<number, Track>(), t0 = w.tick;
  let self = -1;
  const add = (o: Life, parent: number, root: boolean) => kin.set(o.id, { born: w.tick, parent, root, e0: o.energy / o.capacity, end: -1, cause: '', killer: '', kids: 0, grandkids: 0, began: 0, spot: -1, ate: -1, first: '', live: -1, dist: 0, walk: 0, low: [], events: [], pregnantAtDeath: false });
  const brood = { began: 0, eaten: 0, dry: 0, lostParent: 0, lostOrgan: 0 }, eggBy: Record<string, number> = {};
  // 独立までの時間と、止まっていた理由（20ステップごとに、おなかの子の状態を数える）
  const open = new Map<Egg | Fetus, number>(), took: number[] = [], state: Record<string, number> = {};
  const gone1 = (parent: number, left: (v: Egg | Fetus) => boolean) => { for (const [v, p] of open) if (p === parent && !left(v)) { open.delete(v); return v; } return null; };
  const find = (id: number) => w.list.find((o) => o.id === id);
  w.lab = {
    onBrood(kind, dna, parent, child, by) {
      if (dna !== self) return;
      const p = kin.get(parent), mum = find(parent);
      if (kind === 'laid' || kind === 'conceived') open.set(child as Egg | Fetus, parent);
      else if (kind === 'independent') { const v = gone1(parent, (e) => ('laid' in e ? w.eggs.has(e.id) : !!mum?.wombs?.includes(e))); if (v) took.push(w.tick - ('laid' in v ? v.laid : v.since)); }
      else open.delete(child as Egg | Fetus);
      if (kind === 'laid' || kind === 'conceived') { brood.began++; if (p) p.began++; }
      if (kind === 'eggEaten') { brood.eaten++; const n = w.species[by!.dna].name; eggBy[n] = (eggBy[n] ?? 0) + 1; }
      if (kind === 'eggStarved') brood.dry++;
      if (kind === 'lostParent') brood.lostParent++;
      if (kind === 'lostOrgan') brood.lostOrgan++;
      if (kind === 'independent') { const c = child as Life; if (p) { p.kids++; if (p.kids === 1 && p.parent && kin.has(p.parent)) kin.get(p.parent)!.grandkids++; } add(c, parent, false); }
      // 産卵・妊娠の開始・直接の出産の直後の残量
      if (mum && p && (kind === 'laid' || kind === 'conceived' || (kind === 'independent' && w.species[self].body.mode !== 1))) { p.low.push(mum.energy / mum.capacity); p.events.push(w.tick); }
    },
    onDeath(o, cause, killer) { const k = kin.get(o.id); if (k) { k.end = w.tick; k.cause = cause; k.killer = killer >= 0 ? w.species[killer].name : ''; k.pregnantAtDeath = !!o.wombs; } },
    onEat(o, source, egg) { const k = kin.get(o.id); if (!k) return; const what = egg ? 'egg' : source; if (k.ate < 0) { k.ate = w.tick; k.first = what; } if (k.live < 0 && (what === 'meat' || what === 'plant' || what === 'egg')) k.live = w.tick; },
    onSpot(o) { const k = kin.get(o.id); if (k && k.spot < 0) k.spot = w.tick; },
    onMove(o, cost) { const k = kin.get(o.id); if (k) { k.dist++; k.walk += cost; } },
  };
  let placed = 0;
  if (j.id) {
    const cells = draw(...shapeOf(j.id)), dna: Dna = { name: '調査', color: '#ffffff', cells, ...(j.move && j.move !== 'always' ? { move: j.move } : {}) }, each = j.each ?? Math.max(1, Math.round(CELLS_IN / cells.length / SPOTS));
    const spots = j.spot ? pickSpots(w, j.spot) : Array.from({ length: SPOTS }, (): [number, number] => [12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24)]);
    for (const [x, y] of spots) placed += place(w, dna, x, y, each, 8);
    self = w.species.find((s) => s.name === '調査')!.id;
    if (j.id.includes('重')) w.species[self].body.mode = DIRECT;
    for (const o of w.list) if (o.dna === self) add(o, 0, true);
    roles.set(self, '調査');
  }
  const share: number[] = [], groups: Record<string, number[]> = {}, area: number[] = [], waiting: number[] = [], pops: number[] = [];
  let gone: number | null = null;
  while (w.tick < t0 + j.steps) {
    stepWorld(w);
    if (w.tick % 20 === 0) for (const o of w.list) if (o.dna === self && o.wombs) for (const f of o.wombs) { const s = fetusState(w, o, f); state[s] = (state[s] ?? 0) + 1; }
    if (self >= 0 && gone === null && !lives(w.species[self])) gone = w.tick - t0;
    if (w.tick > t0 + j.steps - 2000 && w.tick % 20 === 0) {
      const all = dnaOf(totalTally(w), D2);
      if (self >= 0) { share.push(percentOf(dnaOf(w.species[self].tally, D2), all)); pops.push(w.species[self].pop); area.push(w.species[self].eggs); let n = 0; const b = w.species[self].body; for (const e of w.eggs.values()) if (w.tick - e.laid > b.hatch * P.eggTime + 4) n++; waiting.push(n); }
      const sum: Record<string, number> = {};
      for (const s of w.species) { const r = roles.get(s.id)!; sum[r] = (sum[r] ?? 0) + dnaOf(s.tally, D2); }
      for (const [k, v] of Object.entries(sum)) (groups[k] ??= []).push(v);
    }
  }
  const end = w.tick, all = [...kin.values()], roots = all.filter((k) => k.root), kids = all.filter((k) => !k.root), done = (k: Track) => k.end >= 0;
  // 独立から同じ長さ（WATCH）だけ追える子だけで比べる
  const watched = kids.filter((k) => k.born + WATCH <= end), dead = (k: Track) => done(k) && k.end - k.born <= WATCH, fed = (k: Track, at: number) => at >= 0 && at - k.born <= WATCH;
  const events = all.flatMap((k) => k.events.filter((t) => t + 100 <= end).map((t) => done(k) && k.end - t <= 100 && k.cause === 'starved'));
  const by = (list: Track[]) => list.reduce<Record<string, number>>((a, k) => { if (done(k)) { const n = k.cause === 'eaten' ? k.killer : k.cause; a[n] = (a[n] ?? 0) + 1; } return a; }, {});
  const mode = self >= 0 ? w.species[self].body.mode : 0;
  return {
    ...j, size: self >= 0 ? w.species[self].body.n : 0, placed, before, gone, share: mean(share), pop: mean(pops), eggArea: mean(area), waiting: mean(waiting), left: self >= 0 ? w.species[self].pop : 0, eggs: self >= 0 ? w.species[self].eggs : 0,
    groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / 100])),
    roots: { n: roots.length, dead: roots.filter(done).length, life: mean(roots.filter(done).map((k) => k.end - k.born)), never: roots.filter((k) => (mode === DIRECT ? !k.kids : !k.began)).length, neverDead: roots.filter((k) => done(k) && (mode === DIRECT ? !k.kids : !k.began)).length, kids: roots.reduce((a, k) => a + k.kids, 0), heirs: roots.reduce((a, k) => a + k.grandkids, 0), by: by(roots) },
    parents: { events: events.length, starved100: events.filter(Boolean).length, low: mean(all.flatMap((k) => k.low)), pregnantDeaths: all.filter((k) => k.pregnantAtDeath).length, deaths: all.filter(done).length },
    brood: { ...brood, inside: brood.began - brood.eaten - brood.dry - brood.lostParent - brood.lostOrgan - (mode === DIRECT ? 0 : kids.length), independent: kids.length, eggBy, took: mean(took), tookMax: took.length ? Math.max(...took) : null, tookN: took.length, state },
    kids: { n: kids.length, by: by(kids), watched: watched.length, alive: watched.filter((k) => !dead(k)).length, fed: watched.filter((k) => fed(k, k.ate)).length, fedLive: watched.filter((k) => fed(k, k.live)).length, firstCarrion: watched.filter((k) => fed(k, k.ate) && k.first === 'carrion').length,
      toFood: mean(watched.filter((k) => fed(k, k.ate)).map((k) => k.ate - k.born)), starvedUnfed: watched.filter((k) => dead(k) && k.cause === 'starved' && k.ate < 0).length, eatenUnfed: watched.filter((k) => dead(k) && k.cause === 'eaten' && k.ate < 0).length, parentsIn: watched.filter((k) => k.kids > 0).length,
      everMeat: kids.filter((k) => done(k) && k.live >= 0).length, ended: kids.filter(done).length },
    walk: { toSpot: mean(watched.filter((k) => fed(k, k.spot)).map((k) => k.spot - k.born)), spotToFood: mean(watched.filter((k) => k.spot >= 0 && k.ate >= k.spot && fed(k, k.ate)).map((k) => k.ate - k.spot)), blindFood: watched.filter((k) => k.ate >= 0 && (k.spot < 0 || k.ate < k.spot) && fed(k, k.ate)).length,
      starvedUnseen: watched.filter((k) => dead(k) && k.cause === 'starved' && k.spot < 0).length, dist: mean(all.map((k) => k.dist / Math.max(1, (done(k) ? k.end : end) - k.born))), energy: mean(all.map((k) => k.walk / Math.max(1, (done(k) ? k.end : end) - k.born))) },
    rootWalk: { starvedUnseen: roots.filter((k) => k.cause === 'starved' && k.spot < 0).length, starvedUnfed: roots.filter((k) => k.cause === 'starved' && k.ate < 0).length },
  };
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const cross = (set: string, ids: string[], seeds: number[], steps: number, places = ['通常'], more: Partial<Job>[] = [{}]): Job[] => places.flatMap((place) => ids.flatMap((id) => more.flatMap((m) => seeds.map((seed): Job => ({ set, id, seed, steps, place, ...m })))));
const FAMILY = (k: string) => [`${k}直`, `${k}重`, `${k}卵`, `${k}胎`];
export const SETS: Record<string, Job[]> = {
  base: cross('base', ['', ...FAMILY('狐'), ...FAMILY('虎'), ...FAMILY('虫')], range(11, 16), 8000),
  check: cross('check', ['', ...FAMILY('狐'), ...FAMILY('虫')], range(17, 28), 8000),
  long: cross('long', ['狐直', '狐卵', '狐胎'], range(11, 16), 30000),
  even: [
    ...cross('even', FAMILY('虎'), range(11, 28), 8000, ['通常'], [{ each: 2 }]), ...cross('even', ['虫直'], range(11, 28), 8000, ['通常'], [{ each: 3 }]),
    ...cross('even', FAMILY('虎'), range(11, 16), 4000, ['獲物少'], [{ each: 2 }]), ...cross('even', ['虫直'], range(11, 16), 4000, ['罠多', '罠無'], [{ each: 3 }]),
  ],
  womb: [
    ...cross('womb', ['狐胎', '虫胎'], range(11, 28), 8000, ['通常'], [{ womb: 0.5 }]), ...cross('womb', ['虎胎'], range(11, 28), 8000, ['通常'], [{ womb: 0.5, each: 2 }]),
    ...cross('womb', ['虎胎'], range(11, 16), 4000, ['獲物少'], [{ womb: 0.5, each: 2 }]), ...cross('womb', ['虫胎', '殻虫胎'], range(11, 16), 4000, ['罠多', '罠無'], [{ womb: 0.5 }]), ...cross('womb', ['狐胎'], range(11, 16), 8000, ['今'], [{ womb: 0.5 }]),
  ],
  womblong: [...cross('womblong', ['狐胎'], range(11, 16), 30000, ['通常'], [{ womb: 0.5 }]), ...cross('womblong', ['虎胎'], range(11, 16), 30000, ['通常'], [{ womb: 0.5, each: 2 }]), ...cross('womblong', ['虎直'], range(11, 16), 30000, ['通常'], [{ each: 2 }])],
  pace: cross('pace', ['狐卵', '狐胎', '虎卵', '虎胎', '虫卵', '虫胎'], range(11, 16), 8000),
  now: cross('now', ['狐直', '狐卵', '狐胎'], range(11, 16), 8000, ['今']),
  trap: cross('trap', ['虫直', '虫卵', '虫胎', '殻虫直', '殻虫卵', '殻虫胎'], range(11, 16), 4000, ['罠多', '罠無']),
  keep: cross('keep', ['狐卵', '狐胎', '虫胎'], range(17, 28), 8000, ['通常'], [{ keep: 0.35 }, { keep: 0.5 }]),
  scarce: cross('scarce', FAMILY('虎'), range(11, 16), 4000, ['獲物少']),
  move: [...cross('move', ['狐直'], range(11, 22), 4000, ['通常'], (['濃', '薄'] as const).flatMap((spot) => (['always', 'hungry', 'food'] as const).map((move) => ({ spot, move })))), ...cross('move', ['虫直'], range(11, 22), 4000, ['通常'], (['always', 'hungry', 'food'] as const).map((move) => ({ move })))],
};
export const OUT = 'survey-out/r11';

if (process.argv[1]?.endsWith('brood.ts')) {
  const [mode, arg] = process.argv.slice(2);
  if (mode === 'one') writeFileSync(1, `${JSON.stringify(measure(JSON.parse(readFileSync(arg, 'utf8')) as Job))}\n`);
  else if (mode === 'run' && arg.split(',').every((s) => SETS[s])) {
    mkdirSync(OUT, { recursive: true });
    const jobs = arg.split(',').flatMap((s) => SETS[s]).filter((j) => !existsSync(`${OUT}/${nameOf(j)}.json`)), t = Date.now();
    let next = 0, bad = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const j = jobs[next++], file = `${OUT}/${nameOf(j)}`;
        writeFileSync(`${file}.job`, JSON.stringify(j));
        const text = await new Promise<string | null>((ok) => { let s = ''; const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/brood.ts', 'one', `${file}.job`], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { s += d; }); p.on('close', (c) => ok(c === 0 ? s : null)); });
        if (text) { writeFileSync(`${file}.tmp`, text); renameSync(`${file}.tmp`, `${file}.json`); } else bad++;
      }
    };
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 8) }, worker));
    console.log(`${arg}：${jobs.length}件を測定（失敗${bad}）${Math.round((Date.now() - t) / 1000)}秒`);
  } else console.log(`使い方は、このファイルの先頭を見てください。組：${Object.keys(SETS).join('、')}`);
}
