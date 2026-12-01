import { useEffect, useRef } from 'react';
import { Fish, createFish } from './fish';

interface Ripple { x: number; y: number; r: number; max: number; life: number; strength: number }
interface Bubble { x: number; y: number; r: number; speed: number; phase: number }

interface Props {
  night: boolean;
  /** Growth multiplier from the daily bubbles (1 = newborn). */
  fishScale: number;
  /** Identifies the current fish (its birth day). A change means it died and a newborn replaces it. */
  fishLife: string | null;
  /** How far the fish has come apart, 0..1 (days since it was last tapped). */
  fishScatter: number;
  /** Called when the user taps the fish itself. */
  onFishTap: () => void;
}

// Presses on these belong to the task screen, not to a fish swimming behind it.
const UI = '.card, button, input, textarea, select, .panel, .toast, .tray-label, .daily-bubble';

const NEWBORN_SIZE = 52;

const PALETTE = {
  morning: { top: '#0c1b1f', bottom: '#030607', fish: [150, 185, 190], ripple: [150, 200, 205] },
  night: { top: '#05070c', bottom: '#000000', fish: [120, 135, 165], ripple: [130, 150, 190] },
};

export function Aquarium({ night, fishScale, fishLife, fishScatter, onFishTap }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nightRef = useRef(night);
  nightRef.current = night;
  const scaleRef = useRef(fishScale);
  scaleRef.current = fishScale;
  const lifeRef = useRef(fishLife);
  lifeRef.current = fishLife;
  const scatterRef = useRef(fishScatter);
  scatterRef.current = fishScatter;
  const tapRef = useRef(onFishTap);
  tapRef.current = onFishTap;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0;
    let fish: Fish[] = [];
    const ripples: Ripple[] = [];
    const bubbles: Bubble[] = [];
    const pointer = { x: -9999, y: -9999, lastX: -9999, lastY: -9999 };
    // Blend between palettes so switching day/night eases rather than snaps.
    let nightMix = nightRef.current ? 1 : 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (fish.length === 0) fish = [newborn(1)];
    };

    const newborn = (opacity: number) => {
      const f = createFish(w, h, 0.85, NEWBORN_SIZE);
      f.scale = f.targetScale = scaleRef.current;
      f.scatter = f.targetScatter = scatterRef.current;
      f.opacity = opacity;
      return f;
    };
    let lifeShown = lifeRef.current;
    let birthPending = false;

    const spawnBubble = (atBottom: boolean): Bubble => ({
      x: Math.random() * w,
      y: atBottom ? h + 10 : Math.random() * h,
      r: 0.8 + Math.random() * 2.2,
      speed: 8 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
    });

    const addRipple = (x: number, y: number, strength: number) => {
      ripples.push({ x, y, r: 2, max: 14 + 150 * strength, life: 1, strength });
      if (ripples.length > 80) ripples.shift();
      if (strength > 0.5) for (const f of fish) f.startle(x, y, strength);
    };

    // Small ripples trail the cursor whenever it moves; spaced by time and distance
    // so a slow drift and a fast sweep both leave an even trail.
    let lastSmall = 0, lastBig = 0, bigX = -9999, bigY = -9999;
    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      // Moving with the primary button held stirs the water: big waves along the stroke.
      if (e.buttons & 1) {
        const bx = pointer.x - bigX, by = pointer.y - bigY;
        if (e.timeStamp - lastBig > (reduced ? 300 : 110) && bx * bx + by * by > 30 * 30) {
          lastBig = e.timeStamp;
          bigX = pointer.x;
          bigY = pointer.y;
          addRipple(pointer.x, pointer.y, 0.75);
        }
      }
      const dx = pointer.x - pointer.lastX, dy = pointer.y - pointer.lastY;
      const moved = dx * dx + dy * dy;
      if (moved < 4 * 4 || e.timeStamp - lastSmall < (reduced ? 240 : 60)) return;
      if (moved < 14 * 14 && e.timeStamp - lastSmall < 140) return;
      lastSmall = e.timeStamp;
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;
      addRipple(pointer.x, pointer.y, 0.12);
    };
    const onDown = (e: PointerEvent) => {
      addRipple(e.clientX, e.clientY, 1);
      // Tapping the fish itself pulls it back together.
      if ((e.target as Element).closest?.(UI)) return;
      if (fish.some((f) => !f.dying && f.hits(e.clientX, e.clientY))) tapRef.current();
    };
    const onLeave = () => { pointer.x = pointer.y = -9999; };

    resize();
    const bubbleCount = reduced ? 6 : 18;
    for (let i = 0; i < bubbleCount; i++) bubbles.push(spawnBubble(false));

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    let raf = 0;
    let last = performance.now();
    const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      nightMix += ((nightRef.current ? 1 : 0) - nightMix) * Math.min(1, dt * 1.5);
      const m = PALETTE.morning, n = PALETTE.night;

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgb(${mix(hex(m.top), hex(n.top), nightMix)})`);
      g.addColorStop(1, `rgb(${mix(hex(m.bottom), hex(n.bottom), nightMix)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Bubbles
      const bubbleRgb = mix(m.ripple, n.ripple, nightMix);
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.y -= b.speed * dt * (reduced ? 0.5 : 1);
        b.phase += dt * 1.6;
        const x = b.x + Math.sin(b.phase) * 4;
        if (b.y < -10) { bubbles[i] = spawnBubble(true); continue; }
        const fade = Math.min(1, b.y / (h * 0.3));
        ctx.strokeStyle = `rgba(${bubbleRgb},${0.28 * fade})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Fish
      const speedScale = 1 - nightMix * 0.35;
      const fishRgb = mix(m.fish, n.fish, nightMix);
      // The fish died: let it sink and fade, then a newborn fades in.
      if (lifeRef.current !== lifeShown) {
        lifeShown = lifeRef.current;
        for (const f of fish) f.dying = true;
        birthPending = true;
      }
      fish = fish.filter((f) => !(f.dying && f.opacity <= 0));
      if (birthPending && fish.length === 0) {
        fish.push(newborn(0));
        birthPending = false;
      }
      for (const f of fish) {
        if (!f.dying) {
          f.targetScale = scaleRef.current;
          f.targetScatter = scatterRef.current;
        }
        f.update(dt * speedScale, w, h, pointer.x, pointer.y);
        f.draw(ctx, fishRgb);
      }

      // Ripples: ease-out expansion, two rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life -= dt / (0.9 + r.strength * 0.9);
        if (r.life <= 0) { ripples.splice(i, 1); continue; }
        const p = 1 - r.life;
        const radius = 2 + r.max * (1 - Math.pow(1 - p, 3));
        const alpha = Math.pow(r.life, 1.5) * (0.32 + 0.2 * r.strength);
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(${bubbleRgb},${alpha})`;
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        if (radius > 14) {
          ctx.strokeStyle = `rgba(${bubbleRgb},${alpha * 0.5})`;
          ctx.beginPath();
          ctx.arc(r.x, r.y, radius * 0.6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="aquarium" aria-hidden="true" />;
}

function hex(s: string): number[] {
  const v = parseInt(s.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
