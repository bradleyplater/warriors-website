import type { HistoryEvent, HistoryPerson, HistorySeason } from "~/data/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "26/27" → "s2627", the season's place on the page (/history#s2627). */
export function seasonAnchor(season: string): string {
  return `s${season.replace(/\D/g, "")}`;
}

/** "26/27" → "2026/27". */
export function fullSeasonName(season: string): string {
  return /^\d{2}\/\d{2}$/.test(season) ? `20${season}` : season;
}

/** The label typed in the portal, else the day: "13 Jun". The season heading
 *  gives the year. Read from the text, so no time zone can move the day. */
export function eventWhen({ date, dateLabel }: Pick<HistoryEvent, "date" | "dateLabel">): string {
  if (dateLabel) return dateLabel;
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** "Blackburn Renegades, home." for an event about a game. */
export function eventFixture({ game }: Pick<HistoryEvent, "game">): string | undefined {
  return game && `${game.opponent}, ${game.location === "HOME" ? "home" : "away"}.`;
}

/** The game report, addressed by the game's date as in results.json. */
export function gamePath(gameId: string): string {
  return `/results/${gameId}`;
}

/** "P 25 · W 18 · D 2 · L 5", with "so far" while the season is being played. */
export function recordLine({ record, inProgress }: Pick<HistorySeason, "record" | "inProgress">): string | undefined {
  if (!record) return undefined;
  const line = `P ${record.games} · W ${record.wins} · D ${record.draws} · L ${record.losses}`;
  return inProgress ? `${line} so far` : line;
}

/** Keeps a score such as "1 — 5" on one line. */
export function keepScoresTogether(text: string): string {
  return text.replace(/(\d) ([—–-]) (?=\d)/g, "$1\u00a0$2\u00a0");
}

export interface LeadershipRow {
  role: string;
  name: string;
  /** Set for players, who link to their page. */
  playerId?: string;
}

/** Who wore the letters, then the staff and MVPs. Null when nobody is named. */
export function seasonLeadership(
  season: Pick<HistorySeason, "captain" | "alternates" | "staff" | "mvps">,
): { letters: (HistoryPerson & { letter: "C" | "A"; role: string })[]; others: LeadershipRow[] } | null {
  const letters = [
    ...(season.captain ? [{ ...season.captain, letter: "C" as const, role: "Captain" }] : []),
    ...season.alternates.map((player) => ({ ...player, letter: "A" as const, role: "Alternate" })),
  ];
  const others = [
    ...season.staff,
    ...season.mvps.map(({ competition, ...player }) => ({
      ...player,
      role: competition ? `MVP ${competition}` : "MVP",
    })),
  ];
  return letters.length + others.length > 0 ? { letters, others } : null;
}
