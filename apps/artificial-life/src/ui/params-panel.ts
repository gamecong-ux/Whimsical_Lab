import { PARAM_SPECS, sanitizeParam, SPEC_PARAMS, type ParamKey, type Params } from '../sim/params.ts';
import type { RulePreset } from '../sim/presets.ts';
import { h } from './dom.ts';

export interface ParamsPanel {
  element: HTMLElement;
  /** 設定をまとめて差し替える */
  load(values: Readonly<Params>): void;
}

/** PARAM_SPECS から入力欄を自動で並べる。土台の版と違う値は枠を明るくする。 */
export function createParamsPanel(params: Params, base: () => RulePreset, onChange: () => void): ParamsPanel {
  const change = (key: ParamKey, value: number) => {
    params[key] = sanitizeParam(key, value);
    onChange();
    sync();
  };
  const inputs = PARAM_SPECS.map((spec) => {
    if (spec.options) {
      const select = h('select', { onchange: () => change(spec.key, Number(select.value)) },
        ...spec.options.map((label, i) => h('option', { value: String(i) }, label)));
      return { spec, input: select };
    }
    const input = h('input', {
      type: 'number', min: String(spec.min), max: String(spec.max), step: String(spec.step),
      title: `${spec.min}〜${spec.max}（仕様書の仮値 ${spec.spec}）`,
      onchange: () => change(spec.key, input.valueAsNumber),
    });
    return { spec, input };
  });
  const back = h('button', { type: 'button', onclick: () => load(base().params) });
  const sync = () => {
    back.textContent = `${base().name}の値に戻す`;
    for (const { spec, input } of inputs) {
      input.value = String(params[spec.key]);
      input.classList.toggle('changed', params[spec.key] !== base().params[spec.key]);
    }
  };
  const load = (values: Readonly<Params>) => { Object.assign(params, values); onChange(); sync(); };
  sync();

  const groups = [...new Set(PARAM_SPECS.map((s) => s.group))].map((group) =>
    h('fieldset', {}, h('legend', {}, group),
      ...inputs.filter((i) => i.spec.group === group).map((i) => h('label', {}, i.spec.label, i.input))),
  );
  const element = h('section', { className: 'panel params' }, h('h2', {}, '世界の設定'),
    h('div', { className: 'row' }, back,
      h('button', { type: 'button', onclick: () => load(SPEC_PARAMS) }, '仕様書の仮値にする')),
    h('p', { className: 'muted' }, '変えた値は、次のリセットから使われます。'),
    ...groups);
  return { element, load };
}
