# Google ログインの設定手順（BLACK WATER）

Google でログインすると、データ（タスク・設定・魚）は Google ドライブの **アプリ専用領域（appDataFolder）** に `blackwater.json` として保存されます。利用者のほかのドライブ内ファイルは読めず、触れません。サーバーは不要です。

設定が終わるまでは、最初の画面に「ゲストで使う」だけが表示されます。

**現在の設定（2027-01-01）**：Google Cloud プロジェクト `BLACK WATER`（ID `black-water-516409`）、OAuth クライアント「BLACK WATER Web」、公開ステータスは「テスト中」。承認済みの JavaScript 生成元は `http://localhost:5174`・`http://localhost:5173`・`https://black-water.webconga.com`（本番）・`https://black-water-2gb.pages.dev`（以前からの URL）・`https://dev-black-water.black-water-2gb.pages.dev`（開発ブランチの試し見）。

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
  - 公開先：`https://black-water.webconga.com` と `https://black-water-2gb.pages.dev`（Cloudflare Pages プロジェクト `black-water`）
  - 開発ブランチの試し見：`https://dev-black-water.black-water-2gb.pages.dev`
- リダイレクト URI は不要。

## 4. アプリに設定する

発行されたクライアント ID を `src/config.ts` の `GOOGLE_CLIENT_ID` に貼り付ける。クライアント ID は公開して問題のない値（シークレットは使わない）。

## 補足

- 公開は web 版（Cloudflare Pages）のみ。ファイルを直接開いた場合（`file://`）は Google ログインが使えず、ゲストとして開く。
- ログインの有効期限は約 1 時間で、ページを開き直したときも切れる。切れているあいだは、次に画面に触れた（タップ・クリック・キー入力）瞬間に裏で接続し直す（許可済みなら Google の小窓が一瞬開いて閉じる）。自動で試すのは切れるたびに 1 回で、失敗したときだけ上部に控えめな案内と「つなぐ」ボタンが出る。変更はその間も端末内に保存され、つながるとドライブへ送られる。
