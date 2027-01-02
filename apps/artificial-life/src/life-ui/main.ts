import './style.css';
import { CELLS, KINDS, shownCells } from '../life/cells.ts';
import { BEARS, DIRECT, eggCost, LAYS, MODE_NAME, traitsOf, wombCost, type Dna } from '../life/dna.ts';
import { larderOf, type Trial } from '../life/forecast.ts';
import { cleanParams, LIFE_SPECS, shownSpecs } from '../life/params.ts';
import { findSample } from '../life/samples.ts';
import { buildWorld, findScenario, SCENARIOS, startersIn } from '../life/scenarios.ts';
import { dnaOf, percentOf, presetOf, PRESETS, rank, series, totalTally, validWeight, valueOf, WEIGHT_MAX, wholeOf, type Metric } from '../life/score.ts';
import { isBroodWorld, openSnapshot, takeSnapshot } from '../life/snapshot.ts';
import { fetusState, lives, place, RULES, stepWorld, type Egg, type Life, type LifeWorld, type Species } from '../life/world.ts';
import { h } from '../ui/dom.ts';
import { freeColor, sameColor } from './colors.ts';
import { createEditor } from './editor.ts';
import { amount, CAUSE, percent, portrait, SOURCE, spark, story, top } from './parts.ts';
import { advice, rules, TOPICS, type Topic } from './rules.ts';
import { heldBack, isFirstRun, labDesigns, loadSaved, recordRelease, save, SKIPS, toggleFav, uniqueName } from './store.ts';
import { getWorld, putWorld } from './vault.ts';
import { View } from './view.ts';
import { buildStage, judge, launch, releaseCount, SHOW, SOLO_WEIGHTS, wild, type Stage } from '../life/solo.ts';
import { loadRecords, saveRecords, withResult } from './solo-store.ts';
import { countLabel, createRaceBar, createStart, openResult, openStages, resultBox, stageBox, type Solo } from './solo.ts';

const hopper = findSample('hopper');
const firstRun = isFirstRun();
const saved = loadSaved({ name: 'わたしの生命', color: '#ffffff', cells: hopper.cells.map((c) => ({ ...c })), mine: true });
let world: LifeWorld, playing = true, focus: number | null = null, followId: number | null = null, eggId: number | null = null;
let chase = true;
let carry = 0, last = performance.now(), actual = 0, behind = false;
let release: { dna: Dna; count: number } | null = null;
let pointer: { x: number; y: number } | null = null;
let seenEvents = 0;

// ---- ソロゲーム。通常の世界は kept に取っておき、出るときにそのまま戻す
let solo: Solo | null = null;
let kept: { world: LifeWorld; playing: boolean } | null = null;
let records = loadRecords();
/** 順位と占有率の数え方。ソロではD2に固定し、自分の数え方の設定には触れない */
const weights = () => (solo ? SOLO_WEIGHTS : saved.weights);
/** ソロで、放す前と終わったあとは、時間を進めない */
const locked = () => !!solo && solo.race?.state !== 'run';

const SPEEDS: [number, string][] = [[10, 'ゆっくり'], [30, 'ふつう'], [90, 'はやい'], [240, 'とても速い']];
const button = (label: string, onclick: () => void, className = '', title = '') => h('button', { type: 'button', className, onclick, title }, label);

// ---- 世界の表示
const canvas = h('canvas', { className: 'world', tabIndex: 0, aria: { label: '世界。ドラッグで移動、ホイールで拡大', role: 'img' } });
const view = new View(canvas);
const toasts = h('div', { className: 'toasts', aria: { live: 'polite' } });
const hint = h('p', { className: 'hint', hidden: true });

// ---- 上：世界の名前と時刻
const worldName = h('strong');
const clock = h('span', { className: 'clock' });
const notice = h('span', { className: 'notice', aria: { live: 'polite' } });
let sideOpen = innerWidth >= 900;
const sideToggle = button('', () => { sideOpen = !sideOpen; layout(); });
const worldsButton = button('世界を選ぶ', () => openWorlds()), stagesButton = button('ソロゲーム', () => showStages()), freeButton = button('自由に遊ぶ', () => leaveSolo(), '', 'ソロゲームをやめて、通常の世界へ戻る'), labLink = h('a', { href: './lab.html', className: 'button' }, '実験室');
const topBar = h('header', { className: 'top' },
  h('div', { className: 'title' }, worldName, clock, notice),
  h('nav', {}, sideToggle, button('ルール', () => openRules()), worldsButton, stagesButton, freeButton, labLink));

// ---- 下：再生と見え方
const play = button('', () => { playing = !playing && !locked(); sync(); }, 'play');
const speeds = SPEEDS.map(([v, label]) => button(label, () => { saved.speed = v; playing = !locked(); save(saved); sync(); }, 'seg', `1秒に${v}ステップ`));
const one = button('1歩', () => { playing = false; advance(1); sync(); }, '', '1ステップだけ進める');
/** 飛ばしている途中なら、目標の時刻と始めた時刻。計算は省かず、画面の合間にまとめて進める */
let skip: { from: number; to: number } | null = null;
const skipSize = h('select', { aria: { label: '飛ばすステップ数' }, onchange: () => { saved.skip = Number(skipSize.value); save(saved); } }, ...SKIPS.map((n) => h('option', { value: String(n) }, `${n.toLocaleString()}ステップ`)));
skipSize.value = String(saved.skip);
const skipButton = button('飛ばす', () => { if (skip) endSkip(); else { skip = { from: world.tick, to: world.tick + saved.skip }; showSkip(); } }, 'skip', '選んだステップ数だけ、一気に進める');
function showSkip(): void {
  skipButton.textContent = skip ? `やめる ${Math.floor((world.tick - skip.from) / (skip.to - skip.from) * 100)}%` : '飛ばす';
  skipSize.disabled = play.disabled = one.disabled = !!skip || locked();
  skipButton.disabled = locked();
}
function endSkip(): void {
  if (!skip) return;
  const { from } = skip, gone = world.species.filter((s) => !lives(s) && s.lastTick > from).length;
  skip = null;
  carry = 0;
  showSkip();
  renderSide();
  toast(`${(world.tick - from).toLocaleString()}ステップ飛ばしました${gone ? `。その間に${gone}種が絶滅しました` : ''}`);
}
const paints = ([['dna', 'DNAの色'], ['cell', '細胞の色']] as const).map(([v, label]) => button(label, () => { saved.paint = v; save(saved); sync(); renderSide(); }, 'seg'));
const design = button('生命を設計する', () => toggleEditor(), 'main');
const dock = h('div', { className: 'dock' },
  h('div', { className: 'group' }, play, one), h('div', { className: 'group segs' }, ...speeds), h('div', { className: 'group' }, skipSize, skipButton),
  h('div', { className: 'group' }, button('−', () => zoom(1 / 1.5), '', '縮小'), button('＋', () => zoom(1.5), '', '拡大'), button('全体', () => { followId = eggId = null; view.fit(); }, '', '世界全体を見る')),
  h('div', { className: 'group segs' }, ...paints), design);
