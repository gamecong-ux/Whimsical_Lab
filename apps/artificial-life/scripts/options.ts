/** league と explore に共通の引数。設定は「--rule プリセットID」と「設定名=値」で指定する。 */
import { PARAM_SPECS, sanitizeParams, SPEC_PARAMS, type Params } from '../src/sim/params.ts';
import { readFileSync } from 'node:fs';
import type { DesignCell } from '../src/sim/design.ts';
import { DEFAULT_VERSION, findPreset, RULE_PRESETS } from '../src/sim/presets.ts';
import { parseDesign } from '../src/sim/samples.ts';

const args = process.argv.slice(2);
export const flag = (name: string) => args.includes(name);
export function text(name: string): string | undefined {
  return flag(name) ? args[args.indexOf(name) + 1] : undefined;
}
export function number(name: string, fallback: number): number {
  const value = Number(text(name) ?? fallback);
  if (!Number.isFinite(value)) throw new Error(`数字を指定してください: ${name}`);
  return value;
}
export interface Named {
  name: string;
  cells: DesignCell[];
}
/** 設計の一覧をJSONから読む：[{ "name": "名前", "rows": ["m^ m^", "v^ v^"] }] */
export function designsFrom(option: string): Named[] {
  const file = text(option);
  if (!file) return [];
  return (JSON.parse(readFileSync(file, 'utf8')) as { name: string; rows: string[] }[])
    .map((e) => ({ name: e.name, cells: parseDesign(e.rows, 0, 0) }));
}
export function rulesFromArgs(): Params {
  const id = text('--rule');
  const preset = findPreset(id);
  if (id && !preset) throw new Error(`知らないプリセットです: ${id}（${RULE_PRESETS.map((p) => p.id).join('・')}）`);
  const overrides: Record<string, number> = {};
  // sweep の --try に続く値は比べる候補なので、土台の設定には混ぜない
  for (const a of args.filter((v, i) => v.includes('=') && args[i - 1] !== '--try')) {
    const [key, value] = a.split('=');
    if (!PARAM_SPECS.some((s) => s.key === key)) throw new Error(`知らない設定です: ${key}`);
    overrides[key] = Number(value);
  }
  return sanitizeParams({ ...(flag('--spec') ? SPEC_PARAMS : (preset ?? DEFAULT_VERSION).params), ...overrides });
}
