import './styles.css';
import { CELL_SPECS, isEater, usableSpecs } from './sim/cells.ts';
import { createMatch, isFinished, populations, step, winner } from './sim/match.ts';
import type { Design } from './sim/design.ts';
import { findLineage, LINEAGES, lineageOf, type LineageId } from './sim/lineages.ts';
import { EXPERIMENTS, findPreset, isPast, labelOf, matchPreset, ruleName, VERSIONS, type RulePreset } from './sim/presets.ts';
import { theoreticalSpeed } from './sim/rules/movement.ts';
import { isReady } from './sim/rules/predation.ts';
import { upkeepOf } from './sim/rules/upkeep.ts';
import { capacity, PlacementError, type Organism, type World } from './sim/world.ts';
import { createChart } from './ui/chart.ts';
import { h } from './ui/dom.ts';
import { createEditor, createToolbox, percent, tidy, type Editor, type Tool } from './ui/editor.ts';
import { drawField, organismAt } from './ui/field.ts';
import { createParamsPanel } from './ui/params-panel.ts';
import { Player, SPEEDS } from './ui/player.ts';
import { createReviewPanel } from './ui/review-panel.ts';
import { createStatsPanel } from './ui/stats-panel.ts';
import { loadSettings, openLineage, saveSettings } from './ui/storage.ts';
import { CELL_COLOR, FIELD_COLOR, TEAM_COLOR, TEAM_NAME } from './ui/theme.ts';

const root = document.documentElement.style;
for (const { type } of CELL_SPECS) root.setProperty(`--${type}`, CELL_COLOR[type]);
TEAM_COLOR.forEach((color, team) => root.setProperty(`--team-${team}`, color));
root.setProperty('--food', FIELD_COLOR.food);
root.setProperty('--wall', FIELD_COLOR.wall);

const settings = loadSettings();
const tool: Tool = { type: usableSpecs(settings.params)[0].type, dir: 0 };
const player = new Player(() => render());
/** 試合が進んだあとに設計や設定を変えると true。次のリセットで反映する。 */
let stale = false;
let problem = '';
/** いま盤面で戦っている設計と、ルールの名前。編集中の設計・設定とは別に持つ。 */
let played: { designs: [Design, Design]; rule: string } = { designs: [[], []], rule: '' };
/** 設定の土台にしたルール */
const base = (): RulePreset => findPreset(settings.rule)!;

const canvas = h('canvas', { className: 'field', aria: { label: 'フィールド', role: 'img' } });
const status = h('p', { className: 'status', aria: { live: 'polite' } });
const inspect = h('p', { className: 'muted readout' });
const clock = h('strong', { className: 'clock' });
const chart = createChart();
const stats = createStatsPanel();
const review = createReviewPanel(() => settings);
const playedRule = h('span', { className: 'time' });

const playButton = h('button', { type: 'button', className: 'primary', onclick: () => {
  if (player.playing) player.pause();
  else player.play();
  render();
} });
const stepButton = h('button', { type: 'button', onclick: () => {
  player.pause();
  if (player.world) step(player.world);
  render();
} }, '1ステップ');
const resetButton = h('button', { type: 'button', onclick: () => reset() }, 'リセット');
const speedSelect = h('select', { onchange: () => { player.speed = Number(speedSelect.value); } },
  ...SPEEDS.map((s) => h('option', { value: String(s.value) }, s.label)));
speedSelect.value = String(player.speed);
const seedInput = h('input', { type: 'number', min: '0', max: '4294967295', step: '1', onchange: () => {
  settings.seed = Number.isFinite(seedInput.valueAsNumber) ? Math.trunc(seedInput.valueAsNumber) >>> 0 : 1;
  seedInput.value = String(settings.seed);
  settingsChanged();
} });
seedInput.value = String(settings.seed);
const diceButton = h('button', { type: 'button', title: '別のシードにしてリセットする', onclick: () => {
  settings.seed = Math.floor(Math.random() * 1_000_000);
  seedInput.value = String(settings.seed);
  saveSettings(settings);
  reset();
} }, '別シード');

