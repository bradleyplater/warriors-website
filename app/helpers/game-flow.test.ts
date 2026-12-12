import { describe, it, expect } from "vitest";
import type { Result } from "../data/types";
import { getGameFlow, getTimeline, shortHandedUntil, winPercent } from "./game-flow";

const at = (minute: number, second = 0) => ({ playerId: "", minute, second, type: "EVEN" as const, assists: [] });
type G = ReturnType<typeof at>;

const period = (goals: G[] = [], opponentGoals: G[] = []) => ({
  warriorsScore: goals.length,
  opponentScore: opponentGoals.length,
  goals,
  opponentGoals,
  penalties: [],
  opponentPenalties: [],
});

/** A game from the Warriors' and opponents' goal minutes; periods follow the clock. */
const game = (ours: G[], theirs: G[], opts: { date?: string; opponent?: string; so?: [number, number] } = {}) => {
  const inPeriod = (gs: G[], n: number) => gs.filter((g) => Math.floor(g.minute / 20) === n);
  const [soUs, soThem] = opts.so ?? [0, 0];
  return {
    opponentTeam: opts.opponent ?? "X",
    date: opts.date ?? "2025-10-01T19:00:00Z",
    location: "HOME",
    roster: [],
    seasonId: "25/26",
    score: {
      warriorsScore: ours.length + (soUs > soThem ? 1 : 0),
      opponentScore: theirs.length + (soThem > soUs ? 1 : 0),
      period: {
        one: period(inPeriod(ours, 0), inPeriod(theirs, 0)),
        two: period(inPeriod(ours, 1), inPeriod(theirs, 1)),
        three: period(inPeriod(ours, 2), inPeriod(theirs, 2)),
      },
    },
  } as unknown as Result;
};

describe("getTimeline", () => {
  it("replays both sides' goals in clock order with the running score", () => {
    const t = getTimeline(game([at(30), at(5)], [at(12, 30)]));
    expect(t.map((e) => [e.ours, e.at, e.us, e.them])).toEqual([
      [true, 300, 1, 0],
      [false, 750, 1, 1],
      [true, 1800, 2, 1],
    ]);
  });

  it("is empty for a game with no sheet", () => {
    expect(getTimeline({ score: {} } as unknown as Result)).toEqual([]);
  });
});

describe("getGameFlow", () => {
  it("records results by who scored first", () => {
    const flow = getGameFlow([
      game([at(2), at(50)], [at(10)]), // scored first, won
      game([at(2)], [at(10)]), // scored first, drew
      game([at(15)], [at(3), at(4)]), // conceded first, lost
      game([], []), // no goals: neither
    ]);
    expect(flow.scoredFirst).toEqual({ gp: 2, w: 1, d: 1, l: 0 });
    expect(flow.concededFirst).toEqual({ gp: 1, w: 0, d: 0, l: 1 });
  });

  it("splits by the score after the 1st and 2nd periods", () => {
    // 1–0 after the 1st, 1–2 after the 2nd, lost 1–3. A goal at 40:00 is in the 3rd.
    const flow = getGameFlow([game([at(5)], [at(25), at(39, 59), at(40)])]);
    expect(flow.afterPeriod[0].leading).toEqual({ gp: 1, w: 0, d: 0, l: 1 });
    expect(flow.afterPeriod[1].trailing).toEqual({ gp: 1, w: 0, d: 0, l: 1 });
    expect(flow.afterPeriod[1].leading.gp).toBe(0);
  });

  it("counts comebacks and lost leads with the biggest of each", () => {
    const flow = getGameFlow([
      // Down 0–2, won 3–2.
      game([at(30), at(35), at(50)], [at(1), at(2)], { opponent: "A", date: "2024-01-01" }),
      // Down 0–2 later on, won: same margin, later date wins the tie.
      game([at(30), at(35), at(50)], [at(1), at(2)], { opponent: "B", date: "2025-01-01" }),
      // Up 3–0, drew 3–3.
      game([at(1), at(2), at(3)], [at(40), at(45), at(50)], { opponent: "C" }),
      // Up 1–0, lost in a shootout after 1–1.
      game([at(1)], [at(30)], { opponent: "D", so: [0, 1] }),
    ]);
    expect(flow.comebacks).toBe(2);
    expect(flow.biggestComeback).toEqual({ opponent: "B", date: "2025-01-01", margin: 2 });
    expect(flow.leadsLost).toBe(2);
    expect(flow.biggestLeadLost).toMatchObject({ opponent: "C", margin: 3 });
  });

  it("uses the shootout result, not the clock, for a shootout win", () => {
    const flow = getGameFlow([game([at(30)], [at(1)], { so: [1, 0] })]);
    expect(flow.comebacks).toBe(1);
    expect(flow.concededFirst).toEqual({ gp: 1, w: 1, d: 0, l: 0 });
  });

  it("counts goals within a minute of conceding as quick responses", () => {
    const flow = getGameFlow([
      game([at(10, 30), at(20, 1)], [at(10), at(19)]), // 30s reply counts; 61s reply does not
      game([at(5, 0)], [at(4, 0)]), // exactly 60s counts
    ]);
    expect(flow.quickResponses).toBe(2);
  });

  it("skips games with no sheet", () => {
    const flow = getGameFlow([{ score: {} } as unknown as Result]);
    expect(flow.scoredFirst.gp + flow.concededFirst.gp + flow.afterPeriod[0].level.gp).toBe(0);
  });
});

describe("winPercent", () => {
  it("rounds, and is null with no games", () => {
    expect(winPercent({ gp: 3, w: 2, d: 0, l: 1 })).toBe(67);
    expect(winPercent({ gp: 0, w: 0, d: 0, l: 0 })).toBeNull();
  });
});

describe("shortHandedUntil", () => {
  const goals = [
    { ours: false, at: 650 }, // their goal during our minor
    { ours: true, at: 700 },
  ];

  it("serves a minor in full when nobody scores against it", () => {
    expect(shortHandedUntil({ ours: false, at: 600, mins: 2 }, goals)).toBe(700);
    expect(shortHandedUntil({ ours: true, at: 100, mins: 2 }, goals)).toBe(220);
  });

  it("ends a minor at the other side's power-play goal", () => {
    expect(shortHandedUntil({ ours: true, at: 600, mins: 2 }, goals)).toBe(650);
  });

  it("serves a major in full despite goals", () => {
    expect(shortHandedUntil({ ours: true, at: 600, mins: 5 }, goals)).toBe(900);
  });

  it("stops at full time and skips misconducts", () => {
    expect(shortHandedUntil({ ours: true, at: 3550, mins: 2 }, [])).toBe(3600);
    expect(shortHandedUntil({ ours: true, at: 600, mins: 10 }, goals)).toBeNull();
  });
});
