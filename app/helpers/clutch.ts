import type { Result } from "~/data/types";

/**
 * Clutch goals: what the score was when each Warriors goal went in. Goals in
 * a game are replayed in clock order (the feed's clock runs across the whole
 * game, 0–59), so the score just before every goal is known.
 *
 * Opening, go-ahead, equaliser and insurance never overlap — each depends on
 * the score before the goal (0–0, level after that, one behind, one ahead).
 * Late goals are counted on their own and can also be any of those.
 * Shootout goals are left out: they have no clock and decide nothing until
 * the shootout ends.
 */
export type ClutchLine = {
  /** The game's first goal. */
  opening: number;
  /** Broke a tie, other than 0–0. */
  goAhead: number;
  /** Levelled the game from one behind. */
  equaliser: number;
  /** Took a one-goal lead to two. */
  insurance: number;
  /** In the last five minutes of the 3rd period. */
  late: number;
};

/** The 3rd period's last five minutes start at 55:00 on the game clock. */
export const LATE_FROM_MINUTE = 55;

export function emptyClutch(): ClutchLine {
  return { opening: 0, goAhead: 0, equaliser: 0, insurance: 0, late: 0 };
}

/** Clutch goals per Warriors scorer across the given games. */
export function getClutchGoals(results: Result[]): Map<string, ClutchLine> {
  const lines = new Map<string, ClutchLine>();
  const line = (id: string) => {
    let l = lines.get(id);
    if (!l) lines.set(id, (l = emptyClutch()));
    return l;
  };

  for (const game of results) {
    const p = game?.score?.period;
    if (!p) continue;
    const events = [p.one, p.two, p.three].flatMap((period) => [
      ...(period?.goals ?? []).map((g) => ({ ours: true, scorer: g.playerId, minute: g.minute, second: g.second })),
      ...(period?.opponentGoals ?? []).map((g) => ({ ours: false, scorer: "", minute: g.minute, second: g.second })),
    ]);
    events.sort((a, b) => a.minute * 60 + a.second - (b.minute * 60 + b.second));

    let us = 0;
    let them = 0;
    for (const e of events) {
      if (e.ours && e.scorer) {
        const l = line(e.scorer);
        if (us === 0 && them === 0) l.opening++;
        else if (us === them) l.goAhead++;
        else if (us + 1 === them) l.equaliser++;
        else if (us === them + 1) l.insurance++;
        if (e.minute >= LATE_FROM_MINUTE) l.late++;
      }
      if (e.ours) us++;
      else them++;
    }
  }
  return lines;
}
