/** 第17回の集計。node --experimental-strip-types scripts/solo-table.ts 結果.jsonl → 面×設計のクリア数・クリアまでのステップ・初首位 */
import { readFileSync } from 'node:fs';
import type { Result } from './solo.ts';
const R = readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Result);
for (const key of [...new Set(R.map((r) => JSON.stringify([r.stage, r.more ?? null])))]) {
  const list = R.filter((r) => JSON.stringify([r.stage, r.more ?? null]) === key), won = list.filter((r) => r.state === 'clear');
  console.log(`\n== ${key} クリア ${won.length}/${list.length}、勝てた設計 ${new Set(won.map((r) => r.rows)).size}種、所要の中央値 ${won.map((r) => r.end).sort((a, b) => a - b)[won.length >> 1] ?? '—'}`);
  for (const rows of [...new Set(list.map((r) => r.rows))]) console.log(`${rows.padEnd(14)} ${list.filter((r) => r.rows === rows).sort((a, b) => a.x - b.x).map((r) => `(${r.x},${r.y}) ${r.state === 'clear' ? `★${r.end}/初${r.first}/子${r.births}` : r.state === 'extinct' ? `絶${r.end}/累${r.total}/最高${r.bestRank}位` : `未/累${r.total}/最高${r.bestRank}位`}`).join('  ')}`);
}
