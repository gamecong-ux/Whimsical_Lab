/**
 * 生命圏を画面なしで進め、DNAごとの個体数の移り変わりを出す。
 * 例：npm run life -- --world showcase --seeds 7,8 --steps 6000 --every 1000 sun=0.08
 */
import { cleanParams } from '../src/life/params.ts';
import { buildWorld, findScenario } from '../src/life/scenarios.ts';
import { stepWorld, storedEnergy } from '../src/life/world.ts';

const args = process.argv.slice(2);
const opt = (name: string, fallback: string) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const scenario = findScenario(opt('--world', 'showcase'));
const steps = Number(opt('--steps', '6000')), every = Number(opt('--every', '1000'));
const over = Object.fromEntries(args.filter((a) => /^\w+=/.test(a)).map((a) => [a.split('=')[0], Number(a.split('=')[1])]));
for (const seed of opt('--seeds', String(scenario.seed)).split(',').map(Number)) {
  const w = buildWorld(scenario, cleanParams({ ...scenario.params, ...over }), seed);
  console.log(`\n${scenario.name} シード${seed}`);
  console.log(['tick', ...w.species.map((s) => s.name.slice(0, 5)), '合計', 'ms/step'].join('\t'));
  const row = (ms: number) => console.log([w.tick, ...w.species.map((s) => s.pop), w.list.length, ms.toFixed(2)].join('\t'));
  row(0);
  for (let i = 0; i < steps; i += every) {
    const t = performance.now();
    for (let j = 0; j < every; j++) stepWorld(w);
    row((performance.now() - t) / every);
  }
  const l = w.ledger, inn = l.sun + l.placed, out = l.upkeep + l.move + l.waste + l.decay;
  if (args.includes('--detail')) {
    for (const s of w.species) console.log(s.name, '出生', s.births, '死因', JSON.stringify(s.deaths), '獲得', JSON.stringify(Object.fromEntries(Object.entries(s.gained).map(([k, v]) => [k, Math.round(v)]))));
    console.log('収支のずれ', (inn - out - storedEnergy(w)).toFixed(2), '入力', inn.toFixed(0));
  }
}
