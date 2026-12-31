import { CELL_SPECS, cellLabel, isEater, isUsable, usableSpecs, type CellType } from '../sim/cells.ts';
import { findLineage, fitsLineage, LINEAGES, lineageOf } from '../sim/lineages.ts';
import type { Params } from '../sim/params.ts';
import { moveCostOf, theoreticalSpeed, thrustPower } from '../sim/rules/movement.ts';
import { upkeepFactor, upkeepOf } from '../sim/rules/upkeep.ts';
import { checkDesign, convertEaters, countType, DEFAULT_DIR, DESIGN_SIZE, hasFacing, type Conversion, type DesignCell } from '../sim/design.ts';
import { turn, type Dir } from '../sim/geometry.ts';
import { SAMPLE_GROUPS } from '../sim/samples.ts';
import { h } from './dom.ts';
import type { Kept } from './storage.ts';
import { CELL_MARK, TEAM_NAME } from './theme.ts';

const DIR_NAME = ['上', '右', '下', '左'] as const;

/** 小数を読みやすい桁にそろえる */
export const tidy = (value: number) => String(Number(value.toFixed(3)));

export interface Tool {
  type: CellType | 'erase';
  dir: Dir;
}

/** 速さを百分率で書く。100%が1ステップに1マス。 */
export const percent = (speed: number) => `${Math.round(speed * 100)}%`;

/** 置く細胞と向きを選ぶ道具箱。両チームのエディタで共用する。 */
export function createToolbox(tool: Tool, params: () => Readonly<Params>): { element: HTMLElement; refresh(): void } {
  const types = [...CELL_SPECS, { type: 'erase' as const, label: '消す', description: '細胞を取り除く', anywhere: undefined }];
  const typeButtons = types.map((s) =>
    h('button', {
      type: 'button', className: 'tool', title: s.description, data: { type: s.type },
      onclick: () => { tool.type = s.type; sync(); },
    }, h('span', { className: 'chip' }), s.label),
  );
  const dirButtons = DIR_NAME.map((name, dir) =>
    h('button', {
      type: 'button', className: 'dir', title: `${name}向き`, aria: { label: `${name}向き` },
      data: { dir: String(dir) }, onclick: () => { tool.dir = dir as Dir; sync(); },
    }, h('span', { className: 'arrow' }, '▲')),
  );
  const hint = h('p', { className: 'muted' });
  const about = h('p', { className: 'summary' });
  const sync = () => {
    if (tool.type !== 'erase' && !isUsable(tool.type, params())) tool.type = usableSpecs(params())[0].type;
    const faced = tool.type !== 'erase' && hasFacing(tool.type, params());
    types.forEach((s, i) => {
      typeButtons[i].hidden = s.type !== 'erase' && !isUsable(s.type, params());
      typeButtons[i].setAttribute('aria-pressed', String(s.type === tool.type));
      typeButtons[i].title = s.type !== 'erase' && !hasFacing(s.type, params()) && s.anywhere ? s.anywhere : s.description;
    });
    dirButtons.forEach((b, dir) => {
      b.disabled = !faced;
      b.setAttribute('aria-pressed', String(faced && dir === tool.dir));
    });
    hint.textContent = tool.type === 'erase' ? 'マスを押すと消えます。'
      : faced ? 'マスを押すと配置。同じ種類の細胞を押すと90度回り、右クリックで消えます。'
        : 'マスを押すと配置。このルールでは向きがありません。右クリックで消えます。';
    const { type } = tool;
    if (type !== 'erase') {
      const p = params();
      const spec = CELL_SPECS.find((s) => s.type === type)!;
      about.textContent = `${spec.label}：${faced ? spec.description : spec.anywhere ?? spec.description}。重さ1、維持 ${tidy(upkeepFactor(type, p) * p.upkeepPerCell)}／ステップ`
        + (type === 'guard' ? `、${p.guardHits}回目の攻撃で壊れる` : '');
    } else about.textContent = '細胞を取り除く。';
  };
  sync();
  const element = h('section', { className: 'panel' },
    h('h2', {}, '置く細胞'),
    h('div', { className: 'row' }, ...typeButtons),
    h('div', { className: 'row' }, h('span', { className: 'muted' }, '向き'), ...dirButtons),
    about, hint,
  );
  return { element, refresh: sync };
}

