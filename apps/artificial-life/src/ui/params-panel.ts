import { lineageOf } from '../sim/lineages.ts';
import { PARAM_SPECS, sanitizeParam, SPEC_PARAMS, type ParamKey, type Params } from '../sim/params.ts';
import type { RulePreset } from '../sim/presets.ts';
import { h } from './dom.ts';

export interface ParamsPanel {
  element: HTMLElement;
  /** 設定をまとめて差し替える */
  load(values: Readonly<Params>): void;
}

/** PARAM_SPECS から入力欄を自動で並べる。いまの系統で意味のない設定は隠す。土台の版と違う値は枠を明るくする。 */
export function createParamsPanel(params: Params, base: () => RulePreset, onChange: () => void): ParamsPanel {
  const change = (key: ParamKey, value: number) => {
    params[key] = sanitizeParam(key, value);
    onChange();
    sync();
  };
  const inputs = PARAM_SPECS.filter((s) => !s.fixed).map((spec) => {
    if (spec.options) {
      const select = h('select', { onchange: () => change(spec.key, Number(select.value)) },
        ...spec.options.map((label, i) => h('option', { value: String(i) }, label)));
      return { spec, input: select, row: h('label', {}, spec.label, select) };
    }
    const input = h('input', {
      type: 'number', min: String(spec.min), max: String(spec.max), step: String(spec.step),
      title: `${spec.min}〜${spec.max}（仕様書の仮値 ${spec.spec}）`,
      onchange: () => change(spec.key, input.valueAsNumber),
    });
    return { spec, input, row: h('label', {}, spec.label, input) };
  });
  const back = h('button', { type: 'button', onclick: () => load(base().params) });
  // 仕様書の仮値は、口が1種類だけの頃のもの
  const toSpec = h('button', { type: 'button', onclick: () => load(SPEC_PARAMS) }, '仕様書の仮値にする');
  const sync = () => {
    const lineage = lineageOf(params);
    toSpec.hidden = lineage !== 'basic';
    back.textContent = `${base().name}の値に戻す`;
    for (const { spec, input, row } of inputs) {
      row.hidden = spec.only !== undefined && spec.only !== lineage;
      input.value = String(params[spec.key]);
      input.classList.toggle('changed', params[spec.key] !== base().params[spec.key]);
    }
  };
  const load = (values: Readonly<Params>) => { Object.assign(params, values); onChange(); sync(); };
  sync();

  const groups = [...new Set(inputs.map((i) => i.spec.group))].map((group) =>
    h('fieldset', {}, h('legend', {}, group),
      ...inputs.filter((i) => i.spec.group === group).map((i) => i.row)),
  );
  const element = h('section', { className: 'panel params' }, h('h2', {}, '世界の設定'),
    h('div', { className: 'row' }, back, toSpec),
    h('p', { className: 'muted' }, '変えた値は、次のリセットから使われます。'),
    ...groups);
  return { element, load };
}
