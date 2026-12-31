import type { Dir } from '../sim/geometry.ts';
import { CELLS, indexOfKind, type CellKind } from '../life/cells.ts';
import { DNA_SIZE, traitsOf, type Dna, type DnaCell } from '../life/dna.ts';
import { forecast, TRIAL, type Larder, type Trial } from '../life/forecast.ts';
import type { LifeParams } from '../life/params.ts';
import { SAMPLES } from '../life/samples.ts';
import { h } from '../ui/dom.ts';
import { portrait } from './parts.ts';
import { drawMark } from './view.ts';

export interface EditorPanel { element: HTMLElement; load(dna: Dna, asNew?: boolean): void; refresh(): void }
interface Options {
  params: () => LifeParams;
  draft: () => Dna;
  mine: () => Dna[];
  lab: () => Dna[];
  /** いまの世界の相手から、1口で得られる量 */
  larder: () => Larder;
  /** いまの世界の写しに放し、結果を数える */
  onTry: (dna: Dna, progress: (rate: number) => void) => Promise<Trial[]>;
  onChange: (dna: Dna) => void;
  onRelease: (dna: Dna, count: number) => void;
  onForget: (index: number) => void;
  onClose: () => void;
}

export function createEditor(o: Options): EditorPanel {
  let tool: CellKind | 'erase' = 'photo', dir: Dir = 0, mirror = true;
  let undo: DnaCell[][] = [];
  const cells = () => o.draft().cells;
  const set = (next: DnaCell[]) => { o.onChange({ ...o.draft(), cells: next }); refresh(); };
  const remember = () => { undo.push(cells().map((c) => ({ ...c }))); if (undo.length > 60) undo.shift(); };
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
    set(next);
  };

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
  const tools = [...CELLS.map((c) => c.kind), 'erase' as const].map((kind) => {
    const spec = kind === 'erase' ? null : CELLS[indexOfKind(kind)];
    const icon = h('canvas', { width: 36, height: 36 }), g = icon.getContext('2d')!;
    g.scale(36, 36);
    if (spec) { g.fillStyle = spec.color; g.fillRect(0, 0, 1, 1); drawMark(g, indexOfKind(spec.kind), 0.5, 0.5, 0); }
    else { g.strokeStyle = '#8d9aa3'; g.lineWidth = 0.07; g.strokeRect(0.1, 0.1, 0.8, 0.8); }
    const b = h('button', { type: 'button', className: 'tool', onclick: () => { tool = kind; refresh(); } }, icon, spec?.label ?? '消す');
    return { kind, b };
  });
  const name = h('input', { type: 'text', maxLength: 16, className: 'name', aria: { label: 'DNAの名前' }, oninput: () => o.onChange({ ...o.draft(), name: name.value || '名なし' }) });
  const color = h('input', { type: 'color', aria: { label: 'DNAの色' }, oninput: () => { o.onChange({ ...o.draft(), color: color.value }); } });
  const role = h('strong');
  const numbers = h('dl', { className: 'traits' });
  const living = h('dl', { className: 'living' });
  const child = h('div', { className: 'child' });
  const trialText = h('div', { className: 'trial', aria: { live: 'polite' } });
  let trialOf = '', trying = false;
  const shape = () => JSON.stringify([o.draft().cells, o.params()]);
  const tryButton = h('button', { type: 'button', onclick: async () => {
    const mark = shape();
    trialOf = mark;
    trying = true;
    refresh();
    const line = (s: string) => trialText.replaceChildren(h('p', {}, s));
    line('試しています… 0%');
    try {
      const r = await o.onTry(o.draft(), (rate) => { if (trialOf === mark) line(`試しています… ${Math.round(rate * 100)}%`); });
      if (trialOf === mark) showTrial(r);
    } catch { if (trialOf === mark) line('試せませんでした。もう一度押してください'); }
    trying = false;
    refresh();
  } }, '今の世界で試す');
  const showTrial = (list: Trial[]) => {
    const sum = (k: keyof Trial) => list.reduce((a, r) => a + r[k], 0), dead = sum('starved') + sum('eaten') + sum('aged');
    const rate = (k: keyof Trial) => `${Math.round(sum(k) / dead * 100)}%`;
    trialText.replaceChildren(
      h('p', {}, `${TRIAL.steps}ステップ後：${list.map((r) => `${r.placed}体→${r.left ? `${r.left}体` : '絶滅'}`).join('、')}`),
      h('p', {}, dead ? `死因：餓死${rate('starved')}、食べられた${rate('eaten')}、寿命${rate('aged')}（のべ${dead}体）` : '1体も死にませんでした'),
      h('p', {}, `生まれた子：のべ${sum('births')}体`));
  };
  const notes = h('ul', { className: 'notes' });
  const undoButton = h('button', { type: 'button', onclick: () => { const last = undo.pop(); if (last) set(last); } }, '1つ戻す');
  const mirrorBox = h('input', { type: 'checkbox', checked: true, onchange: () => { mirror = mirrorBox.checked; } });
  const release = [1, 8, 20].map((n) => h('button', { type: 'button', className: n === 8 ? 'main' : '', onclick: () => o.onRelease(o.draft(), n) }, `${n}体`));
  const samples = h('div', { className: 'shelf' });
  const mine = h('div', { className: 'shelf' });
  const mineBox = h('section', {}, h('h3', {}, 'これまでに放したDNA（数字は占有率の最高記録）'), mine);

  const card = (dna: Dna, note: string, onForget?: () => void) => {
    const b = h('button', { type: 'button', className: 'card', title: note, onclick: () => load(dna) }, portrait(dna.cells, dna.color, 40, 'cell'), h('span', {}, dna.name), ...(dna.best ? [h('small', {}, `最高${dna.best.toFixed(1)}%`)] : []));
    if (!onForget) return b;
    return h('div', { className: 'card-box' }, b, h('button', { type: 'button', className: 'forget', aria: { label: `${dna.name}を一覧から外す` }, onclick: onForget }, '×'));
  };

  const refresh = () => {
    const d = o.draft(), t = traitsOf(d.cells, o.params());
    const map = new Map(d.cells.map((c) => [c.y * DNA_SIZE + c.x, c]));
    squares.forEach((b, i) => {
      const c = map.get(i), g = (b.firstElementChild as HTMLCanvasElement).getContext('2d')!;
      g.setTransform(44, 0, 0, 44, 0, 0);
      g.clearRect(0, 0, 1, 1);
      if (c) { g.fillStyle = CELLS[indexOfKind(c.kind)].color; g.fillRect(0, 0, 1, 1); drawMark(g, indexOfKind(c.kind), 0.5, 0.5, c.dir); }
      b.setAttribute('aria-label', `${i % DNA_SIZE + 1}列${Math.floor(i / DNA_SIZE) + 1}行 ${c ? CELLS[indexOfKind(c.kind)].label : '空き'}`);
    });
    for (const { kind, b } of tools) b.setAttribute('aria-pressed', String(kind === tool));
    about.textContent = tool === 'erase' ? '押すか、なぞって消します。右クリックでも消えます。' : `${CELLS[indexOfKind(tool)].label}：${CELLS[indexOfKind(tool)].about}${tool === 'motor' ? '。置いたあとに押すと向きが変わります' : ''}`;
    if (document.activeElement !== name) name.value = d.name;
    color.value = d.color;
    role.textContent = t.role;
    const row = (k: string, v: string, title: string) => h('div', { title }, h('dt', {}, k), h('dd', {}, v));
    numbers.replaceChildren(
      row('大きさ', `${t.size}細胞`, '大きいほど食べ尽くされにくく、長生きする。産む間隔は長くなる'),
      row('速さ', t.speed ? `${t.speed.toFixed(2)}マス` : '動かない', '1ステップに進むマスの数'),
      row('ためられる量', t.capacity.toFixed(0), 'これを消費で割ると、食べずに耐えられる長さになる'),
      row('子を産む費用', t.birth.toFixed(0), '小さく生まれ、エネルギーを使って設計どおりの体に育つ'),
      row('見える距離', t.sight ? `${t.sight.toFixed(0)}マス` : 'なし', '外が見えている感覚細胞の数で伸びる。それぞれの感覚細胞の位置から測る'));
    const f = forecast(d.cells, o.params(), o.larder()), steps = (v: number) => `約${Math.round(v)}ステップ`;
    const FROM = { plant: '植物の食事', meat: '動物の食事', corpse: '死骸の食事' };
    living.replaceChildren(
      row('1ステップの消費', f.use.toFixed(2), '維持費と、歩き続けたときの移動の費用'),
      row('大人が食べずに耐える', steps(f.adult), '満腹から0になるまで'),
      ...(f.child ? [row('産んだ直後に耐える', `${steps(f.parent)}〜`, '子を産むと、ためた分が減る。いちばん少ない場合の値')] : []),
      ...(f.light === null ? [] : [row('光だけで暮らすには', f.light > 1 ? '光が足りない' : `明るい場所の${Math.ceil(f.light * 100)}%`, 'いちばん明るく、すいた場所の光に対する割合。混み合うと光は減る')]),
      ...f.meals.map((m) => row(FROM[m.kind], m.need === null ? '今の世界に相手がいない' : m.need > m.max ? `${m.need.toFixed(1)}口必要、最大${m.max.toFixed(1)}口で不足` : `${m.need.toFixed(1)}口（最大${m.max.toFixed(1)}口）`, '100ステップあたり、消費をまかなうのに要る口数。最大は、休みなくかじり続けた場合')));
    const c = f.child;
    child.hidden = !c;
    if (c) {
      // 1口が大きい食事で数える。光だけの設計は、量だけを出す
      const meal = f.meals.filter((m) => m.gain > 0).sort((a, b) => b.gain - a.gain)[0];
      const amount = (v: number) => (v <= 0 ? '不要' : `${v.toFixed(0)}${meal ? `（${{ plant: '植物', meat: '動物', corpse: '死骸' }[meal.kind]}で約${Math.ceil(v / meal.gain)}口）` : ''}`);
      child.replaceChildren(h('h3', {}, '生まれた子'), h('div', { className: 'birth' }, portrait(d.cells, d.color, 92, 'cell', true, c.cells), h('dl', { className: 'living' },
        row('生まれる大きさ', `${c.cells.length}/${t.size}細胞`, 'はっきり見える細胞だけを持って生まれる。生殖細胞の近くから順に、全種類がそろうまで選ばれる'),
        row('食べずに耐える', steps(c.lasts), 'この間に食べられないと餓死する'),
        ...(t.speed ? [row('速さ', `${c.speed.toFixed(2)}マス`, '生まれたときの体での速さ')] : []),
        ...(c.cells.length < t.size ? [row('育ち始める', amount(c.first), '最初の細胞を作るまでに得るエネルギー。その間の消費は含まない'), row('育ちきる', amount(c.full), '大人になるまでに得るエネルギーの合計。その間の消費は含まない')] : []))));
    }
    tryButton.disabled = trying || t.errors.length > 0;
    if (trialOf !== shape()) { trialOf = ''; trialText.replaceChildren(); }
    notes.replaceChildren(...t.errors.map((x) => h('li', { className: 'bad' }, x)), ...t.warnings.map((x) => h('li', {}, x)));
    for (const b of release) b.disabled = t.errors.length > 0;
    undoButton.disabled = !undo.length;
    mine.replaceChildren(...o.mine().map((m, i) => card(m, '読み込んで改造する', () => { o.onForget(i); refresh(); })).reverse());
    mineBox.hidden = !o.mine().length;
  };
  const load = (dna: Dna) => {
    remember();
    o.onChange({ name: dna.mine ? dna.name : `${dna.name}改`.slice(0, 16), color: dna.mine ? dna.color : o.draft().color, cells: dna.cells.map((c) => ({ ...c })), mine: true });
    refresh();
  };
  samples.append(...SAMPLES.map((s) => card(s, s.note)));
  const labBox = h('div', { className: 'shelf' });
  const labSection = h('section', {}, h('h3', {}, '実験室の設計'), labBox);
  const lab = o.lab();
  labBox.append(...lab.map((d) => card(d, '口は採餌と捕食を交互に、防御は殻に置きかえて読み込む')));
  labSection.hidden = !lab.length;

  const element = h('aside', { className: 'panel editor', hidden: true, aria: { label: '生命の設計' } },
    h('header', {}, h('h2', {}, '生命を設計する'), h('button', { type: 'button', onclick: o.onClose, aria: { label: '設計を閉じる' } }, '閉じる')),
    h('div', { className: 'line' }, name, color, role),
    h('div', { className: 'tools' }, ...tools.map((t) => t.b)), about, board,
    h('div', { className: 'line' }, undoButton, h('button', { type: 'button', onclick: () => { remember(); set([]); } }, '全部消す'), h('label', {}, mirrorBox, '左右対称に置く')),
    notes,
    h('div', { className: 'release' }, h('span', {}, '世界へ放つ'), ...release),
    h('section', { className: 'outlook' }, h('h3', {}, '食べていけるか'), living, child,
      h('p', { className: 'muted' }, '食事は100ステップあたりの目安です。見つけやすさや、食べられる危険は含みません。'),
      tryButton, trialText,
      h('p', { className: 'muted' }, `今の世界の写しで、${TRIAL.spots}か所へ${TRIAL.each}体ずつ放す試しを${TRIAL.runs}回行います。今の世界は変わりません。`)),
    numbers,
    h('section', {}, h('h3', {}, 'サンプルから作る'), samples), mineBox, labSection);
  refresh();
  return { element, load, refresh };
}