export interface Editor {
  element: HTMLElement;
  /** 設計や設定が変わったあとに表示を作り直す */
  refresh(): void;
}

export function createEditor(options: {
  team: 0 | 1;
  tool: Tool;
  get: () => DesignCell[];
  set: (cells: DesignCell[]) => void;
  params: () => Readonly<Params>;
  /** 以前に取った控え */
  kept: readonly Kept[];
  /** ほかの系統で編集中の設計 */
  others: () => readonly Kept[];
}): Editor {
  const { team, tool, get } = options;
  const change = (cells: DesignCell[]) => { options.set(cells); refresh(); };
  const remove = (x: number, y: number) => change(get().filter((c) => c.x !== x || c.y !== y));

  const paint = (x: number, y: number) => {
    const { type } = tool;
    if (type === 'erase') return remove(x, y);
    const current = get().find((c) => c.x === x && c.y === y);
    // 向きを使わない細胞は、元の向きを残す。新しく置くときは仮の向きを入れておく
    const faced = hasFacing(type, options.params());
    if (current?.type === type && !faced) return;
    const dir = current?.type === type ? turn(current.dir, 1) : faced ? tool.dir : DEFAULT_DIR[type];
    change([...get().filter((c) => c !== current), { x, y, type, dir }]);
  };

  const squares = Array.from({ length: DESIGN_SIZE ** 2 }, (_, i) => {
    const x = i % DESIGN_SIZE;
    const y = Math.floor(i / DESIGN_SIZE);
    return h('button', {
      type: 'button', className: 'square', onclick: () => paint(x, y),
      oncontextmenu: (e) => { e.preventDefault(); remove(x, y); },
    }, h('span', { className: 'arrow' }, '▲'));
  });
  const lineage = () => lineageOf(options.params());
  const load = (cells: readonly DesignCell[]) => change(cells.map((c) => ({ ...c })));
  /** 選択肢と、選んだときに読み込む設計。番号で対応させる */
  type Source = { label: string; items: readonly { label: string; cells: readonly DesignCell[] }[] };
  const fill = (select: HTMLSelectElement, prompt: string, sources: readonly Source[]) => {
    const shown = sources.filter((s) => s.items.length);
    let index = 0;
    select.replaceChildren(h('option', { value: '' }, prompt), ...shown.map(({ label, items }) =>
      h('optgroup', { label }, ...items.map((i) => h('option', { value: String(index++) }, i.label)))));
    return shown.flatMap((s) => s.items.map((i) => i.cells));
  };
  const samplesWhere = (ok: (cells: readonly DesignCell[]) => boolean): Source[] => SAMPLE_GROUPS.map(({ label, samples }) => ({
    label, items: samples.filter((s) => ok(s.cells)).map((s) => ({ label: `${s.name}：${s.note}`, cells: s.cells })),
  }));
  const named = (list: readonly Kept[]) => list.map((k) => ({ label: k.name, cells: k.cells }));

  /** このルールでそのまま使えるもの */
  let ready: (readonly DesignCell[])[] = [];
  const picker = h('select', {
    aria: { label: `${TEAM_NAME[team]}のサンプル` },
    onchange: () => { if (picker.value) load(ready[Number(picker.value)]); },
  });
  /** 別の系統のもの。食べる細胞を置きかえた写しを読み込み、元は変えない */
  let foreign: (readonly DesignCell[])[] = [];
  const conversion = h('select', { aria: { label: '口の置きかえ方' } },
    ...([['mix', '採餌と捕食を交互に'], ['graze', 'すべて採餌に'], ['fang', 'すべて捕食に']] as const)
      .map(([value, label]) => h('option', { value }, label)));
  const importer = h('select', {
    aria: { label: `${TEAM_NAME[team]}へ変換して読み込む設計` },
    onchange: () => {
      if (!importer.value) return;
      const to = lineage() === 'basic' ? 'mouth' : conversion.value as Conversion;
      load(convertEaters(foreign[Number(importer.value)], to));
    },
  });
  const importLabel = h('summary');
  const conversionRow = h('label', {}, '口は', conversion);
  const imports = h('details', { className: 'import' }, importLabel, conversionRow, importer);

  const refreshPickers = () => {
    const params = options.params();
    const id = lineage();
    const from = LINEAGES.filter((l) => l.id !== id).map((l) => `「${l.name}」`).join('');
    ready = fill(picker, 'サンプルを読み込む…', [
      ...samplesWhere((cells) => cells.every((c) => isUsable(c.type, params))),
      { label: '以前の控え', items: named(options.kept.filter((k) => fitsLineage(k.cells, id))) },
    ]);
    foreign = fill(importer, '設計を選ぶ…', [
      { label: '編集中の設計', items: named(options.others()) },
      ...samplesWhere((cells) => !fitsLineage(cells, id) && cells.every((c) => isEater(c.type) || isUsable(c.type, params))),
      { label: '以前の控え', items: named(options.kept.filter((k) => !fitsLineage(k.cells, id))) },
    ]);
    importLabel.textContent = `${from}の設計を変換して読み込む`;
    importLabel.title = `形は変えずに、食べる細胞だけを「${findLineage(id).name}」のものに置きかえます。元の設計は変わりません`;
    conversionRow.hidden = id === 'basic';
  };
  const summary = h('p', {
    className: 'summary',
    title: '100%は1ステップに1マス。理論速度は、壁や生物に当たらないときの速さです。実際に進んだ速さは統計に出ます',
  });
  const messages = h('ul', { className: 'messages' });

  const refresh = () => {
    const cells = get();
    const params = options.params();
    squares.forEach((el, i) => {
      const x = i % DESIGN_SIZE;
      const y = Math.floor(i / DESIGN_SIZE);
      const c = cells.find((v) => v.x === x && v.y === y);
      const faced = c !== undefined && hasFacing(c.type, params);
      el.classList.toggle('banned', c !== undefined && !isUsable(c.type, params));
      el.dataset.type = c?.type ?? '';
      el.dataset.dir = String(faced ? c.dir : 0);
      el.firstElementChild!.textContent = faced ? '▲' : CELL_MARK[c?.type ?? 'mouth'];
      el.setAttribute('aria-label', `${x + 1}列${y + 1}行 ${c ? `${cellLabel(c.type, params)}${faced ? ` ${DIR_NAME[c.dir]}向き` : ''}` : '空き'}`);
    });
    refreshPickers();
    const counts = CELL_SPECS.filter((s) => s.usable(params) || countType(cells, s.type))
      .map((s) => `${cellLabel(s.type, params)}${countType(cells, s.type)}`).join('・');
    const speed = theoreticalSpeed(cells, params);
    summary.textContent = `重さ${cells.length}（${counts}）\n維持 ${tidy(upkeepOf(cells, params))}／ステップ`
      + (params.moveCostPerCell ? `＋移動 最大${tidy(moveCostOf(cells, params) * speed)}` : '')
      + `\n推進力 ${thrustPower(cells)}・理論速度 ${percent(speed)}（${tidy(speed)}マス／ステップ）`;
    const { errors, warnings } = checkDesign(cells, params);
    messages.replaceChildren(
      ...errors.map((t) => h('li', { className: 'error' }, `✕ 投入できません：${t}`)),
      ...warnings.map((t) => h('li', { className: 'warning' }, `△ ${t}`)),
    );
  };

  const element = h('section', { className: 'panel editor', data: { team: String(team) } },
    h('header', {}, h('h2', {}, h('span', { className: 'team-mark' }), `${TEAM_NAME[team]}の設計`),
      h('button', { type: 'button', onclick: () => change([]) }, '全部消す')),
    picker, h('div', { className: 'squares' }, ...squares), summary, messages, imports);
  refresh();
  return { element, refresh };
}
