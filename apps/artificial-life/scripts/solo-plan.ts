/** 第17回の比較の一覧。node --experimental-strip-types scripts/solo-plan.ts [面の番号…] > 一覧.jsonl */
import { STAGES } from '../src/life/stages.ts';
/** 各面で、実際に選べる5地点：中央の草地・西の草地・東の草地・空き地や縁・群れのそば */
export const SPOTS: Record<number, [string, number, number][]> = {
  1: [['中央', 108, 68], ['西', 36, 40], ['東', 184, 98], ['北の空き地', 66, 20], ['南の空き地', 156, 122]],
  2: [['東の草地', 260, 70], ['北東', 196, 44], ['西の群れ', 56, 90], ['中央', 148, 96], ['南東の端', 292, 150]],
  3: [['中央の花園', 150, 90], ['北西の草地', 34, 34], ['南東の草地', 260, 146], ['南西の草地', 38, 136], ['北東の草地', 264, 32]],
  4: [['西の狩場', 76, 96], ['東の群れ', 264, 100], ['中央', 164, 104], ['南東', 284, 168], ['北', 164, 36]],
  5: [['中央', 180, 112], ['北西', 60, 50], ['北東', 300, 50], ['南西', 60, 180], ['南東', 300, 180]],
  6: [['中央', 172, 108], ['北西', 56, 56], ['南西', 56, 164], ['北東', 290, 50], ['南東', 290, 166]],
};
export const DESIGNS = ['moss', 'bramble', 'mite', 'hopper', 'sheep', '殻を運動に', 'fox', 'tiger', 'beetle', 'scarab', 'gsg/g^g/^o^', 'fsf/f^f/^o^', 'gg/^o', 'gr/^o', 'mushroom', 'bear', 'gsf/^^^/ro.', 'gsr/^bo/^.^'];
if (process.argv[1]?.endsWith('solo-plan.ts')) for (const no of process.argv.slice(2).map(Number)) for (const rows of DESIGNS) for (const [, x, y] of SPOTS[no]) console.log(JSON.stringify({ stage: STAGES.find((s) => s.no === no)!.id, rows, x, y }));