const legend = h('div', { className: 'legend' }, ...shownCells().map((c) => { const i = h('i'); i.style.background = c.color; return h('span', { title: c.about }, i, c.label); }));

// ---- 右：暮らしているDNA
const side = h('aside', { className: 'panel side', aria: { label: '世界のDNA' } });

const editor = createEditor({
  saved, save: () => save(saved), lab: labDesigns, held: heldBack,
  larder: () => (world ? larderOf(world) : { plant: 0, meat: 0, corpse: 0 }), // 起動の途中は、まだ世界がない
  onTry: tryDna,
  onChange: (dna) => { if (dna.color !== saved.draft.color) blocked = null; saved.draft = dna; save(saved); },
  onStar: (dna) => { const old = saved.favs; saved.favs = toggleFav(old, dna); if (!save(saved)) { saved.favs = old; toast('お気に入りを保存できませんでした。ブラウザの保存の空きや設定を確かめてください'); } },
  onRelease: askPlace,
  rules: () => (solo ? { params: world.params, weights: SOLO_WEIGHTS } : { params: saved.params, weights: saved.weights }),
  solo: () => (solo ? { label: countLabel(saved.draft), count: releaseCount(saved.draft.cells), locked: !!solo.race } : null),
  onClose: () => toggleEditor(false),
  onArrange: () => layout(false),
});

/** 放す場所を選んでもらう。生きているほかのDNAと同じ色なら、警告だけ出して false。 */
function askPlace(dna: Dna, count: number): boolean {
  if (solo?.race) return false;
  const ready = uniqueName(dna, solo ? wildOnly() : [...saved.mine, ...world.species]), others = world.species.filter((s) => lives(s) && !(s.mine && s.name === ready.name)); // 同じDNAの追加は、同じ色でよい
  const twin = others.find((s) => sameColor(s.color, dna.color));
  cancelRelease();
  if (twin) {
    blocked = count;
    warning = toast(`「${twin.name}」と同じ色なので放せません。色を変えてください`, ['別の色にする', () => {
      saved.draft = { ...saved.draft, color: freeColor(world.species.filter(lives).map((s) => s.color)) };
      save(saved);
      editor.refresh();
      askPlace(saved.draft, solo ? releaseCount(saved.draft.cells) : count);
    }]);
    sync();
    return false;
  }
  if (innerWidth < 900) toggleEditor(false); // 閉じると投入待ちも消えるので、先に閉じる
  else if (editor.element.classList.contains('row3')) { tucked = true; editor.element.hidden = true; layout(!!solo && view.fitted); } // 横並びは世界を覆うので、場所を選ぶ間だけ隠す
  release = { dna: ready, count };
  canvas.focus();
  hint.textContent = `世界を押した場所に「${release.dna.name}」を${count}体${solo ? '放します。まず配置を見せるので、まだ始まりません' : '放します。Escでやめる'}`;
  hint.hidden = false;
  sync();
  return true;
}
/** 放す場所を選ぶ間だけ、横並びの設計を隠しているか。終われば元の表示に戻す */
let tucked = false;
/** 同じ色で止めたときの体数。この間に世界を押しても、拡大や選択はせず、もう一度知らせる */
let blocked: number | null = null;
let warning: HTMLElement | null = null;

/** 別の計算役（Worker）で試すので、その間も世界は動き続ける。 */
function tryDna(dna: Dna, steps: number, progress: (rate: number) => void): Promise<Trial[]> {
  const worker = new Worker(new URL('./trial.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Trial[]>((done, fail) => {
    worker.onmessage = (e: MessageEvent<{ progress?: number; results?: Trial[] }>) => { if (e.data.results) done(e.data.results); else progress(e.data.progress ?? 0); };
    worker.onerror = fail;
    worker.postMessage({ snapshot: takeSnapshot(world), dna: { ...dna, cells: dna.cells }, steps });
  }).finally(() => worker.terminate());
}

function toggleEditor(open = editor.element.hidden): void {
  if (tucked) return cancelRelease(), sync();
  editor.element.hidden = !open;
  if (open) editor.refresh();
  else cancelRelease();
  layout();
  sync();
}
function cancelRelease(): void { if (solo?.plan) unplan(); release = blocked = null; hint.hidden = true; warning?.remove(); warning = null; if (tucked) { tucked = false; editor.element.hidden = false; layout(false); } }

function releaseAt(px: number, py: number): void {
  if (!release) return;
  const { dna, count } = release, p = view.toWorld(px, py);
  if (p.x < 0 || p.y < 0 || p.x >= world.width || p.y >= world.height) return void toast('世界の中を選んでください');
  if (solo) return planAt(dna, Math.floor(p.x), Math.floor(p.y));
  const done = place(world, dna, Math.floor(p.x), Math.floor(p.y), count, radiusOf(count));
  if (!done) return void toast('ここには収まる場所がありません。別の場所を選んでください');
  if (done < count) toast(`場所が足りず、${done}体だけ放しました`);
  saved.mine = recordRelease(saved.mine, dna);
  saved.draft = dna;
  if (!save(saved)) toast('放した記録を保存できませんでした。この画面を閉じると、記録は残りません');
  cancelRelease();
  editor.refresh();
  focus = null;
  selected = world.species.find((s) => s.name === dna.name && s.mine)!.id;
  followId = eggId = null;
  view.go(p.x, p.y, Math.max(view.scale, 11));
  playing = true;
  if (innerWidth >= 900) { sideOpen = true; layout(); }
  sync();
  renderSide();
}
/** 放す前は、世界の下に「ここで始める」の分の空きを取っておく。置いた生物がボタンに隠れない */
const START_ROOM = 74;
const startButton = createStart(() => startRun());
const raceBar = createRaceBar({ design: () => toggleEditor(true), sample: () => { const d = startersIn(SHOW).find((v) => v.name === wild(solo!.stage.tryOut!).name)!; toggleEditor(true); editor.pick(d); }, retry, result: showResult });
const radiusOf = (count: number) => (count === 1 ? 2 : count < 10 ? 9 : 15);