const editors: Editor[] = ([0, 1] as const).map((team) => createEditor({
  team, tool,
  get: () => settings.designs[team],
  set: (cells) => { settings.designs[team] = cells; settingsChanged(); },
  params: () => settings.params,
  kept: settings.kept,
  others: () => LINEAGES.flatMap(({ id, name }) => (settings.shelf[id]?.designs ?? [])
    .map((cells, i) => ({ name: `「${name}」の${TEAM_NAME[i]}`, cells })).filter((d) => d.cells.length)),
}));
const toolbox = createToolbox(tool, () => settings.params);
const paramsPanel = createParamsPanel(settings.params, base, () => {
  syncRules();
  toolbox.refresh();
  editors.forEach((e) => e.refresh());
  settingsChanged();
});

const lineageSelect = h('select', { onchange: () => {
  openLineage(settings, lineageSelect.value as LineageId);
  paramsPanel.load(settings.params);
} }, ...LINEAGES.map((l) => h('option', { value: l.id, title: l.note }, l.name)));
const rulesSelect = h('select', { className: 'rules', onchange: () => {
  const found = findPreset(rulesSelect.value);
  if (!found) return;
  settings.rule = found.id;
  paramsPanel.load(found.params);
} });
/** 過去の実験は、ふだん一覧に出さない。いま使っているときは、チェックがなくても出す。 */
const showPast = h('input', { type: 'checkbox', onchange: () => syncRules() });
const pastLabel = h('label', { title: '結論の出た実験（A〜G）も、ルールの一覧に出す' }, showPast, '過去の実験');
const ruleGroup = (label: string, list: readonly RulePreset[]) =>
  h('optgroup', { label }, ...list.map((p) => h('option', { value: p.id, title: p.note }, labelOf(p))));
const customRule = h('option', { value: '', disabled: true });
function listRules(): void {
  const lineage = lineageOf(settings.params);
  const mine = (list: readonly RulePreset[]) => list.filter((p) => lineageOf(p.params) === lineage);
  const past = mine(EXPERIMENTS).filter(isPast);
  const groups: [string, RulePreset[]][] = [
    ['版', mine(VERSIONS)], ['実験', mine(EXPERIMENTS).filter((p) => !isPast(p))],
    ['過去の実験', showPast.checked || isPast(base()) ? past : []],
  ];
  rulesSelect.replaceChildren(...groups.filter(([, list]) => list.length).map(([label, list]) => ruleGroup(label, list)), customRule);
  pastLabel.hidden = !past.length;
  lineageSelect.value = lineage;
  lineageSelect.title = findLineage(lineage).note;
}
function syncRules(): void {
  const found = matchPreset(settings.params, base());
  // 手で直した結果がほかの版と同じになったら、その版として扱う
  if (found) settings.rule = found.id;
  listRules();
  customRule.textContent = ruleName(settings.params, base());
  customRule.hidden = found !== undefined;
  rulesSelect.value = found?.id ?? '';
  rulesSelect.title = `${found?.note ?? '「世界の設定」で変えた値を使っています'}。変更は次のリセットから使われます`;
}
syncRules();

/** 開始前なら盤面をすぐ作り直し、試合中なら次のリセットまで待つ。 */
function settingsChanged(): void {
  saveSettings(settings);
  review.outdated();
  if (player.world && (player.world.tick > 0 || player.playing)) {
    stale = true;
    render();
  } else reset();
}

function reset(): void {
  player.pause();
  stale = false;
  problem = '';
  try {
    player.world = createMatch(settings);
    played = { designs: [...settings.designs], rule: ruleName(settings.params, base()) };
  } catch (error) {
    if (!(error instanceof PlacementError)) throw error;
    player.world = null;
    problem = error.message;
  }
  render();
}

