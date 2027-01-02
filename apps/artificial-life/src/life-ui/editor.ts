import type { Dir } from '../sim/geometry.ts';
import { CELLS, GONAD, indexOfKind, shownCells, type CellKind } from '../life/cells.ts';
import { BEARS, compile, designKey, DIRECT, DNA_SIZE, isMixed, LAYS, MIXED, MODE_NAME, modeOf, openOf, traitsOf, type Dna, type DnaCell } from '../life/dna.ts';
import { FEATURES } from '../life/features.ts';
import { forecast, TRIAL, type Larder, type Trial } from '../life/forecast.ts';
import { findScenario, startersIn } from '../life/scenarios.ts';
import type { LifeParams } from '../life/params.ts';
import { dnaOf, percentOf, presetOf, tallyCells, type Weights } from '../life/score.ts';
import { axesOf, changeOf, gradeText, type AxisId } from '../life/stats.ts';
import { h } from '../ui/dom.ts';
import { createChart } from './chart.ts';
import { amount as dnaText, percent, portrait } from './parts.ts';
import { favKey, isFav, released, type Arrange, type Room, type Saved, type Shelf } from './store.ts';
import { drawMark } from './view.ts';

/** 3列が無理なく収まる幅。1列320pxと、あいだ・ふちの余白 */
const THREE = 1012;
export interface EditorPanel {
  element: HTMLElement;
  load(dna: Dna): void;
  refresh(): void;
  /** 設計に使える幅を伝え、いまの配置を返す。room は右の一覧を除いた幅（広い・狭いの判断用）、shown は今あいている幅 */
  fit(room: number, shown: number): Arrange;
  /** サンプルのカードを押したのと同じ */
  pick(dna: Dna): void;
  /** 出していない設計の説明まで送る */
  showHeld(): void;
}
interface Options {
  /** 保存の中身。下書き・お気に入り・表示の選び方は、すべてここが元になる */
  saved: Saved;
  /** 保存できたら true */
  save: () => boolean;
  lab: () => Dna[];
  /** 卵・胎盤を使うため、出していない設計の名前 */
  held: () => string[];
  /** いまの世界の相手から、1口で得られる量 */
  larder: () => Larder;
  /** いまの世界の写しに放し、結果を数える */
  onTry: (dna: Dna, steps: number, progress: (rate: number) => void) => Promise<Trial[]>;
  onChange: (dna: Dna) => void;
  onStar: (dna: Dna) => void;
  onRelease: (dna: Dna, count: number) => void;
  /** 見積もりに使う環境と数え方。ソロでは、その面の環境とD2になる */
  rules: () => { params: LifeParams; weights: Weights };
  /** ソロのときだけ、決まった体数のボタンを1つ出す。通常は null */
  solo: () => { label: string; count: number; locked: boolean } | null;
  onClose: () => void;
  /** 横並び・縦並びが変わった */
  onArrange: () => void;
}