// ---- 右のパネルの中身
let selected: number | null = null;
function renderSide(): void {
  const s = selected === null ? null : world.species[selected];
  // 一覧の並びが変わっても、読んでいる位置を保つ
  const y = side.scrollTop;
  side.replaceChildren(...(s ? detail(s) : ranking()));
  side.scrollTop = y;
}
const METRIC: Record<Metric, string> = { pop: '個体数', dna: 'DNA量' };
const show = (v: number, m: Metric) => (m === 'pop' ? v.toLocaleString() : amount(v));
/** 推移の線と、その説明。係数を変えると、過去の分も今の係数で出し直す */
function trend(s: Species, width: number, height: number, fill = false): { chart: HTMLCanvasElement; ticks: number[]; cut: boolean } {
  const m = saved.rank, { ticks, values, cut } = series(world, s, m, weights());
  const title = values.length ? `${METRIC[m]}の推移：最新 ${show(values[values.length - 1], m)}、最大 ${show(Math.max(...values), m)}` : `${METRIC[m]}の推移：まだ記録がありません`;
  return { chart: spark(values, s.color, width, height, fill, title), ticks, cut };
}

function ranking(): Node[] {
  const m = saved.rank, w = weights(), { alive, gone } = rank(world, m, w), whole = wholeOf(world, m, w);
  const tab = (v: Metric) => { const b = button(METRIC[v], () => { saved.rank = v; save(saved); renderSide(); }, 'seg'); b.setAttribute('aria-pressed', String(m === v)); return b; };
  const row = (s: Species) => {
    const v = valueOf(s, m, w);
    return h('button', { type: 'button', className: `row${lives(s) ? '' : ' gone'}${s.mine ? ' own' : ''}`, onclick: () => { selected = s.id; focus = s.id; eggId = null; side.scrollTop = 0; renderSide(); },
      onmouseenter: () => { focus = s.id; }, onmouseleave: () => { if (selected === null) focus = null; } },
    portrait(s.cells, s.color, 34, saved.paint),
    h('span', { className: 'who' }, h('b', {}, s.name), h('small', {}, ...(s.mine ? [h('em', {}, '自作')] : []), s.pop ? `${traitsOf(s.cells, world.params).role}${s.eggs ? `・卵${s.eggs}` : ''}` : s.eggs ? `卵のみ（${s.eggs}個）` : `${s.lastTick}で絶滅`)),
    trend(s, 64, 24).chart,
    h('span', { className: 'num', title: `${METRIC[m]}と、世界全体に占める割合` }, ...(lives(s) ? [show(v, m), h('small', {}, percent(percentOf(v, whole)))] : ['—'])));
  };
  return [h('header', {}, h('h2', {}, `${alive.length}種のDNA`), h('div', { className: 'segs' }, tab('pop'), tab('dna'))),
    h('div', { className: 'basis' }, h('span', { className: 'muted' }, m === 'pop' ? '下の%は、全個体数に占める割合' : `下の%は、DNA占有率（${presetOf(w)?.name ?? 'カスタム'}）`), ...(m === 'dna' && !solo ? [button('数え方', openScore, '', 'DNA量の係数を見る・変える')] : [])),
    ...alive.map(row), ...(world.species.length ? [] : [h('p', { className: 'muted' }, 'まだ生命がいません。「生命を設計する」から放してください。')]),
    ...(gone.length ? [h('h3', {}, '絶滅したDNA'), ...gone.map(row)] : [])];
}

function bars(title: string, items: [string, number][]): Node {
  const sum = items.reduce((a, [, v]) => a + v, 0);
  return h('section', {}, h('h3', {}, title), ...(sum ? items.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([label, v]) => {
    const fill = h('i');
    fill.style.width = `${v / sum * 100}%`;
    return h('div', { className: 'bar' }, h('span', {}, label), h('div', {}, fill), h('b', {}, `${Math.round(v / sum * 100)}%`));
  }) : [h('p', { className: 'muted' }, 'まだ記録がありません')]));
}

