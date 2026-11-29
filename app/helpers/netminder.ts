import type { Result } from "~/data/types";

/**
 * Netminding detail from the game sheets, per player, for the games they
 * were the recorded netminder in.
 *
 * Record, goals against and shutouts use the final score, as the Stats
 * page's Goaltending table does: a shootout loss is a loss, and its +1 is a
 * goal against. The period and situation splits only count goals actually
 * scored in the periods, so they add up to regulation goals against.
 */
export type NetminderLine = {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  goalsAgainst: number;
  /** Warriors goals in their games: the support they played with. */
  goalsFor: number;
  shutouts: number;
  /** Goals against in the 1st, 2nd and 3rd. */
  byPeriod: [number, number, number];
  /** Periods played without conceding. */
  cleanPeriods: number;
  evenStrength: number;
  /** Conceded on the penalty kill (the opponent's power play goals). */
  penaltyKill: number;
  /** Conceded while the Warriors were on the power play. */
  shortHanded: number;
  shootoutWins: number;
  shootoutLosses: number;
};

export function emptyNetminder(): NetminderLine {
  return {
    games: 0, wins: 0, losses: 0, draws: 0, goalsAgainst: 0, goalsFor: 0, shutouts: 0,
    byPeriod: [0, 0, 0], cleanPeriods: 0, evenStrength: 0, penaltyKill: 0, shortHanded: 0,
    shootoutWins: 0, shootoutLosses: 0,
  };
}

/** "MISSING" is the pipeline's null for an unrecorded netminder. */
export function netminderOf(game: Result): string | null {
  const id = game.netminderPlayerId;
  return id && id !== "MISSING" ? id : null;
}

export function getNetminderLines(results: Result[]): Map<string, NetminderLine> {
  const lines = new Map<string, NetminderLine>();
  for (const game of results) {
    const id = netminderOf(game);
    const score = game?.score;
    if (!id || !score?.period) continue;
    let l = lines.get(id);
    if (!l) lines.set(id, (l = emptyNetminder()));

    const { warriorsScore: ws, opponentScore: os } = score;
    l.games++;
    if (ws > os) l.wins++;
    else if (ws < os) l.losses++;
    else l.draws++;
    l.goalsFor += ws;
    l.goalsAgainst += os;
    if (os === 0) l.shutouts++;

    [score.period.one, score.period.two, score.period.three].forEach((period, i) => {
      const against = period?.opponentGoals ?? [];
      l.byPeriod[i] += against.length;
      if (against.length === 0) l.cleanPeriods++;
      for (const goal of against) {
        if (goal.type === "PP") l.penaltyKill++;
        else if (goal.type === "SH") l.shortHanded++;
        else l.evenStrength++;
      }
    });

    if (score.shootout) {
      if (ws > os) l.shootoutWins++;
      else l.shootoutLosses++;
    }
  }
  return lines;
}

/** Goals per game to two places, or "–" with no games. */
export function perGameAverage(total: number, games: number): string {
  return games > 0 ? (total / games).toFixed(2) : "–";
}
