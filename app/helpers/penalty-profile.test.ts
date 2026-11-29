import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getPenaltyProfiles, mostCommon, penaltyName, typesByCount } from "./penalty-profile";

const pen = (offender: string, minute: number, type = "TRIP", duration = 2) => ({
  offender, minute, second: 0, duration, type,
});
const oppGoal = (minute: number, type: "EVEN" | "PP" | "SH" = "PP") => ({
  playerId: "", minute, second: 0, type, assists: [],
});

const game = (penalties: ReturnType<typeof pen>[], opponentGoals: ReturnType<typeof oppGoal>[] = []) =>
  ({
    score: {
      warriorsScore: 0,
      opponentScore: opponentGoals.length,
      period: {
        one: { warriorsScore: 0, opponentScore: 0, goals: [], opponentGoals, penalties, opponentPenalties: [] },
        two: { warriorsScore: 0, opponentScore: 0, goals: [], opponentGoals: [], penalties: [], opponentPenalties: [] },
        three: { warriorsScore: 0, opponentScore: 0, goals: [], opponentGoals: [], penalties: [], opponentPenalties: [] },
      },
    },
  }) as unknown as Result;

describe("getPenaltyProfiles", () => {
  it("totals penalties, minutes and types per player", () => {
    const profiles = getPenaltyProfiles([game([pen("A", 1), pen("A", 9, "HOOK"), pen("B", 3, "ROUGH", 5)]), game([pen("A", 4)])]);
    expect(profiles.get("A")).toMatchObject({ penalties: 3, pims: 6, byType: { TRIP: 2, HOOK: 1 } });
    expect(profiles.get("B")).toMatchObject({ penalties: 1, pims: 5 });
  });

  it("credits a PP goal to the penalty running at the time that started first", () => {
    // A 10:00–12:00, B 11:00–13:00; PP goals at 11:30 (A's) and 12:30 (B's, A's has ended).
    const profiles = getPenaltyProfiles([
      game([pen("A", 10), pen("B", 11)], [{ ...oppGoal(11), second: 30 }, { ...oppGoal(12), second: 30 }]),
    ]);
    expect(profiles.get("A")).toMatchObject({ ppGoalsAgainst: 1, costly: 1 });
    expect(profiles.get("B")).toMatchObject({ ppGoalsAgainst: 1, costly: 1 });
  });

  it("ignores even-strength goals, goals after the penalty, and misconducts", () => {
    const profiles = getPenaltyProfiles([
      game([pen("A", 10), pen("B", 20, "MISC", 10)], [oppGoal(10, "EVEN"), oppGoal(12), oppGoal(25)]),
    ]);
    expect(profiles.get("A")).toMatchObject({ ppGoalsAgainst: 0, costly: 0 });
    expect(profiles.get("B")).toMatchObject({ ppGoalsAgainst: 0, costly: 0 });
  });

  it("gives bench penalties no profile, but lets them claim PP goals", () => {
    // Bench minor 10:00 then A at 10:30; the 11:00 PP goal belongs to the bench penalty.
    const profiles = getPenaltyProfiles([game([pen("BENCH", 10, "TOOM"), { ...pen("A", 10), second: 30 }], [oppGoal(11)])]);
    expect(profiles.has("BENCH")).toBe(false);
    expect(profiles.get("A")).toMatchObject({ penalties: 1, ppGoalsAgainst: 0, costly: 0 });
  });

  it("counts a major that costs two goals as one costly penalty", () => {
    const profiles = getPenaltyProfiles([game([pen("A", 10, "FIGHT", 5)], [oppGoal(11), oppGoal(13)])]);
    expect(profiles.get("A")).toMatchObject({ ppGoalsAgainst: 2, costly: 1 });
  });
});

describe("names and ordering", () => {
  it("reads codes and sorts types by count", () => {
    expect(penaltyName("TRIP")).toBe("Tripping");
    expect(penaltyName("ZZZ")).toBe("ZZZ");
    expect(penaltyName("CROSS")).toBe("Cross-checking");
    expect(penaltyName("MATCH")).toBe("Match penalty");
    const profile = { penalties: 4, pims: 8, byType: { TRIP: 1, HOOK: 2, CROSS: 1 }, ppGoalsAgainst: 0, costly: 0 };
    expect(typesByCount(profile).map((t) => t.type)).toEqual(["HOOK", "CROSS", "TRIP"]);
  });
});

describe("mostCommon", () => {
  const profile = (byType: Record<string, number>) => ({ penalties: 0, pims: 0, byType, ppGoalsAgainst: 0, costly: 0 });
  it("names up to two tied types, then says Mixed", () => {
    expect(mostCommon(profile({ TRIP: 3, HOOK: 1 }))).toBe("Tripping");
    expect(mostCommon(profile({ TRIP: 2, HOOK: 2 }))).toBe("Hooking, Tripping");
    expect(mostCommon(profile({ TRIP: 1, HOOK: 1, ROUGH: 1 }))).toBe("Mixed");
    expect(mostCommon(profile({}))).toBe("");
  });
});
