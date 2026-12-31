import './style.css';
import { CELLS, KINDS } from '../life/cells.ts';
import { traitsOf, type Dna } from '../life/dna.ts';
import { larderOf, type Trial } from '../life/forecast.ts';
import { cleanParams, LIFE_SPECS } from '../life/params.ts';
import { findSample } from '../life/samples.ts';
import { buildWorld, findScenario, SCENARIOS } from '../life/scenarios.ts';
import { openSnapshot, takeSnapshot } from '../life/snapshot.ts';
import { place, stepWorld, type LifeWorld, type Species } from '../life/world.ts';
import { h } from '../ui/dom.ts';
import { createEditor } from './editor.ts';
import { CAUSE, portrait, SOURCE, spark, story, top } from './parts.ts';
import { advice, rules, TOPICS, type Topic } from './rules.ts';
import { labDesigns, loadSaved, save } from './store.ts';
import { getWorld, putWorld } from './vault.ts';
import { View } from './view.ts';

const hopper = findSample('hopper');
const saved = loadSaved({ name: 'わたしの生命', color: '#ffffff', cells: hopper.cells.map((c) => ({ ...c })), mine: true });
let world: LifeWorld, playing = true, focus: number | null = null, followId: number | null = null;
let carry = 0, last = performance.now(), actual = 0, behind = false;
let release: { dna: Dna; count: number } | null = null;
let pointer: { x: number; y: number } | null = null;
let seenEvents = 0;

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
const topBar = h('header', { className: 'top' },
  h('div', { className: 'title' }, worldName, clock, notice),
  h('nav', {}, sideToggle, button('ルール', () => openRules()), button('世界を選ぶ', () => openWorlds()), h('a', { href: './lab.html', className: 'button' }, '実験室')));

// ---- 下：再生と見え方
const play = button('', () => { playing = !playing; sync(); }, 'play');
const speeds = SPEEDS.map(([v, label]) => button(label, () => { saved.speed = v; playing = true; save(saved); sync(); }, 'seg', `1秒に${v}ステップ`));
const one = button('1歩', () => { playing = false; advance(1); sync(); }, '', '1ステップだけ進める');
const paints = ([['dna', 'DNAの色'], ['cell', '細胞の色']] as const).map(([v, label]) => button(label, () => { saved.paint = v; save(saved); sync(); renderSide(); }, 'seg'));
const design = button('生命を設計する', () => toggleEditor(), 'main');
const dock = h('div', { className: 'dock' },
  h('div', { className: 'group' }, play, one), h('div', { className: 'group segs' }, ...speeds),
  h('div', { className: 'group' }, button('−', () => zoom(1 / 1.5), '', '縮小'), button('＋', () => zoom(1.5), '', '拡大'), button('全体', () => { followId = null; view.fit(); }, '', '世界全体を見る')),
  h('div', { className: 'group segs' }, ...paints), design);
const legend = h('div', { className: 'legend' }, ...CELLS.map((c) => { const i = h('i'); i.style.background = c.color; return h('span', { title: c.about }, i, c.label); }));

// ---- 右：暮らしているDNA
const side = h('aside', { className: 'panel side', aria: { label: '世界のDNA' } });

const editor = createEditor({
  params: () => saved.params, draft: () => saved.draft, mine: () => saved.mine, lab: labDesigns,
  larder: () => (world ? larderOf(world) : { plant: 0, meat: 0, corpse: 0 }), // 起動の途中は、まだ世界がない
  onTry: tryDna,
  onChange: (dna) => { saved.draft = dna; save(saved); },
  onForget: (i) => { saved.mine.splice(i, 1); save(saved); },
  onRelease: (dna, count) => {
    if (innerWidth < 900) toggleEditor(false); // 閉じると投入待ちも消えるので、先に閉じる
    release = { dna: uniqueName(dna), count };
    canvas.focus();
    hint.textContent = `世界を押した場所に「${release.dna.name}」を${count}体放します。Escでやめる`;
    hint.hidden = false;
    sync();
  },
  onClose: () => toggleEditor(false),
});

