import type { Player } from "~/data/types";

/**
 * Countdowns to round-number career totals, e.g. "3 points from 100".
 * Career totals come from the player's per-season stats (all competitions),
 * the same totals the player page's hero shows.
 */

/** Milestones are 50, then every hundred: 100, 200, 300 and on. */
const FIRST_MILESTONE = 50;
const MILESTONE_STEP = 100;

export type MilestoneStat = "games" | "goals" | "assists" | "points";

export const MILESTONE_STATS: { key: MilestoneStat; label: string; singular: string }[] = [
  { key: "games", label: "Games", singular: "game" },
  { key: "goals", label: "Goals", singular: "goal" },
  { key: "assists", label: "Assists", singular: "assist" },
  { key: "points", label: "Points", singular: "point" },
];

export type Countdown = {
  stat: MilestoneStat;
  current: number;
  /** The last milestone passed (0 before the first). */
  previous: number;
  target: number;
  remaining: number;
};

/** The first milestone above `value`. */
export function nextMilestone(value: number): number {
  if (value < FIRST_MILESTONE) return FIRST_MILESTONE;
  return (Math.floor(value / MILESTONE_STEP) + 1) * MILESTONE_STEP;
}

/** The last milestone at or below `value`, or 0 before the first. */
export function lastMilestone(value: number): number {
  if (value < FIRST_MILESTONE) return 0;
  if (value < MILESTONE_STEP) return FIRST_MILESTONE;
  return Math.floor(value / MILESTONE_STEP) * MILESTONE_STEP;
}

export function careerTotal(player: Player, stat: MilestoneStat): number {
  return player.stats.reduce((n, s) => n + (s[stat] ?? 0), 0);
}

/** The next milestone in each stat. */
export function getCountdowns(player: Player): Countdown[] {
  return MILESTONE_STATS.map(({ key }) => {
    const current = careerTotal(player, key);
    const target = nextMilestone(current);
    return { stat: key, current, previous: lastMilestone(current), target, remaining: target - current };
  });
}

/** Close enough to watch: 5% of the target, but never fewer than 2. */
export function isWithinReach(c: Countdown): boolean {
  return c.remaining <= Math.max(2, Math.ceil(c.target * 0.05));
}

export type WatchEntry = Countdown & { player: Player };

/**
 * Milestones within reach for the given players, closest first (bigger
 * milestones first on a tie). A player can appear once per stat.
 */
export function milestoneWatch(players: Player[], limit = 6): WatchEntry[] {
  return players
    .flatMap((player) => getCountdowns(player).filter(isWithinReach).map((c) => ({ ...c, player })))
    .sort((a, b) => a.remaining - b.remaining || b.target - a.target || a.player.name.localeCompare(b.player.name))
    .slice(0, limit);
}

/** "3 points from 100" / "1 game from 50". */
export function countdownText(c: Countdown): string {
  const stat = MILESTONE_STATS.find((s) => s.key === c.stat)!;
  return `${c.remaining} ${c.remaining === 1 ? stat.singular : `${stat.singular}s`} from ${c.target}`;
}
