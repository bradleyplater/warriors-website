import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getSeasonPhases, phaseByGame, remainingFixtures } from "./season-phase";

const goal = (playerId: string, assists: string[] = []) => ({ playerId, minute: 5, second: 0, type: "EVEN" as const, assists });
const period = (goals: ReturnType<typeof goal>[] = []) => ({
  warriorsScore: goals.length,
  opponentScore: 0,
  goals,
  opponentGoals: [],
  penalties: [],
  opponentPenalties: [],
});

const game = (seasonId: string, date: string, roster: string[], goals: ReturnType<typeof goal>[] = []) =>
  ({
    opponentTeam: "X",
    date,
    location: "HOME",
    roster,
    seasonId,
    score: { warriorsScore: goals.length, opponentScore: 0, period: { one: period(goals), two: period(), three: period() } },
  }) as unknown as Result;

/** A season of `n` games, one per day from `start`, all with `roster`. */
const season = (id: string, n: number, roster: string[], start = "2025-10-01") =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return game(id, d.toISOString(), roster);
  });

describe("phaseByGame", () => {
  it("cuts each season into thirds by date, whatever order the results come in", () => {
    const games = season("25/26", 6, ["A"]).reverse();
    const phases = phaseByGame(games);
    expect(games.map((g) => phases.get(g))).toEqual(["Late", "Late", "Mid", "Mid", "Early", "Early"]);
  });

  it("handles seasons that don't split evenly", () => {
    const games = season("25/26", 7, ["A"]);
    const phases = phaseByGame(games);
    // 7 games: thirds at 0–2, 3–4, 5–6.
    expect(games.map((g) => phases.get(g))).toEqual(["Early", "Early", "Early", "Mid", "Mid", "Late", "Late"]);
  });

  it("cuts a season in progress by its full length", () => {
    const games = season("26/27", 3, ["A"]);
    const phases = phaseByGame(games, { "26/27": 6 });
    expect(games.map((g) => phases.get(g))).toEqual(["Early", "Early", "Early"]);
  });
});

describe("getSeasonPhases", () => {
  it("places games by the team's schedule, not the player's appearances", () => {
    const games = season("25/26", 6, ["B"]);
    // A only plays the last game of the season, and scores twice in it.
    games[5] = game("25/26", games[5].date, ["A", "B"], [goal("A"), goal("A")]);
    const { phases, total } = getSeasonPhases(games, "A");
    expect(total).toMatchObject({ games: 1, points: 2 });
    expect(phases.map((p) => [p.label, p.games, p.points])).toEqual([
      ["Early", 0, 0],
      ["Mid", 0, 0],
      ["Late", 1, 2],
    ]);
  });

  it("compares each phase's points per game with the player's average", () => {
    const games = [...season("24/25", 3, ["A"], "2024-10-01"), ...season("25/26", 3, ["A"])];
    // Early in both seasons: 1 goal + 1 assist, nothing mid, 1 goal late in 25/26.
    games[0] = game("24/25", games[0].date, ["A"], [goal("A")]);
    games[3] = game("25/26", games[3].date, ["A"], [goal("Z", ["A"])]);
    games[5] = game("25/26", games[5].date, ["A"], [goal("A")]);
    const { phases, total } = getSeasonPhases(games, "A");
    expect(total).toMatchObject({ games: 6, goals: 2, assists: 1, points: 3 });
    // Average 0.5 P/GP: early 1.0 (+100%), mid 0 (−100%), late 0.5 (0%).
    expect(phases.map((p) => [p.games, p.pointsPerGame, p.vsAverage])).toEqual([
      [2, 1, 100],
      [2, 0, -100],
      [2, 0.5, 0],
    ]);
  });

  it("narrows to one season, still placed by that season's thirds", () => {
    const games = [...season("24/25", 3, ["A"], "2024-10-01"), ...season("25/26", 3, ["A"])];
    games[2] = game("24/25", games[2].date, ["A"], [goal("A")]);
    const { phases } = getSeasonPhases(games, "A", "24/25");
    expect(phases.map((p) => p.points)).toEqual([0, 0, 1]);
  });

  it("has no comparison without points or games", () => {
    const { phases } = getSeasonPhases(season("25/26", 3, ["A"]), "Q");
    expect(phases.every((p) => p.pointsPerGame === null && p.vsAverage === null)).toBe(true);
    const scoreless = getSeasonPhases(season("25/26", 3, ["A"]), "A");
    expect(scoreless.phases.map((p) => p.vsAverage)).toEqual([null, null, null]);
  });
});

describe("remainingFixtures", () => {
  it("counts fixtures from today onwards against the active season", () => {
    const fixtures = [{ date: "2026-12-12" }, { date: "2026-12-13" }, { date: "2027-01-09" }];
    expect(remainingFixtures("26/27", fixtures, new Date(2026, 11, 13, 15))).toEqual({ "26/27": 2 });
  });

  it("is empty without an active season or fixtures", () => {
    expect(remainingFixtures(null, [{ date: "2027-01-01" }])).toEqual({});
    expect(remainingFixtures("26/27", null)).toEqual({});
  });
});
