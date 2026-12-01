import { useCallback, useEffect, useState } from 'react';
import { AuthError, GoogleSession, googleAvailable, preloadGoogle, type Account } from './cloud/google';
import { markUnsynced, useCloudSync } from './cloud/useCloudSync';
import { createProject, renameProject, type Project } from './domain/tree';
import { loadSession, saveSession, type Session } from './session';
import {
  accountKey, GUEST_KEY, loadStore, mergeStores, parseStore, planImport, putProject, removeProject, saveStore,
  type ImportPlan, type Store,
} from './storage/store';
import type { AccountUi } from './ui/account';
import { Breakdown } from './ui/Breakdown';
import { Dialog } from './ui/parts';
import { ProjectList } from './ui/ProjectList';

// Routes live in the hash: #/ = list, #/p/<projectId>/<nodeId> = breakdown.
type Route = { page: 'list' } | { page: 'project'; projectId: string; nodeId: string | null };

function parse(hash: string): Route {
  const m = hash.match(/^#\/p\/([^/]+)(?:\/([^/]+))?/);
  return m ? { page: 'project', projectId: decodeURIComponent(m[1]), nodeId: m[2] ? decodeURIComponent(m[2]) : null } : { page: 'list' };
}

function go(route: Route) {
  location.hash = route.page === 'list' ? '#/' : `#/p/${route.projectId}${route.nodeId ? '/' + route.nodeId : ''}`;
}

const hasLocal = (key: string) => { try { return localStorage.getItem(key) !== null; } catch { return false; } };

/** Chooses guest or Google account, and handles logging in and out. The data itself lives in Workspace. */
export function App() {
  const [session, setSession] = useState<Session>(() => loadSession() ?? { kind: 'guest' });
  const [cloud, setCloud] = useState<GoogleSession | null>(() =>
    session.kind === 'google' && googleAvailable() ? new GoogleSession(session.account) : null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [askSeed, setAskSeed] = useState<{ gs: GoogleSession; account: Account; count: number } | null>(null);

  // A Google session saved earlier but Google login unavailable now (file://, no client ID): open as guest.
  const google = session.kind === 'google' && cloud ? session : null;
  const storageKey = google ? accountKey(google.account.id) : GUEST_KEY;

  useEffect(() => { if (google) preloadGoogle(); }, [google]);

  const enter = (gs: GoogleSession, account: Account, seed: boolean) => {
    if (seed) {
      // Bring the guest's projects along; the first sync then merges them with what Drive already has.
      const key = accountKey(account.id);
      const guest = loadStore(GUEST_KEY);
      saveStore(key, mergeStores(loadStore(key), { ...guest, deleted: {} }));
      markUnsynced(key);
    }
    const s: Session = { kind: 'google', account };
    saveSession(s);
    setSession(s);
    setCloud(gs);
    setAskSeed(null);
  };

  const login = async () => {
    setLoggingIn(true);
    setLoginError(null);
    const gs = new GoogleSession();
    try {
      const account = await gs.connect(true);
      const count = Object.keys(loadStore(GUEST_KEY).projects).length;
      // Only the first time this account is used on this device, and only if the guest has something.
      if (count > 0 && !hasLocal(accountKey(account.id))) setAskSeed({ gs, account, count });
      else enter(gs, account, false);
    } catch (e) {
      if (!(e instanceof AuthError && e.code === 'popup_closed')) setLoginError(e instanceof Error ? e.message : 'ログインできませんでした。');
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = async () => {
    await cloud?.signOut();
    const s: Session = { kind: 'guest' };
    saveSession(s);
    setSession(s);
    setCloud(null);
  };

  return (
    <>
      <Workspace key={storageKey} storageKey={storageKey} cloud={google ? cloud : null} account={google?.account ?? null}
        guest={{ canLogin: googleAvailable(), busy: loggingIn, error: loginError, onLogin: () => void login() }}
        onLogout={() => void logout()} />
      {askSeed && (
        <Dialog title="この端末のプロジェクトを入れますか？" onClose={() => enter(askSeed.gs, askSeed.account, false)}>
          <p>ゲストで作ったプロジェクトが {askSeed.count} 件あります。{askSeed.account.email} にも入れて、ドライブに保存しますか？</p>
          <p>入れなくても、ゲストのプロジェクトはこの端末に残ります（ログアウトすると見られます）。</p>
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={() => enter(askSeed.gs, askSeed.account, false)}>入れない</button>
            <button type="button" className="btn primary" onClick={() => enter(askSeed.gs, askSeed.account, true)}>入れる</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** One person's data (guest, or one Google account): saved on this device, synced to Drive when logged in. */
function Workspace({ storageKey, cloud, account, guest, onLogout }: {
  storageKey: string;
  cloud: GoogleSession | null;
  account: Account | null;
  guest: { canLogin: boolean; busy: boolean; error: string | null; onLogin: () => void };
  onLogout: () => void;
}) {
  const [store, setStore] = useState<Store>(() => loadStore(storageKey));
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  const [importState, setImportState] = useState<{ plan: ImportPlan; dropped: number; name: string } | { error: string } | null>(null);

  useEffect(() => { saveStore(storageKey, store); }, [storageKey, store]);
  const sync = useCloudSync(cloud, storageKey, store, setStore);

  useEffect(() => {
    const onHash = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const put = useCallback((p: Project) => setStore((s) => putProject(s, p)), []);

  const accountUi: AccountUi = account
    ? { kind: 'google', account, status: sync.status, error: sync.error, waitingForTap: sync.waitingForTap,
        onReconnect: () => void sync.reconnect(), onLogout }
    : { kind: 'guest', ...guest };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `carnegies-beard-${new Date().toLocaleDateString('sv-SE')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importJson = async (file: File) => {
    try {
      const { store: incoming, dropped } = parseStore(await file.text());
      setImportState({ plan: planImport(store, incoming), dropped, name: file.name });
    } catch {
      setImportState({ error: `「${file.name}」は Carnegie's beard の書き出しファイルとして読み取れませんでした。` });
    }
  };

  if (route.page === 'project') {
    const project = store.projects[route.projectId];
    if (!project) {
      go({ page: 'list' });
      return null;
    }
    // A node that no longer exists (deleted, or a stale link) falls back to the origin.
    const nodeId = route.nodeId && project.nodes[route.nodeId] ? route.nodeId : project.originId;
    return (
      <Breakdown project={project} currentId={nodeId} onChange={put} account={accountUi}
        onNavigate={(id) => go({ page: 'project', projectId: project.id, nodeId: id })}
        onExit={() => go({ page: 'list' })} />
    );
  }

  return (
    <>
      <ProjectList projects={store.projects} account={accountUi}
        onCreate={(name, origin) => { const p = createProject(name, origin); put(p); go({ page: 'project', projectId: p.id, nodeId: null }); }}
        onRename={(id, name) => put(renameProject(store.projects[id], name))}
        onDelete={(id) => setStore((s) => removeProject(s, id))}
        onOpen={(id) => go({ page: 'project', projectId: id, nodeId: null })}
        onExport={exportJson} onImport={(f) => void importJson(f)} />
      {importState && 'error' in importState && (
        <Dialog title="読み込めませんでした" onClose={() => setImportState(null)}>
          <p>{importState.error}</p>
          <div className="dialog-actions"><button type="button" className="btn ghost" onClick={() => setImportState(null)}>閉じる</button></div>
        </Dialog>
      )}
      {importState && 'plan' in importState && (
        <ImportDialog {...importState} onClose={() => setImportState(null)}
          onApply={() => { setStore(importState.plan.next); setImportState(null); }} />
      )}
    </>
  );
}

function ImportDialog({ plan, dropped, name, onApply, onClose }: {
  plan: ImportPlan; dropped: number; name: string; onApply: () => void; onClose: () => void;
}) {
  const changes = plan.added + plan.updated;
  return (
    <Dialog title="JSON を読み込む" onClose={onClose}>
      <p>「{name}」の内容：</p>
      <ul className="import-summary">
        <li>新しく加わる：{plan.added} 件</li>
        <li>新しい内容に置き換わる：{plan.updated} 件</li>
        <li>今の方が新しいので、そのまま：{plan.skipped} 件</li>
        {dropped > 0 && <li className="warn">壊れていて読めない：{dropped} 件（読み込みません）</li>}
      </ul>
      {changes === 0 && <p>読み込んでも変わるものはありません。</p>}
      <div className="dialog-actions">
        <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
        <button type="button" className="btn primary" disabled={changes === 0} onClick={onApply}>読み込む</button>
      </div>
    </Dialog>
  );
}
