import { useCallback, useState } from 'react';
import App from './App';
import { GoogleSession, googleAvailable } from './cloud/google';
import { accountKey, STORAGE_KEY } from './domain/storage';
import { loadSession, saveSession, type Session } from './session';
import { Welcome } from './ui/Welcome';

/** 使い方（ゲスト／Google アカウント）を決めて、その保存場所で App を開く。 */
export default function Root() {
  const [session, setSession] = useState<Session | null>(() => {
    const s = loadSession();
    // Google ログインが使えない環境（ファイルを直接開いたときなど）では、前回 Google でもゲストとして開く
    return s?.kind === 'google' && !googleAvailable() ? null : s;
  });
  const [cloud, setCloud] = useState<GoogleSession | null>(() =>
    session?.kind === 'google' ? new GoogleSession(session.account) : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = useCallback(async () => {
    const next = new GoogleSession();
    setBusy(true);
    setError(null);
    try {
      const account = await next.connect(true);
      const key = accountKey(account.id);
      // このアカウントで初めて開く端末なら、ゲストで使っていたデータを引き継ぐ（ドライブにデータがあれば統合される）
      if (localStorage.getItem(key) === null) {
        const guest = localStorage.getItem(STORAGE_KEY);
        if (guest !== null) {
          localStorage.setItem(key, guest);
          localStorage.setItem(`${key}:sync`, JSON.stringify({ remoteTime: null, dirty: true }));
        }
      }
      const s: Session = { kind: 'google', account };
      saveSession(s);
      setCloud(next);
      setSession(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ログインできませんでした。');
    } finally {
      setBusy(false);
    }
  }, []);

  const chooseGuest = useCallback(() => {
    const s: Session = { kind: 'guest' };
    saveSession(s);
    setCloud(null);
    setSession(s);
  }, []);

  const signOut = useCallback(async () => {
    await cloud?.signOut();
    saveSession(null);
    setCloud(null);
    setSession(null);
  }, [cloud]);

  if (!session) {
    return <Welcome googleReady={googleAvailable()} busy={busy} error={error} onGoogle={signIn} onGuest={chooseGuest} />;
  }
  const key = session.kind === 'google' ? accountKey(session.account.id) : STORAGE_KEY;
  return (
    <App
      key={key}
      storageKey={key}
      session={session}
      cloud={cloud}
      googleReady={googleAvailable()}
      onSignIn={signIn}
      onSignOut={signOut}
    />
  );
}
