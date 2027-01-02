# 第11回（卵生・胎生あり）の保管と戻し方

第12回で、卵生・胎生を通常版から外しました。その直前の `apps/artificial-life` を、画面・テスト・計測スクリプト・報告書ごと保管しています。第11回だけの状態はGitに残っていないため、コミットではなくこのファイルが復元元です。**圧縮ファイルはリポジトリに入れていません**（公開リポジトリのため）。作業したPCのこのフォルダにだけあります。作業フォルダごと片付けるときは、先に別の場所へ写してください。

- 中身：`artificial-life-round-11.tar.gz`（`node_modules`・`dist`・`survey-out` を除く全ファイル）
- SHA-256：`703f5b2b2fd852c0e9b264d99b530e39bde23c65c3e5b901331a84da7672787b`
- 元のコミット：`f662cc2`（第9回まで）＋未コミットの第10回・第11回

## 別のフォルダで第11回の版を動かす（おすすめ。今の版には触れない）

`apps/artificial-life` で、Git Bash から実行します。

```sh
mkdir -p ../../../artificial-life-round-11
tar -xzf archive/round-11/artificial-life-round-11.tar.gz -C ../../../artificial-life-round-11
cd ../../../artificial-life-round-11 && npm ci && npm run dev
```

## 保存したデータ

第12回の版は、第11回までの保存を書き換えません。

- 設計と設定：localStorage の `artificial-life:biosphere:v1`（第12回からは `…:v2` に書く）
- 保存した世界：IndexedDB `artificial-life-biosphere` の `one`（第12回からは `two` に書く）

ブラウザの保存は住所（ホスト名とポート）ごとに分かれます。第11回の版で前のデータを開くには、**前と同じ住所**で動かしてください（例：今の版を止め、同じポートを `npm run dev -- --port 5196 --strictPort` で指定）。

## しくみだけを有効にする

法則の部分は今のコードにも残っています。`src/life/features.ts` の `brood` を `true` にすると、細胞・設定・サンプル・「子育ての観察」が戻ります。第11回のテスト（`tests/brood.test.ts`）と比較実験（`npm run brood`）は、自分でこれを有効にして動きます。