function detail(s: Species): Node[] {
  const t = traitsOf(s.cells, world.params), m = saved.rank, value = valueOf(s, m, weights()), line = trend(s, 268, 70, true), tip = s.mine ? advice(world, s) : null;
  const one = followId === null ? null : world.list.find((l) => l.id === followId && l.dna === s.id);
  const egg = eggId === null ? undefined : world.eggs.get(eggId), mode = s.body.mode, begun = s.brood.laid + s.brood.conceived;
  const inside = world.list.reduce((a, l) => a + (l.dna === s.id ? l.wombs?.length ?? 0 : 0), 0);
  const stat = (k: string, v: string) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  const names = (m: Map<number, number>) => top(m, 3).map(([id, n]) => `${world.species[id].name} ${n}`).join('、') || 'なし';
  return [
    h('header', {}, button('‹ 一覧', () => { selected = null; focus = null; followId = eggId = null; renderSide(); }), h('span', { className: 'muted' }, [t.role, ...(mode === DIRECT ? [] : [MODE_NAME[mode]])].join('・'))),
    h('div', { className: 'hero' }, portrait(s.cells, s.color, 104, 'cell', true), h('div', {}, h('h2', {}, s.name), h('p', { className: 'big' }, percent(percentOf(value, wholeOf(world, m, weights())))), h('small', {}, m === 'pop' ? '個体数の割合（世界の全個体のうち）' : `DNA占有率（全生命のDNA量のうち。${presetOf(saved.weights)?.name ?? 'カスタム'}）`))),
    h('div', { className: 'line' },
      button('見に行く', () => visit(s), '', 'このDNAの1体を追いかける'),
      button('改造する', () => { toggleEditor(true); editor.load(s); }, 'main', 'この設計を写して、設計画面で開く')),
    h('p', { className: 'story' }, story(world, s)),
    ...(tip ? [h('div', { className: 'tip' }, h('b', {}, 'ヒント'), h('p', {}, tip.text), button('ルールを見る', () => openRules(tip.topic)))] : []),
    ...(one ? [h('section', { className: 'one' }, h('h3', {}, `追いかけている個体 #${one.id}`),
      h('p', {}, `${one.count}/${s.body.n}細胞、エネルギー ${Math.max(0, one.energy).toFixed(0)}/${one.capacity.toFixed(0)}、${world.tick - one.born}ステップ生存`),
      h('p', {}, doing(one)), ...pregnancy(one))] : []),
    ...(egg && egg.dna === s.id ? [eggBox(egg)] : []),
    h('section', {}, h('h3', {}, `${METRIC[m]}の推移`), line.chart,
      ...(line.ticks.length > 1 ? [h('small', { className: 'span' }, h('span', {}, `${line.ticks[0].toLocaleString()}`), h('span', {}, `${line.ticks[line.ticks.length - 1].toLocaleString()}ステップ`))] : []),
      ...(line.cut ? [h('p', { className: 'muted' }, 'これより前は、細胞の内訳が残っていない古い記録のため、DNA量を出せません。')] : [])),
    h('dl', { className: 'traits' }, stat('DNA量', amount(dnaOf(s.tally, weights()))), stat('個体数', `${s.pop}`), stat('最大の個体数', `${s.peak}`), stat('細胞数', `${s.mass}`), stat(mode === DIRECT ? 'のべ出生' : '独立した子', `${s.births}`), ...(mode === LAYS ? [stat('今ある卵', `${s.eggs}`), stat('産んだ卵', `${begun}`), stat('食べられた卵', `${s.brood.eggEaten}`), stat('かえれなかった卵', `${s.brood.eggStarved}`)] : []), ...(mode === BEARS ? [stat('おなかの子', `${inside}`), stat('始めた妊娠', `${begun}`), stat('親と死んだ子', `${s.brood.lostParent}`), stat('胎盤を失った子', `${s.brood.lostOrgan}`)] : []), stat('投入', `${s.placed}`), stat('のべ死亡', `${s.deaths.eaten + s.deaths.starved + s.deaths.aged}`)),
    bars('死因', (Object.entries(s.deaths) as [keyof typeof CAUSE, number][]).map(([k, v]) => [CAUSE[k], v])),
    bars('エネルギーの得かた', (Object.entries(s.gained) as [keyof typeof SOURCE, number][]).map(([k, v]) => [SOURCE[k], v])),
    h('section', {}, h('h3', {}, '食べて死なせた相手'), h('p', {}, names(s.prey))), h('section', {}, h('h3', {}, '食べられた相手'), h('p', {}, names(s.killers))),
  ];
}

/** いま何をしているか。止まっている理由を、休み・待ち伏せ・行き止まりで分ける */
function doing(l: Life): string {
  const s = world.species[l.dna], seeking = l.until > world.tick;
  if (s.body.rooted) return '根を張っている';
  if (!l.power) return '運動細胞がなく、動けない';
  const why = seeking ? l.flee ? '逃げている' : '食べものへ向かっている' : '探索中';
  const eating = [...l.ready].some((t) => t > world.tick);
  return world.tick - l.moved > 25 && !eating ? `${why}（行く手をふさがれ、進めない）` : why;
}
const FETUS = { growing: '育っている', hungry: '親のエネルギーが足りず、止まっている', port: '生殖細胞が欠け、治るのを待っている', space: '産む場所の空きを待っている', due: 'まもなく生まれる' };
function pregnancy(l: Life): Node[] {
  const b = world.species[l.dna].body;
  if (b.mode !== BEARS) return [];
  if (!l.wombs) return [h('p', {}, l.count < b.n ? '妊娠していない（体が欠けている間は、新しく始められない）' : '妊娠していない')];
  const gift = wombCost(b, world.params).gift;
  return l.wombs.map((f) => h('p', {}, `妊娠中：${f.count}/${b.n}細胞${f.count === b.n ? `、持たせる分 ${f.gift.toFixed(1)}/${gift.toFixed(1)}` : ''}。${FETUS[fetusState(world, l, f)]}`));
}
function eggBox(e: Egg): Node {
  const b = world.species[e.dna].body, left = eggCost(b, world.params).time - (world.tick - e.laid), hits = world.params.eggHits;
  return h('section', { className: 'one' }, h('h3', {}, `選んだ卵 #${e.id}`),
    h('p', {}, `${e.count}/${b.hatch}細胞、卵黄 ${e.yolk.toFixed(1)}、殻はあと${e.hits}回の攻撃で割れる${e.hits < hits ? '（ひびが入っている）' : ''}`),
    h('p', {}, left > 0 ? `かえるまで約${left}ステップ` : e.count < b.hatch ? '卵黄が足りず、育てない' : 'かえる場所の空きを待っている'));
}

function visit(s: Species): void {
  const list = world.list.filter((l) => l.dna === s.id), eggs = [...world.eggs.values()].filter((e) => e.dna === s.id);
  if (!list.length && eggs.length) return showEgg(eggs[0]);
  if (!list.length) return void toast(`「${s.name}」はもういません`);
  const l = list[Math.floor(Math.random() * list.length)];
  look(l);
}
function look(l: Life): void {
  followId = l.id;
  eggId = null;
  selected = l.dna;
  chase = true;
  view.go(l.x + 0.5, l.y + 0.5, Math.max(view.scale, 16));
  renderSide();
}
function showEgg(e: Egg): void {
  eggId = e.id;
  followId = null;
  selected = e.dna;
  focus = null;
  view.go(e.x + 0.5, e.y + 0.5, Math.max(view.scale, 20));
  renderSide();
}

