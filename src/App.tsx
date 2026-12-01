import { createRef, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Aquarium } from './scene/Aquarium';
import { isNight, logicalDay } from './domain/day';
import { fishScale, fishScatter, pendingBubbles } from './domain/fish';
import { DailyBubble } from './ui/DailyBubble';
import { TITLE_MAX, pickHalf, type AppEvent, type Bucket, type Task, type Undo } from './domain/tasks';
import { useBlackWater, newId } from './useBlackWater';
import { useCloudSync, type SyncStatus } from './useCloudSync';
import type { GoogleSession } from './cloud/google';
import type { Session } from './session';
import { useBgm } from './useBgm';
import { BGM_SRC } from './config';
import { TaskCard } from './ui/TaskCard';
import { Panel } from './ui/Panel';
import { usePhysicsPile, type Zones } from './ui/usePhysicsPile';
import { spotStyle, startDrag, useLayout } from './ui/layout';

interface Ghost { key: number; task: Task; rect: DOMRect }

interface AppProps {
  storageKey: string;
  session: Session;
  cloud: GoogleSession | null;
  googleReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export default function App({ storageKey, session, cloud, googleReady, onSignIn, onSignOut }: AppProps) {
  const { state, dispatch, saveFailed } = useBlackWater(storageKey);
  const { data } = state;
  const sync = useCloudSync(cloud, storageKey, data, dispatch);
  const now = useNow();
  const night = isNight(now, data.settings.mode, data.settings.nightStartHour);
  // Relative, so it resolves next to index.html both on the dev server and from disk.
  const bgm = useBgm(BGM_SRC);
  const [panelOpen, setPanelOpen] = useState(false);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pile = useRef<HTMLDivElement>(null);

  const [zones] = useState<Zones>(() => ({ today: createRef(), later: createRef() }));
  const layout = useLayout();
  const addBox = useRef<HTMLFormElement>(null);
  const addDragged = useRef(false);

  const tasks = data.tasks.filter((t) => t.archivedAt === null).sort((a, b) => a.createdAt - b.createdAt);
  const count = (b: Bucket) => tasks.filter((t) => t.bucket === b).length;
  usePhysicsPile(pile, tasks.map(({ id, bucket }) => ({ id, bucket })), open, zones,
    (id, bucket) => dispatch({ type: 'move', id, bucket, now: Date.now() }),
    `${JSON.stringify(layout.spots.today)}${JSON.stringify(layout.spots.later)}`);

  // The resting screen is just the water. A double tap on open water shows or hides the tasks,
  // and the first one also starts the music. Detected by hand because touch browsers don't
  // reliably fire dblclick.
  const startBgm = useRef(bgm.start);
  startBgm.current = bgm.start;
  useEffect(() => {
    let last = { t: 0, x: 0, y: 0 };
    const onUp = (e: PointerEvent) => {
      if ((e.target as Element).closest?.('.card, input, textarea, select, button, .panel, .toast, .tray-label')) {
        last.t = 0;
        return;
      }
      const near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40;
      if (e.timeStamp - last.t < 350 && near) {
        last.t = 0;
        startBgm.current();
        setOpen((o) => !o);
      } else {
        last = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      }
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.time = night ? 'night' : 'morning';
  }, [night]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.('input, textarea, select');
      if (typing || document.querySelector('.panel')) return;
      if (e.key === '/' || e.key === 'n') {
        e.preventDefault();
        setOpen(true);
        setAdding(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const archive = (task: Task, rect: DOMRect) => {
    dispatch({ type: 'archive', id: task.id, now: Date.now() });
    setGhosts((g) => [...g, { key: Date.now() + Math.random(), task, rect }]);
  };

  // Popping the day's bubble sweeps away a random half of the tasks; visible ones sink.
  const popDailyBubble = () => {
    const archive = pickHalf(data.tasks);
    if (open) {
      const sinking = archive.flatMap((id) => {
        const el = pile.current?.querySelector<HTMLElement>(`[data-pile-id="${CSS.escape(id)}"]`);
        const task = data.tasks.find((t) => t.id === id);
        return el && task ? [{ key: Math.random(), task, rect: el.getBoundingClientRect() }] : [];
      });
      setGhosts((g) => [...g, ...sinking]);
    }
    dispatch({ type: 'popBubble', now: Date.now(), archive });
  };

  const closePanel = useCallback(() => setPanelOpen(false), []);

  return (
    <>
      <Aquarium
        night={night}
        fishScale={fishScale(data.fish)}
        fishLife={data.fish.bornDay}
        fishScatter={fishScatter(data.fish, logicalDay(now))}
        onFishTap={() => dispatch({ type: 'touchFish', now: Date.now() })}
      />
      <DailyBubble
        pending={pendingBubbles(data.fish, logicalDay(now))}
        today={logicalDay(now)}
        onPop={popDailyBubble}
      />

      <main className={`tank${open ? '' : ' closed'}`} aria-hidden={!open}>
        <div className="controls">
          {BGM_SRC && <div className="volume">
            {/* Slides out on hover/focus; always shown on touch screens (see CSS). */}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bgm.volume}
              aria-label="BGMの音量"
              title={`音量 ${Math.round(bgm.volume * 100)}%`}
              onChange={(e) => bgm.setVolume(Number(e.target.value))}
            />
            <button
              className={`icon${bgm.muted ? ' off' : ''}`}
              aria-label={bgm.muted ? 'BGMを再生' : 'BGMを止める'}
              aria-pressed={!bgm.muted}
              title={bgm.muted ? 'BGMを再生' : 'BGMを止める'}
              onClick={bgm.toggle}
            >
              ♪
            </button>
          </div>}
          {cloud && <SyncBadge status={sync.status} waiting={sync.waitingForTap} onReconnect={sync.reconnect} />}
          <span className="time-indicator" title={night ? '夜' : '朝'} aria-label={night ? '現在は夜' : '現在は朝'}>{night ? '☾' : '☀'}</span>
          <button className="icon" aria-label="整理画面を開く" title="整理画面" onClick={() => setPanelOpen(true)}>≡</button>
        </div>

        <div className="trays" aria-hidden="true">
          {([['today', 'MUST', '今日必ずやるもの'], ['later', 'MAYBE', '出来たらやるもの']] as const).map(([key, label, meaning]) => (
            <div
              key={key}
              className={`tray tray-${key}`}
              ref={zones[key] as RefObject<HTMLDivElement>}
              style={spotStyle(layout.spots[key])}
            >
              {/* The label is the handle: the frame itself must stay free for dropping cards. */}
              <span
                className="tray-label"
                title={`${meaning}（ドラッグで移動）`}
                onPointerDown={(e) => startDrag(e, zones[key].current!, (spot) => layout.move(key, spot))}
              >
                {label}<span className="count">{count(key)}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="pile" ref={pile}>
          {tasks.length === 0 && <p className="empty-hint">右下の ＋ からタスクを追加</p>}
          {tasks.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              onEdit={(title, note) => dispatch({ type: 'edit', id: t.id, title, note, now: Date.now() })}
              onArchive={(rect) => archive(t, rect)}
              onFocus={(on) => dispatch({ type: 'focus', id: t.id, on, now: Date.now() })}
            />
          ))}
        </div>

        <form
          ref={addBox}
          // On the left half the input opens to the right of the button, so it stays on screen.
          className={`add${adding ? ' adding' : ''}${layout.spots.add && layout.spots.add.x < 0.5 ? ' flip' : ''}`}
          style={spotStyle(layout.spots.add)}
          onSubmit={(e) => {
            e.preventDefault();
            const el = input.current!;
            if (!el.value.trim()) return;
            dispatch({ type: 'add', id: newId(), title: el.value, now: Date.now() });
            el.value = '';
          }}
        >
          {adding && (
            <input
              ref={input}
              autoFocus
              className="add-input"
              placeholder="タスク名を入力して Enter"
              maxLength={TITLE_MAX}
              aria-label="新しいタスク"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault();
                if (e.key === 'Escape') { e.stopPropagation(); setAdding(false); }
              }}
              onBlur={(e) => { if (!e.target.value.trim()) setAdding(false); }}
            />
          )}
          <button
            type={adding ? 'submit' : 'button'}
            className="add-button"
            aria-label={adding ? 'タスクを追加' : 'タスクを追加する'}
            title="タスクを追加（ドラッグで移動）"
            onPointerDown={(e) => {
              if (adding) e.preventDefault(); // keep the input focused
              startDrag(e, addBox.current!, (spot) => layout.move('add', spot), (dragged) => { addDragged.current = dragged; });
            }}
            onClick={(e) => {
              // A drag ends with a click too; it should only move the button.
              if (addDragged.current) { addDragged.current = false; e.preventDefault(); return; }
              if (!adding) { e.preventDefault(); setAdding(true); }
            }}
          >
            ＋
          </button>
        </form>
      </main>

      {ghosts.map((g) => (
        <div
          key={g.key}
          className="card ghost"
          style={{ left: g.rect.left, top: g.rect.top, width: g.rect.width, ['--fall' as string]: `${window.innerHeight - g.rect.top + 40}px` }}
          onAnimationEnd={() => setGhosts((all) => all.filter((x) => x.key !== g.key))}
          aria-hidden="true"
        >
          <span className="card-title">{g.task.title}</span>
        </div>
      ))}

      {panelOpen && (
        <Panel
          data={data}
          dispatch={dispatch}
          onClose={closePanel}
          onResetLayout={layout.reset}
          account={session.kind === 'google' ? session.account : null}
          googleReady={googleReady}
          onSignIn={onSignIn}
          onSignOut={onSignOut}
        />
      )}

      <Toast event={state.event} onUndo={(undo) => dispatch({ type: 'undo', undo, now: Date.now() })} />
      {saveFailed && <div className="save-warning" role="alert">保存できませんでした。ブラウザの保存領域を確認してください。</div>}
      {cloud && !sync.waitingForTap && (sync.status === 'needsConnect' || sync.status === 'error') && (
        <div className="sync-warning" role="status">
          <span>
            {sync.error ?? 'Google ドライブとつながっていません。変更はこの端末に保存されています。'}
          </span>
          <button onClick={sync.reconnect}>{sync.status === 'error' ? 'もう一度試す' : 'つなぐ'}</button>
        </div>
      )}
    </>
  );
}

const SYNC_LABEL: Record<SyncStatus, string> = {
  connecting: 'Google に接続中',
  syncing: 'Google ドライブに保存中',
  saved: 'Google ドライブに保存済み',
  needsConnect: 'Google ドライブに未接続（押してつなぐ）',
  error: '保存できませんでした（押して再試行）',
};

/** ドライブとの同期の状態。未接続・失敗のときは押すと再接続する。 */
function SyncBadge({ status, waiting, onReconnect }: { status: SyncStatus; waiting: boolean; onReconnect: () => void }) {
  const actionable = status === 'needsConnect' || status === 'error';
  const label = waiting ? '画面に触れると Google ドライブにつなぎます' : SYNC_LABEL[status];
  return (
    <button
      className={`icon sync sync-${status}${waiting ? ' waiting' : ''}`}
      title={label}
      aria-label={label}
      onClick={actionable ? onReconnect : undefined}
      aria-disabled={!actionable}
    >
      {status === 'saved' || waiting ? '☁' : status === 'syncing' || status === 'connecting' ? '⋯' : '!'}
    </button>
  );
}

function Toast({ event, onUndo }: { event: AppEvent | null; onUndo: (u: Undo) => void }) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!event) return setShown(null);
    setShown(event.seq);
    const id = window.setTimeout(() => setShown(null), 6000);
    return () => window.clearTimeout(id);
  }, [event]);
  if (!event || shown !== event.seq) return null;
  return (
    <div className="toast" role="status">
      <span>{event.message}</span>
      {event.undo && (
        <button onClick={() => { onUndo(event.undo!); setShown(null); }}>元に戻す</button>
      )}
    </div>
  );
}

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
