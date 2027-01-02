# 生命圏 / BIOSPHERE を公開する手順

公開先は Cloudflare Pages（無料枠）。サーバーの処理はなく、ビルドした静的ファイルだけを配る。

## 1. GitHub へ送り、本番に反映する

1. `dev/artificial-life` を GitHub へ送り、自動チェックが ✓ になるのを待つ。
2. 確認して「本番に反映」となってから、`main` に取り込む。

## 2. Cloudflare Pages のプロジェクトを作る（はじめの1回だけ）

Cloudflare の画面で、Workers ではなく **Pages** を選び、GitHub の `gamecong-ux/Whimsical_Lab` とつなぐ。

| 設定 | 値 |
| --- | --- |
| プロジェクト名 | `biosphere`（使われていれば、末尾が変わることがある） |
| プロダクションブランチ | `main` |
| フレームワークプリセット | なし |
| ビルドコマンド | `npm run build` |
| ルートディレクトリ | `apps/artificial-life` |
| ビルド出力ディレクトリ | `dist` |
| ビルド監視パス（含める） | `apps/artificial-life/*` |
| 環境変数 | なし（Node の版は `.node-version` の 22） |

できたら「カスタムドメイン」に `biosphere.webconga.com` を足す。

## 3. 公開した画面を確かめる

- `https://biosphere.webconga.com/` が開き、ソロゲームの 01 を始められる
- 「今の世界で試す」が動く（裏側の計算が安全設定に止められていない）
- `/lab.html` で実験室が開く
- スマホの実機で、場所を選んで始められる

## 4. Hub に登録する（3 を確かめたあと）

先に登録すると、開けないリンクが Hub に出る。画面画像とアイコンは `hub/dist/previews/` の `biosphere.png`・`biosphere-icon.svg` に用意してある。`hub/dist/apps.js` を次のように直す。

`works` の「アプリ 04」の行を置きかえる：

```js
  { name: '生命圏', nameEn: 'BIOSPHERE', description: '細胞を並べて生命を設計し、動いている生態系へ放して見守る。', url: 'https://biosphere.webconga.com/', symbol: 'cells', color: '#b9d88c', image: 'previews/biosphere.png', icon: 'previews/biosphere-icon.svg' },
```

`SYMBOL_SVGS` に足す：

```js
  // 細胞を並べて作った生き物（生命圏）
  cells: '<svg class="dial-svg" viewBox="0 0 32 32" fill="currentColor"><path d="M1 4h5v5h-5zM13.4 4h5v5h-5zM25.8 4h5v5h-5zM1 10.2h5v5h-5zM7.2 10.2h5v5h-5zM13.4 10.2h5v5h-5zM19.6 10.2h5v5h-5zM25.8 10.2h5v5h-5zM7.2 16.4h5v5h-5zM13.4 16.4h5v5h-5zM19.6 16.4h5v5h-5zM1 22.6h5v5h-5zM13.4 22.6h5v5h-5zM25.8 22.6h5v5h-5z"/></svg>',
```

## データについて

設計・記録・保存した世界は、遊ぶ人のブラウザの中だけに残る。住所（ドメイン）ごとに分かれるので、`pages.dev` の住所で遊んだ記録は `webconga.com` には出ない。案内する住所は `biosphere.webconga.com` だけにする。
