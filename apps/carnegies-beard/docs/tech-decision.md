# 技術選定（Carnegie's beard）

大きな課題を解決策に分け、その解決策をさらに課題として分けていく PC 向け Web アプリ。
仕様の元は計画書「課題分解アプリ 計画書」（claude.ai のドキュメント）。ここでは技術面の決定と理由を残す。

決定日：2026-11-30

| 項目 | 決定 | 理由 |
| --- | --- | --- |
| 作り方 | Vite + React + TypeScript | 木の操作が多く画面も3つあるので、ビルドなしでは管理しにくい。木の操作ミスを型で防げる。black-water と同じ構成 |
| データの保存先 | 端末内（localStorage）＋ Google ドライブのアプリ専用領域（appDataFolder） | MakeApp の標準。サーバーなしで費用0円 |
| ログイン | Google ログイン（任意）。ゲスト利用を残す | ログインなしでもすぐ使え、ログインするとドライブへ同期する。参考実装は black-water |
| 公開先と費用 | Cloudflare Pages（無料枠）。費用なし | Whimsical Lab の他アプリと同じ。計画書の Vercel / Firebase Hosting からは変更 |
| スマホ対応 | PC 向け。スマホは表示が崩れない程度 | 計画書どおり。分解画面とマップを左右に並べる構図が中心 |
| 追加ライブラリ | React Flow（`@xyflow/react`）＋ dagre（`@dagrejs/dagre`、今も更新されている版）。マップのみ | 拡大・移動・ノードクリックと木の自動整列を自前で作ると重い |

## 計画書から変えた点

- **保存の権限**：計画書は `drive.file`（マイドライブにフォルダを作る）だったが、MakeApp 標準の `drive.appdata`（アプリ専用の隠し領域）にした。ユーザーがファイルを直接見られない代わりに、アプリ内に JSON の書き出し・読み込みを用意してバックアップに使う。
- **公開先**：Vercel / Firebase Hosting → Cloudflare Pages。
- **入れないライブラリ**：
  - Zustand → React 標準（useReducer）で足りる。木データは1か所で持つ
  - Tailwind CSS → Whimsical Lab の暗いトーン（光・ぼかし・ノイズ）に合わせるため素の CSS
  - React Router → 画面は一覧とプロジェクトの2つだけなので、URL の `#` で切り替える
  - Playwright → 画面操作の確認はブラウザで手動。ロジックのテストは Vitest（開発用のみ）

## 公開の設定（Cloudflare Pages）

- ルートディレクトリ：`apps/carnegies-beard`
- ビルドコマンド：`npm run build`
- ビルド出力：`dist`
- ビルド監視パス：`apps/carnegies-beard/*`
