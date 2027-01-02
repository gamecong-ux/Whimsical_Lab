import { AXES, changeOf, gradeText, isOver, type Axis } from '../life/stats.ts';
import type { Chart } from './store.ts';
import { h } from '../ui/dom.ts';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>, text?: string): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
};
const rate = (a: Axis) => Math.max(0, Math.min(1, (a.grade ?? 0) / 10));
const extra = (a: Axis, b?: Axis) => a.why || [changeOf(a, b), isOver(a) ? '目盛り超え' : ''].filter(Boolean).join('・');
const say = (a: Axis, b?: Axis) => `${a.label} ${a.why ? `計算できない（${a.why}）` : `10段階の${gradeText(a)}、${a.text}`}${b && changeOf(a, b) ? `、元は ${b.text}、変化 ${changeOf(a, b)}` : ''}`;
const title = (a: Axis, b?: Axis) => `${a.note}${b ? `。元は ${gradeText(b)}（${b.text}）` : ''}`;

/** 6つの指標の棒グラフと六角形。どちらも同じ値・順番・目盛りで描く */
export function createChart(): { element: HTMLElement; draw(now: Axis[], base: Axis[] | null, kind: Chart): void } {
  const rows = AXES.map(() => {
    const fill = h('i'), mark = h('u'), track = h('div', { className: 'track' }, fill, mark), label = h('span'), value = h('b'), real = h('small'), diff = h('em');
    return { fill, mark, track, label, value, real, diff, row: h('div', { className: 'axis' }, label, h('span', { className: 'figure' }, diff, real, value), track) };
  });
  const bars = h('div', { className: 'bars' }, ...rows.map((r) => r.row)), hex = h('div', { className: 'hex' });
  const element = h('div', {}, bars, hex);
  return {
    element,
    draw(now, base, kind) {
      bars.hidden = kind !== 'bar';
      hex.hidden = kind !== 'hex';
      if (kind === 'bar') now.forEach((a, i) => {
        const r = rows[i], b = base?.[i];
        r.label.textContent = a.label;
        r.value.textContent = gradeText(a);
        r.real.textContent = a.why ? '' : a.text;
        r.diff.textContent = extra(a, b);
        r.fill.style.width = `${rate(a) * 100}%`;
        r.mark.hidden = !b || b.value === null;
        if (b) r.mark.style.left = `${rate(b) * 100}%`;
        r.track.classList.toggle('over', isOver(a));
        r.track.classList.toggle('none', a.value === null);
        r.row.title = title(a, b);
      });
      else {
        const R = 74, cx = 160, cy = 126, at = (i: number, k: number): [number, number] => { const q = Math.PI * 2 * i / AXES.length - Math.PI / 2; return [cx + Math.cos(q) * R * k, cy + Math.sin(q) * R * k]; };
        const path = (f: (i: number) => number | null) => AXES.flatMap((_, i) => { const k = f(i); return k === null ? [] : [at(i, k).map((v) => v.toFixed(1)).join(',')]; }).join(' ');
        const s = svg('svg', { viewBox: '0 0 320 252', role: 'img', 'aria-label': now.map((a, i) => say(a, base?.[i])).join('。') });
        for (const k of [1 / 3, 2 / 3, 1]) s.append(svg('polygon', { points: path(() => k), class: 'grid' }));
        AXES.forEach((_, i) => { const [x, y] = at(i, 1); s.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'grid' })); });
        s.append(svg('polygon', { points: path((i) => (now[i].value === null ? null : rate(now[i]))), class: 'now' }));
        if (base) s.append(svg('polygon', { points: path((i) => (base[i].value === null ? null : rate(base[i]))), class: 'base' }));
        now.forEach((a, i) => {
          const [px, py] = at(i, rate(a)), [x, y] = at(i, 1.2), side = [0, 1, 1, 0, -1, -1][i], anchor = side ? (side > 0 ? 'start' : 'end') : 'middle', top = y + (i === 0 ? -20 : i === 3 ? 6 : -12);
          if (a.value !== null) { const dot = svg('circle', { cx: px, cy: py, r: isOver(a) ? 5 : 3.5, class: isOver(a) ? 'dot over' : 'dot' }); dot.append(svg('title', {}, say(a, base?.[i]))); s.append(dot); }
          const change = extra(a, base?.[i]), label = svg('text', { x, y: top, 'text-anchor': anchor });
          label.append(svg('tspan', { class: 'name' }, a.label), svg('tspan', { x, dy: 14, class: 'value' }, gradeText(a)));
          if (!a.why) label.append(svg('tspan', { dx: 5, class: 'real' }, a.short));
          if (change) label.append(svg('tspan', i === 0 || i === 3 ? { dx: 5, class: 'change' } : { x, dy: 13, class: 'change' }, change));
          label.append(svg('title', {}, title(a, base?.[i])));
          s.append(label);
        });
        hex.replaceChildren(s);
      }
    },
  };
}
