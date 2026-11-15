import { useEffect, useReducer, useRef, useState } from 'react';
import { load, peek, save, STORAGE_KEY } from './domain/storage';
import { reducer, type AppState } from './domain/tasks';

const init = (): AppState => reducer({ data: load(), event: null }, { type: 'dailyCheck', now: Date.now() });

export function useBlackWater() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const [saveFailed, setSaveFailed] = useState(false);
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    const json = JSON.stringify(state.data);
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    setSaveFailed(!save(state.data));
  }, [state.data]);

  useEffect(() => {
    const check = () => dispatch({ type: 'dailyCheck', now: Date.now(), stored: peek() ?? undefined });
    const id = window.setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && check();
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue === null) return;
      // Ignore data this version can't read rather than wiping what is on screen.
      const data = peek();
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
  }, []);

  return { state, dispatch, saveFailed };
}

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
