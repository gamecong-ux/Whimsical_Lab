# BLACK WATER

黒い水槽を眺めながら使う、個人用のタスク整理アプリ。
水面をダブルタップするとタスクが降ってきて、MUST（今日必ずやるもの）／MAYBE（出来たらやるもの）のトレイに仕分けられます。
毎日 4 時に現れる泡を割ると魚が少しずつ育ちます。

## 必要なもの

- Node.js 20 以上

## 使い方

```
npm install
npm run dev      # 開発サーバー http://localhost:5173
npm test         # 自動テスト
npm run build    # dist/ に公開用のファイルを作る（Cloudflare Pages で配信）
```

BGM は公開版ではなし。手元で鳴らす方法は [docs/bgm.md](docs/bgm.md) を参照。Google ログインの設定は [docs/google-setup.md](docs/google-setup.md)。

## 構成

- `src/domain/` … タスク・日付・魚の成長などのロジックと保存（テストあり）
- `src/scene/` … 水槽・魚・波紋の描画（canvas）
- `src/ui/` … タスクカード、物理演算の山（Matter.js）、整理画面など
- `docs/spec.md` … 仕様、`docs/progress.md` … 開発の記録
