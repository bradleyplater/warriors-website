import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getNetminderLines, perGameAverage } from "./netminder";

const against = (...types: ("EVEN" | "PP" | "SH")[]) =>
  types.map((type) => ({ playerId: "", minute: 1, second: 0, type, assists: [] }));

const period = (opponentGoals: ReturnType<typeof against> = []) => ({
  warriorsScore: 0, opponentScore: opponentGoals.length, goals: [], opponentGoals, penalties: [], opponentPenalties: [],
});

function game(
  netminder: string,
  ws: number,
  os: number,
  periods: ReturnType<typeof against>[] = [[], [], []],
  shootout = false,
): Result {
  return {
    netminderPlayerId: netminder,
    score: {
      warriorsScore: ws,
      opponentScore: os,
      period: { one: period(periods[0]), two: period(periods[1]), three: period(periods[2]) },
      ...(shootout && { shootout: { warriorsScore: 0, opponentScore: 0, goals: [], opponentGoals: [] } }),
    },
  } as unknown as Result;
}

describe("getNetminderLines", () => {
  const results = [
    game("G", 4, 2, [against("EVEN"), [], against("PP")]),
    game("G", 0, 0),
    game("G", 3, 4, [against("SH"), against("EVEN", "EVEN"), []], true), // shootout loss
    game("H", 5, 1, [[], [], against("EVEN")]),
    game("MISSING", 1, 1),
  ];

  it("records results, goals and shutouts from the final score", () => {
    expect(getNetminderLines(results).get("G")).toMatchObject({
      games: 3, wins: 1, losses: 1, draws: 1, goalsFor: 7, goalsAgainst: 6, shutouts: 1,
    });
  });

  it("splits regulation goals against by period and situation", () => {
    expect(getNetminderLines(results).get("G")).toMatchObject({
      byPeriod: [2, 2, 1], cleanPeriods: 5, evenStrength: 3, penaltyKill: 1, shortHanded: 1,
    });
  });

  it("records shootouts and skips unrecorded netminders", () => {
    const lines = getNetminderLines(results);
    expect(lines.get("G")).toMatchObject({ shootoutWins: 0, shootoutLosses: 1 });
    expect(lines.get("H")).toMatchObject({ games: 1, cleanPeriods: 2 });
    expect(lines.has("MISSING")).toBe(false);
  });

  it("averages per game", () => {
    expect(perGameAverage(7, 3)).toBe("2.33");
    expect(perGameAverage(1, 0)).toBe("–");
  });
});
