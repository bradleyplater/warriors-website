import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getTeamRecords, goalDiffPerGame, winPercent } from "./team-record";

const game = (season: string, roster: string[], ws: number, os: number) =>
  ({ seasonId: season, roster, score: { warriorsScore: ws, opponentScore: os } }) as unknown as Result;

describe("getTeamRecords", () => {
  const results = [
    game("24/25", ["B"], 0, 9), // before A joined: must not count against A
    game("25/26", ["A", "B"], 4, 1),
    game("25/26", ["A"], 2, 2),
    game("25/26", ["B"], 1, 3),
    game("25/26", ["B"], 5, 0),
  ];

  it("splits the team's results by whether the player was on the roster", () => {
    expect(getTeamRecords(results).get("A")).toEqual({
      with: { games: 2, wins: 1, losses: 0, draws: 1, goalsFor: 6, goalsAgainst: 3 },
      without: { games: 2, wins: 1, losses: 1, draws: 0, goalsFor: 6, goalsAgainst: 3 },
    });
  });

  it("compares only within seasons the player played in", () => {
    expect(getTeamRecords(results).get("B")!.without).toEqual({
      games: 1, wins: 0, losses: 0, draws: 1, goalsFor: 2, goalsAgainst: 2,
    });
  });

  it("skips games without a roster", () => {
    expect(getTeamRecords([{ score: { warriorsScore: 1, opponentScore: 0 } } as unknown as Result]).size).toBe(0);
  });
});

describe("rates", () => {
  it("are null with no games", () => {
    const none = { games: 0, wins: 0, losses: 0, draws: 0, goalsFor: 0, goalsAgainst: 0 };
    expect(winPercent(none)).toBeNull();
    expect(goalDiffPerGame(none)).toBeNull();
    expect(winPercent({ ...none, games: 3, wins: 2 })).toBe(67);
    expect(goalDiffPerGame({ ...none, games: 2, goalsFor: 5, goalsAgainst: 2 })).toBe(1.5);
  });
});
