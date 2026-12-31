import type { Dna } from '../life/dna.ts';
import { TRIAL, tryOut, type Trial } from '../life/forecast.ts';

onmessage = (e: MessageEvent<{ snapshot: unknown; dna: Dna }>) => {
  const results: Trial[] = [];
  for (let r = 0; r < TRIAL.runs; r++) {
    results.push(tryOut(e.data.snapshot, e.data.dna, r, (done) => postMessage({ progress: (r + done / TRIAL.steps) / TRIAL.runs })));
  }
  postMessage({ results });
};
