// Google Cloud（BLACK WATER 用プロジェクト）で作った OAuth クライアント ID。公開して問題のない値。
// 空のあいだは Google ログインを出さず、ゲストだけで使える（設定手順は docs/google-setup.md）。
export const GOOGLE_CLIENT_ID: string = '1018391480839-54oils00lr3cf7a7l10de372r9k2satd.apps.googleusercontent.com';

// BGM のファイル（public/ からの相対パス）。null のあいだは BGM を鳴らさず、音量ボタンも出さない。
// 公開版は曲の配信方法とライセンスが決まるまで BGM なし。
export const BGM_SRC: string | null = null;