export function createEditor(o: Options): EditorPanel {
  const { saved } = o;
  let tool: CellKind | 'erase' = 'photo', dir: Dir = 0, mirror = false;
  /** 1つ戻すための控え。写して読み込んだときと全部消したときは、名前・色・比較元もまとめて戻す */
  let undo: { cells: DnaCell[]; all?: { draft: Dna; base: Dna | null } }[] = [];
  const cells = () => saved.draft.cells;
  const set = (next: DnaCell[]) => { o.onChange({ ...saved.draft, cells: next }); refresh(); };
  const remember = (all = false) => { undo.push({ cells: cells().map((c) => ({ ...c })), ...(all ? { all: { draft: saved.draft, base: saved.base } } : {}) }); if (undo.length > 60) undo.shift(); };
  const at = (x: number, y: number) => cells().find((c) => c.x === x && c.y === y);

  // 描いている範囲の左右を対にする。軸は、盤の中央
  const spots = (x: number, y: number): [number, number, boolean][] => {
    const mx = DNA_SIZE - 1 - x;
    return mirror && mx !== x ? [[x, y, false], [mx, y, true]] : [[x, y, false]];
  };
  const paint = (x: number, y: number, kind: CellKind | 'erase', d: Dir) => {
    let next = cells();
    for (const [sx, sy, flip] of spots(x, y)) {
      next = next.filter((c) => c.x !== sx || c.y !== sy);
      if (kind !== 'erase') next = [...next, { x: sx, y: sy, kind, dir: kind === 'motor' ? (flip && d % 2 ? ((4 - d) as Dir) : d) : 0 }];
    }
    // 卵と胎盤が混ざるなら、左右対称で置く分も含めて何も変えない。最後の1つを置きかえるのはよい
    if (isMixed(next) && !isMixed(cells())) {
      const old = CELLS[indexOfKind(modeOf(cells()) === LAYS ? 'egg' : 'womb')].label;
      clash.textContent = `${MIXED}。先に${old}を外してください`;
      drawing = null;
      if (undo.length && designKey(undo[undo.length - 1].cells) === designKey(cells())) undo.pop();
      return refresh();
    }
    clash.textContent = '';
    set(next);
  };
  const clash = h('p', { className: 'bad clash', aria: { live: 'polite' } });

  let drawing: CellKind | 'erase' | null = null;
  const board = h('div', { className: 'board', aria: { label: '設計の盤。押すか、なぞって細胞を置く', role: 'group' } });
  const squares = Array.from({ length: DNA_SIZE ** 2 }, (_, i) => {
    const x = i % DNA_SIZE, y = Math.floor(i / DNA_SIZE), c = h('canvas', { width: 44, height: 44 });
    const b = h('button', { type: 'button', className: 'sq', data: { i: String(i) } }, c);
    b.onclick = (e) => { if (e.detail === 0) press(x, y, false); }; // キーボードからの操作
    return b;
  });
  board.append(...squares);
  const press = (x: number, y: number, right: boolean) => {
    remember();
    const now = at(x, y);
    if (right || tool === 'erase') { drawing = 'erase'; return paint(x, y, 'erase', 0); }
    if (now?.kind === tool && tool === 'motor') { dir = ((now.dir + 1) % 4) as Dir; drawing = null; return paint(x, y, tool, dir); }
    if (now?.kind === tool) { drawing = 'erase'; return paint(x, y, 'erase', 0); }
    drawing = tool;
    paint(x, y, tool, dir);
  };
  const spot = (e: PointerEvent) => {
    const hit = (document.elementFromPoint(e.clientX, e.clientY)?.closest('.sq') as HTMLElement | null)?.dataset.i;
    return hit === undefined ? null : { x: Number(hit) % DNA_SIZE, y: Math.floor(Number(hit) / DNA_SIZE) };
  };
  board.onpointerdown = (e) => { const s = spot(e); if (s) { e.preventDefault(); board.setPointerCapture(e.pointerId); press(s.x, s.y, e.button === 2); } };
  board.onpointermove = (e) => {
    const s = drawing && spot(e);
    if (!s || !drawing || (drawing === 'erase' ? !at(s.x, s.y) : at(s.x, s.y)?.kind === drawing)) return;
    paint(s.x, s.y, drawing, dir);
  };
  board.onpointerup = board.onpointercancel = () => { drawing = null; };
  board.oncontextmenu = (e) => e.preventDefault();

  const about = h('p', { className: 'about' });
  const tools = [...shownCells().map((c) => c.kind), 'erase' as const].map((kind) => {
    const spec = kind === 'erase' ? null : CELLS[indexOfKind(kind)];
    const icon = h('canvas', { width: 36, height: 36 }), g = icon.getContext('2d')!;
    g.scale(36, 36);
    if (spec) { g.fillStyle = spec.color; g.fillRect(0, 0, 1, 1); drawMark(g, indexOfKind(spec.kind), 0.5, 0.5, 0); }
    else { g.strokeStyle = '#8d9aa3'; g.lineWidth = 0.07; g.strokeRect(0.1, 0.1, 0.8, 0.8); }
    const b = h('button', { type: 'button', className: 'tool', onclick: () => { tool = kind; refresh(); } }, icon, spec?.label ?? '消す');
    return { kind, b };
  });
  const breeding = h('p', { className: 'breeding' });
  const name = h('input', { type: 'text', maxLength: 16, className: 'name', aria: { label: 'DNAの名前' }, oninput: () => { o.onChange({ ...saved.draft, name: name.value || '名なし' }); stars(); } });
  const color = h('input', { type: 'color', aria: { label: 'DNAの色' }, oninput: () => { o.onChange({ ...saved.draft, color: color.value }); refresh(); } });
  const star = starButton(() => saved.draft);
  const role = h('span', { className: 'muted' });
  const living = h('dl', { className: 'living' });
  const child = h('div', { className: 'child' });
  const trialText = h('div', { className: 'trial', aria: { live: 'polite' } });
  let trialOf = '', trying = false, tried: Trial[] | null = null;
  const shape = () => JSON.stringify([saved.draft.cells, o.rules().params]);
  const attempt = async (steps: number) => {
    const mark = shape();
    trialOf = mark;
    trying = true;
    tried = null;
    refresh();
    const line = (s: string) => trialText.replaceChildren(h('p', {}, s));
    line('試しています… 0%');
    try {
      const r = await o.onTry(saved.draft, steps, (rate) => { if (trialOf === mark) line(`試しています… ${Math.round(rate * 100)}%`); });
      if (trialOf === mark) tried = r; // 下の refresh で表示する
    } catch { if (trialOf === mark) line('試せませんでした。もう一度押してください'); }
    trying = false;
    refresh();
  };
  const tryButton = h('button', { type: 'button', onclick: () => void attempt(TRIAL.steps) }, '今の世界で試す');
  const longButton = h('button', { type: 'button', title: '子が育って次の子を残すところまで見る。時間は3倍ほどかかる', onclick: () => void attempt(TRIAL.long) }, `長く試す（${TRIAL.long.toLocaleString()}ステップ）`);
  const showTrial = (list: Trial[]) => {
    const sum = (k: 'starved' | 'eaten' | 'aged' | 'births' | 'begun' | 'inside' | 'lost') => list.reduce((a, r) => a + r[k], 0), dead = sum('starved') + sum('eaten') + sum('aged');
    const rate = (k: 'starved' | 'eaten' | 'aged') => `${Math.round(sum(k) / dead * 100)}%`;
    trialText.replaceChildren(
      h('p', {}, `${list[0].steps.toLocaleString()}ステップ後（%はDNA占有率）`),
      h('ul', { className: 'runs' }, ...list.map((r) => { const v = dnaOf(r.cells, o.rules().weights); return h('li', {}, h('span', {}, `${r.placed}体→${r.left ? `${r.left}体` : '絶滅'}`), h('span', {}, `DNA量 ${dnaText(v)}`), h('b', {}, percent(percentOf(v, dnaOf(r.all, o.rules().weights))))); })),
      h('p', {}, dead ? `死因：餓死${rate('starved')}、食べられた${rate('eaten')}、寿命${rate('aged')}（のべ${dead}体）` : '1体も死にませんでした'),
      h('p', {}, sum('begun') ? `${modeOf(saved.draft.cells) === LAYS ? '産んだ卵' : '始めた妊娠'}：のべ${sum('begun')}。${modeOf(saved.draft.cells) === LAYS ? 'かえった' : '生まれた'}子 ${sum('births')}体、途中で失った ${sum('lost')}、まだ${modeOf(saved.draft.cells) === LAYS ? '卵の中' : 'おなかの中'} ${sum('inside')}` : modeOf(saved.draft.cells) === DIRECT ? `生まれた子：のべ${sum('births')}体` : `${modeOf(saved.draft.cells) === LAYS ? '産卵' : '妊娠'}は、1度も始まりませんでした`));
  };
  const notes = h('ul', { className: 'notes' });
  const undoButton = h('button', { type: 'button', onclick: () => { const last = undo.pop(); if (!last) return; clash.textContent = ''; if (last.all) { chosen = ''; saved.base = last.all.base; o.onChange(last.all.draft); refresh(); } else set(last.cells); } }, '1つ戻す');
  const mirrorBox = h('input', { type: 'checkbox', onchange: () => { mirror = mirrorBox.checked; } });
  const release = [1, 8, 20].map((n) => h('button', { type: 'button', className: n === 8 ? 'main' : '', onclick: () => o.onRelease(saved.draft, n) }, `${n}体`));
  const soloRelease = h('button', { type: 'button', className: 'main solo', hidden: true, onclick: () => o.onRelease(saved.draft, o.solo()!.count) });

  // ---- 星。押しても、カードの選択や読み込みは起こさない
  function starButton(of: () => Dna): HTMLButtonElement {
    return h('button', { type: 'button', className: 'star', onclick: (e) => { e.stopPropagation(); o.onStar(of()); refresh(); } });
  }
  const paintStar = (b: HTMLButtonElement, dna: Dna) => {
    const on = isFav(saved.favs, dna);
    b.textContent = on ? '★' : '☆';
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `${dna.name}を${on ? 'お気に入りから外す' : 'お気に入りに登録する'}`);
    b.title = on ? 'お気に入りから外す' : 'この形をお気に入りに残す';
  };
  const stars = () => { paintStar(star, saved.draft); for (const c of cards) paintStar(c.star, c.dna); };

  // ---- サンプルの棚
  const first = startersIn(findScenario('showcase')), lab = o.lab(); // 「はじまりの大地」の定義から作る
  let chosen = '', drawn = '', cards: { dna: Dna; star: HTMLButtonElement; pick: HTMLButtonElement }[] = [];
  const shelf = h('div', { className: 'shelf' }), shelfNote = h('p', { className: 'muted' });
  const SHELF: Record<Shelf, string> = { first: '初期生物', released: '放したDNA', fav: 'お気に入り' };
  const tabs = (Object.keys(SHELF) as Shelf[]).map((v) => ({ v, b: h('button', { type: 'button', className: 'seg', onclick: () => { saved.shelf = v; chosen = ''; o.save(); refresh(); } }, SHELF[v]) }));
  /** カードを押したら、すぐ下書きへ写す。写したばかりで何も変えていなければ、控えを増やさない */
  const use = (dna: Dna) => {
    const again = chosen === favKey(dna) && designKey(cells()) === designKey(dna.cells);
    chosen = favKey(dna);
    if (!again) load(dna);
    jump(editCol);
  };
  const showShelf = () => {
    const kind = presetOf(o.rules().weights), list = saved.shelf === 'first' ? [...first, ...lab] : saved.shelf === 'released' ? released(saved.mine) : saved.favs;
    for (const { v, b } of tabs) b.setAttribute('aria-pressed', String(v === saved.shelf));
    // 中身が同じなら作り直さず、押していた場所（フォーカス）を保つ
    const mark = JSON.stringify([saved.shelf, kind?.id, list.map((d) => [favKey(d), kind && d.bests?.[kind.id]])]);
    if (mark !== drawn) {
      drawn = mark;
      cards = list.map((dna) => {
        const best = saved.shelf === 'released' && kind ? dna.bests?.[kind.id] : undefined;
        return { dna, star: starButton(() => dna), pick: h('button', { type: 'button', className: 'card', onclick: () => use(dna) }, portrait(dna.cells, dna.color, 46, 'cell'), h('span', {}, dna.name), ...(best ? [h('small', { title: `数え方「${kind!.name}」での、DNA占有率の最高記録` }, `最高${percent(best)}`)] : [])) };
      });
      shelf.replaceChildren(...cards.map((c) => h('div', { className: 'card-box' }, c.pick, c.star)));
    }
    shelfNote.textContent = saved.shelf === 'first' ? '「はじまりの大地」に、はじめからいる生物です。' : saved.shelf === 'released' ? (list.length ? `新しい順に、${list.length}件まで出しています。` : 'まだありません。「世界へ放つ」で放すと、ここに残ります。') : list.length ? '登録したときの形のまま残ります。' : 'まだありません。名前の左の☆か、カードの☆を押すと登録できます。';
    const now = cards.find((c) => favKey(c.dna) === chosen);
    for (const c of cards) c.pick.setAttribute('aria-pressed', String(c === now));
    stars();
  };

  // ---- ステータス
  const chart = createChart(), figure = h('div'), legend = h('p', { className: 'key' }), food = h('p', { className: 'muted' });
  const dnaBig = h('b', { className: 'big' }), dnaDiff = h('em'), sizes = h('p');
  const kinds = ([['bar', '棒グラフ'], ['hex', '六角形']] as const).map(([v, label]) => ({ v, b: h('button', { type: 'button', className: 'seg', onclick: () => { saved.chart = v; o.save(); refresh(); } }, label) }));
  const quick = (['speed', 'endure', 'breed'] as const).map((id: AxisId) => { const label = h('dt'), value = h('dd'), old = h('small'); return { id, label, value, old, box: h('div', {}, label, value, old) }; });

  const refresh = () => {
    const d = saved.draft, t = traitsOf(d.cells, o.rules().params);
    const map = new Map(d.cells.map((c) => [c.y * DNA_SIZE + c.x, c])), plan = compile(d.cells), mode = plan.mode;
    const role2 = new Map<number, 'on' | 'off'>(); // はたらく組と、休んでいる生殖・卵・胎盤
    if (mode !== DIRECT) d.cells.forEach((c, i) => { if (c.kind === 'gonad') role2.set(c.y * DNA_SIZE + c.x, plan.ports.includes(i) ? 'on' : 'off'); if (c.kind === 'egg' || c.kind === 'womb') role2.set(c.y * DNA_SIZE + c.x, plan.organs.includes(i) ? 'on' : 'off'); });
    squares.forEach((b, i) => {
      const c = map.get(i), g = (b.firstElementChild as HTMLCanvasElement).getContext('2d')!;
      g.setTransform(44, 0, 0, 44, 0, 0);
      g.clearRect(0, 0, 1, 1);
      if (c) { g.fillStyle = CELLS[indexOfKind(c.kind)].color; g.fillRect(0, 0, 1, 1); drawMark(g, indexOfKind(c.kind), 0.5, 0.5, c.dir); }
      const mark = role2.get(i);
      b.classList.toggle('paired', mark === 'on');
      b.classList.toggle('idle', mark === 'off');
      b.setAttribute('aria-label', `${i % DNA_SIZE + 1}列${Math.floor(i / DNA_SIZE) + 1}行 ${c ? CELLS[indexOfKind(c.kind)].label : '空き'}${mark === 'off' ? '（休み）' : ''}`);
    });
    for (const { kind, b } of tools) {
      b.setAttribute('aria-pressed', String(kind === tool));
      const other = kind === 'egg' ? mode === BEARS : kind === 'womb' ? mode === LAYS : false;
      b.classList.toggle('off', other); // 最後の1つを置きかえられるよう、選ぶことはできる
      b.title = other ? `${MIXED}。先に${kind === 'egg' ? '胎盤' : '卵'}を外してください。残り1つなら、そのマスを押すと置きかわります` : '';
    }
    const gonads = d.cells.filter((c) => c.kind === 'gonad').length, open = openOf(plan, GONAD).length;
    breeding.hidden = !FEATURES.brood || (!gonads && mode === DIRECT);
    breeding.replaceChildren(h('b', {}, `繁殖：${MODE_NAME[mode]}`), h('span', {}, isMixed(d.cells) ? MIXED : mode === DIRECT ? (open ? `はたらく生殖細胞 ${open}個。となりに卵か胎盤を置くと、産み方が変わります` : 'はたらく生殖細胞がありません')
      : plan.vents ? `はたらく生殖細胞 ${plan.vents}/${gonads}個（盤の明るい枠）${mode === BEARS ? `、同時に育てられる子 ${plan.organs.length}体` : ''}` : `${mode === LAYS ? '卵' : '胎盤'}を、外に面した生殖細胞のとなりに置いてください`));
    about.textContent = tool === 'erase' ? '押すか、なぞって消します。右クリックでも消えます。' : `${CELLS[indexOfKind(tool)].label}（DNA量 ${o.rules().weights[tool]}点）：${tool === 'motor' ? '矢印の方向へ体を押す。置いたあとに押すと向きが変わる。1つもなければ、地面に根を張る' : CELLS[indexOfKind(tool)].about}`;
    about.title = about.textContent;
    const tally = tallyCells(d.cells), full = dnaOf(tally, o.rules().weights), body = compile(d.cells);
    const born = t.errors.length || !body.vents ? null : dnaOf(tallyCells([...body.order.slice(0, body.mode === LAYS ? body.hatch : body.mode === BEARS ? body.n : body.seed)].map((i) => d.cells[i])), o.rules().weights);
    if (document.activeElement !== name) name.value = d.name;
    color.value = d.color;
    role.textContent = `${t.role}・${t.size}細胞`;
    // 比較元と下書きは、同じ設定・同じ係数で計算する
    const base = saved.base && designKey(saved.base.cells) !== designKey(d.cells) ? saved.base : null;
    const axes = axesOf(d.cells, o.rules().params, o.rules().weights), was = base && axesOf(base.cells, o.rules().params, o.rules().weights), oldDna = base && dnaOf(tallyCells(base.cells), o.rules().weights);
    for (const q of quick) { const i = axes.findIndex((a) => a.id === q.id), a = axes[i], b = was?.[i]; q.label.textContent = a.label; q.value.textContent = gradeText(a); q.old.textContent = a.why || (b && changeOf(a, b) ? a.short.replace('約', '').replace(/[\d.,]+/, (v) => `${b.short.match(/[\d.,]+/)?.[0] ?? '—'}→${v}`) : a.short); q.box.title = a.note; }
    figure.replaceChildren(portrait(d.cells, d.color, 96, 'cell', true));
    dnaBig.textContent = d.cells.length ? dnaText(full) : '—';
    dnaDiff.textContent = oldDna === null || !d.cells.length || dnaText(oldDna) === dnaText(full) ? '' : `${full > oldDna ? '+' : '−'}${dnaText(Math.abs(full - oldDna))}`;
    const baby = forecast(d.cells, o.rules().params, o.larder()).child;
    sizes.textContent = `出生時 ${baby ? `${baby.cells.length}細胞` : '—'}／成体 ${t.size}細胞`;
    chart.draw(axes, was, saved.chart);
    for (const k of kinds) k.b.setAttribute('aria-pressed', String(k.v === saved.chart));
    legend.replaceChildren(h('span', {}, h('i', { className: 'k-now' }), 'いまの設計'), ...(base ? [h('span', {}, h('i', { className: saved.chart === 'bar' ? 'k-line' : 'k-dash' }), `元の設計（${base.name}）`)] : []));
    const mouths = ([['graze', '採餌', '根を張った生命'], ['fang', '捕食', '動く生命と、動物の死骸'], ['rot', '分解', '死骸と枯れた植物']] as const).map(([k, label, eats]) => [d.cells.filter((c) => c.kind === k).length, label, eats] as const).filter(([n]) => n);
    food.textContent = `口の内訳：${mouths.map(([n, label, eats]) => `${label}${n}（${eats}）`).join('、') || 'なし'}${d.cells.some((c) => c.kind === 'photo') ? '。光合成でも稼ぐ' : ''}`;
    const row = (k: string, v: string, title: string) => h('div', { title }, h('dt', {}, k), h('dd', {}, v));
    const f = forecast(d.cells, o.rules().params, o.larder()), steps = (v: number) => `約${Math.round(v)}ステップ`;
    const FROM = { plant: '植物の食事', meat: '動物の食事', corpse: '死骸の食事' };
    living.replaceChildren(
      row('出生時のDNA量', born === null ? '産めない' : dnaText(born), '生まれたばかりの子1体のDNA量'),
      row('DNA密度', d.cells.length ? dnaText(full / d.cells.length) : '—', '成体の、1細胞あたりのDNA量の平均'),
      row('見える距離', t.sight ? `${t.sight.toFixed(0)}マス` : 'なし', '外が見えている感覚細胞の数で伸びる'),
      row('子を産む費用', t.birth.toFixed(0), mode === BEARS ? '妊娠中に、親が少しずつ払う合計' : mode === LAYS ? '産卵のときに、親がまとめて払う' : '小さく生まれ、エネルギーを使って設計どおりの体に育つ'),
      row('100ステップの消費', (f.use * 100).toFixed(1), '維持費と、歩き続けたときの移動の費用'),
      row('貯蔵容量', t.capacity.toFixed(0), '成体がためられるエネルギーの上限'),
      row('殻の数', `${d.cells.filter((c) => c.kind === 'shell').length}個`, 'どこを守るかは、置く場所で変わる'),
      ...(f.child ? [row(f.brood?.mode === BEARS ? '妊娠中に耐える' : '産んだ直後に耐える', `${steps(f.parent)}〜`, '子を産むと、ためた分が減る。いちばん少ない場合の値')] : []),
      ...(f.light === null ? [] : [row('光だけで暮らすには', f.light > 1 ? '光が足りない' : `明るい場所の${Math.ceil(f.light * 100)}%`, 'いちばん明るく、すいた場所の光に対する割合。混み合うと光は減る')]),
      ...f.meals.map((m) => row(FROM[m.kind], m.need === null ? '今の世界に相手がいない' : m.need > m.max ? `${m.need.toFixed(1)}口必要、最大${m.max.toFixed(1)}口で不足` : `${m.need.toFixed(1)}口（最大${m.max.toFixed(1)}口）`, '100ステップあたり、消費をまかなうのに要る口数。最大は、休みなくかじり続けた場合')));
    if (f.brood) {
      const q = f.brood, cap = t.capacity, eggs = q.mode === LAYS;
      living.append(
        row(eggs ? '産卵の費用（まとめて）' : '妊娠の費用（少しずつ）', q.total.toFixed(0), eggs ? '体・卵黄・卵殻の合計。産むときに一度だけ払う' : '体を作る分・維持費・子に持たせる分の合計。ゆとりがある間だけ払う'),
        row(eggs ? '産卵に要る残量' : '妊娠を始める残量', q.short ? `あと${Math.ceil(q.short)}足りない` : `${Math.ceil(q.start)}/${cap.toFixed(0)}`, '親に残す分を含む。足りなければ、貯蔵などを足す'),
        row('払ったあとの親', eggs ? `${q.after[1].toFixed(0)}〜${q.after[0].toFixed(0)}` : `${q.after[1].toFixed(0)}より下へは払わない`, 'ためられる量に対する一定の割合は、必ず手元に残す。維持費は別にかかる'),
        row(eggs ? 'かえるまで' : '生まれるまで', `${eggs ? '' : '早くて'}${steps(q.time)}`, eggs ? '親がいなくても育つ' : '親のエネルギーが足りないと、止まって待つ'));
    }
    const c = f.child;
    child.hidden = !c;
    if (c) {
      // 1口が大きい食事で数える。光だけの設計は、量だけを出す
      const meal = f.meals.filter((m) => m.gain > 0).sort((a, b) => b.gain - a.gain)[0];
      const amount = (v: number) => (v <= 0 ? '不要' : `${v.toFixed(0)}${meal ? `（${{ plant: '植物', meat: '動物', corpse: '死骸' }[meal.kind]}で約${Math.ceil(v / meal.gain)}口）` : ''}`);
      child.replaceChildren(h('h3', {}, mode === LAYS ? 'かえった子' : '生まれた子'), h('div', { className: 'birth' }, portrait(d.cells, d.color, 92, 'cell', true, c.cells), h('dl', { className: 'living' },
        row(mode === LAYS ? 'かえる大きさ' : '生まれる大きさ', `${c.cells.length}/${t.size}細胞`, mode === BEARS ? 'すべての細胞がそろった、大人の体で生まれる' : mode === LAYS ? 'はっきり見える細胞だけを持ってかえる。設計の約半分まで、卵の中で育つ' : 'はっきり見える細胞だけを持って生まれる。生殖細胞の近くから順に、全種類がそろうまで選ばれる'),
        row('食べずに耐える', steps(c.lasts), 'この間に食べられないと餓死する'),
        ...(t.speed ? [row('速さ', `${c.speed.toFixed(2)}マス`, '生まれたときの体での速さ')] : []),
        ...(c.cells.length < t.size ? [row('育ち始める', amount(c.first), '最初の細胞を作るまでに得るエネルギー。その間の消費は含まない'), row('育ちきる', amount(c.full), '大人になるまでに得るエネルギーの合計。その間の消費は含まない')] : []))));
    }
    longButton.disabled = tryButton.disabled = trying || t.errors.length > 0;
    if (trialOf !== shape()) { trialOf = ''; tried = null; trialText.replaceChildren(); } else if (tried) showTrial(tried);
    notes.replaceChildren(...t.errors.map((x) => h('li', { className: 'bad' }, x)), ...t.warnings.map((x) => h('li', {}, x)));
    const solo = o.solo();
    for (const b of release) { b.disabled = t.errors.length > 0; b.hidden = !!solo; }
    soloRelease.hidden = !solo;
    soloRelease.textContent = solo ? solo.locked ? '挑戦中は、追加で放せない' : solo.label : '';
    soloRelease.disabled = t.errors.length > 0 || !!solo?.locked;
    undoButton.disabled = !undo.length;
    showShelf();
  };
  const load = (dna: Dna) => {
    remember(true);
    saved.base = { name: dna.name, color: dna.color, cells: dna.cells.map((c) => ({ ...c })) };
    o.onChange({ name: dna.mine ? dna.name : `${dna.name}改`.slice(0, 16), color: dna.mine ? dna.color : saved.draft.color, cells: dna.cells.map((c) => ({ ...c })), mine: true });
    clash.textContent = '';
    refresh();
  };

  // ---- 3つの欄。配置はクラスだけで変え、中身は作り直さない
  const icon = (row: boolean) => { const i = h('i', { className: `lay ${row ? 'lay-row' : 'lay-col'}`, ariaHidden: 'true' }); i.append(h('i'), h('i'), h('i')); return i; };
  let room: Room = 'wide', width = Infinity;
  const arrange = (): Arrange => saved.arrange[room] ?? (room === 'wide' ? 'row' : 'column');
  const lays = (['row', 'column'] as const).map((v) => ({ v, b: h('button', { type: 'button', className: 'seg', onclick: () => { saved.arrange[room] = v; o.save(); showLayout(); o.onArrange(); } }, icon(v === 'row'), v === 'row' ? '横並び' : '縦並び') }));
  const showLayout = () => {
    const now = arrange();
    element.classList.toggle('row3', now === 'row');
    element.classList.toggle('whole', now === 'row' && width >= THREE); // 3欄とも見えていれば、移動のボタンは要らない
    for (const { v, b } of lays) b.setAttribute('aria-pressed', String(v === now));
  };
  const jump = (to: HTMLElement) => {
    if (element.classList.contains('whole')) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, a = cols.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (arrange() === 'row') to.scrollTop = 0;
    cols.scrollTo({ left: cols.scrollLeft + b.left - a.left - 12, top: cols.scrollTop + b.top - a.top, behavior: calm ? 'auto' : 'smooth' });
  };
  const held = o.held();
  const heldBox = h('p', { className: 'muted', hidden: !held.length }, `卵・胎盤を使う設計は、この版では使えないため出していません（${held.join('、')}）。元のデータは消さずに残してあり、第11回の版で開けます。`);
  const editCol = h('section', { className: 'col edit', aria: { label: '編集' } }, h('div', { className: 'head' }, h('h3', {}, '編集'), role),
    h('div', { className: 'line who-line' }, star, name, color),
    h('div', { className: 'tools' }, ...tools.map((t) => t.b)), about, board, clash, breeding,
    h('dl', { className: 'quick' }, ...quick.map((q) => q.box)),
    h('div', { className: 'line' }, undoButton, h('button', { type: 'button', title: '空の盤から作り始める。1つ戻すで取り消せる', onclick: () => { if (!cells().length) return; remember(true); saved.base = null; set([]); } }, '全部消す'), h('label', {}, mirrorBox, '左右対称'),
      h('button', { type: 'button', className: 'jump', onclick: () => jump(statCol) }, 'グラフへ')),
    notes,
    h('div', { className: 'line' }, tryButton, longButton), trialText,
    h('p', { className: 'muted' }, `試すと、今の世界の写しで、${TRIAL.spots}か所へ${TRIAL.each}体ずつ放す試しを${TRIAL.runs}回行います。今の世界は変わりません。`),
    h('div', { className: 'release' }, h('span', {}, '世界へ放つ'), ...release, soloRelease));
  const statCol = h('section', { className: 'col', aria: { label: 'ステータス' } }, h('h3', {}, 'ステータス'),
    h('div', { className: 'sum' }, figure, h('div', {}, h('small', {}, '成体1体のDNA量'), h('p', {}, dnaBig, dnaDiff), sizes)),
    h('div', { className: 'segs', role: 'group', aria: { label: 'グラフの形' } }, ...kinds.map((k) => k.b)), chart.element, legend, food,
    h('h4', {}, '暮らしの見積もり'), living, child,
    h('p', { className: 'muted' }, '食事は100ステップあたりの目安です。見つけやすさや、食べられる危険は含みません。'),
    h('button', { type: 'button', className: 'jump', onclick: () => jump(editCol) }, '編集へ戻る'));
  const shelfCol = h('section', { className: 'col', aria: { label: 'サンプルから作る' } }, h('h3', {}, 'サンプルから作る'),
    h('div', { className: 'segs', role: 'group', aria: { label: 'サンプルの種類' } }, ...tabs.map((t) => t.b)), shelfNote, shelf, heldBox,
    h('p', { className: 'muted' }, 'カードを押すと、すぐ編集に写します。前の下書きには「1つ戻す」で戻れます。'));
  const cols = h('div', { className: 'cols' }, editCol, statCol, shelfCol);
  const element = h('aside', { className: 'panel editor', hidden: true, aria: { label: '生命の設計' } },
    h('header', {}, h('h2', {}, '生命を設計する'), h('div', { className: 'segs', role: 'group', aria: { label: '3つの欄の並べ方' } }, ...lays.map((l) => l.b)), h('button', { type: 'button', className: 'shut', onclick: o.onClose, aria: { label: '設計を閉じる' } }, '閉じる')), cols);
  refresh();
  return {
    element, refresh,
    load: (dna) => { load(dna); jump(editCol); },
    pick: (dna) => { use(dna); jump(editCol); },
    fit: (w, shown) => { width = shown; room = w >= THREE ? 'wide' : 'narrow'; showLayout(); return arrange(); },
    showHeld: () => jump(shelfCol),
  };
}
