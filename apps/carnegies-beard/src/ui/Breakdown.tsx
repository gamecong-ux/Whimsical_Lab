import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import {
  addAbove, addChild, canDeleteSingle, canDeleteSubtree, computeStats, deleteSingle, deleteSubtree,
  pathTo, rename, rootId, subtreeIds, toggleCheck, type NodeStats, type Project, type TreeNode,
} from '../domain/tree';
import { Checkbox, Dialog, EditableTitle, Icon, Progress, PromptDialog } from './parts';
import { SyncBadge, type AccountUi } from './account';
import { TreeMap } from './TreeMap';

const MAP_KEY = 'carnegies-beard:map-open';
function readMapOpen(): boolean {
  try { return localStorage.getItem(MAP_KEY) !== '0'; } catch { return true; }
}

// Map pane width in px, remembered per browser.
const MAP_W_KEY = 'carnegies-beard:map-width';
const MAP_W_DEFAULT_RATIO = 0.38; // first-time width as a share of the window
const MAP_W_MIN = 240;
const WORK_MIN = 420; // the breakdown side never gets narrower than this
const MAP_W_STEP = 24; // arrow-key step on the divider
function clampMapWidth(w: number): number {
  return Math.round(Math.max(MAP_W_MIN, Math.min(w, window.innerWidth - WORK_MIN)));
}
function defaultMapWidth(): number { return clampMapWidth(window.innerWidth * MAP_W_DEFAULT_RATIO); }
function readMapWidth(): number {
  try {
    const v = Number(localStorage.getItem(MAP_W_KEY));
    if (v > 0) return clampMapWidth(v);
  } catch { /* fall through */ }
  return defaultMapWidth();
}
function saveMapWidth(w: number) {
  try { localStorage.setItem(MAP_W_KEY, String(w)); } catch { /* per-browser preference only */ }
}

