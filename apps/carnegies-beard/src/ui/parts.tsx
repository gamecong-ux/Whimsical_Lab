import { useEffect, useRef, useState, type ReactNode } from 'react';

const paths = {
  pencil: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 13h8l1-13M9 7V4h6v3',
  up: 'M12 19V5M6 11l6-6 6 6',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  map: 'M5 6h4M5 12h4M5 18h4M9 6c4 0 4 6 8 6M9 18c4 0 4-6 8-6M17 12h2',
};

export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function Checkbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" className={'check' + (checked ? ' on' : '')} role="checkbox" aria-checked={checked}
      aria-label={label} onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      {checked && <Icon name="check" size={14} />}
    </button>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  const ratio = total ? done / total : 0;
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <div className="progress-fill" style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}

/** Title that turns into a text field while editing. Enter / blur saves, Escape cancels. */
export function EditableTitle({ value, editing, onSave, onCancel, className }: {
  value: string; editing: boolean; onSave: (v: string) => void; onCancel: () => void; className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) { setDraft(value); requestAnimationFrame(() => ref.current?.select()); }
  }, [editing, value]);
  if (!editing) return <span className={className}>{value}</span>;
  const commit = () => (draft.trim() ? onSave(draft) : onCancel());
  return (
    <input ref={ref} className={'title-input ' + (className ?? '')} value={draft} aria-label="タイトルを編集"
      onChange={(e) => setDraft(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
      }} />
  );
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Single-line prompt. Resolves through onSubmit with trimmed text. */
export function PromptDialog({ title, label, placeholder, submitLabel, initial = '', onSubmit, onClose }: {
  title: string; label: string; placeholder?: string; submitLabel: string; initial?: string;
  onSubmit: (v: string) => void; onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); }}>
        <label className="field">
          <span>{label}</span>
          <input autoFocus value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
          <button type="submit" className="btn primary" disabled={!v.trim()}>{submitLabel}</button>
        </div>
      </form>
    </Dialog>
  );
}
