import type { Result } from "~/data/types";
import { getShootoutGoals } from "./game-helpers";
import { ALL_TIME, addGoals, emptyLine, type ScoringLine } from "./player-breakdown";

/**
 * Season phase: how a player scores early, mid and late in a season. Each
 * season's schedule (the team's games, in date order) is cut into thirds, so
 * a game's phase is where it fell in the club's season, whether or not the
 * player played the games around it. Seasons have different lengths, so
 * phases are compared by points per game, and against the player's own
 * average over the same games.
 */

export const PHASES = ["Early", "Mid", "Late"] as const;
export type Phase = (typeof PHASES)[number];

export type PhaseLine = ScoringLine & {
  label: Phase;
  /** Null with no games in the phase. */
  pointsPerGame: number | null;
  /** Percent above (+) or below (−) the player's average P/GP; null when
   *  either side has no games or the average is zero. */
  vsAverage: number | null;
};

export type SeasonPhases = { phases: PhaseLine[]; total: ScoringLine };

/**
 * Which third of its season each game falls in, keyed by game. `remaining`
 * is the number of fixtures still to play per season, so a season in progress
 * is cut by its full length rather than the games played so far.
 */
export function phaseByGame(results: Result[], remaining: Record<string, number> = {}): Map<Result, Phase> {
  const bySeason = new Map<string, Result[]>();
  for (const r of results) {
    if (!r?.score?.period) continue;
    const list = bySeason.get(r.seasonId) ?? [];
    list.push(r);
    bySeason.set(r.seasonId, list);
  }

  const phases = new Map<Result, Phase>();
  for (const [season, games] of bySeason) {
    const sorted = [...games].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const length = sorted.length + Math.max(0, remaining[season] ?? 0);
    sorted.forEach((game, i) => phases.set(game, PHASES[Math.min(2, Math.floor((3 * i) / length))]));
  }
  return phases;
}

export function getSeasonPhases(
  results: Result[],
  playerId: string,
  season = ALL_TIME,
  remaining: Record<string, number> = {},
): SeasonPhases {
  const phaseOf = phaseByGame(results, remaining);
  const total = emptyLine();
  const lines = new Map<Phase, ScoringLine>(PHASES.map((p) => [p, emptyLine()]));

  for (const [game, phase] of phaseOf) {
    if (!Array.isArray(game.roster) || !game.roster.includes(playerId)) continue;
    if (season !== ALL_TIME && game.seasonId !== season) continue;
    const { one, two, three } = game.score.period;
    const goals = [...one.goals, ...two.goals, ...three.goals, ...getShootoutGoals(game)];
    for (const line of [total, lines.get(phase)!]) {
      line.games++;
      addGoals(line, goals, playerId);
    }
  }

  const average = total.games > 0 ? total.points / total.games : 0;
  return {
    total,
    phases: PHASES.map((label) => {
      const line = lines.get(label)!;
      const pointsPerGame = line.games > 0 ? line.points / line.games : null;
      return {
        label,
        ...line,
        pointsPerGame,
        vsAverage:
          pointsPerGame === null || average === 0 ? null : Math.round((pointsPerGame / average - 1) * 100),
      };
    }),
  };
}

/** Fixtures still to play from today, all counted to the active season. */
export function remainingFixtures(
  activeSeason: string | null | undefined,
  fixtures: { date: string }[] | null | undefined,
  today = new Date(),
): Record<string, number> {
  if (!activeSeason || !Array.isArray(fixtures)) return {};
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const count = fixtures.filter((f) => new Date(f.date).getTime() >= start).length;
  return { [activeSeason]: count };
}
