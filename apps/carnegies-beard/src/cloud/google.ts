// Google ログイン（Google Identity Services のトークン方式）と、Google ドライブの
// アプリ専用領域（appDataFolder）への保存。サーバーは持たず、ブラウザから直接ドライブを読み書きする。
// 要求する権限はプロフィールと drive.appdata だけで、利用者のほかのファイルには触れられない。

import { GOOGLE_CLIENT_ID } from '../config';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = ['openid', 'email', 'profile', DRIVE_SCOPE].join(' ');
export const FILE_NAME = 'carnegies-beard.json';

export interface Account {
  /** Google のアカウント ID（変わらない）。端末内の保存場所の名前に使う。 */
  id: string;
  email: string;
  name: string;
}

export class AuthError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Google ログインが使えるか。設定前や、ファイルを直接開いた（file://）ときは使えない。 */
export const googleAvailable = () => GOOGLE_CLIENT_ID !== '' && /^https?:$/.test(location.protocol);

interface TokenResponse { access_token: string; expires_in: number | string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken(opts: { prompt?: string; login_hint?: string }): void }
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(cfg: {
        client_id: string;
        scope: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string }) => void;
      }): TokenClient;
      hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean;
      revoke(token: string, done?: () => void): void;
    };
  };
}
declare global {
  interface Window { google?: Gis }
}

let gisLoading: Promise<Gis> | null = null;
/** ログイン用のスクリプトを必要になったときだけ読み込む（ゲストでは読み込まない）。 */
function loadGis(): Promise<Gis> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  gisLoading ??= new Promise<Gis>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error('gis')));
    s.onerror = () => {
      gisLoading = null;
      reject(new AuthError('load', 'Google のログイン機能を読み込めませんでした。通信状況を確認してください。'));
    };
    document.head.append(s);
  });
  return gisLoading;
}

/**
 * ログイン用のスクリプトを先に読み込んでおく。開き直したあとの最初のクリックで裏の再接続をするとき、
 * そこから読み込み始めると小窓を開くのが遅れ、ブラウザにブロックされることがあるため。
 */
export function preloadGoogle() {
  loadGis().catch(() => { /* 読めなければ、接続するときにもう一度試す */ });
}

export class GoogleSession {
  private token: string | null = null;
  private expiresAt = 0;
  private fileId: string | null = null;

  constructor(public account: Account | null = null) {}

  get connected() { return this.token !== null && Date.now() < this.expiresAt - 60_000; }

  /**
   * ポップアップでログイン（またはトークンの取り直し）をする。ポップアップを開くため、
   * ボタンを押したときなど、利用者の操作の中で呼ぶこと。
   */
  async connect(selectAccount = false): Promise<Account> {
    const gis = await loadGis();
    const resp = await new Promise<TokenResponse>((resolve, reject) => {
      const client = gis.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: SCOPES,
        callback: (r) => {
          if (r.error) return reject(new AuthError(r.error, r.error_description || 'ログインできませんでした。'));
          if (!gis.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
            return reject(new AuthError('drive_denied', 'Google ドライブへの保存が許可されませんでした。保存するには許可が必要です。'));
          }
          resolve(r);
        },
        error_callback: (e) =>
          reject(new AuthError(e?.type ?? 'popup', e?.type === 'popup_closed'
            ? 'ログイン画面が閉じられました。'
            : 'ログイン画面を開けませんでした。ポップアップがブロックされていないか確認してください。')),
      });
      const opts: { prompt?: string; login_hint?: string } = { prompt: selectAccount || !this.account ? 'select_account' : '' };
      if (this.account && !selectAccount) opts.login_hint = this.account.email;
      client.requestAccessToken(opts);
    });
    this.token = resp.access_token;
    this.expiresAt = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
    const r = await this.fetch('https://www.googleapis.com/oauth2/v3/userinfo');
    const u = (await r.json()) as { sub: string; email: string; name?: string };
    const account = { id: u.sub, email: u.email, name: u.name ?? u.email };
    if (this.account && this.account.id !== account.id) {
      // 別のアカウントで入り直した：前のアカウントのドライブとは混ぜない
      this.fileId = null;
    }
    this.account = account;
    return account;
  }

  async signOut() {
    const token = this.token;
    this.token = null;
    this.expiresAt = 0;
    this.fileId = null;
    if (token) {
      try {
        const gis = await loadGis();
        gis.accounts.oauth2.revoke(token);
      } catch {
        // ログアウト自体は端末側で済んでいる
      }
    }
  }

  private async fetch(url: string, init: RequestInit = {}): Promise<Response> {
    if (!this.connected) throw new AuthError('expired', 'Google との接続が切れました。再接続してください。');
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${this.token}` } });
    } catch {
      throw new Error('通信できませんでした。ネットワーク接続を確認してください。');
    }
    if (res.status === 401) {
      this.token = null;
      throw new AuthError('expired', 'Google との接続が切れました。再接続してください。');
    }
    if (!res.ok) throw new Error(`Google ドライブでエラーが発生しました（${res.status}）`);
    return res;
  }

  /** ドライブの保存ファイルを読む。まだなければ null。modifiedTime は同期の判断に使う。 */
  async download(): Promise<{ raw: string; modifiedTime: string } | null> {
    const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const list = await this.fetch(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
    const { files } = (await list.json()) as { files: { id: string; modifiedTime: string }[] };
    if (!files.length) {
      this.fileId = null;
      return null;
    }
    this.fileId = files[0].id;
    const body = await this.fetch(`${API}/files/${this.fileId}?alt=media`);
    return { raw: await body.text(), modifiedTime: files[0].modifiedTime };
  }

  /** 最後に保存された時刻だけを確かめる（ほかの端末で変わったかの確認用）。 */
  async remoteModifiedTime(): Promise<string | null> {
    if (!this.fileId) return (await this.download())?.modifiedTime ?? null;
    const r = await this.fetch(`${API}/files/${this.fileId}?fields=modifiedTime`);
    return ((await r.json()) as { modifiedTime: string }).modifiedTime;
  }

  /** ドライブへ保存し、保存後の modifiedTime を返す。 */
  async upload(raw: string): Promise<string> {
    const body = new Blob([raw], { type: 'application/json' });
    if (this.fileId) {
      const r = await this.fetch(`${UPLOAD}/files/${this.fileId}?uploadType=media&fields=modifiedTime`, { method: 'PATCH', body });
      return ((await r.json()) as { modifiedTime: string }).modifiedTime;
    }
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] })], { type: 'application/json' }));
    form.append('file', body);
    const r = await this.fetch(`${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', body: form });
    const f = (await r.json()) as { id: string; modifiedTime: string };
    this.fileId = f.id;
    return f.modifiedTime;
  }
}
