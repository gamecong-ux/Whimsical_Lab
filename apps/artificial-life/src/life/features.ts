/**
 * 卵生・胎生（第11回）を使えるようにするか。通常版では false。
 * 第12回で通常プレイから外した。しくみは world.ts に残っていて、第11回のテストと比較実験だけが true にする。
 * 第11回の画面ごと戻す手順は archive/round-11/README.md
 */
export const FEATURES = {
  brood: false,
  /** 「いつ動くか」（空腹時・食料感知時）を使えるようにするか。第16回で外し、通常版は全種が常時移動。過去の比較実験とテストだけが true にする */
  moves: false,
};
