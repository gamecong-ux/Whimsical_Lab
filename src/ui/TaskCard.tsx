import { useEffect, useRef, useState } from 'react';
import { TITLE_MAX, type Task } from '../domain/tasks';

interface Props {
  task: Task;
  onEdit: (title: string, note: string) => void;
  onArchive: (rect: DOMRect) => void;
  onFocus: (on: boolean) => void;
}

export function TaskCard({ task, onEdit, onArchive, onFocus }: Props) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={ref}
      className={`card piled${editing ? ' editing' : ''}`}
      data-pile-id={task.id}
      tabIndex={0}
      aria-label={editing ? undefined : `${task.title}（Enterで編集）`}
      onDoubleClick={() => setEditing(true)}
      onKeyDown={(e) => {
        if (!editing && e.key === 'Enter') { e.preventDefault(); setEditing(true); }
      }}
    >
      {editing ? (
        <CardEditor
          task={task}
          onDone={(title, note) => {
            setEditing(false);
            if (title !== null) onEdit(title, note);
            requestAnimationFrame(() => ref.current?.focus());
          }}
        />
      ) : (
        <>
          <button
            className={`card-focus${task.focus ? ' on' : ''}`}
            aria-label="集中が必要"
            aria-pressed={task.focus}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onFocus(!task.focus); }}
          />
          <span className="card-title">{task.title}</span>
          {task.note && <span className="card-note-dot" title={task.note} aria-label="メモあり" />}
          <button
            className="card-done"
            aria-label={`「${task.title}」を完了してアーカイブ`}
            title="完了（アーカイブ）"
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onArchive(ref.current!.getBoundingClientRect()); }}
          >
            ✓
          </button>
        </>
      )}
    </div>
  );
}

function CardEditor({ task, onDone }: { task: Task; onDone: (title: string | null, note: string) => void }) {
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const latest = useRef({ title, note, onDone });
  latest.current = { title, note, onDone };
  useEffect(() => { input.current?.select(); }, []);
  // The card can unmount mid-edit (a reset or another tab moves it): keep the draft.
  useEffect(() => () => {
    const { title: t, note: n, onDone: save } = latest.current;
    if (!done.current && t.trim() && (t !== task.title || n !== task.note)) save(t, n);
  }, [task.title, task.note]);

  const finish = (t: string | null, n: string) => {
    if (done.current) return;
    done.current = true;
    onDone(t, n);
  };
  const commit = () => finish(title.trim() ? title : null, note);
  return (
    <div
      ref={box}
      className="card-editor"
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) commit(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') finish(null, '');
      }}
    >
      <input
        ref={input}
        value={title}
        maxLength={TITLE_MAX}
        aria-label="タイトル"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit(); }}
      />
      <textarea value={note} rows={2} placeholder="メモ" aria-label="メモ" onChange={(e) => setNote(e.target.value)} />
      {!title.trim() && <span className="card-hint">タイトルは空にできません</span>}
    </div>
  );
}
