import { cellTotals, populations } from '../sim/match.ts';
import type { World } from '../sim/world.ts';
import { h } from './dom.ts';
import { percent } from './editor.ts';
import { TEAM_NAME } from './theme.ts';

export function createStatsPanel(): { element: HTMLElement; update: (w: World | null) => void } {
  const rows: [string, (w: World, team: 0 | 1) => number | string][] = [
    ['個体数', (w, t) => populations(w)[t]],
    ['細胞数', (w, t) => cellTotals(w)[t]],
    ['出生', (w, t) => w.stats.teams[t].births],
    ['死亡', (w, t) => w.stats.teams[t].starved + w.stats.teams[t].eaten],
    ['　餓死', (w, t) => w.stats.teams[t].starved],
    ['　被食', (w, t) => w.stats.teams[t].eaten],
    ['　産む場所なし', (w, t) => w.stats.teams[t].birthsBlocked],
    ['食べた餌', (w, t) => w.stats.teams[t].foodEaten],
    ['食べた敵細胞', (w, t) => w.stats.teams[t].cellsEaten],
    ['餌から得た量', (w, t) => Math.round(w.stats.teams[t].foodGain)],
    ['敵から得た量', (w, t) => Math.round(w.stats.teams[t].preyGain)],
    ['防御で防いだ攻撃', (w, t) => (w.params.guardHits ? w.stats.teams[t].guardHeld : '–')],
    ['平均の速さ（実測）', (w, t) => {
      const s = w.stats.teams[t];
      return s.lifeSteps ? percent(s.moves / s.lifeSteps) : '–';
    }],
  ];
  const cells = rows.map(() => [h('td'), h('td')]);
  const table = h('table', {},
    h('thead', {}, h('tr', {}, h('th'), ...TEAM_NAME.map((name, team) =>
      h('th', { scope: 'col', data: { team: String(team) } }, h('span', { className: 'team-mark' }), name)))),
    h('tbody', {}, ...rows.map(([label], i) => h('tr', {}, h('th', { scope: 'row' }, label), ...cells[i]))));
  return {
    element: h('section', { className: 'panel' }, h('h2', {}, '統計'), table),
    update: (w) => rows.forEach(([, read], i) =>
      cells[i].forEach((td, team) => { td.textContent = w ? String(read(w, team as 0 | 1)) : '–'; })),
  };
}
