import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { mergeData } from './cloud/merge';
import { AuthError, type GoogleSession } from './cloud/google';
import { parse } from './domain/storage';
import type { Action, Data } from './domain/tasks';

/**
 * Google アカウントで使うときの、Google ドライブとの同期。
 * - 画面のデータは端末内（localStorage）にも保存され、ドライブには約1.5秒まとめてから保存する
 * - 開いたとき・画面に戻ってきたときにドライブを確かめ、ほかの端末で変わっていれば取り込む
 *   （この端末にまだ送っていない変更があるときは、タスクごとに新しい方を残して統合する）
 * - ログインの有効期限（約1時間）が切れたら「再接続」を出す。再接続はポップアップなのでボタンから行う
 */
export type SyncStatus = 'connecting' | 'syncing' | 'saved' | 'needsConnect' | 'error';

interface SyncMeta { remoteTime: string | null; dirty: boolean }

const PUSH_DELAY = 1500;

export function useCloudSync(cloud: GoogleSession | null, storageKey: string, data: Data, dispatch: Dispatch<Action>) {
  const [status, setStatus] = useState<SyncStatus>(cloud?.connected ? 'syncing' : 'needsConnect');
  const [error, setError] = useState<string | null>(null);
  const metaKey = `${storageKey}:sync`;
  const [initialMeta] = useState(() => readMeta(metaKey));
  const meta = useRef<SyncMeta>(initialMeta);
  const dataRef = useRef(data);
  dataRef.current = data;
  // ドライブと一致していると分かっている内容。未送信の変更がなければ、開いた時点の内容を基準にする
  // （まだ何も変えていない新しい端末が、ドライブの内容を上書き・統合してしまわないように）
  const [baseline] = useState(() => (initialMeta.dirty ? null : JSON.stringify(data)));
  const synced = useRef<string | null>(baseline);
  const timer = useRef<number>();
  const busy = useRef(false);

  const writeMeta = useCallback((m: SyncMeta) => {
    meta.current = m;
    try { localStorage.setItem(metaKey, JSON.stringify(m)); } catch { /* 次回は全体を取り込み直すだけ */ }
  }, [metaKey]);

  const fail = useCallback((e: unknown) => {
    if (e instanceof AuthError) {
      setStatus('needsConnect');
      setError(e.code === 'expired' ? null : e.message);
    } else {
      setStatus('error');
      setError(e instanceof Error ? e.message : '同期できませんでした。');
    }
  }, []);

  const push = useCallback(async () => {
    if (!cloud?.connected || busy.current) return;
    const json = JSON.stringify(dataRef.current);
    if (json === synced.current) {
      setStatus('saved');
      return;
    }
    busy.current = true;
    setStatus('syncing');
    try {
      const remoteTime = await cloud.upload(json);
      synced.current = json;
      // 送っている間にさらに変わっていたら、続けてもう一度送る
      const changed = JSON.stringify(dataRef.current) !== json;
      writeMeta({ remoteTime, dirty: changed });
      setStatus(changed ? 'syncing' : 'saved');
      setError(null);
      if (changed) timer.current = window.setTimeout(() => void push(), PUSH_DELAY);
    } catch (e) {
      fail(e);
    } finally {
      busy.current = false;
    }
  }, [cloud, fail, writeMeta]);

  /** ドライブの内容を取り込む（未送信の変更があれば統合して送り返す）。 */
  const pull = useCallback(async () => {
    if (!cloud?.connected || busy.current) return;
    busy.current = true;
    setStatus('syncing');
    try {
      const remote = await cloud.download();
      if (!remote) {
        // ドライブにまだ何もない：この端末の内容を最初の保存として送る
        busy.current = false;
        synced.current = null;
        writeMeta({ remoteTime: null, dirty: true });
        return push();
      }
      let remoteData: Data;
      try {
        remoteData = parse(remote.raw);
      } catch {
        throw new Error('Google ドライブのデータを読み取れませんでした。この端末のデータは残っています。');
      }
      const next = meta.current.dirty ? mergeData(dataRef.current, remoteData) : remoteData;
      const json = JSON.stringify(next);
      synced.current = json === remote.raw ? json : remote.raw;
      writeMeta({ remoteTime: remote.modifiedTime, dirty: json !== remote.raw });
      if (json !== JSON.stringify(dataRef.current)) dispatch({ type: 'replace', data: next });
      busy.current = false;
      if (json !== remote.raw) return push();
      setStatus('saved');
      setError(null);
    } catch (e) {
      busy.current = false;
      fail(e);
    }
  }, [cloud, dispatch, fail, push, writeMeta]);

  // 開いたとき：接続済みならすぐ取り込む
  useEffect(() => {
    if (cloud?.connected) void pull();
  }, [cloud, pull]);

  // 変更があったら少し待ってから送る。未接続のあいだは「未送信あり」と覚えておく
  useEffect(() => {
    if (!cloud) return;
    const json = JSON.stringify(data);
    if (json === synced.current) return;
    if (!meta.current.dirty) writeMeta({ ...meta.current, dirty: true });
    if (!cloud.connected) {
      setStatus('needsConnect');
      return;
    }
    window.clearTimeout(timer.current);
    setStatus('syncing');
    timer.current = window.setTimeout(() => void push(), PUSH_DELAY);
    return () => window.clearTimeout(timer.current);
  }, [cloud, data, push, writeMeta]);

  // 画面に戻ってきたとき：ほかの端末で変わっていれば取り込む
  useEffect(() => {
    if (!cloud) return;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || !cloud.connected || busy.current) return;
      try {
        const t = await cloud.remoteModifiedTime();
        if (t !== meta.current.remoteTime) void pull();
      } catch (e) {
        fail(e);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [cloud, fail, pull]);

  // 閉じる前に未送信があれば、ブラウザに確認してもらう
  useEffect(() => {
    if (!cloud) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      if (cloud.connected && JSON.stringify(dataRef.current) !== synced.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [cloud]);

  /** 「再接続」ボタンから呼ぶ（ポップアップが開く）。 */
  const reconnect = useCallback(async () => {
    if (!cloud) return;
    setStatus('connecting');
    try {
      await cloud.connect();
      await pull();
    } catch (e) {
      fail(e);
    }
  }, [cloud, fail, pull]);

  // 未接続のとき（開き直した直後や、1時間たって切れたとき）は、次に画面のどこかを
  // タップ・クリック・キー入力した瞬間に裏で接続し直す。ブラウザは利用者の操作の中でしか
  // ログイン用の小窓を開かせないため。許可済みなら小窓は一瞬で閉じる。
  // 自動で試すのは未接続になるたびに1回だけ。失敗したら案内を出し、ボタンから試してもらう。
  const [autoPending, setAutoPending] = useState(true);
  useEffect(() => {
    if (status === 'saved') setAutoPending(true);
  }, [status]);
  useEffect(() => {
    if (!cloud || status !== 'needsConnect' || !autoPending) return;
    const opts = { capture: true };
    const onInput = (e: Event) => {
      // ブラウザが「利用者の操作」と認める種類の入力だけで試す
      if (e instanceof PointerEvent && (e.type === 'pointerdown') !== (e.pointerType === 'mouse')) return;
      if (e instanceof KeyboardEvent && e.key === 'Escape') return;
      setAutoPending(false);
      void reconnect();
    };
    window.addEventListener('pointerdown', onInput, opts);
    window.addEventListener('pointerup', onInput, opts);
    window.addEventListener('keydown', onInput, opts);
    return () => {
      window.removeEventListener('pointerdown', onInput, opts);
      window.removeEventListener('pointerup', onInput, opts);
      window.removeEventListener('keydown', onInput, opts);
    };
  }, [cloud, status, autoPending, reconnect]);

  /** 自動の再接続を待っているあいだは、案内を出さずに静かにしておく。 */
  const waitingForTap = status === 'needsConnect' && autoPending;

  return { status, error, reconnect, waitingForTap };
}

function readMeta(key: string): SyncMeta {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<SyncMeta> | null;
    if (v && typeof v === 'object') return { remoteTime: typeof v.remoteTime === 'string' ? v.remoteTime : null, dirty: v.dirty === true };
  } catch { /* 読めなければ初めから */ }
  return { remoteTime: null, dirty: false };
}
