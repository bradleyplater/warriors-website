import { describe, expect, it } from "vitest";
import {
  eventFixture,
  eventWhen,
  fullSeasonName,
  gamePath,
  keepScoresTogether,
  recordLine,
  seasonAnchor,
  seasonLeadership,
} from "./history";

const game = {
  id: "2026-06-13T17:00:00.000Z",
  opponent: "Blackburn Renegades",
  location: "HOME" as const,
  warriorsScore: 5,
  opponentScore: 4,
};

describe("season names", () => {
  it("turns a season into its place on the page", () => {
    expect(seasonAnchor("24/25")).toBe("s2425");
  });

  it("writes the season in full", () => {
    expect(fullSeasonName("24/25")).toBe("2024/25");
    expect(fullSeasonName("Before 2013")).toBe("Before 2013");
  });
});

describe("eventWhen", () => {
  it("shows the day and month", () => {
    expect(eventWhen({ date: "2026-06-13" })).toBe("13 Jun");
    expect(eventWhen({ date: "2026-09-01" })).toBe("1 Sep");
  });

  it("shows the label instead when there is one", () => {
    expect(eventWhen({ date: "2025-08-17", dateLabel: "2025" })).toBe("2025");
  });
});

describe("eventFixture", () => {
  it("names the opponent and venue", () => {
    expect(eventFixture({ game })).toBe("Blackburn Renegades, home.");
    expect(eventFixture({ game: { ...game, location: "AWAY" } })).toBe("Blackburn Renegades, away.");
  });

  it("is absent for an event that isn't about a game", () => {
    expect(eventFixture({})).toBeUndefined();
  });

  it("links to the game report by the game's date", () => {
    expect(gamePath(game.id)).toBe("/results/2026-06-13T17:00:00.000Z");
  });
});

describe("recordLine", () => {
  const record = { games: 7, wins: 4, draws: 1, losses: 2 };

  it("lists a finished season's record", () => {
    expect(recordLine({ record, inProgress: false })).toBe("P 7 · W 4 · D 1 · L 2");
  });

  it("says so far while the season is being played", () => {
    expect(recordLine({ record, inProgress: true })).toBe("P 7 · W 4 · D 1 · L 2 so far");
  });

  it("is absent before the first game", () => {
    expect(recordLine({ inProgress: true })).toBeUndefined();
  });
});

describe("keepScoresTogether", () => {
  it("joins scores but leaves other dashes alone", () => {
    expect(keepScoresTogether("From 1 — 5 to 15 — 1")).toBe("From 1\u00a0—\u00a05 to 15\u00a0—\u00a01");
    expect(keepScoresTogether("Champions — at last")).toBe("Champions — at last");
  });
});

describe("seasonLeadership", () => {
  it("lists the letters, then staff and MVPs by competition", () => {
    expect(
      seasonLeadership({
        captain: { playerId: "PLR1", name: "Josh Turner" },
        alternates: [{ playerId: "PLR2", name: "Bradley Plater" }],
        staff: [{ role: "Coach", name: "Ivo Kairiss" }],
        mvps: [
          { competition: "LLIHC", playerId: "PLR3", name: "Vincent Graziano" },
          { playerId: "PLR4", name: "Matt Silsby" },
        ],
      }),
    ).toEqual({
      letters: [
        { letter: "C", role: "Captain", playerId: "PLR1", name: "Josh Turner" },
        { letter: "A", role: "Alternate", playerId: "PLR2", name: "Bradley Plater" },
      ],
      others: [
        { role: "Coach", name: "Ivo Kairiss" },
        { role: "MVP LLIHC", playerId: "PLR3", name: "Vincent Graziano" },
        { role: "MVP", playerId: "PLR4", name: "Matt Silsby" },
      ],
    });
  });

  it("leaves out roles that are blank", () => {
    expect(
      seasonLeadership({ alternates: [], staff: [{ role: "Manager", name: "Sandis Miljons" }], mvps: [] }),
    ).toEqual({ letters: [], others: [{ role: "Manager", name: "Sandis Miljons" }] });
  });

  it("is null when nobody is named", () => {
    expect(seasonLeadership({ alternates: [], staff: [], mvps: [] })).toBeNull();
  });
});
