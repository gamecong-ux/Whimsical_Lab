import type { Flock, Stage } from './solo.ts';

const flock = (id: string, each: number, radius: number, ...at: [number, number][]): Flock => ({ id, each, radius, at });

/** ソロゲームの6面。置く数・場所・環境だけを決め、生物の能力には手を加えない */
export const STAGES: readonly Stage[] = [
  { id: 'moss-field', no: 1, name: 'コケの草原', stars: 1, seed: 101, params: { width: 216, height: 136, sun: 0.255, contrast: 0.45 }, faces: ['moss', 'fern'], tryOut: 'sheep',
    lead: '一面のコケ。まだこの草原を食べる動物はいない。', traits: ['日当たりがよい', '動物がいない'],
    plants: [flock('moss', 14, 13, [36, 40], [32, 96], [92, 34], [108, 68], [96, 104], [128, 50], [124, 96], [184, 36], [186, 98]), flock('fern', 6, 9, [64, 68], [156, 66], [108, 20])], grow: 300 },
  { id: 'great-valley', no: 2, name: '大移動の谷', stars: 2, seed: 202, params: { width: 312, height: 168, contrast: 0.55 }, faces: ['mite', 'hopper', 'bramble'],
    lead: 'コダニとハネムシが草を食べ尽くす。大きな群れも、誰かにとっては食べ物だ。', traits: ['群れが西にかたまる', '東は手つかずの草地'],
    plants: [flock('moss', 12, 13, [36, 36], [40, 88], [34, 136], [84, 56], [88, 116], [140, 36], [148, 100], [196, 48], [204, 124], [248, 76], [272, 34], [276, 130]), flock('fern', 9, 12, [60, 64], [112, 88], [172, 70], [228, 40], [232, 104], [288, 84]), flock('bramble', 7, 11, [64, 112], [132, 136], [216, 76], [260, 104])], grow: 280,
    flocks: [flock('mite', 16, 12, [40, 44], [44, 92], [38, 132], [80, 72]), flock('hopper', 12, 12, [64, 40], [72, 104], [56, 136])] },
  { id: 'gaping-garden', no: 3, name: '口を開けた花園', stars: 3, seed: 303, params: { width: 296, height: 176, sun: 0.26 }, faces: ['trap', 'hopper', 'beetle'],
    lead: '緑の濃い場所ほど、動かずに獲物を待つ口が多い。', traits: ['日当たりがよい', '餌場の縁に食虫植物'],
    plants: [flock('moss', 13, 13, [104, 60], [112, 104], [148, 52], [152, 88], [148, 124], [188, 64], [192, 108], [32, 32], [36, 140], [264, 30], [262, 146]), flock('fern', 9, 12, [128, 76], [172, 92], [136, 112], [40, 84], [256, 88]), flock('bramble', 7, 10, [120, 36], [176, 132], [72, 96], [224, 56])], grow: 260,
    flocks: [flock('trap', 4, 8, [88, 58], [92, 112], [166, 148], [212, 62], [210, 116]), flock('mite', 10, 10, [112, 64], [184, 108]), flock('hopper', 10, 10, [152, 72], [136, 116]), flock('beetle', 6, 10, [100, 92], [200, 84])] },
  { id: 'tiger-ground', no: 4, name: 'オオトラの狩場', stars: 4, seed: 404, params: { width: 328, height: 200, sun: 0.25, decay: 0.0008 }, faces: ['tiger', 'tortoise', 'sheep', 'beetle'],
    lead: '同じ草原でも、今度は危険な場所が動く。群れが去ったあとには死骸が残る。', traits: ['死骸が長く残る', '西の群れが狩場'],
    plants: [flock('moss', 12, 13, [36, 44], [44, 104], [40, 160], [92, 64], [96, 132], [160, 40], [164, 104], [160, 164], [228, 60], [236, 132], [288, 40], [292, 100], [284, 160]), flock('fern', 9, 13, [68, 84], [72, 148], [128, 96], [196, 76], [260, 88], [256, 156]), flock('bramble', 8, 11, [112, 40], [124, 164], [200, 128], [304, 72])], grow: 280,
    flocks: [flock('mite', 9, 10, [48, 56], [272, 140]), flock('hopper', 8, 10, [80, 72], [84, 136]), flock('sheep', 9, 10, [56, 92], [264, 120]), flock('tortoise', 4, 11, [88, 104], [288, 156]), flock('tiger', 3, 10, [68, 72], [72, 128]), flock('beetle', 7, 11, [96, 88], [236, 100])] },
  { id: 'first-land', no: 5, name: 'はじまりの大地', stars: 5, seed: 26, params: {}, faces: ['tiger', 'fox', 'sheep', 'scarab'],
    lead: '15種が暮らす、いつもの世界。これまで作った生物を、どこに放つか。', traits: ['15種がそろう', '標準の環境'] },
  { id: 'twilight-wood', no: 6, name: '薄明の森', stars: 6, seed: 606, params: { width: 344, height: 216, sun: 0.17, decay: 0.0004 }, faces: ['mushroom', 'scarab', 'tortoise', 'fox'],
    lead: '光は弱く、草はまばら。倒れたものは、なかなか朽ちない。森は何を食べて生きているのだろう。', traits: ['日照が弱い', '死骸が長く残る'],
    plants: [flock('moss', 12, 13, [50, 50], [170, 50], [290, 50], [50, 160], [170, 160], [296, 164]), flock('fern', 8, 12, [110, 104], [240, 108]), flock('bramble', 9, 11, [80, 80], [264, 140], [172, 108]), flock('mushroom', 10, 12, [110, 50], [230, 50], [110, 160], [236, 166], [172, 90])], grow: 320,
    flocks: [flock('tortoise', 5, 11, [60, 60], [280, 156], [172, 120]), flock('mite', 12, 10, [280, 56], [60, 156]), flock('beetle', 8, 10, [172, 60], [120, 120]), flock('scarab', 7, 10, [230, 120], [172, 160]), flock('fox', 5, 10, [100, 80], [250, 90])] },
];
export const findStage = (id: unknown): Stage | undefined => STAGES.find((s) => s.id === id);
