import { useMemo, useRef, useState } from 'react';
import { computeStats, rootId, type Project } from '../domain/tree';
import { AccountMenu, type AccountUi } from './account';
import { Dialog, Icon, Progress, PromptDialog } from './parts';

type Modal = { kind: 'create' } | { kind: 'rename'; project: Project } | { kind: 'delete'; project: Project } | null;

export function ProjectList({ projects, account, onCreate, onRename, onDelete, onOpen, onExport, onImport }: {
  projects: Record<string, Project>;
  account: AccountUi;
  onExport: () => void;
  onImport: (file: File) => void;
  onCreate: (name: string, origin: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [modal, setModal] = useState<Modal>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const list = useMemo(() => Object.values(projects).sort((a, b) => b.updatedAt - a.updatedAt), [projects]);

  return (
    <div className="page list-page">
      <header className="list-head">
        <div>
          <h1 className="brand">Carnegie's beard</h1>
          <p className="lead">大きな課題を、できることになるまで分けていく。</p>
        </div>
        <AccountMenu account={account} />
      </header>

      <div className="project-grid">
        {list.map((p) => {
          const s = computeStats(p)[rootId(p)];
          return (
            <article key={p.id} className={'project-card' + (s.done ? ' done' : '')} tabIndex={0}
              onClick={() => onOpen(p.id)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onOpen(p.id)}>
              <h2>{p.name}</h2>
              <p className="origin-line"><span className="origin-dot" aria-label="起点" />{p.nodes[p.originId].title}</p>
              <div className="project-meta">
                <Progress done={s.doneLeaves} total={s.totalLeaves} />
                <span className="count">{s.doneLeaves}/{s.totalLeaves}</span>
              </div>
              <div className="project-foot">
                <time>{new Date(p.updatedAt).toLocaleDateString('ja-JP')}</time>
                <span className="card-tools">
                  <button type="button" className="icon-btn" aria-label="名前を変更"
                    onClick={(e) => { e.stopPropagation(); setModal({ kind: 'rename', project: p }); }}><Icon name="pencil" /></button>
                  <button type="button" className="icon-btn" aria-label="削除"
                    onClick={(e) => { e.stopPropagation(); setModal({ kind: 'delete', project: p }); }}><Icon name="trash" /></button>
                </span>
              </div>
            </article>
          );
        })}
        <button type="button" className="project-card new-card" onClick={() => setModal({ kind: 'create' })}>
          <Icon name="plus" size={22} />
          <span>新しいプロジェクト</span>
        </button>
      </div>

      {/* Backup: the whole data as one JSON file, and reading such a file back in. */}
      <footer className="list-tools">
        <button type="button" className="btn ghost small" onClick={onExport} disabled={list.length === 0}>JSON で書き出す</button>
        <button type="button" className="btn ghost small" onClick={() => fileRef.current?.click()}>JSON を読み込む</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImport(f); }} />
      </footer>

      {modal?.kind === 'create' && <CreateDialog onClose={() => setModal(null)}
        onSubmit={(n, o) => { onCreate(n, o); setModal(null); }} />}
      {modal?.kind === 'rename' && <PromptDialog title="名前を変更" label="プロジェクト名" submitLabel="変更"
        initial={modal.project.name} onClose={() => setModal(null)}
        onSubmit={(v) => { onRename(modal.project.id, v); setModal(null); }} />}
      {modal?.kind === 'delete' && (
        <Dialog title="プロジェクトを削除" onClose={() => setModal(null)}>
          <p>「{modal.project.name}」と、その中の {Object.keys(modal.project.nodes).length} 件の課題をすべて削除します。元に戻せません。</p>
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={() => setModal(null)}>やめる</button>
            <button type="button" className="btn danger" onClick={() => { onDelete(modal.project.id); setModal(null); }}>削除する</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function CreateDialog({ onSubmit, onClose }: { onSubmit: (name: string, origin: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const ok = name.trim() && origin.trim();
  return (
    <Dialog title="新しいプロジェクト" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit(name, origin); }}>
        <label className="field">
          <span>プロジェクト名</span>
          <input autoFocus value={name} placeholder="例：テニス" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>最初の課題（起点）</span>
          <input value={origin} placeholder="例：サーブがうまくなる" onChange={(e) => setOrigin(e.target.value)} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
          <button type="submit" className="btn primary" disabled={!ok}>作る</button>
        </div>
      </form>
    </Dialog>
  );
}
