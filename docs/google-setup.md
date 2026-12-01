# Google ログインの設定手順（BLACK WATER）

Google でログインすると、データ（タスク・設定・魚）は Google ドライブの **アプリ専用領域（appDataFolder）** に `blackwater.json` として保存されます。利用者のほかのドライブ内ファイルは読めず、触れません。サーバーは不要です。

設定が終わるまでは、最初の画面に「ゲストで使う」だけが表示されます。

## 1. Google Cloud プロジェクトを作る

1. [Google Cloud Console](https://console.cloud.google.com/) で **新しいプロジェクト** を作成する（例：`BLACK WATER`）。I like it とは別のプロジェクトにする。
2. 「API とサービス」→「ライブラリ」で **Google Drive API** を有効にする。

## 2. OAuth 同意画面（Google Auth Platform）

- アプリ名：`BLACK WATER`
- ユーザーの種類：外部
- スコープ：`openid`、`email`、`profile`、`https://www.googleapis.com/auth/drive.appdata`
- 公開ステータス：まずは「テスト」のままで、**テストユーザーに自分の Google アカウントを追加** する。
  - 一般公開する場合は「本番」に切り替える。`drive.appdata` は Google の確認（審査）が必要になる場合があるので、公開前に確認する。

## 3. OAuth クライアント ID を作る

「認証情報」→「OAuth クライアント ID を作成」→ 種類「ウェブ アプリケーション」。

- 承認済みの JavaScript 生成元に、アプリを開く URL のオリジンを追加する
  - 開発：`http://localhost:5173`（必要なら `http://localhost:5174` も）
  - 公開先：例 `https://black-water-xxx.pages.dev`（公開 URL が決まったら追加）
- リダイレクト URI は不要。

## 4. アプリに設定する

発行されたクライアント ID を `src/config.ts` の `GOOGLE_CLIENT_ID` に貼り付ける。クライアント ID は公開して問題のない値（シークレットは使わない）。

## 補足

- `dist/index.html` をファイルとして直接開いた場合（`file://`）は Google ログインが使えないため、ゲストとして開く。
- ログインの有効期限は約 1 時間。切れると画面上部に「再接続」が出る。変更はその間も端末内に保存され、再接続するとドライブへ送られる。