/** 別の計算役（Worker）で試すので、その間も世界は動き続ける。 */
function tryDna(dna: Dna, progress: (rate: number) => void): Promise<Trial[]> {
  const worker = new Worker(new URL('./trial.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Trial[]>((done, fail) => {
    worker.onmessage = (e: MessageEvent<{ progress?: number; results?: Trial[] }>) => { if (e.data.results) done(e.data.results); else progress(e.data.progress ?? 0); };
    worker.onerror = fail;
    worker.postMessage({ snapshot: takeSnapshot(world), dna: { ...dna, cells: dna.cells } });
  }).finally(() => worker.terminate());
}

/** 同じ名前で違う設計のDNAがあれば、番号を付けて区別する。前の版の記録を残して比べられる。 */
function uniqueName(dna: Dna): Dna {
  const key = (d: Dna) => JSON.stringify([...d.cells].sort((a, b) => a.y - b.y || a.x - b.x).map((c) => [c.x, c.y, c.kind, c.kind === 'motor' ? c.dir : 0]));
  const known = [...saved.mine, ...world.species];
  const stem = dna.name.replace(/ \d+$/, '').slice(0, 13);
  for (let n = 1; ; n++) {
    const name = n === 1 ? dna.name : `${stem} ${n}`, other = known.filter((d) => d.name === name);
    if (other.every((d) => key(d) === key(dna) && d.mine)) return { ...dna, name, mine: true };
  }
}

function toggleEditor(open = editor.element.hidden): void {
  editor.element.hidden = !open;
  if (open) editor.refresh();
  else cancelRelease();
  layout();
  sync();
}
function cancelRelease(): void { release = null; hint.hidden = true; }

function releaseAt(px: number, py: number): void {
  if (!release) return;
  const { dna, count } = release, p = view.toWorld(px, py);
  if (p.x < 0 || p.y < 0 || p.x >= world.width || p.y >= world.height) return toast('世界の中を選んでください');
  const done = place(world, dna, Math.floor(p.x), Math.floor(p.y), count, radiusOf(count));
  if (!done) return toast('ここには収まる場所がありません。別の場所を選んでください');
  if (done < count) toast(`場所が足りず、${done}体だけ放しました`);
  if (!saved.mine.some((m) => m.name === dna.name)) saved.mine.push(dna);
  if (saved.mine.length > 40) saved.mine.shift();
  saved.draft = dna;
  save(saved);
  cancelRelease();
  editor.refresh();
  focus = null;
  selected = world.species.find((s) => s.name === dna.name && s.mine)!.id;
  followId = null;
  view.go(p.x, p.y, Math.max(view.scale, 11));
  playing = true;
  if (innerWidth >= 900) { sideOpen = true; layout(); }
  sync();
  renderSide();
}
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
const totalMass = () => world.species.reduce((a, s) => a + s.mass, 0) || 1;
const share = (s: Species) => s.mass / totalMass() * 100;
const percent = (v: number) => (v > 0 && v < 0.1 ? '0.1%未満' : `${v.toFixed(1)}%`);