/** 自作DNAの最高のDNA占有率を、数え方（D0〜D3）ごとに残す。投入した直後ではなく、子が生まれてからの値だけを数える。 */
function keepRecords(): void {
  if (solo) return; // ソロの記録は別に残す
  const all = totalTally(world);
  for (const s of world.species) {
    const m = s.mine && s.births ? saved.mine.find((d) => d.name === s.name) : undefined;
    if (m) for (const { id, weights } of PRESETS) {
      const v = percentOf(dnaOf(s.tally, weights), dnaOf(all, weights));
      if (v > (m.bests?.[id] ?? 0) + 0.05) { m.bests = { ...m.bests, [id]: v }; recordsDirty = true; }
    }
  }
  if (recordsDirty && world.tick - recordsAt > 300) { recordsDirty = false; recordsAt = world.tick; save(saved); if (!editor.element.hidden) editor.refresh(); }
}
let recordsDirty = false, recordsAt = 0;

// ---- 出来事
function toast(text: string, action?: [string, () => void]): HTMLElement {
  const t = h('div', { className: 'toast' }, h('span', {}, text));
  if (action) t.append(button(action[0], () => { t.remove(); action[1](); }));
  toasts.append(t);
  while (toasts.children.length > 4) toasts.firstElementChild!.remove();
  setTimeout(() => t.remove(), action ? 14000 : 6000);
  return t;
}
function readEvents(): void {
  for (; seenEvents < world.events.length; seenEvents++) {
    const e = world.events[seenEvents], s = world.species[e.dna];
    if (solo && s?.mine) continue; // 自分の系統の終わりは、結果の画面で知らせる
    if (e.kind === 'extinct') toast(`${s.mine ? '自作の' : ''}「${s.name}」が絶滅しました。${s.mine ? story(world, s).replace(/^.*?。/, '') : ''}`, s.mine ? ['改造する', () => { toggleEditor(true); editor.load(s); }] : undefined);
    if (e.kind === 'placed') toast(`「${s.name}」を${e.value}体放しました`);
    // 産卵や出産は、その系統で初めてのときだけ知らせる。自作と、観察用の世界に限る
    if (s.mine || (!solo && saved.scenario === 'nursery')) {
      const life = world.list.find((l) => l.id === e.value), egg = world.eggs.get(e.value);
      const text = { laid: 'が、はじめて卵を産みました', hatched: 'の卵が、はじめてかえりました', conceived: 'が、はじめて妊娠しました', born: 'に、はじめて大人の体の子が生まれました' }[e.kind as string];
      if (text) toast(`「${s.name}」${text}`, e.kind === 'laid' ? egg && ['見る', () => { const now = world.eggs.get(egg.id); if (now) showEgg(now); else toast('その卵は、もうありません'); }] : life && ['見る', () => { if (life.dead) toast('その個体は、もういません'); else look(life); }]);
    }
    if (e.kind === 'limit') toast(`個体数が上限の${e.value}に届き、出産が止まっています${solo ? '' : '。「世界を選ぶ」の設定で変えられます'}`);
  }
}

// ---- ルールとコツ
const book = h('dialog', { className: 'worlds book', aria: { label: 'ルールとコツ' } });
function openRules(topic: Topic = 'basic'): void {
  const p = world.params, tabs = TOPICS.map(([id, label]) => { const b = button(label, () => openRules(id), 'seg'); b.setAttribute('aria-pressed', String(id === topic)); return b; });
  const cells = () => [h('p', { className: 'muted' }, '費用は作るのに使うエネルギー、維持は1ステップごとの消費（10細胞の体の場合）、容量はためられる量、DNA量は成績に数える点です。'),
    ...shownCells().map((c) => h('div', { className: 'cell' }, portrait([{ x: 0, y: 0, kind: c.kind, dir: 0 }], c.color, 26, 'cell', true),
      h('div', {}, h('b', {}, c.label), h('p', {}, `${c.about}。`), h('small', {}, `費用 ${c.cost}・維持 ${(c.upkeep * p.upkeep).toFixed(3)}・容量 ${c.capacity}・DNA量 ${weights()[c.kind]}`))))];
  book.replaceChildren(h('header', {}, h('h2', {}, 'ルールとコツ'), button('閉じる', () => book.close())), h('div', { className: 'segs tabs' }, ...tabs),
    h('div', { className: 'pages' }, ...(topic === 'cell' ? cells() : rules(topic, p).map((r) => h('section', {}, h('h3', {}, r.title), h('p', {}, r.text))))),
    h('p', { className: 'muted' }, '数字は、いまの世界の設定です。開いているあいだ、世界は止まります。'));
  if (!book.open) book.showModal();
  tabs[TOPICS.findIndex(([id]) => id === topic)].focus();
}

// ---- DNA量の数え方
const scoreBox = h('dialog', { className: 'worlds score', aria: { label: 'DNA量の数え方' } });
function openScore(): void {
  const message = h('p', { className: 'bad', aria: { live: 'polite' } });
  const apply = (next: typeof saved.weights) => { saved.weights = next; save(saved); message.textContent = ''; update(); renderSide(); editor.refresh(); };
  const choices = PRESETS.map((p) => ({ p, b: h('button', { type: 'button', className: 'choice', onclick: () => apply({ ...p.weights }) }, h('b', {}, p.name), h('small', {}, p.note)) }));
  const inputs = shownCells().map((c) => {
    const el = h('input', { type: 'number', min: '0', max: String(WEIGHT_MAX), step: 'any', inputMode: 'decimal' });
    el.onchange = () => {
      const v = el.valueAsNumber;
      if (validWeight(v)) return apply({ ...saved.weights, [c.kind]: v });
      update();
      message.textContent = `${c.label}：0から${WEIGHT_MAX}までの数を入れてください。元の値に戻しました。`;
    };
    return { c, el };
  });
  const now = h('strong');
  const update = () => {
    const kind = presetOf(saved.weights);
    now.textContent = `今の数え方：${kind?.name ?? 'カスタム'}`;
    for (const { p, b } of choices) b.setAttribute('aria-pressed', String(p === kind));
    for (const { c, el } of inputs) el.value = String(saved.weights[c.kind]);
  };
  update();
  scoreBox.replaceChildren(h('header', {}, h('h2', {}, 'DNA量の数え方'), button('閉じる', () => scoreBox.close())),
    h('p', {}, '生きている体に今ある細胞へ、下の点をかけて足したものがDNA量です。一覧の順位と占有率にだけ使い、生命の動きや世界の法則は変わりません。'),
    h('div', { className: 'choices' }, ...choices.map((c) => c.b)), h('div', { className: 'line' }, now, button('標準（D2）に戻す', () => apply({ ...PRESETS[2].weights }))),
    h('div', { className: 'weights' }, ...inputs.map(({ c, el }) => h('label', {}, portrait([{ x: 0, y: 0, kind: c.kind, dir: 0 }], c.color, 22, 'cell', true), c.label, el))), message,
    h('p', { className: 'muted' }, '変えると、過去の推移のグラフも新しい点で出し直します。最高記録は、D0〜D3のそれぞれで別に残ります（カスタムでは残りません）。'));
  if (!scoreBox.open) scoreBox.showModal();
}

