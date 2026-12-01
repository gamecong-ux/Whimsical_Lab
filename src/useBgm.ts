import { useEffect, useRef, useState } from 'react';

const MUTE_KEY = 'blackwater:bgm-muted';
const VOLUME_KEY = 'blackwater:bgm-volume';
const DEFAULT_VOLUME = 0.4;

const readMuted = () => {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
};
const readVolume = () => {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY));
    return localStorage.getItem(VOLUME_KEY) !== null && v >= 0 && v <= 1 ? v : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
};

/**
 * Looping background music. Silent until `start()` is first called (the first
 * double tap), then it fades in. Mute and volume are remembered per browser.
 */
export function useBgm(src: string | null) {
  const [muted, setMuted] = useState(readMuted);
  const [volume, setVolumeState] = useState(readVolume);
  const [started, setStarted] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const fade = useRef(0);
  const target = useRef(volume);
  target.current = volume;

  const fadeTo = (to: number, then?: () => void) => {
    const a = audio.current;
    if (!a) return;
    cancelAnimationFrame(fade.current);
    const from = a.volume, begin = performance.now(), ms = 1500;
    const step = (now: number) => {
      const t = Math.min(1, (now - begin) / ms);
      a.volume = from + (to - from) * t;
      if (t < 1) fade.current = requestAnimationFrame(step);
      else then?.();
    };
    fade.current = requestAnimationFrame(step);
  };

  const play = () => {
    const a = audio.current;
    if (!a) return;
    // Called straight from the gesture handler, so the browser allows sound.
    a.play().then(() => fadeTo(target.current)).catch(() => { /* blocked; the next double tap retries */ });
  };

  useEffect(() => {
    if (!src) return;
    const a = new Audio(src);
    a.loop = true;
    a.preload = 'none'; // the file is large; stream it only once playback starts
    a.volume = 0;
    audio.current = a;
    return () => { cancelAnimationFrame(fade.current); a.pause(); a.src = ''; audio.current = null; };
  }, [src]);

  useEffect(() => {
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* not critical */ }
  }, [muted]);
  useEffect(() => {
    try { localStorage.setItem(VOLUME_KEY, String(volume)); } catch { /* not critical */ }
  }, [volume]);

  return {
    muted,
    volume,
    /** Begin playback unless muted. Safe to call repeatedly. */
    start: () => {
      setStarted(true);
      if (!muted && audio.current?.paused) play();
    },
    toggle: () => {
      const a = audio.current;
      if (!muted) fadeTo(0, () => a?.pause());
      else if (started) play();
      setMuted(!muted);
    },
    setVolume: (v: number) => {
      target.current = v;
      setVolumeState(v);
      const a = audio.current;
      if (!a) return;
      if (muted) {
        // Turning the volume up is a clear wish to hear it.
        if (v > 0 && started) { setMuted(false); play(); }
        return;
      }
      if (!a.paused) { cancelAnimationFrame(fade.current); a.volume = v; }
    },
  };
}