function ranking(): Node[] {
  const key = saved.rank, list = [...world.species].sort((a, b) => Number(b.mine ?? false) - Number(a.mine ?? false) || b[key] - a[key] || b.lastTick - a.lastTick);
  const alive = list.filter((s) => s.pop), gone = list.filter((s) => !s.pop);
  const tab = (v: 'pop' | 'mass', label: string) => { const b = button(label, () => { saved.rank = v; save(saved); renderSide(); }, 'seg'); b.setAttribute('aria-pressed', String(key === v)); return b; };
  const row = (s: Species) => {
    const b = h('button', { type: 'button', className: `row${s.pop ? '' : ' gone'}`, onclick: () => { selected = s.id; focus = s.id; side.scrollTop = 0; renderSide(); },
      onmouseenter: () => { focus = s.id; }, onmouseleave: () => { if (selected === null) focus = null; } },
    portrait(s.cells, s.color, 34, saved.paint),
    h('span', { className: 'who' }, h('b', {}, s.name, ...(s.mine ? [h('em', {}, '自作')] : [])), h('small', {}, s.pop ? `${traitsOf(s.cells, world.params).role}・占有 ${percent(share(s))}` : `${s.lastTick}で絶滅`)),
    spark(s.history[key], s.color, 64, 24),
    h('span', { className: 'num' }, String(s[key])));
    return b;
  };
  return [h('header', {}, h('h2', {}, `${alive.length}種のDNA`), h('div', { className: 'segs' }, tab('pop', '個体数'), tab('mass', '細胞数'))),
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
  const t = traitsOf(s.cells, world.params), key = saved.rank, tip = s.mine ? advice(world, s) : null;
  const one = followId === null ? null : world.list.find((l) => l.id === followId && l.dna === s.id);
  const stat = (k: string, v: string) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  const names = (m: Map<number, number>) => top(m, 3).map(([id, n]) => `${world.species[id].name} ${n}`).join('、') || 'なし';
  return [
    h('header', {}, button('‹ 一覧', () => { selected = null; focus = null; followId = null; renderSide(); }), h('span', { className: 'muted' }, t.role)),
    h('div', { className: 'hero' }, portrait(s.cells, s.color, 104, 'cell', true), h('div', {}, h('h2', {}, s.name), h('p', { className: 'big' }, percent(share(s))), h('small', {}, 'DNA占有率（世界の全細胞のうち）'))),
    h('div', { className: 'line' },
      button('見に行く', () => visit(s), '', 'このDNAの1体を追いかける'),
      button('改造する', () => { editor.load(s); toggleEditor(true); }, 'main', 'この設計を写して、設計画面で開く')),
    h('p', { className: 'story' }, story(world, s)),
    ...(tip ? [h('div', { className: 'tip' }, h('b', {}, 'ヒント'), h('p', {}, tip.text), button('ルールを見る', () => openRules(tip.topic)))] : []),
    ...(one ? [h('section', { className: 'one' }, h('h3', {}, `追いかけている個体 #${one.id}`),
      h('p', {}, `${one.count}/${s.body.n}細胞、エネルギー ${Math.max(0, one.energy).toFixed(0)}/${one.capacity.toFixed(0)}、${world.tick - one.born}ステップ生存${one.flee && one.until > world.tick ? '、逃げている' : one.until > world.tick ? '、食べものへ向かっている' : ''}`))] : []),
    h('section', {}, h('h3', {}, key === 'pop' ? '個体数の推移' : '細胞数の推移'), spark(s.history[key], s.color, 268, 70, true)),
    h('dl', { className: 'traits' }, stat('個体数', `${s.pop}`), stat('最大', `${s.peak}`), stat('細胞数', `${s.mass}`), stat('のべ出生', `${s.births}`), stat('投入', `${s.placed}`), stat('のべ死亡', `${s.deaths.eaten + s.deaths.starved + s.deaths.aged}`)),
    bars('死因', (Object.entries(s.deaths) as [keyof typeof CAUSE, number][]).map(([k, v]) => [CAUSE[k], v])),
    bars('エネルギーの得かた', (Object.entries(s.gained) as [keyof typeof SOURCE, number][]).map(([k, v]) => [SOURCE[k], v])),
    h('section', {}, h('h3', {}, '食べて死なせた相手'), h('p', {}, names(s.prey))), h('section', {}, h('h3', {}, '食べられた相手'), h('p', {}, names(s.killers))),
  ];
}

function visit(s: Species): void {
  const list = world.list.filter((l) => l.dna === s.id);
  if (!list.length) return toast(`「${s.name}」はもういません`);
  const l = list[Math.floor(Math.random() * list.length)];
  followId = l.id;
  view.go(l.x + 0.5, l.y + 0.5, Math.max(view.scale, 16));
}

/** 自作DNAの最高の占有率を残す。投入した直後ではなく、子が生まれてからの値だけを数える。 */
function keepRecords(): void {
  for (const s of world.species) {
    const m = s.mine && s.births ? saved.mine.find((d) => d.name === s.name) : undefined, v = share(s);
    if (m && v > (m.best ?? 0) + 0.05) { m.best = v; recordsDirty = true; }
  }
  if (recordsDirty && world.tick - recordsAt > 300) { recordsDirty = false; recordsAt = world.tick; save(saved); if (!editor.element.hidden) editor.refresh(); }
}
let recordsDirty = false, recordsAt = 0;

// ---- 出来事
function toast(text: string, action?: [string, () => void]): void {
  const t = h('div', { className: 'toast' }, h('span', {}, text));
  if (action) t.append(button(action[0], () => { t.remove(); action[1](); }));
  toasts.append(t);
  while (toasts.children.length > 4) toasts.firstElementChild!.remove();
  setTimeout(() => t.remove(), action ? 14000 : 6000);
}
function readEvents(): void {
  for (; seenEvents < world.events.length; seenEvents++) {
    const e = world.events[seenEvents], s = world.species[e.dna];
    if (e.kind === 'extinct') toast(`${s.mine ? '自作の' : ''}「${s.name}」が絶滅しました。${s.mine ? story(world, s).replace(/^.*?。/, '') : ''}`, s.mine ? ['改造する', () => { editor.load(s); toggleEditor(true); }] : undefined);
    if (e.kind === 'placed') toast(`「${s.name}」を${e.value}体放しました`);
    if (e.kind === 'limit') toast(`個体数が上限の${e.value}に届き、出産が止まっています。「世界を選ぶ」の設定で変えられます`);
  }
}

// ---- ルールとコツ
const book = h('dialog', { className: 'worlds book', aria: { label: 'ルールとコツ' } });
function openRules(topic: Topic = 'basic'): void {
  const p = world.params, tabs = TOPICS.map(([id, label]) => { const b = button(label, () => openRules(id), 'seg'); b.setAttribute('aria-pressed', String(id === topic)); return b; });
  const cells = () => [h('p', { className: 'muted' }, '費用は作るのに使うエネルギー、維持は1ステップごとの消費（10細胞の体の場合）、容量はためられる量です。'),
    ...CELLS.map((c) => h('div', { className: 'cell' }, portrait([{ x: 0, y: 0, kind: c.kind, dir: 0 }], c.color, 26, 'cell', true),
      h('div', {}, h('b', {}, c.label), h('p', {}, `${c.about}。`), h('small', {}, `費用 ${c.cost}・維持 ${(c.upkeep * p.upkeep).toFixed(3)}・容量 ${c.capacity}`))))];
  book.replaceChildren(h('header', {}, h('h2', {}, 'ルールとコツ'), button('閉じる', () => book.close())), h('div', { className: 'segs tabs' }, ...tabs),
    h('div', { className: 'pages' }, ...(topic === 'cell' ? cells() : rules(topic, p).map((r) => h('section', {}, h('h3', {}, r.title), h('p', {}, r.text))))),
    h('p', { className: 'muted' }, '数字は、いまの世界の設定です。開いているあいだ、世界は止まります。'));
  if (!book.open) book.showModal();
  tabs[TOPICS.findIndex(([id]) => id === topic)].focus();
}

// ---- 世界を選ぶ・条件を変える
const dialog = h('dialog', { className: 'worlds' });
function openWorlds(): void {
  let choice = findScenario(saved.scenario);
  const values = { ...saved.params };
  const seed = h('input', { type: 'number', min: '0', max: '4294967295', value: String(saved.seed) });
  const list = h('div', { className: 'choices' });
  const inputs = LIFE_SPECS.map((s) => ({ s, el: h('input', { type: 'number', min: String(s.min), max: String(s.max), step: String(s.step), title: s.hint ?? '' }) }));
  const show = () => {
    list.replaceChildren(...SCENARIOS.map((c) => { const b = h('button', { type: 'button', className: 'choice', onclick: () => { choice = c; seed.value = String(c.seed); Object.assign(values, cleanParams(c.params)); show(); } }, h('b', {}, c.name), h('small', {}, c.note)); b.setAttribute('aria-pressed', String(c === choice)); return b; }));
    for (const { s, el } of inputs) { el.value = String(values[s.key]); el.classList.toggle('changed', values[s.key] !== cleanParams(choice.params)[s.key]); }
  };
  for (const { s, el } of inputs) el.onchange = () => { Object.assign(values, cleanParams({ ...values, [s.key]: el.valueAsNumber })); show(); };
  show();
  const groups = [...new Set(LIFE_SPECS.map((s) => s.group))].map((g) => h('fieldset', {}, h('legend', {}, g), ...inputs.filter((i) => i.s.group === g).map(({ s, el }) => h('label', { title: s.hint ?? '' }, `${s.label}${s.restart ? '＊' : ''}`, el))));
  dialog.replaceChildren(h('header', {}, h('h2', {}, '世界を選ぶ'), button('閉じる', () => dialog.close())), list,
    h('div', { className: 'line' }, h('label', {}, 'シード', seed), button('別のシード', () => { seed.value = String(Math.floor(Math.random() * 1e6)); }),
      button('この条件で始める', () => { saved.scenario = choice.id; saved.seed = Number.isFinite(seed.valueAsNumber) ? Math.trunc(seed.valueAsNumber) >>> 0 : choice.seed; saved.params = { ...values }; save(saved); dialog.close(); begin(); }, 'main')),
    h('p', { className: 'muted' }, '同じ世界・シード・条件なら、毎回同じ始まり方をします。同じ時刻に同じ生命を放せば、その後も同じになります。'),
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
      let ok = false;
      try {
        const raw = await getWorld() as { world: unknown; scenario: string } | undefined, w = raw && openSnapshot(raw.world);
        if (w) { ok = true; saved.scenario = findScenario(raw.scenario).id; saved.seed = w.seed; saved.params = { ...w.params }; save(saved); adopt(w); playing = false; sync(); }
      } catch { /* 下で知らせる */ }
      toast(ok ? '保存した世界を開きました。再生すると続きから進みます' : '開ける世界が保存されていません');
      dialog.close();
    })));
  dialog.showModal();
}

