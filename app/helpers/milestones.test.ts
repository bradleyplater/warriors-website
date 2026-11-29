import { describe, it, expect } from "vitest";
import type { Player } from "../data/types";
import { countdownText, getCountdowns, isWithinReach, lastMilestone, milestoneWatch, nextMilestone } from "./milestones";

const player = (id: string, ...seasons: [number, number, number][]): Player => ({
  id,
  name: id,
  number: 1,
  position: "Forward",
  stats: seasons.map(([games, goals, assists], i) => ({
    season: `2${i}/2${i + 1}`,
    games,
    goals,
    assists,
    points: goals + assists,
    pims: 0,
  })),
});

describe("milestone ladder", () => {
  it("is 50, then every hundred", () => {
    expect(nextMilestone(0)).toBe(50);
    expect(nextMilestone(49)).toBe(50);
    expect(nextMilestone(50)).toBe(100);
    expect(nextMilestone(97)).toBe(100);
    expect(nextMilestone(100)).toBe(200);
    expect(nextMilestone(1234)).toBe(1300);
  });

  it("knows the last milestone passed", () => {
    expect(lastMilestone(12)).toBe(0);
    expect(lastMilestone(50)).toBe(50);
    expect(lastMilestone(99)).toBe(50);
    expect(lastMilestone(250)).toBe(200);
  });
});

describe("getCountdowns", () => {
  it("sums career totals across seasons", () => {
    const counts = getCountdowns(player("A", [60, 20, 15], [38, 3, 8]));
    expect(counts).toEqual([
      { stat: "games", current: 98, previous: 50, target: 100, remaining: 2 },
      { stat: "goals", current: 23, previous: 0, target: 50, remaining: 27 },
      { stat: "assists", current: 23, previous: 0, target: 50, remaining: 27 },
      { stat: "points", current: 46, previous: 0, target: 50, remaining: 4 },
    ]);
  });
});

describe("isWithinReach", () => {
  it("allows 5% of the target, at least 2", () => {
    const c = (target: number, remaining: number) => ({ stat: "points" as const, current: 0, previous: 0, target, remaining });
    expect(isWithinReach(c(100, 5))).toBe(true);
    expect(isWithinReach(c(100, 6))).toBe(false);
    expect(isWithinReach(c(50, 3))).toBe(true);
    expect(isWithinReach(c(50, 4))).toBe(false);
  });
});

describe("milestoneWatch", () => {
  it("lists close milestones, closest first, bigger first on a tie", () => {
    const watch = milestoneWatch([
      player("A", [99, 0, 0]), // 1 game from 100
      player("B", [5, 49, 0]), // 1 goal from 50; points 49 → 1 from 50
      player("C", [30, 24, 0]), // 25 is no longer a milestone: nothing close
    ]);
    expect(watch.map((w) => `${w.player.id} ${countdownText(w)}`)).toEqual([
      "A 1 game from 100",
      "B 1 goal from 50",
      "B 1 point from 50",
    ]);
  });
});
