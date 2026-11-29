import type { Result } from "~/data/types";
import { isPenaltyType, getPenaltyDescription } from "~/types/penalty-types";

/**
 * Each player's penalties from the game sheets, and the power play goals the
 * opponent scored while they were in the box.
 *
 * An opponent PP goal is credited to one penalty: the Warriors penalty
 * running at the time that started first — the one a goal would release.
 * Only minors, double minors and majors (5 minutes or less) put the team
 * short-handed; misconducts and longer penalties don't, so they're never
 * credited. The feed's clock runs across the whole game, so a penalty runs
 * from its start for `duration` minutes.
 */
export type PenaltyProfile = {
  penalties: number;
  pims: number;
  /** Penalty count per type code, e.g. { TRIP: 4, HOOK: 1 }. */
  byType: Record<string, number>;
  /** Opponent power play goals scored while this player was in the box. */
  ppGoalsAgainst: number;
  /** Penalties that cost at least one power play goal. */
  costly: number;
};

/** The portal's offender for a bench penalty (e.g. too many men). It isn't
 *  a player, so it gets no profile, but its penalties still claim any PP
 *  goal scored while they run. */
export const BENCH_OFFENDER = "BENCH";

/** Longest penalty that still puts the team short-handed, in minutes. */
export const MAX_POWER_PLAY_PENALTY = 5;

export function emptyProfile(): PenaltyProfile {
  return { penalties: 0, pims: 0, byType: {}, ppGoalsAgainst: 0, costly: 0 };
}

/** A readable name for a type code, without bracketed notes ("Match
 *  penalty", not "Match penalty (e.g. intent to injure)"). Unknown codes
 *  are shown as they are. */
export function penaltyName(type: string): string {
  return isPenaltyType(type) ? getPenaltyDescription(type).replace(/\s*\(.*\)$/, "") : type;
}

/** The most-taken type(s): up to two names when tied, "Mixed" beyond that,
 *  "" with no penalties. */
export function mostCommon(profile: PenaltyProfile): string {
  const types = typesByCount(profile);
  const top = types.filter((t) => t.count === types[0]?.count);
  if (top.length === 0) return "";
  return top.length > 2 ? "Mixed" : top.map((t) => penaltyName(t.type)).join(", ");
}

/** Type codes, most taken first (ties alphabetical by name). */
export function typesByCount(profile: PenaltyProfile): { type: string; count: number }[] {
  return Object.entries(profile.byType)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || penaltyName(a.type).localeCompare(penaltyName(b.type)));
}

const secondsOf = (e: { minute: number; second: number }) => e.minute * 60 + e.second;

export function getPenaltyProfiles(results: Result[]): Map<string, PenaltyProfile> {
  const profiles = new Map<string, PenaltyProfile>();
  const profile = (id: string) => {
    let p = profiles.get(id);
    if (!p) profiles.set(id, (p = emptyProfile()));
    return p;
  };

  for (const game of results) {
    const periods = game?.score?.period;
    if (!periods) continue;
    const all = [periods.one, periods.two, periods.three];
    const penalties = all.flatMap((p) => p?.penalties ?? []).filter((p) => p.offender);
    const ppGoals = all.flatMap((p) => p?.opponentGoals ?? []).filter((g) => g.type === "PP");

    for (const pen of penalties) {
      const p = profile(pen.offender);
      p.penalties++;
      p.pims += pen.duration;
      p.byType[pen.type] = (p.byType[pen.type] ?? 0) + 1;
    }

    const shortHanded = penalties
      .filter((p) => p.duration <= MAX_POWER_PLAY_PENALTY)
      .map((p) => ({ pen: p, start: secondsOf(p), end: secondsOf(p) + p.duration * 60, cost: 0 }))
      .sort((a, b) => a.start - b.start);
    for (const goal of ppGoals) {
      const t = secondsOf(goal);
      const running = shortHanded.find((w) => t >= w.start && t < w.end);
      if (running) running.cost++;
    }
    for (const w of shortHanded) {
      if (w.cost === 0) continue;
      const p = profile(w.pen.offender);
      p.ppGoalsAgainst += w.cost;
      p.costly++;
    }
  }
  profiles.delete(BENCH_OFFENDER);
  return profiles;
}
