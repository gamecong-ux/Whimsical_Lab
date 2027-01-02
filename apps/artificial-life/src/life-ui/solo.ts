import type { Dna } from '../life/dna.ts';
import { LIFE_DEFAULTS, shownSpecs } from '../life/params.ts';
import { buildStage, GOAL, releaseCount, stageParams, wild, type Race, type Stage } from '../life/solo.ts';
import { STAGES } from '../life/stages.ts';
import type { LifeWorld } from '../life/world.ts';
import { h } from '../ui/dom.ts';
import { CAUSE, percent, portrait } from './parts.ts';
import type { SoloRecords } from './solo-store.ts';

const button = (label: string, onclick: () => void, className = '') => h('button', { type: 'button', className, onclick }, label);
const steps = (n: number) => `${n.toLocaleString()}ステップ`;
const no = (s: Stage) => String(s.no).padStart(2, '0');

/** いまのソロの状態。race は放してから、plan は放す場所を見せている間だけ */
export interface Solo { stage: Stage; race: Race | null; plan: Plan | null; /** 放した設計と場所。記録に使う */ sent: Sent | null; counted: boolean }
export interface Sent { dna: Dna; x: number; y: number; count: number }
export interface Plan extends Sent { race: Race; done: number }

// ---- 面の小さな地図。始まりの世界をそのまま縮めて描く。作るのに時間がかかるので、1度だけ
const maps = new Map<string, HTMLCanvasElement>();
function mapOf(stage: Stage): HTMLCanvasElement {
  const w = buildStage(stage), c = h('canvas', { width: w.width, height: w.height, className: 'map', role: 'img', ariaLabel: `${stage.name}の始まりの地図` }), g = c.getContext('2d')!;
  g.fillStyle = '#0a1013';
  g.fillRect(0, 0, w.width, w.height);
  for (const plants of [true, false]) for (const o of w.list) {
    const s = w.species[o.dna], b = s.body;
    if (b.rooted !== plants) continue;
    g.fillStyle = s.color;
    // 動物は1回り大きく描き、小さな地図でも群れの場所が分かるようにする
    const grow = plants ? 0 : 1;
    for (let i = 0; i < b.n; i++) if (o.hp[i]) g.fillRect(o.x + b.rx[o.dir][i] - grow, o.y + b.ry[o.dir][i] - grow, 1 + grow * 2, 1 + grow * 2);
  }
  return c;
}

/** 標準の環境と違うところ。違わなければ、その旨を書く */
function differs(stage: Stage): Node {
  const p = stageParams(stage), list = shownSpecs().filter((s) => p[s.key] !== LIFE_DEFAULTS[s.key]);
  return h('details', {}, h('summary', {}, '環境の設定'), list.length
    ? h('dl', {}, ...list.map((s) => h('div', { title: s.hint ?? '' }, h('dt', {}, s.label), h('dd', {}, `${p[s.key]}（標準 ${LIFE_DEFAULTS[s.key]}）`))))
    : h('p', { className: 'muted' }, 'すべて標準のまま'));
}

export const stageBox = h('dialog', { className: 'worlds stages', aria: { label: 'ソロゲームのステージ選択' } });
export function openStages(records: SoloRecords, now: Stage | null, pick: (s: Stage) => void, reuse: (s: Stage, dna: Dna) => void): void {
  const slots: [Stage, HTMLElement][] = [];
  const cards = STAGES.map((s) => {
    const r = records[s.id], frame = h('div', { className: 'map-frame' }), made = maps.get(s.id);
    if (made) frame.append(made); else slots.push([s, frame]);
    const state = r?.clear ? `クリア済み・最短 ${steps(r.clear.steps)}` : r?.best ? `未クリア・首位累計の最高 ${r.best}` : '未クリア';
    return h('article', { className: `stage${r?.clear ? ' cleared' : ''}` }, frame,
      h('div', { className: 'stage-head' }, h('b', {}, no(s)), h('h3', {}, s.name), h('span', { className: 'stars', role: 'img', ariaLabel: `難しさ ${s.stars}` }, '★'.repeat(s.stars))),
      h('p', {}, s.lead),
      h('div', { className: 'faces' }, ...s.faces.map((id) => { const d = wild(id), p = portrait(d.cells, d.color, 26, 'dna'); p.title = d.name; return p; }), ...s.traits.map((t) => h('span', { className: 'trait' }, t))),
      h('p', { className: 'state' }, state), differs(s),
      h('div', { className: 'line' }, button(s === now ? '最初からやり直す' : '挑戦する', () => { stageBox.close(); pick(s); }, 'main'),
        ...(r?.clear ? [button('クリアした設計で挑戦', () => { stageBox.close(); reuse(s, r.clear!.dna); })] : [])));
  });
  stageBox.replaceChildren(h('header', {}, h('h2', {}, 'ソロゲーム'), button('閉じる', () => stageBox.close())),
    h('p', {}, `生命を1種だけ設計し、1か所に放します。自分のDNA量が1位だったステップ数が、合わせて${GOAL.toLocaleString()}になればクリアです。順位が落ちても、それまでの分は残ります。`),
    h('div', { className: 'stage-list' }, ...cards), h('p', { className: 'muted' }, 'どのステージからでも始められます。いま見ている通常の世界は、そのまま残ります。'));
  if (!stageBox.open) stageBox.showModal();
  const next = () => {
    const slot = slots.shift();
    if (!slot || !stageBox.open) return;
    maps.set(slot[0].id, mapOf(slot[0]));
    slot[1].append(maps.get(slot[0].id)!);
    setTimeout(next, 20);
  };
  setTimeout(next, 60); // 先に一覧を出してから、地図を1枚ずつ描く
}

