import type { Design } from '../sim/design.ts';
import type { MatchSetup } from '../sim/match.ts';
import { REASON_LABEL, reviewMatch, type Review } from '../sim/review.ts';
import type { World } from '../sim/world.ts';
import { batchJobs, BATCH_SEEDS, runBatch, type BatchSummary } from './batch.ts';
import { h } from './dom.ts';
import { TEAM_NAME } from './theme.ts';

const line = (text: string, className = '') => h('p', { className }, text);

function headline({ outcome, loser, at }: Review): string {
  const name = loser === null ? '' : TEAM_NAME[loser];
  switch (outcome) {
    case 'extinct': return `${name}は${at}ステップ目に絶滅しました。`;
    case 'fewer': return `${name}は、終わりの個体数で負けました。`;
    case 'bothExtinct': return loser === null ? '両チームが同時に絶滅しました。'
      : `両チームとも絶滅しました。先に絶滅したのは${name}です（${at}ステップ目）。`;
    case 'draw': return '同じ数で終わりました。';
  }
}

export interface ReviewPanel {
  element: HTMLElement;
  update(w: World | null, designs: readonly [Design, Design]): void;
  /** 設計や設定が変わった。前のまとめ試合の結果に「変える前」と添える */
  outdated(): void;
}

/** 負けた理由の候補と、同じ組み合わせを何度も戦わせた勝率を出す。 */
export function createReviewPanel(setup: () => MatchSetup): ReviewPanel {
  const why = h('div', { className: 'review' });
  const report = h('div', { className: 'review', aria: { live: 'polite' } });
  const oldNotice = line('設計か設定を変える前の結果です。', 'warning');
  const button = h('button', { type: 'button', onclick: () => { if (running) cancel(); else void start(); } });
  let running: { stop: () => void } | null = null;
  let shown: string | null = null;

  const setRunning = (run: typeof running) => {
    running = run;
    button.textContent = run ? '中止' : `まとめて試す（${BATCH_SEEDS * 2}試合）`;
  };
  setRunning(null);

  function cancel(): void {
    running?.stop();
    setRunning(null);
    report.replaceChildren(line('中止しました。', 'muted'));
  }

  async function start(): Promise<void> {
    const { designs, params, seed } = structuredClone(setup());
    const jobs = batchJobs(designs, params, seed);
    const progress = line(`0 / ${jobs.length} 試合`, 'muted');
    oldNotice.hidden = true;
    report.replaceChildren(oldNotice, progress);
    const run = runBatch(jobs, (done) => { progress.textContent = `${done} / ${jobs.length} 試合`; });
    setRunning(run);
    try {
      const summary = await run.result;
      report.replaceChildren(oldNotice, ...describe(summary, seed));
    } catch (error) {
      // 置ききれない設計や設定のときも、ここに理由を出す
      report.replaceChildren(line(`✕ 試せませんでした：${(error as Error).message}`, 'error'));
    }
    setRunning(null);
  }

  function describe(s: BatchSummary, seed: number): HTMLElement[] {
    const reasons = s.reasons.flatMap((r, team) => (r
      ? [line(`${TEAM_NAME[team]}が負けた${r.of}試合で多い理由：${REASON_LABEL[r.id]}（${r.count}試合）`)] : []));
    return [
      h('p', {}, `${TEAM_NAME[0]}の勝率 `, h('strong', {}, `${Math.round(s.rate * 100)}%`), `（${s.wins}勝${s.losses}敗${s.draws}分）`),
      ...reasons,
      ...(s.bothExtinct ? [line(`引き分けのうち${s.bothExtinct}試合は、両チームとも絶滅しました。`)] : []),
      line(`シード${seed}から続き番号で${BATCH_SEEDS}個を、A・Bの側を入れ替えて2試合ずつ。引き分けは0.5勝。`, 'muted'),
    ];
  }

  return {
    element: h('section', { className: 'panel' }, h('h2', {}, 'ふり返り'), why, h('div', { className: 'row' }, button), report),
    update(w, designs) {
      const review = w && reviewMatch(w, designs);
      const key = JSON.stringify(review);
      if (key === shown) return;
      shown = key;
      why.replaceChildren(...(review
        ? [line(headline(review)), ...(review.reasons.length ? [line('負けた理由の候補', 'muted')] : []),
          ...review.reasons.map((r) => h('div', { className: 'reason' },
            h('strong', {}, REASON_LABEL[r.id]), line(r.text), line(`試すなら：${r.hint}`, 'muted')))]
        : [line('勝負がつくと、負けた理由の候補が出ます。', 'muted')]));
    },
    outdated() {
      oldNotice.hidden = false;
    },
  };
}
