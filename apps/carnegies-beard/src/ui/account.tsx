import type { Account } from '../cloud/google';
import type { SyncStatus } from '../cloud/useCloudSync';

export type AccountUi =
  | { kind: 'guest'; canLogin: boolean; busy: boolean; error: string | null; onLogin: () => void }
  | {
      kind: 'google'; account: Account; status: SyncStatus; error: string | null; waitingForTap: boolean;
      onReconnect: () => void; onLogout: () => void;
    };

/** Small save-state indicator for a Google account. Quiet while things are fine; a button when it needs you. */
export function SyncBadge({ account }: { account: AccountUi }) {
  if (account.kind !== 'google') return null;
  const { status, error, waitingForTap } = account;
  if (status === 'error' || (status === 'needsConnect' && !waitingForTap)) {
    return (
      <button type="button" className="sync-badge warn" title={error ?? 'Google との接続が切れています'} onClick={account.onReconnect}>
        <span className="sync-dot" />{status === 'error' ? '再試行' : '再接続'}
      </button>
    );
  }
  const label = status === 'saved' ? 'ドライブに保存済み'
    : status === 'needsConnect' ? '未接続（操作するとつなぎます）'
    : status === 'connecting' ? '接続中…' : '保存中…';
  return (
    <span className={'sync-badge ' + status} title={label} role="status">
      <span className="sync-dot" /><span className="sync-label">{label}</span>
    </span>
  );
}

/** Top-right of the project list: log in, or who is logged in plus save state and log out. */
export function AccountMenu({ account }: { account: AccountUi }) {
  if (account.kind === 'guest') {
    if (!account.canLogin) return <p className="account-note">データはこの端末に保存されます</p>;
    return (
      <div className="account">
        <button type="button" className="btn small" disabled={account.busy} onClick={account.onLogin}>
          <GoogleMark />{account.busy ? 'ログイン中…' : 'Google でログイン'}
        </button>
        <p className="account-note">{account.error ?? 'ログインすると Google ドライブに保存され、ほかの端末でも使えます'}
          {' '}<a className="account-link" href="privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a></p>
      </div>
    );
  }
  return (
    <div className="account">
      <div className="account-row">
        <span className="account-name" title={account.account.email}>{account.account.name}</span>
        <button type="button" className="btn ghost small" onClick={account.onLogout}>ログアウト</button>
      </div>
      <SyncBadge account={account} />
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.8-5.4 3.8-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