// ---- 進みぐあい
interface Acts { design: () => void; sample: () => void; retry: () => void; result: () => void }
export function createRaceBar(act: Acts): { element: HTMLElement; show: (s: Solo, playing: boolean) => void } {
  const title = h('b'), rank = h('span'), total = h('span', { className: 'total' }), state = h('span', { className: 'state' }), fill = h('i'), acts = h('div', { className: 'line' });
  const bar = h('div', { className: 'race-bar', role: 'progressbar', ariaLabel: '首位だったステップ数の累計', ariaValueMin: '0', ariaValueMax: String(GOAL) }, fill);
  const element = h('section', { className: 'race', hidden: true, aria: { label: 'ソロの進みぐあい' } }, h('div', { className: 'race-line' }, title, rank, total, state, acts), bar);
  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  let drawn = '';
  return {
    element,
    show(s, playing) {
      const r = s.race, run = r?.state === 'run', sum = r?.total ?? 0, lead = !!run && playing && r.rank === 1;
      put(title, `${no(s.stage)}　${s.stage.name}`);
      put(rank, r ? `自分のDNA量 ${r.state === 'extinct' ? '絶滅' : `${r.rank}位${r.tie ? '（同率）' : ''}`}` : '');
      put(total, `首位累計 ${sum.toLocaleString()} / ${GOAL.toLocaleString()}`);
      put(state, !r ? s.plan ? `${s.plan.done}体・横${s.plan.x} 縦${s.plan.y}${s.plan.done < s.plan.count ? `（場所が足りず、${s.plan.count - s.plan.done}体は放せない）` : ''}` : 'まだ放していない'
        : r.state === 'clear' ? 'クリア' : r.state === 'extinct' ? '挑戦は終わり' : !playing ? '一時停止中' : lead ? `1位${r.tie ? '（同率）' : ''}・加算中` : `${r.rank}位・あと${(GOAL - sum).toLocaleString()}ステップ`);
      element.classList.toggle('ahead', lead);
      fill.style.width = `${sum / GOAL * 100}%`;
      bar.ariaValueNow = String(sum);
      const key = `${s.stage.id}${!r ? s.plan ? 'plan' : 'ready' : r.state}`;
      if (key === drawn) return;
      drawn = key;
      acts.replaceChildren(...(!r ? s.plan ? [] : [...(s.stage.tryOut ? [button('ヒツジを使ってみる', act.sample)] : []), button('生命を設計する', act.design, 'main')]
        : run ? [button('改造して再挑戦', act.retry)] : [button('結果を見る', act.result), button('改造して再挑戦', act.retry, 'main')]));
    },
  };
}

/** 挑戦を始める大きなボタン。配置を見せている間だけ、世界の手前に出す */
export function createStart(start: () => void): { element: HTMLButtonElement; show: (plan: Plan | null) => void } {
  const element = h('button', { type: 'button', className: 'start', hidden: true, onclick: start });
  return {
    element,
    show(plan) {
      element.hidden = !plan;
      document.documentElement.classList.toggle('planning', !!plan);
      if (plan) element.replaceChildren(portrait(plan.dna.cells, plan.dna.color, 38, 'dna'), 'ここで始める');
    },
  };
}

// ---- 結果
export const resultBox = h('dialog', { className: 'worlds result', aria: { label: '挑戦の結果' } });
export function openResult(s: Solo, w: LifeWorld, best: number, go: { next: (s: Stage) => void; retry: () => void; stages: () => void }): void {
  const r = s.race!, me = w.species[r.own], won = r.state === 'clear', next = STAGES[STAGES.indexOf(s.stage) + 1];
  const row = (k: string, v: string) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  const leave = (f: () => void) => () => { resultBox.close(); f(); };
  const [cause, dead] = (Object.entries(me.deaths) as [keyof typeof CAUSE, number][]).sort((a, b) => b[1] - a[1])[0], all = Object.values(me.deaths).reduce((a, b) => a + b, 0);
  const facts = won
    ? [row('クリアまで', steps(r.end)), row('はじめて1位になった', `${steps(r.first!)}目`), row('最高のDNA占有率', percent(r.bestShare)), row('生まれた子', `${me.births.toLocaleString()}体`)]
    : [row('首位累計', `${r.total} / ${GOAL.toLocaleString()}`), row('いちばん良かった順位', `${r.bestRank}位`), row('いちばん多い死因', dead ? `${CAUSE[cause]}（${Math.round(dead / all * 100)}%）` : 'なし'), row('絶滅まで', steps(r.end)), row('この面の最高', `${best} / ${GOAL.toLocaleString()}`)];
  resultBox.replaceChildren(h('header', {}, h('h2', {}, won ? 'クリア' : '絶滅しました'), button('閉じる', () => resultBox.close())),
    h('div', { className: 'result-body' }, portrait(me.cells, me.color, 132, 'cell', true), h('div', {}, h('p', { className: 'muted' }, `${no(s.stage)}　${s.stage.name}`), h('p', { className: 'big' }, me.name), h('dl', { className: 'living' }, ...facts))),
    h('div', { className: 'line' }, ...(won && next ? [button('次のステージ', leave(() => go.next(next)), 'main')] : []),
      button('改造して再挑戦', leave(go.retry), won ? '' : 'main'), button('ステージ選択', leave(go.stages), won && !next ? 'main' : '')));
  if (!resultBox.open) resultBox.showModal();
}
export const countLabel = (dna: Dna) => `${releaseCount(dna.cells)}体を放す場所を選ぶ`;
