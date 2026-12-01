import { useState } from 'react';

interface Props {
  /** Days of bubbles saved up; nothing is shown at 0. */
  pending: number;
  /** Logical day, so the bubble drifts in a different spot each day. */
  today: string;
  onPop: () => void;
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * The day's bubble, floating in the open water. Saved-up days make it a little
 * bigger; popping it collects them all (the fish grows) after a short burst.
 */
export function DailyBubble({ pending, today, onPop }: Props) {
  const [popping, setPopping] = useState(false);
  if (pending <= 0) return null;

  const h = hash(today);
  const size = 30 + Math.min(pending - 1, 6) * 4;
  return (
    <button
      className={`daily-bubble${popping ? ' popping' : ''}`}
      style={{ left: `${28 + (h % 44)}%`, top: `${26 + ((h >> 8) % 26)}%`, width: size, height: size }}
      aria-label={pending > 1 ? `泡を割る（${pending}日分）` : '泡を割る'}
      title={pending > 1 ? `${pending}日分の泡` : '今日の泡'}
      onClick={() => setPopping(true)}
      onAnimationEnd={(e) => {
        if (!popping || e.animationName !== 'bubble-pop') return;
        setPopping(false);
        onPop();
      }}
    />
  );
}