// ---- 世界を選ぶ・条件を変える
const dialog = h('dialog', { className: 'worlds' });
function openWorlds(): void {
  let choice = findScenario(saved.scenario);
  const values = { ...saved.params };
  const seed = h('input', { type: 'number', min: '0', max: '4294967295', value: String(saved.seed) });
  const list = h('div', { className: 'choices' });
  const inputs = shownSpecs().map((s) => ({ s, el: h('input', { type: 'number', min: String(s.min), max: String(s.max), step: String(s.step), title: s.hint ?? '' }) }));
  const show = () => {
    list.replaceChildren(...SCENARIOS.map((c) => { const b = h('button', { type: 'button', className: 'choice', onclick: () => { choice = c; seed.value = String(c.seed); Object.assign(values, cleanParams(c.params)); show(); } }, h('b', {}, c.name), h('small', {}, c.note)); b.setAttribute('aria-pressed', String(c === choice)); return b; }));
    for (const { s, el } of inputs) { el.value = String(values[s.key]); el.classList.toggle('changed', values[s.key] !== cleanParams(choice.params)[s.key]); }
  };
  for (const { s, el } of inputs) el.onchange = () => { Object.assign(values, cleanParams({ ...values, [s.key]: el.valueAsNumber })); show(); };
  show();
  const groups = [...new Set(shownSpecs().map((s) => s.group))].map((g) => h('fieldset', {}, h('legend', {}, g), ...inputs.filter((i) => i.s.group === g).map(({ s, el }) => h('label', { title: s.hint ?? '' }, `${s.label}${s.restart ? '＊' : ''}`, el))));
  dialog.replaceChildren(h('header', {}, h('h2', {}, '世界を選ぶ'), button('閉じる', () => dialog.close())), list,
    h('div', { className: 'line' }, h('label', {}, 'シード', seed), button('別のシード', () => { seed.value = String(Math.floor(Math.random() * 1e6)); }),
      button('この条件で始める', () => { saved.scenario = choice.id; saved.seed = Number.isFinite(seed.valueAsNumber) ? Math.trunc(seed.valueAsNumber) >>> 0 : choice.seed; saved.params = { ...values }; save(saved); dialog.close(); begin(); }, 'main')),
    h('p', { className: 'muted' }, '同じ世界・シード・条件なら、毎回同じ始まり方をします。同じ時刻に同じ生命を放せば、その後も同じになります。'),
    h('div', { className: 'line' }, button('DNA量の数え方', () => { dialog.close(); openScore(); }), h('span', { className: 'muted' }, '順位と占有率の点だけを変えます。世界の法則とは別です。')),
    h('details', {}, h('summary', {}, '世界の法則を変える（実験用）'),
      h('p', { className: 'muted' }, 'すべての生命に同じように効きます。値は暫定です。＊は、始め直すと反映されます。'),
      h('div', { className: 'line' }, button('今の世界にすぐ反映', () => {
        const fixed = Object.fromEntries(LIFE_SPECS.filter((s) => s.restart).map((s) => [s.key, world.params[s.key]]));
        Object.assign(world.params, values, fixed);
        saved.params = { ...values };
        save(saved);
        editor.refresh();
        toast('今の世界に反映しました');
        dialog.close();
      }), button('はじめの値に戻す', () => { Object.assign(values, cleanParams(choice.params)); show(); })),
      h('div', { className: 'params' }, ...groups)),
    h('div', { className: 'line keep' }, button('今の世界を保存', async () => {
      try { await putWorld({ world: takeSnapshot(world), scenario: saved.scenario }); toast(`${world.tick}ステップの世界を、この端末に保存しました`); } catch { toast('保存できませんでした。ブラウザの設定で保存が禁じられているかもしれません'); }
      dialog.close();
    }), button('保存した世界を開く', async () => {
      let ok = false, held = false;
      try {
        const raw = await getWorld() as { world: unknown; scenario: string } | undefined, w = raw && openSnapshot(raw.world);
        held = !w && isBroodWorld(raw?.world);
        if (w) { ok = true; saved.scenario = findScenario(raw.scenario).id; saved.seed = w.seed; saved.params = { ...w.params }; save(saved); adopt(w); playing = false; sync(); }
      } catch { /* 下で知らせる */ }
      toast(ok ? `保存した世界を開きました。再生すると続きから進みます${world.rules < RULES ? `。前の規則で始めた世界です。第16回からは全種が常に動くため、ここから先の成り行きは前の版と変わることがあります` : ''}` : held ? '保存した世界は、卵生・胎生を使う第11回の世界なので、この版では開けません。データは消さずに残してあり、第11回の版で開けます' : '開ける世界が保存されていません');
      dialog.close();
    })));
  dialog.showModal();
}

// ---- 進める
function adopt(w: LifeWorld): void {
  world = w;
  skip = null;
  showSkip();
  seenEvents = w.events.length;
  selected = focus = followId = eggId = null;
  carry = 0;
  recordsAt = w.tick;
  cancelRelease();
  view.setWorld(w);
  layout();
  view.fit(true);
  editor.refresh();
  renderSide();
}
function begin(): void {
  const s = findScenario(saved.scenario);
  adopt(buildWorld(s, saved.params, saved.seed));
  playing = true;
  sync();
}
/** 1ステップずつ進める。ソロでは、そのたびに判定し、決着したら残りを進めずに false を返す */
function advance(n: number): boolean {
  for (let i = 0; i < n; i++) {
    stepWorld(world);
    if (solo?.race && judge(world, solo.race) !== 'run') { finish(); return false; }
  }
  return true;
}

