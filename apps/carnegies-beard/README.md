# Carnegie's beard

大きな課題を「解決策」に分け、その解決策をさらに課題として分けていく PC 向け Web アプリ。
分けきった末端（端）を実行してチェックし、すべての端にチェックが付けば目標達成。

- 技術選定：[docs/tech-decision.md](docs/tech-decision.md)
- 仕様の元：claude.ai のドキュメント「課題分解アプリ 計画書」

## 動かし方

```
npm install
npm run dev     # 開発用サーバー
npm test        # 木の操作ルールのテスト（Vitest）
npm run build   # dist/ に公開用ファイルを出力
```

## フォルダ

```
src/
  domain/   木の操作（追加・上への拡張・2種類の削除・完了判定）。画面に依存しない
  storage/  保存の窓口（Repository）。今は端末内（localStorage）
  ui/       一覧、分解画面、全体マップ（TreeMap）、共通部品
```

## 進み具合

- [x] フェーズ1：分解の基本（端末内に保存）
- [x] フェーズ2：マップ（React Flow ＋ dagre）。分解画面の右に並べて表示、「マップ」ボタンで開閉
- [ ] フェーズ3：Google ログインとドライブ（appDataFolder）同期、JSON の書き出し・読み込み
- [ ] フェーズ4：仕上げと公開（Cloudflare Pages）
