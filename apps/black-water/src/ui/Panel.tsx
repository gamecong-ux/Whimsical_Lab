import { useEffect, useRef, useState } from 'react';
import { TITLE_MAX, type Action, type Data, type Task } from '../domain/tasks';
import type { Account } from '../cloud/google';

interface Props {
  data: Data;
  dispatch: (a: Action) => void;
  onClose: () => void;
  onResetLayout: () => void;
  /** Google でログイン中ならそのアカウント。ゲストなら null。 */
  account: Account | null;
  googleReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Panel({ data, dispatch, onClose, onResetLayout, account, googleReady, onSignIn, onSignOut }: Props) {
  const [tab, setTab] = useState<'all' | 'archive'>('all');
  const panel = useRef<HTMLElement>(null);
  const archived = data.tasks.filter((t) => t.archivedAt !== null).sort((a, b) => b.archivedAt! - a.archivedAt!);
  const active = data.tasks.filter((t) => t.archivedAt === null).sort((a, b) => a.createdAt - b.createdAt);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="panel" ref={panel} tabIndex={-1} aria-label="整理画面">
        <header className="panel-head">
          <div role="tablist">
            <button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>すべて</button>
            <button role="tab" aria-selected={tab === 'archive'} onClick={() => setTab('archive')}>
              アーカイブ{archived.length > 0 && <span className="count">{archived.length}</span>}
            </button>
          </div>
          <button className="icon" aria-label="閉じる" onClick={onClose}>×</button>
        </header>

        <div className="panel-body">
          {tab === 'all' ? (
            <section>
              {active.length === 0 && <p className="empty">タスクはありません</p>}
              <ul>
                {active.map((t) => <Row key={t.id} task={t} dispatch={dispatch} />)}
              </ul>
            </section>
          ) : (
            <section>
              {archived.length === 0 && <p className="empty">アーカイブはまだありません</p>}
              <ul>
                {archived.map((t) => (
                  <li key={t.id} className="row">
                    <span className="row-title archived">{t.title}</span>
                    <time className="row-meta">{new Date(t.archivedAt!).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}</time>
                    <button onClick={() => dispatch({ type: 'restore', id: t.id, now: Date.now() })}>復元</button>
                    <button
                      className="danger"
                      onClick={() => window.confirm(`「${t.title}」を完全に削除しますか？元に戻せません。`) && dispatch({ type: 'remove', id: t.id })}
                    >
                      削除
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <footer className="panel-foot">
          <label>
            朝と夜
            <select
              value={data.settings.mode}
              onChange={(e) => dispatch({ type: 'settings', settings: { mode: e.target.value as Data['settings']['mode'] } })}
            >
              <option value="auto">時刻で自動</option>
              <option value="morning">いつも朝</option>
              <option value="night">いつも夜</option>
            </select>
          </label>
          <label>
            夜の始まり
            <select
              value={data.settings.nightStartHour}
              onChange={(e) => dispatch({ type: 'settings', settings: { nightStartHour: Number(e.target.value) } })}
            >
              {Array.from({ length: 12 }, (_, i) => i + 12).map((h) => <option key={h} value={h}>{h}:00</option>)}
            </select>
          </label>
          {/* Not a <label>: clicking a label's text would press the button inside it. */}
          <div className="foot-row">
            MUST・MAYBE・＋ の位置
            <button className="reset-layout" onClick={onResetLayout}>元に戻す</button>
          </div>
          <div className="foot-row account">
            {account ? (
              <>
                <span className="account-name" title={account.email}>{account.email}</span>
                <button className="reset-layout" onClick={() => window.confirm('ログアウトしますか？この端末に保存されたデータは残り、次にログインしたときにドライブと同期されます。') && onSignOut()}>ログアウト</button>
              </>
            ) : (
              <>
                <span>ゲスト（この端末にだけ保存）</span>
                {googleReady
                  ? <button className="reset-layout" onClick={onSignIn}>Google でログイン</button>
                  : <button className="reset-layout" onClick={onSignOut}>最初の画面へ</button>}
              </>
            )}
          </div>
        </footer>
      </aside>
    </div>
  );
}

function Row({ task, dispatch }: { task: Task; dispatch: (a: Action) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null && draft.trim()) dispatch({ type: 'edit', id: task.id, title: draft, note: task.note, now: Date.now() });
    setDraft(null);
  };
  return (
    <li className="row">
      {draft === null ? (
        <button className="row-title" title="クリックで編集" onClick={() => setDraft(task.title)}>{task.title}</button>
      ) : (
        <input
          autoFocus
          value={draft}
          maxLength={TITLE_MAX}
          aria-label="タイトルを編集"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) save();
            if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); }
          }}
        />
      )}
      <button aria-label={`「${task.title}」をアーカイブ`} onClick={() => dispatch({ type: 'archive', id: task.id, now: Date.now() })}>✓</button>
    </li>
  );
}