// ---- ソロの進み方：選ぶ → 設計する → 配置を見る → 始める → 決着
function showStages(): void {
  if (skip) endSkip();
  keepBest();
  openStages(records, solo?.stage ?? null, enterStage, (s, dna) => { enterStage(s); toggleEditor(true); editor.load(dna); });
}
function enterStage(stage: Stage): void {
  keepBest();
  kept ??= { world, playing };
  if (solo?.plan) solo.plan = null;
  startButton.show(null);
  solo = { stage, race: null, plan: null, sent: null, counted: false };
  playing = false;
  intro.remove();
  toggleEditor(false);
  adopt(buildStage(stage));
  sync();
}
function leaveSolo(): void {
  if (!solo || !kept) return;
  keepBest();
  const back = kept;
  solo.plan = null;
  startButton.show(null);
  solo = kept = null;
  toggleEditor(false);
  playing = back.playing;
  adopt(back.world);
  sync();
}
/** 比べる相手は野生だけ。まだ始めていない配置は数えない */
const wildOnly = () => world.species.filter((s) => !s.mine);
/** 毎回、始まりの世界を作り直してから置く。選び直しても、乱数も野生もずれない */
function planAt(dna: Dna, x: number, y: number): void {
  const fresh = buildStage(solo!.stage), got = launch(fresh, dna, x, y);
  if (!got) return void toast('ここには収まる場所がありません。別の場所を選んでください');
  solo!.plan = { dna, x, y, count: releaseCount(dna.cells), done: got.done, race: got.race };
  swap(fresh);
  hint.hidden = true; // 次にすることは、大きなボタンが伝える
  startButton.show(solo!.plan);
  sync();
}
/** 見ている場所を変えずに、同じ面の世界へ差し替える */
function swap(w: LifeWorld): void { world = w; seenEvents = w.events.length; selected = focus = followId = eggId = null; view.setWorld(w); renderSide(); }
function unplan(): void { solo!.plan = null; startButton.show(null); swap(buildStage(solo!.stage)); }
function startRun(): void {
  const plan = solo?.plan;
  if (!solo || !plan) return;
  solo.race = plan.race;
  solo.sent = { dna: plan.dna, x: plan.x, y: plan.y, count: plan.done };
  solo.plan = null;
  startButton.show(null);
  tucked = false;
  cancelRelease();
  editor.element.hidden = true;
  editor.refresh();
  view.go(plan.x, plan.y, Math.max(view.scale, 7));
  playing = true;
  if (innerWidth >= 900) sideOpen = true;
  layout();
  sync();
  renderSide();
}
/** 今の挑戦の累計を記録へ。1つの挑戦につき1回だけ */
function keepBest(): void {
  if (!solo?.race || !solo.sent || solo.counted) return;
  const { race, sent, stage } = solo;
  solo.counted = true;
  records = withResult(records, stage.id, race, sent.dna, sent.x, sent.y, sent.count);
  if (!saveRecords(records)) toast('ソロの記録を保存できませんでした。この画面を閉じると、記録は残りません');
}
function finish(): void {
  playing = false;
  skip = null;
  carry = 0;
  keepBest();
  sync();
  renderSide();
  editor.refresh();
  showResult();
}
function showResult(): void { if (solo?.race) openResult(solo, world, records[solo.stage.id]?.best ?? solo.race.total, { next: enterStage, retry, stages: showStages }); }
/** 同じ始まりの世界へ戻す。下書きと比較元は、そのまま残る */
function retry(): void { if (solo) { enterStage(solo.stage); toggleEditor(true); } }

function sync(): void {
  play.textContent = playing ? '一時停止' : '再生';
  showSkip();
  worldsButton.hidden = labLink.hidden = !!solo;
  freeButton.hidden = !solo;
  stagesButton.textContent = solo ? 'ステージ選択' : 'ソロゲーム';
  const was = raceBar.element.hidden;
  raceBar.element.hidden = !solo;
  if (solo) raceBar.show(solo, playing);
  if (was !== raceBar.element.hidden) layout(!solo || view.fitted);
  speeds.forEach((b, i) => b.setAttribute('aria-pressed', String(SPEEDS[i][0] === saved.speed)));
  paints.forEach((b, i) => b.setAttribute('aria-pressed', String((['dna', 'cell'] as const)[i] === saved.paint)));
  design.textContent = editor.element.hidden ? '生命を設計する' : '設計を閉じる';
  legend.hidden = saved.paint !== 'cell' || dock.hidden;
  worldName.textContent = solo ? 'ソロゲーム' : findScenario(saved.scenario).name;
  canvas.classList.toggle('placing', release !== null);
}
/** refit が false なら、画面の部品だけを並べ直し、世界の倍率と見ている場所には触れない */
function layout(refit = true): void {
  const wide = innerWidth >= 900, open = !editor.element.hidden, right = wide && sideOpen ? 332 : 12, row = editor.fit(innerWidth - (wide ? 346 : 28), innerWidth - 14 - (wide ? right : 14)) === 'row';
  side.hidden = !sideOpen || (!wide && open);
  dock.hidden = !wide && !editor.element.hidden; // 狭い画面では、設計中は設計だけを出す
  legend.hidden = saved.paint !== 'cell' || dock.hidden;
  sideToggle.textContent = sideOpen ? '一覧を隠す' : 'DNAの一覧';
  // 縦並びは世界の左に置き、横並びは世界の手前に広げる
  document.documentElement.style.setProperty('--left', `${wide && open && !row ? 372 : 12}px`);
  document.documentElement.style.setProperty('--right', `${right}px`);
  const bottom = dock.offsetHeight + 24; // 操作欄は、幅によって段の数が変わる
  document.documentElement.style.setProperty('--dock', `${dock.hidden ? 84 : bottom}px`);
  document.documentElement.classList.toggle('covered', wide && open && row);
  // ソロでは、進みぐあいの帯の下に、ほかの部品を並べる
  const under = wide ? 52 : topBar.offsetHeight + 2, head = solo ? under + raceBar.element.offsetHeight + 8 : 0;
  document.documentElement.style.setProperty('--race', `${under}px`);
  document.documentElement.classList.toggle('solo', !!solo);
  if (solo) document.documentElement.style.setProperty('--head', `${head}px`); else document.documentElement.style.removeProperty('--head');
  if (!refit) return;
  view.inset = { left: wide && open ? 372 : 12, right, top: solo ? head : wide ? 56 : 92, bottom: bottom + (solo && !solo.race ? START_ROOM : 0) };
  if (view.fitted) view.fit();
}
const zoom = (f: number) => { const c = canvas.getBoundingClientRect(); view.zoomAt((view.inset.left + c.width - view.inset.right) / 2, (view.inset.top + c.height - view.inset.bottom) / 2, f); };

