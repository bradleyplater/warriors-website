import type { Result } from "~/data/types";

/**
 * Game flow: how games unfold, from the clock time of every goal on both
 * sides. Goals are replayed in clock order (the feed's clock runs across the
 * whole game, 0–59, with 20-minute periods), so the score at any moment is
 * known. Shootout goals have no clock and are left out of the timeline; the
 * game's result still comes from the final score, shootout included.
 */

export type Outcome = "W" | "D" | "L";

export type FlowRecord = { gp: number; w: number; d: number; l: number };

/** One goal on the timeline, with the score straight after it. */
export type FlowEvent = {
  ours: boolean;
  /** Seconds from the opening face-off. */
  at: number;
  us: number;
  them: number;
};

/** A notable game behind a comeback or a lost lead. */
export type FlowGame = { opponent: string; date: string; margin: number };

export type GameFlow = {
  scoredFirst: FlowRecord;
  concededFirst: FlowRecord;
  /** Indexed by period end (0 = after the 1st, 1 = after the 2nd). */
  afterPeriod: { leading: FlowRecord; level: FlowRecord; trailing: FlowRecord }[];
  /** Wins from behind at some point in the game. */
  comebacks: number;
  /** The biggest deficit overturned into a win (latest game on a tie). */
  biggestComeback: FlowGame | null;
  /** Games we led at some point but did not win. */
  leadsLost: number;
  /** The biggest lead that ended in a draw or defeat (latest game on a tie). */
  biggestLeadLost: FlowGame | null;
  /** Warriors goals scored within QUICK_RESPONSE_SECONDS of conceding. */
  quickResponses: number;
};

/** A reply inside a minute counts as a quick response. */
export const QUICK_RESPONSE_SECONDS = 60;

const PERIOD_SECONDS = 20 * 60;

export function emptyRecord(): FlowRecord {
  return { gp: 0, w: 0, d: 0, l: 0 };
}

export function winPercent(r: FlowRecord): number | null {
  return r.gp > 0 ? Math.round((r.w / r.gp) * 100) : null;
}

function outcome(game: Result): Outcome {
  const { warriorsScore, opponentScore } = game.score;
  if (warriorsScore > opponentScore) return "W";
  if (warriorsScore < opponentScore) return "L";
  return "D";
}

function add(r: FlowRecord, o: Outcome) {
  r.gp++;
  if (o === "W") r.w++;
  else if (o === "D") r.d++;
  else r.l++;
}

/** Every clocked goal in the game, in clock order, with the running score. */
export function getTimeline(game: Result): FlowEvent[] {
  const p = game?.score?.period;
  if (!p) return [];
  const goals = [p.one, p.two, p.three].flatMap((period) => [
    ...(period?.goals ?? []).map((g) => ({ ours: true, at: g.minute * 60 + g.second })),
    ...(period?.opponentGoals ?? []).map((g) => ({ ours: false, at: g.minute * 60 + g.second })),
  ]);
  // Stable sort keeps the sheet's order for goals logged at the same second.
  goals.sort((a, b) => a.at - b.at);

  let us = 0;
  let them = 0;
  return goals.map((g) => {
    if (g.ours) us++;
    else them++;
    return { ...g, us, them };
  });
}

/** The score margin (ours minus theirs) once `seconds` of the game have gone. */
function marginAt(timeline: FlowEvent[], seconds: number): number {
  let margin = 0;
  for (const e of timeline) {
    if (e.at >= seconds) break;
    margin = e.us - e.them;
  }
  return margin;
}

function later(a: FlowGame | null, b: FlowGame): FlowGame {
  if (!a || b.margin > a.margin) return b;
  if (b.margin === a.margin && new Date(b.date).getTime() > new Date(a.date).getTime()) return b;
  return a;
}

export function getGameFlow(results: Result[]): GameFlow {
  const flow: GameFlow = {
    scoredFirst: emptyRecord(),
    concededFirst: emptyRecord(),
    afterPeriod: [0, 1].map(() => ({ leading: emptyRecord(), level: emptyRecord(), trailing: emptyRecord() })),
    comebacks: 0,
    biggestComeback: null,
    leadsLost: 0,
    biggestLeadLost: null,
    quickResponses: 0,
  };

  for (const game of results) {
    if (!game?.score?.period) continue;
    const o = outcome(game);
    const timeline = getTimeline(game);

    if (timeline.length > 0) add(timeline[0].ours ? flow.scoredFirst : flow.concededFirst, o);

    flow.afterPeriod.forEach((split, i) => {
      const margin = marginAt(timeline, (i + 1) * PERIOD_SECONDS);
      add(margin > 0 ? split.leading : margin < 0 ? split.trailing : split.level, o);
    });

    let deepest = 0;
    let highest = 0;
    timeline.forEach((e, i) => {
      const margin = e.us - e.them;
      deepest = Math.min(deepest, margin);
      highest = Math.max(highest, margin);
      const prev = timeline[i - 1];
      if (e.ours && prev && !prev.ours && e.at - prev.at <= QUICK_RESPONSE_SECONDS) flow.quickResponses++;
    });

    const ref = { opponent: game.opponentTeam, date: game.date };
    if (o === "W" && deepest < 0) {
      flow.comebacks++;
      flow.biggestComeback = later(flow.biggestComeback, { ...ref, margin: -deepest });
    }
    if (o !== "W" && highest > 0) {
      flow.leadsLost++;
      flow.biggestLeadLost = later(flow.biggestLeadLost, { ...ref, margin: highest });
    }
  }
  return flow;
}

/** Longest penalty that puts a team short-handed, in minutes (5 = major). */
export const MAX_SHORT_HANDED_MINUTES = 5;

const GAME_SECONDS = 3 * PERIOD_SECONDS;

/**
 * When a team's spell short-handed ends, in seconds from the opening face-off.
 * A minor ends early if the other side scores during it; a major (or double
 * minor) is served in full. Penalties over five minutes are misconducts and
 * the like, which don't leave a team short, so they return null. The clock
 * stops at full time.
 */
export function shortHandedUntil(
  penalty: { ours: boolean; at: number; mins: number },
  goals: { ours: boolean; at: number }[]
): number | null {
  if (penalty.mins > MAX_SHORT_HANDED_MINUTES) return null;
  let end = penalty.at + penalty.mins * 60;
  if (penalty.mins === 2) {
    const ppGoal = goals.find((g) => g.ours !== penalty.ours && g.at > penalty.at && g.at <= end);
    if (ppGoal) end = ppGoal.at;
  }
  return Math.min(end, GAME_SECONDS);
}