export function Breakdown({ project, currentId, account, onChange, onNavigate, onExit }: {
  project: Project;
  account: AccountUi;
  currentId: string;
  onChange: (p: Project) => void;
  onNavigate: (nodeId: string) => void;
  onExit: () => void;
}) {
  const stats = useMemo(() => computeStats(project), [project]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [addingAbove, setAddingAbove] = useState(false);
  const [draft, setDraft] = useState('');
  const [mapOpen, setMapOpen] = useState(readMapOpen);
  const toggleMap = () => setMapOpen((v) => {
    try { localStorage.setItem(MAP_KEY, v ? '0' : '1'); } catch { /* per-browser preference only */ }
    return !v;
  });
  const [mapWidth, setMapWidth] = useState(readMapWidth);
  const inputRef = useRef<HTMLInputElement>(null);

  // Moving to another issue drops a half-typed solution so it can't land under the wrong parent.
  useEffect(() => { setDraft(''); setEditingId(null); }, [currentId]);

  const top = rootId(project);
  const current = project.nodes[currentId];
  const path = pathTo(project, currentId);
  const total = stats[top];

  const save = (id: string, title: string) => { onChange(rename(project, id, title)); setEditingId(null); };
  const toggle = (id: string) => onChange(toggleCheck(project, id));
  const add = () => {
    if (!draft.trim()) return;
    onChange(addChild(project, currentId, draft).project);
    setDraft('');
    inputRef.current?.focus();
  };

  const atOrigin = currentId === project.originId;
  const atTop = current.parentId === null;

  return (
    <div className={'split-page' + (mapOpen ? ' with-map' : '')} style={{ '--map-w': `${mapWidth}px` } as CSSProperties}>
      <main className="work-pane">
      <div className="work-column">
        <header className="bar">
          <button type="button" className="btn ghost small" onClick={onExit}><Icon name="back" />一覧</button>
          <span className="bar-name">{project.name}</span>
          <div className="bar-progress">
            <Progress done={total.doneLeaves} total={total.totalLeaves} />
            <span className="count">{total.doneLeaves}/{total.totalLeaves}</span>
          </div>
          <SyncBadge account={account} />
          <button type="button" className={'btn ghost small' + (mapOpen ? ' active' : '')} aria-pressed={mapOpen}
            onClick={toggleMap}><Icon name="map" />マップ</button>
        </header>

        {total.done && <p className="achieved">すべて完了しました</p>}

        <div className="stage">
        <section className="issue-zone">
          {(!atOrigin || atTop) && (
            <div className="issue-actions">
              {!atOrigin && (
                <button type="button" className="btn ghost small" onClick={() => onNavigate(project.originId)}>
                  <span className="origin-dot" />基点へ戻る
                </button>
              )}
              {atTop && <button type="button" className="btn ghost small" onClick={() => setAddingAbove(true)}><Icon name="plus" />上に課題を追加</button>}
            </div>
          )}
          <div className="zone-label">課題</div>
          <nav className="crumbs" aria-label="現在の位置">
            {path.map((id, i) => (
              <span key={id} className="crumb-wrap">
                {i > 0 && <span className="crumb-sep">›</span>}
                {i === path.length - 1
                  ? <span className="crumb current" aria-current="page">{project.nodes[id].title}</span>
                  : <button type="button" className="crumb" onClick={() => onNavigate(id)}>{project.nodes[id].title}</button>}
              </span>
            ))}
          </nav>
          <NodeCard big node={current} stats={stats[currentId]} isOrigin={atOrigin}
            editing={editingId === currentId} onEdit={() => setEditingId(currentId)}
            onOpen={!atTop ? () => onNavigate(current.parentId!) : undefined}
            openLabel="クリックで親へ戻る／文字をダブルクリックで編集"
            onSave={(t) => save(currentId, t)} onCancel={() => setEditingId(null)}
            onToggle={() => toggle(currentId)} onDelete={() => setDeleting(currentId)} />
        </section>

        <div className="stem" aria-hidden="true" />

        <section className="solution-zone">
          <div className="zone-label">解決策</div>
          <div className="solution-grid">
            {current.childIds.map((id) => (
              <NodeCard key={id} node={project.nodes[id]} stats={stats[id]} isOrigin={id === project.originId}
                editing={editingId === id} onOpen={() => onNavigate(id)} onEdit={() => setEditingId(id)}
                openLabel="クリックで次の課題に／文字をダブルクリックで編集"
                onSave={(t) => save(id, t)} onCancel={() => setEditingId(null)}
                onToggle={() => toggle(id)} onDelete={() => setDeleting(id)} />
            ))}
            <form className={'add-card' + (current.childIds.length ? '' : ' wide')} onSubmit={(e) => { e.preventDefault(); add(); }}>
              <Icon name="plus" />
              <input ref={inputRef} value={draft} placeholder={current.childIds.length ? '解決策を追加' : '解決策を追加（Enter）'}
                aria-label="解決策を追加" onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }} />
            </form>
          </div>
          {current.childIds.length === 0 && (
            <p className="leaf-note">これ以上分けられなければ、実行してチェックしてください。</p>
          )}
        </section>
        </div>
      </div>
      </main>

      {mapOpen && (
        <>
          <Splitter width={mapWidth} onResize={setMapWidth} onCommit={saveMapWidth} />
          <aside className="map-pane" aria-label="全体マップ">
            <TreeMap project={project} currentId={currentId} onNavigate={onNavigate} onToggle={toggle} />
          </aside>
        </>
      )}

      {addingAbove && (
        <PromptDialog title="上に課題を追加" label={`「${current.title}」を解決策とする、より大きな課題`}
          placeholder="例：試合に勝つ" submitLabel="追加" onClose={() => setAddingAbove(false)}
          onSubmit={(v) => { const r = addAbove(project, v); onChange(r.project); setAddingAbove(false); onNavigate(r.id); }} />
      )}
      {deleting && (
        <DeleteDialog project={project} id={deleting} onClose={() => setDeleting(null)}
          onDone={(next, goTo) => { onChange(next); setDeleting(null); if (goTo) onNavigate(goTo); }}
          currentId={currentId} />
      )}
    </div>
  );
}

// The draggable border between the map and the breakdown side. Double click restores the default width.
function Splitter({ width, onResize, onCommit }: { width: number; onResize: (w: number) => void; onCommit: (w: number) => void }) {
  const [dragging, setDragging] = useState(false);
  const last = useRef(width);
  last.current = width;
  const set = (w: number) => { const c = clampMapWidth(w); last.current = c; onResize(c); return c; };
  const end = () => { if (dragging) { setDragging(false); onCommit(last.current); } };

  return (
    <div className={'splitter' + (dragging ? ' dragging' : '')} role="separator" aria-orientation="vertical"
      aria-label="マップの幅" aria-valuenow={width} tabIndex={0}
      title="ドラッグで幅を変更／ダブルクリックで元に戻す"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); }}
      onPointerMove={(e) => { if (dragging) set(window.innerWidth - e.clientX); }}
      onPointerUp={end} onPointerCancel={end}
      onDoubleClick={() => onCommit(set(defaultMapWidth()))}
      onKeyDown={(e) => {
        // The map is on the right, so moving the border left makes it wider.
        const d = e.key === 'ArrowLeft' ? MAP_W_STEP : e.key === 'ArrowRight' ? -MAP_W_STEP : 0;
        if (d) { e.preventDefault(); onCommit(set(width + d)); }
      }}>
      <span className="splitter-line" />
    </div>
  );
}