function statusText(): string {
  const w = player.world;
  if (!w) return `✕ 開始できません：${problem}`;
  if (isFinished(w)) {
    const won = winner(w);
    const [a, b] = populations(w);
    if (a + b === 0) return '試合終了：両チーム絶滅で引き分け';
    return `試合終了：${won === null ? '引き分け' : `${TEAM_NAME[won]}の勝ち`}（${a} 対 ${b}）`;
  }
  if (stale) return '変更した設計・設定は、リセットすると反映されます';
  if (w.organisms.size >= w.params.maxPopulation) return '総個体数が上限に達し、繁殖が止まっています';
  return w.tick === 0 ? '開始前。設計を変えると、すぐ盤面に反映されます' : player.playing ? '進行中' : '一時停止中';
}

function render(): void {
  const w = player.world;
  const over = !w || isFinished(w);
  playButton.textContent = player.playing ? '一時停止' : w && w.tick > 0 && !over ? '再開' : '開始';
  playButton.disabled = stepButton.disabled = over;
  clock.textContent = w ? `${w.tick} / ${w.params.maxSteps}` : '–';
  status.textContent = statusText();
  playedRule.textContent = w ? `この試合：${played.rule}` : '';
  inspect.textContent = w ? `餌 ${w.foodCount}個${hovered()}` : '';
  canvas.hidden = !w;
  if (w) drawField(canvas, w);
  stats.update(w);
  review.update(w, played.designs);
  chart.draw(w);
}

/** 消化時間のあるルールで、休んでいる口の数。 */
function resting(w: World, o: Organism): string {
  if (!w.params.digestSteps) return '';
  const mouths = o.cells.filter((c) => isEater(c.type));
  return `、消化中の口 ${mouths.filter((c) => !isReady(w, c)).length}/${mouths.length}`;
}

/** 防御細胞の残りの耐久。 */
function durability(w: World, o: Organism): string {
  const guards = o.cells.filter((c) => c.type === 'guard');
  return guards.length ? `、防御の残り耐久 ${guards.map((c) => w.params.guardHits - (c.struck ?? 0)).join('・')}` : '';
}

let pointer: MouseEvent | null = null;
function hovered(): string {
  const w = player.world;
  const o = w && pointer && organismAt(canvas, w, pointer);
  if (!w || !o) return '（生物に触れると詳細が出ます）';
  return `｜${TEAM_NAME[o.team]} #${o.id}：${o.cells.length}細胞、エネルギー ${o.energy.toFixed(1)}/${capacity(w, o)}、維持 ${tidy(upkeepOf(o.cells, w.params))}、理論速度 ${percent(theoreticalSpeed(o.cells, w.params))}、${w.tick - o.bornAt}ステップ生存${resting(w, o)}${durability(w, o)}`;
}
canvas.onmousemove = (e) => { pointer = e; if (!player.playing) render(); };
canvas.onmouseleave = () => { pointer = null; if (!player.playing) render(); };

document.querySelector('#app')!.append(
  h('main', {},
    h('div', { className: 'side' }, toolbox.element, ...editors.map((e) => e.element)),
    h('div', { className: 'stage' },
      h('h1', {}, '人工生命の繁殖競争 ', h('a', { href: './', className: 'muted' }, '生命圏へ戻る')),
      h('div', { className: 'panel controls' },
        playButton, stepButton, resetButton,
        h('label', {}, '系統', lineageSelect),
        h('label', {}, 'ルール', rulesSelect), pastLabel,
        h('label', { title: '1秒あたりのステップ数' }, '速度', speedSelect),
        h('label', {}, 'シード', seedInput), diceButton),
      h('div', { className: 'state' }, status, playedRule, h('span', { className: 'time' }, 'ステップ ', clock)),
      h('div', { className: 'field-box' }, canvas), inspect),
    h('div', { className: 'side' }, stats.element, review.element, chart.element, paramsPanel.element)),
);
window.addEventListener('resize', () => render());
reset();
