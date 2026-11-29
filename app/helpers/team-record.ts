import type { Result } from "~/data/types";

/** The team's results over a set of games. Shootout wins and losses count as
 *  wins and losses: the final score already carries the shootout's +1. */
export type TeamRecordLine = {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  goalsFor: number;
  goalsAgainst: number;
};

export type WithWithout = {
  /** Games the player was on the roster for. */
  with: TeamRecordLine;
  /** The team's other games in the seasons the player played in, so a
   *  newcomer isn't measured against years before they joined. */
  without: TeamRecordLine;
};

export function emptyRecord(): TeamRecordLine {
  return { games: 0, wins: 0, losses: 0, draws: 0, goalsFor: 0, goalsAgainst: 0 };
}

function add(line: TeamRecordLine, game: Result) {
  const { warriorsScore: ws, opponentScore: os } = game.score;
  line.games++;
  if (ws > os) line.wins++;
  else if (ws < os) line.losses++;
  else line.draws++;
  line.goalsFor += ws;
  line.goalsAgainst += os;
}

/** Wins as a whole-number percentage of games, or null with no games. */
export function winPercent(line: TeamRecordLine): number | null {
  return line.games > 0 ? Math.round((line.wins / line.games) * 100) : null;
}

/** Goal difference per game, or null with no games. */
export function goalDiffPerGame(line: TeamRecordLine): number | null {
  return line.games > 0 ? (line.goalsFor - line.goalsAgainst) / line.games : null;
}

/** With and without for every player who appears on a roster in `games`. */
export function getTeamRecords(games: Result[]): Map<string, WithWithout> {
  const played = games.filter((g) => g?.score && Array.isArray(g.roster));
  const seasonsOf = new Map<string, Set<string>>();
  for (const g of played) {
    for (const id of g.roster) {
      if (!seasonsOf.has(id)) seasonsOf.set(id, new Set());
      seasonsOf.get(id)!.add(g.seasonId);
    }
  }

  const records = new Map<string, WithWithout>();
  for (const [id, seasons] of seasonsOf) {
    const record = { with: emptyRecord(), without: emptyRecord() };
    for (const g of played) {
      if (g.roster.includes(id)) add(record.with, g);
      else if (seasons.has(g.seasonId)) add(record.without, g);
    }
    records.set(id, record);
  }
  return records;
}
