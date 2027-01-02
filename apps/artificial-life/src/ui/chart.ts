import type { World } from '../sim/world.ts';
import { h } from './dom.ts';
import { TEAM_COLOR, TEAM_NAME } from './theme.ts';

const PAD = { left: 34, right: 26, top: 8, bottom: 20 };

/** 個体数の推移。マウスを乗せると、その時点の値を読める。 */
export function createChart(): { element: HTMLElement; draw: (w: World | null) => void } {
  const canvas = h('canvas', { className: 'chart', aria: { label: '個体数の推移', role: 'img' } });
  const readout = h('p', { className: 'muted readout' });
  let world: World | null = null;
  let hoverX: number | null = null;
  canvas.onmousemove = (e) => { hoverX = e.offsetX; draw(world); };
  canvas.onmouseleave = () => { hoverX = null; draw(world); };

  const draw = (w: World | null) => {
    world = w;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width) return;
    const bw = Math.round(width * devicePixelRatio);
    const bh = Math.round(height * devicePixelRatio);
    if (canvas.width !== bw || canvas.height !== bh) Object.assign(canvas, { width: bw, height: bh });
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const [a, b] = w?.stats.history ?? [[], []];
    const last = Math.max(0, a.length - 1);
    let peak = 10;
    for (const line of [a, b]) for (const v of line) if (v > peak) peak = v;
    const unit = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((u) => peak / u <= 4) ?? 1000;
    const top = Math.ceil(peak / unit) * unit;
    const spanX = Math.max(50, last);
    const plotW = width - PAD.left - PAD.right;
    const plotH = height - PAD.top - PAD.bottom;
    const X = (t: number) => PAD.left + (t / spanX) * plotW;
    const Y = (v: number) => PAD.top + (1 - v / top) * plotH;

    ctx.font = '11px system-ui, sans-serif';
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let v = 0; v <= top; v += unit) {
      ctx.strokeStyle = '#2a2f36';
      ctx.beginPath();
      ctx.moveTo(PAD.left, Y(v));
      ctx.lineTo(width - PAD.right, Y(v));
      ctx.stroke();
      ctx.fillStyle = '#99a1ac';
      ctx.fillText(String(v), PAD.left - 6, Y(v));
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${spanX}`, width - PAD.right, height - 5);
    ctx.textAlign = 'left';
    ctx.fillText('0', PAD.left, height - 5);

    // 横1pxにつき1点まで間引く
    const stride = Math.max(1, Math.floor(last / plotW));
    [a, b].forEach((line, team) => {
      if (!line.length) return;
      ctx.strokeStyle = TEAM_COLOR[team];
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let t = 0; t < last; t += stride) ctx.lineTo(X(t), Y(line[t]));
      ctx.lineTo(X(last), Y(line[last]));
      ctx.stroke();
    });
    if (a.length) {
      // 線の終わりに名前を付ける。近いときは上下に離す
      let ya = Y(a[last]);
      let yb = Y(b[last]);
      const gap = 13 - Math.abs(ya - yb);
      if (gap > 0) {
        const s = ya <= yb ? 1 : -1;
        ya -= (s * gap) / 2;
        yb += (s * gap) / 2;
      }
      const clamp = (y: number) => Math.min(PAD.top + plotH + 4, Math.max(PAD.top + 4, y));
      ctx.fillStyle = '#e6e9ed';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', X(last) + 6, clamp(ya));
      ctx.fillText('B', X(last) + 6, clamp(yb));
    }

    if (hoverX !== null && a.length) {
      const t = Math.min(last, Math.max(0, Math.round(((hoverX - PAD.left) / plotW) * spanX)));
      ctx.strokeStyle = '#99a1ac';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(t), PAD.top);
      ctx.lineTo(X(t), PAD.top + plotH);
      ctx.stroke();
      readout.textContent = `${t}ステップ：A ${a[t]}体／B ${b[t]}体`;
    } else readout.textContent = '横軸はステップ。グラフに触れると値が出ます。';
  };

  const legend = h('div', { className: 'row' }, ...TEAM_NAME.map((name, team) =>
    h('span', { className: 'legend', data: { team: String(team) } }, h('span', { className: 'team-mark' }), name)));
  return { element: h('section', { className: 'panel' }, h('h2', {}, '個体数の推移'), legend, canvas, readout), draw };
}
