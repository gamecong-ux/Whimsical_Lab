// どの使い方で開いているか（ゲスト／Google アカウント）を、この端末に覚えておく。
// 初めて開いたとき（未選択）だけ、最初の画面でログインかゲストかを選んでもらう。

import type { Account } from './cloud/google';

export type Session = { kind: 'guest' } | { kind: 'google'; account: Account };

const KEY = 'blackwater:session';

export function loadSession(storage: Storage = localStorage): Session | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Session> & { account?: Partial<Account> };
    if (v.kind === 'guest') return { kind: 'guest' };
    const a = v.account;
    if (v.kind === 'google' && a && typeof a.id === 'string' && typeof a.email === 'string') {
      return { kind: 'google', account: { id: a.id, email: a.email, name: typeof a.name === 'string' ? a.name : a.email } };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null, storage: Storage = localStorage) {
  try {
    if (session) storage.setItem(KEY, JSON.stringify(session));
    else storage.removeItem(KEY);
  } catch {
    // 覚えられなくても、次に開いたとき最初の画面から選び直せばよい
  }
}