// ---- 進める
function adopt(w: LifeWorld): void {
  world = w;
  seenEvents = w.events.length;
  selected = focus = followId = null;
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
function advance(n: number): void { for (let i = 0; i < n; i++) stepWorld(world); }

function sync(): void {
  play.textContent = playing ? '一時停止' : '再生';
  speeds.forEach((b, i) => b.setAttribute('aria-pressed', String(SPEEDS[i][0] === saved.speed)));
  paints.forEach((b, i) => b.setAttribute('aria-pressed', String((['dna', 'cell'] as const)[i] === saved.paint)));
  design.textContent = editor.element.hidden ? '生命を設計する' : '設計を閉じる';
  legend.hidden = saved.paint !== 'cell' || dock.hidden;
  worldName.textContent = findScenario(saved.scenario).name;
  canvas.classList.toggle('placing', release !== null);
}
function layout(): void {
  const wide = innerWidth >= 900;
  side.hidden = !sideOpen || (!wide && !editor.element.hidden);
  dock.hidden = !wide && !editor.element.hidden; // 狭い画面では、設計中は設計だけを出す
  legend.hidden = saved.paint !== 'cell' || dock.hidden;
  sideToggle.textContent = sideOpen ? '一覧を隠す' : 'DNAの一覧';
  view.inset = { left: wide && !editor.element.hidden ? 372 : 12, right: wide && !side.hidden ? 332 : 12, top: wide ? 56 : 92, bottom: 0 };
  document.documentElement.style.setProperty('--left', `${view.inset.left}px`);
  document.documentElement.style.setProperty('--right', `${view.inset.right}px`);
  view.inset.bottom = dock.offsetHeight + 24; // 操作欄は、幅によって段の数が変わる
  document.documentElement.style.setProperty('--dock', `${view.inset.bottom}px`);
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
  if (release) return releaseAt(e.clientX, e.clientY);
  const l = view.lifeAt(e.clientX, e.clientY);
  if (!l) { selected = focus = followId = null; return renderSide(); }
  selected = l.dna;
  focus = null;
  followId = l.id;
  sideOpen = sideOpen || innerWidth >= 900;
  layout();
  if (view.scale < 9) view.go(l.x + 0.5, l.y + 0.5, 14);
  renderSide();
};
canvas.onpointercancel = (e) => { touches.delete(e.pointerId); };
canvas.onpointerleave = () => { pointer = null; };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) * 0.0018)); }, { passive: false });
addEventListener('keydown', (e) => {
  if (dialog.open || book.open || (e.target as HTMLElement).closest('input, select, textarea')) return;
  if (e.key === 'Escape') { if (release) cancelRelease(); else if (!editor.element.hidden) toggleEditor(false); sync(); }
  if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); playing = !playing; sync(); }
  if (e.key === '+' || e.key === ';') zoom(1.4);
  if (e.key === '-') zoom(1 / 1.4);
});
addEventListener('resize', layout);