// How long a click on the text waits to see whether it becomes a double click (= edit).
const DOUBLE_CLICK_WAIT = 250;

function NodeCard({ node, stats, isOrigin, big, editing, onOpen, openLabel, onEdit, onSave, onCancel, onToggle, onDelete }: {
  node: TreeNode; stats: NodeStats; isOrigin: boolean; big?: boolean; editing: boolean;
  onOpen?: () => void; openLabel?: string; onEdit: () => void; onSave: (t: string) => void; onCancel: () => void;
  onToggle: () => void; onDelete: () => void;
}) {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onText = (t: EventTarget) => t instanceof Element && !!t.closest('.node-text');

  // Clicks away from the text open at once; a click on the text waits briefly so a double click can edit instead.
  const handleClick = (e: MouseEvent) => {
    if (editing || !onOpen) return;
    window.clearTimeout(timer.current);
    if (!onText(e.target)) { onOpen(); return; }
    if (e.detail > 1) return;
    timer.current = window.setTimeout(onOpen, DOUBLE_CLICK_WAIT);
  };
  const handleDoubleClick = (e: MouseEvent) => {
    if (!onText(e.target)) return;
    e.preventDefault();
    window.clearTimeout(timer.current);
    onEdit();
  };

  const cls = ['node-card', big ? 'big' : '', stats.leaf ? 'leaf' : '', stats.done ? 'done' : '', onOpen ? 'clickable' : ''].join(' ');
  return (
    <article className={cls} tabIndex={onOpen ? 0 : undefined} title={onOpen ? openLabel : '文字をダブルクリックで編集'}
      onClick={handleClick} onDoubleClick={handleDoubleClick}
      onKeyDown={(e) => { if (!editing && e.key === 'Enter' && e.target === e.currentTarget) onOpen?.(); }}>
      <div className="node-body">
        <div className="node-head">
          {stats.leaf && <Checkbox checked={node.checked} onToggle={onToggle} label={`${node.title} を完了にする`} />}
          <span className="node-text">
            <EditableTitle className="node-title" value={node.title} editing={editing} onSave={onSave} onCancel={onCancel} />
          </span>
        </div>
      </div>
      {/* Top-right: the origin's red dot. Ends show no text, only their glow. */}
      {isOrigin && <span className="node-corner"><span className="origin-dot" role="img" aria-label="起点" title="起点" /></span>}
      {/* Bottom-right: how many ends below are done; the tools slide in to its left on hover. */}
      <span className="node-foot">
        <span className="card-tools">
          <button type="button" className="icon-btn" aria-label="編集" onClick={(e) => { e.stopPropagation(); onEdit(); }}><Icon name="pencil" /></button>
          <button type="button" className="icon-btn" aria-label="削除" onClick={(e) => { e.stopPropagation(); onDelete(); }}><Icon name="trash" /></button>
        </span>
        {!stats.leaf && <span className="tag" title="この先の完了数／端の数">{stats.doneLeaves}/{stats.totalLeaves}</span>}
      </span>
    </article>
  );
}

function DeleteDialog({ project, id, currentId, onClose, onDone }: {
  project: Project; id: string; currentId: string; onClose: () => void;
  onDone: (next: Project, goTo: string | null) => void;
}) {
  const n = project.nodes[id];
  const subtree = subtreeIds(project, id);
  const subtreeBlock = canDeleteSubtree(project, id);
  const singleBlock = canDeleteSingle(project, id);
  // Where to stand afterwards if the node on screen disappears.
  const viewGone = (removed: string[]) => removed.includes(currentId);

  return (
    <Dialog title={`「${n.title}」を削除`} onClose={onClose}>
      <div className="delete-options">
        <button type="button" className="delete-option" disabled={!!subtreeBlock}
          onClick={() => onDone(deleteSubtree(project, id), viewGone(subtree) ? n.parentId : null)}>
          <strong>配下ごと削除（{subtree.length}件）</strong>
          <span>{subtreeBlock ?? 'この項目と、その下の解決策をすべて削除します'}</span>
        </button>
        {n.childIds.length > 0 && (
          <button type="button" className="delete-option" disabled={!!singleBlock}
            onClick={() => onDone(deleteSingle(project, id), id === currentId ? (n.parentId ?? n.childIds[0]) : null)}>
            <strong>この項目だけ削除</strong>
            <span>{singleBlock ?? 'その下の解決策は1つ上の課題につなぎ直します'}</span>
          </button>
        )}
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
      </div>
    </Dialog>
  );
}