// ---- 操作
const touches = new Map<number, { x: number; y: number }>();
let dragged = 0;
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 1) dragged = 0; };
canvas.onpointermove = (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  const before = touches.get(e.pointerId);
  if (!before) return;
  const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
  const dx = e.clientX - before.x, dy = e.clientY - before.y;
  dragged += Math.abs(dx) + Math.abs(dy);
  if (other) {
    const d0 = Math.hypot(before.x - other.x, before.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (d0 > 4) view.zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, d1 / d0);
  }
  if (dragged > 5) { followId = null; view.pan(other ? dx / 2 : dx, other ? dy / 2 : dy); }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
};
canvas.onpointerup = (e) => {
  touches.delete(e.pointerId);
  if (dragged > 5 || touches.size) return;
  if (blocked !== null && !askPlace(saved.draft, blocked)) return;
  if (release) return releaseAt(e.clientX, e.clientY);
  const near = view.eggAt(e.clientX, e.clientY);
  if (near) return showEgg(near);
  eggId = null;
  const l = view.lifeAt(e.clientX, e.clientY);
  if (!l) { selected = focus = followId = null; return renderSide(); }
  const again = selected === l.dna; // 見ているDNAの別の個体を押しただけなら、拡大率は変えない
  selected = l.dna;
  focus = null;
  followId = l.id;
  sideOpen = sideOpen || innerWidth >= 900;
  layout();
  chase = view.scale >= 9 || !again; // 縮小したまま選び直しただけなら、見る位置も動かさない
  if (view.scale < 9 && !again) view.go(l.x + 0.5, l.y + 0.5, 14);
  renderSide();
};
canvas.onpointercancel = (e) => { touches.delete(e.pointerId); };
canvas.onpointerleave = () => { pointer = null; };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) * 0.0018)); }, { passive: false });
addEventListener('keydown', (e) => {
  if (busy() || (e.target as HTMLElement).closest('input, select, textarea')) return;
  if (e.key === 'Escape') { if (skip) endSkip(); else if (release || blocked !== null) cancelRelease(); else if (!editor.element.hidden) toggleEditor(false); sync(); }
  if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); if (!skip) playing = !playing && !locked(); sync(); }
  if (e.key === '+' || e.key === ';') zoom(1.4);
  if (e.key === '-') zoom(1 / 1.4);
});
addEventListener('resize', () => layout());

const busy = () => [dialog, book, scoreBox, stageBox, resultBox].some((d) => d.open);
let counted = 0, countFrom = performance.now(), painted = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (skip) {
    // 1回の描画につき、この時間（ミリ秒）だけ計算にあてる
    const until = performance.now() + 45;
    if (!busy()) while (skip && world.tick < skip.to && performance.now() < until) advance(1);
    behind = false;
    if (!skip) showSkip(); else if (world.tick >= skip.to) endSkip(); else showSkip();
  } else if (playing && !locked() && !busy()) {
    carry += saved.speed * dt;
    const until = performance.now() + 14;
    while (carry >= 1 && performance.now() < until) { counted++; if (!advance(1)) break; carry--; }
    behind = carry >= 2;
    if (carry > 2) carry = 1; // 追いつけない分は捨て、実際の速さを表示する
  }
  if (now - countFrom > 1000) { actual = counted / (now - countFrom) * 1000; counted = 0; countFrom = now; }
  readEvents();
  if (followId !== null && !world.list.some((l) => l.id === followId)) { toast('追いかけていた個体が死にました'); followId = null; }
  if (eggId !== null && !world.eggs.has(eggId)) eggId = null;
  const p = release && pointer ? view.toWorld(pointer.x, pointer.y) : null;
  view.draw({ paint: saved.paint, focus, followId, eggId, chase, ghost: p && release ? { ...p, r: radiusOf(release.count) } : null, alpha: playing && !skip && saved.speed <= 40 ? Math.min(1, carry) : 1 });
  if (solo) raceBar.show(solo, (playing || !!skip) && !busy());
  if (now - painted > 400) {
    painted = now;
    clock.textContent = `${world.tick.toLocaleString()}ステップ・${world.list.length.toLocaleString()}体${world.eggs.size ? `・卵${world.eggs.size}` : ''}・シード${world.seed}`;
    notice.textContent = solo?.race && solo.race.state !== 'run' ? '' : !world.list.length && world.eggs.size ? '残っているのは卵だけです' : !world.list.length ? 'この世界の生命は、すべて死に絶えました' : playing && behind && actual ? `計算が追いつかず、1秒に${Math.round(actual)}ステップで進んでいます` : '';
    keepRecords();
    if (!side.hidden && !side.matches(':active')) renderSide();
  }
  requestAnimationFrame(frame);
}

// ---- はじまり
const intro = h('div', { className: 'intro' }, h('div', {},
  h('h1', {}, '生命圏', h('small', {}, 'BIOSPHERE')), h('p', { className: 'lead' }, '生命を設計し、自らのDNAを世界に繁栄させる。'),
  h('p', {}, '細胞を並べて生き物を作り、すでに動いている生態系へ放します。放したあとは、見守るだけです。'),
  h('div', { className: 'line' }, button('世界を見る', () => intro.remove(), 'main'), button('ソロゲーム', () => showStages()), button('生命を設計する', () => { intro.remove(); toggleEditor(true); }), button('ルールを見る', () => openRules()))));

for (const kind of KINDS) document.documentElement.style.setProperty(`--${kind}`, CELLS[KINDS.indexOf(kind)].color);
document.querySelector('#app')!.append(canvas, topBar, raceBar.element, startButton.element, side, editor.element, hint, toasts, legend, dock, dialog, book, scoreBox, intro, stageBox, resultBox);
addEventListener('pagehide', keepBest);
begin();
if (firstRun && heldBack().length) toast('卵・胎盤を使う設計は、この版では使えないため一覧に出していません。元のデータは消さずに残してあります', ['くわしく', () => { toggleEditor(true); editor.showHeld(); }]);
requestAnimationFrame(frame);
