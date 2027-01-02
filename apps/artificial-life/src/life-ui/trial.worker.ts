import type { Dna } from '../life/dna.ts';
import { TRIAL, tryOut, type Trial } from '../life/forecast.ts';

onmessage = (e: MessageEvent<{ snapshot: unknown; dna: Dna; steps?: number }>) => {
  const results: Trial[] = [], steps = e.data.steps ?? TRIAL.steps;
  for (let r = 0; r < TRIAL.runs; r++) {
    results.push(tryOut(e.data.snapshot, e.data.dna, r, (done) => postMessage({ progress: (r + done / steps) / TRIAL.runs }), steps));
  }
  postMessage({ results });
};