let counted = 0, countFrom = performance.now(), painted = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing && !dialog.open && !book.open) {
    carry += saved.speed * dt;
    const until = performance.now() + 14;
    while (carry >= 1 && performance.now() < until) { advance(1); carry--; counted++; }
    behind = carry >= 2;
    if (carry > 2) carry = 1; // 追いつけない分は捨て、実際の速さを表示する
  }
  if (now - countFrom > 1000) { actual = counted / (now - countFrom) * 1000; counted = 0; countFrom = now; }
  readEvents();
  if (followId !== null && !world.list.some((l) => l.id === followId)) { toast('追いかけていた個体が死にました'); followId = null; }
  const p = release && pointer ? view.toWorld(pointer.x, pointer.y) : null;
  view.draw({ paint: saved.paint, focus, followId, ghost: p && release ? { ...p, r: radiusOf(release.count) } : null, alpha: playing && saved.speed <= 40 ? Math.min(1, carry) : 1 });
  if (now - painted > 400) {
    painted = now;
    clock.textContent = `${world.tick.toLocaleString()}ステップ・${world.list.length.toLocaleString()}体・シード${world.seed}`;
    notice.textContent = !world.list.length ? 'この世界の生命は、すべて死に絶えました' : playing && behind && actual ? `計算が追いつかず、1秒に${Math.round(actual)}ステップで進んでいます` : '';
    keepRecords();
    if (!side.hidden && !side.matches(':active')) renderSide();
  }
  requestAnimationFrame(frame);
}

// ---- はじまり
const intro = h('div', { className: 'intro' }, h('div', {},
  h('h1', {}, '生命圏'), h('p', { className: 'lead' }, '生命を設計し、自らのDNAを世界に繁栄させる。'),
  h('p', {}, '細胞を並べて生き物を作り、すでに動いている生態系へ放します。放したあとは、見守るだけです。'),
  h('div', { className: 'line' }, button('世界を見る', () => intro.remove(), 'main'), button('生命を設計する', () => { intro.remove(); toggleEditor(true); }), button('ルールを見る', () => openRules()))));

for (const kind of KINDS) document.documentElement.style.setProperty(`--${kind}`, CELLS[KINDS.indexOf(kind)].color);
document.querySelector('#app')!.append(canvas, topBar, side, editor.element, hint, toasts, legend, dock, dialog, book, intro);
begin();
requestAnimationFrame(frame);
