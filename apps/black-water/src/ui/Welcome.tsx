import { useEffect } from 'react';
import { Aquarium } from '../scene/Aquarium';
import { isNight } from '../domain/day';

interface Props {
  googleReady: boolean;
  busy: boolean;
  error: string | null;
  onGoogle: () => void;
  onGuest: () => void;
}

/** 初めて開いたとき（またはログアウト後）の入口。Google でログインするか、ゲストで使うかを選ぶ。 */
export function Welcome({ googleReady, busy, error, onGoogle, onGuest }: Props) {
  const night = isNight(Date.now(), 'auto', 21);
  useEffect(() => {
    document.documentElement.dataset.time = night ? 'night' : 'morning';
  }, [night]);
  return (
    <>
      <Aquarium night={night} fishScale={1} fishLife={null} fishScatter={0} onFishTap={() => {}} />
      <main className="welcome">
        <h1 className="welcome-title">BLACK WATER</h1>
        <p className="welcome-lead">黒い水槽を眺めながら、今日やることを整える。</p>
        <div className="welcome-actions">
          {googleReady && (
            <button className="welcome-google" onClick={onGoogle} disabled={busy}>
              {busy ? 'ログイン中…' : 'Google でログイン'}
            </button>
          )}
          <button className="welcome-guest" onClick={onGuest} disabled={busy}>ゲストで使う</button>
        </div>
        {error && <p className="welcome-error" role="alert">{error}</p>}
        <p className="welcome-note">
          {googleReady
            ? 'Google でログインすると、タスクと魚が Google ドライブのこのアプリ専用の領域に保存され、ほかの端末でも続きから使えます。ほかのドライブ内ファイルにはアクセスしません。ゲストはこの端末のブラウザにだけ保存します。'
            : 'この環境では Google ログインを使えません。ゲストとして、この端末のブラウザに保存して使えます。'}
        </p>
        <a className="welcome-privacy" href="privacy.html">プライバシーポリシー</a>
      </main>
    </>
  );
}
