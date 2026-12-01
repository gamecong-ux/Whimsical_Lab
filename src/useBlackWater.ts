import { useEffect, useReducer, useRef, useState } from 'react';
import { load, peek, save } from './domain/storage';
import { reducer } from './domain/tasks';

/**
 * データ本体。この端末の localStorage（storageKey）に変更のたびに保存する。
 * ゲストは従来どおりの場所、Google アカウントはアカウントごとの場所（ドライブとの同期は useCloudSync）。
 */
export function useBlackWater(storageKey: string) {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    reducer({ data: load(localStorage, storageKey), event: null }, { type: 'dailyCheck', now: Date.now() }));
  const [saveFailed, setSaveFailed] = useState(false);
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    const json = JSON.stringify(state.data);
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    setSaveFailed(!save(state.data, localStorage, storageKey));
  }, [state.data, storageKey]);

  useEffect(() => {
    const check = () => dispatch({ type: 'dailyCheck', now: Date.now(), stored: peek(localStorage, storageKey) ?? undefined });
    const id = window.setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && check();
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || e.newValue === null) return;
      // Ignore data this version can't read rather than wiping what is on screen.
      const data = peek(localStorage, storageKey);
      if (!data) return;
      lastSaved.current = JSON.stringify(data);
      dispatch({ type: 'replace', data });
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [storageKey]);

  return { state, dispatch, saveFailed };
}

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
