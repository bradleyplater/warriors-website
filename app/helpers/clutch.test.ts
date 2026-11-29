import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getClutchGoals } from "./clutch";

const at = (minute: number, playerId = "") => ({ playerId, minute, second: 0, type: "EVEN" as const, assists: [] });

const period = (goals: ReturnType<typeof at>[] = [], opponentGoals: ReturnType<typeof at>[] = []) => ({
  warriorsScore: goals.length,
  opponentScore: opponentGoals.length,
  goals,
  opponentGoals,
  penalties: [],
  opponentPenalties: [],
});

const game = (p1: ReturnType<typeof period>, p2 = period(), p3 = period(), so?: ReturnType<typeof at>[]) =>
  ({
    opponentTeam: "X",
    date: "2025-10-01T19:00:00Z",
    location: "HOME",
    roster: [],
    seasonId: "25/26",
    score: {
      warriorsScore: 0,
      opponentScore: 0,
      period: { one: p1, two: p2, three: p3 },
      ...(so && { shootout: { warriorsScore: so.length, opponentScore: 0, goals: so, opponentGoals: [] } }),
    },
  }) as unknown as Result;

describe("getClutchGoals", () => {
  it("classes each goal by the score before it, in clock order", () => {
    // Listed out of order on purpose: B 0–1 (opp opens 3'), A 1–1 (8'),
    // A 2–1 (25'), C 3–1 (31'), B 4–1 (56', late but not insurance).
    const results = [
      game(period([at(8, "A")], [at(3)]), period([at(31, "C"), at(25, "A")]), period([at(56, "B")])),
    ];
    const lines = getClutchGoals(results);
    expect(lines.get("A")).toEqual({ opening: 0, goAhead: 1, equaliser: 1, insurance: 0, late: 0 });
    expect(lines.get("C")).toEqual({ opening: 0, goAhead: 0, equaliser: 0, insurance: 1, late: 0 });
    expect(lines.get("B")).toEqual({ opening: 0, goAhead: 0, equaliser: 0, insurance: 0, late: 1 });
  });

  it("credits the opening goal and adds up across games", () => {
    const results = [game(period([at(2, "A")])), game(period([at(5, "A")]), period(), period([at(58, "A")]))];
    expect(getClutchGoals(results).get("A")).toEqual({ opening: 2, goAhead: 0, equaliser: 0, insurance: 1, late: 1 });
  });

  it("ignores shootout goals and games with no sheet", () => {
    const results = [game(period(), period(), period(), [at(0, "A")]), { score: {} } as unknown as Result];
    expect(getClutchGoals(results).size).toBe(0);
  });
});
