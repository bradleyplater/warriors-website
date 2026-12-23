import type { Season } from "~/types/season";

export interface PlayerStat {
  season: string;
  games: number;
  goals: number;
  assists: number;
  pims: number;
  points: number;
  manOfTheMatch?: number;
  warriorOfTheGame?: number;
}

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  number: number;
  position: string;
  /** The player's photo: an S3 key, resolved through the CDN. */
  photo?: string;
  stats: PlayerStat[];
}

export interface Goal {
  playerId: string;
  minute: number;
  second: number;
  type: "EVEN" | "PP" | "SH" | "SO";
  assists: string[];
}

/** Opponent scorers/assisters are free text and may be unrecorded (null). */
export interface OpponentGoal {
  playerId: string;
  minute: number;
  second: number;
  type: "EVEN" | "PP" | "SH" | "SO";
  assists: (string | null)[];
}

export interface Penalty {
  offender: string;
  minute: number;
  second: number;
  duration: number;
  type: string;
}

export interface PeriodScore {
  warriorsScore: number;
  opponentScore: number;
  goals: Goal[];
  opponentGoals: OpponentGoal[];
  penalties: Penalty[];
  opponentPenalties: Penalty[];
}

export interface Period {
  one: PeriodScore;
  two: PeriodScore;
  three: PeriodScore;
}

/** Shootout goals sit outside the periods. The scores are each side's SO goal
 *  count; the winner gets just +1 in the game's final score. */
export interface ShootoutScore {
  warriorsScore: number;
  opponentScore: number;
  goals: Goal[];
  opponentGoals: OpponentGoal[];
}

/** A fixture from upcoming-games.json. */
export interface UpcomingGame {
  opponentTeam: string;
  /** The opponent logo's S3 key, or "" when it has no logo. */
  logoImage: string;
  gameType: string;
  date: string;
  time: string;
  location: string;
}

export interface Result {
  opponentTeam: string;
  /** The opponent logo's S3 key; omitted when it has no logo. */
  logoImage?: string;
  date: string;
  location: "HOME" | "AWAY";
  roster: string[];
  seasonId: Season;
  competition?: string;
  manOfTheMatchPlayerId?: string;
  warriorOfTheGamePlayerId?: string;
  netminderPlayerId?: string;
  score: {
    warriorsScore: number;
    opponentScore: number;
    period: Period;
    /** Present only when the game went to a shootout. */
    shootout?: ShootoutScore;
  };  /** Up to six game photos in display order; omitted when there are none. */
  photos?: ResultPhoto[];
}

/** A game photo the portal published: an S3 key plus its text. `alt` is
 *  always set (the portal generates one when the admin left it blank). */
export interface ResultPhoto {
  key: string;
  alt: string;
  caption?: string;
}

/** seasons.json, published by the portal. */
export interface SeasonsFile {
  /** The season the site opens on, e.g. "26/27". */
  activeSeason: string | null;
  /** Every season name, oldest first, including seasons with no games. */
  seasons: string[];
}

/** awards.json, published by the portal: every awards evening that's been
 *  listed or announced, oldest first. */
export interface AwardsFile {
  /** Competition labels in display order, e.g. ["BOTB", "LLIHC"]. */
  competitions: string[];
  /** The recurring awards in display order, for the roll of honour. */
  categories: { key: string; name: string; group: string }[];
  evenings: AwardsEvening[];
}

export interface AwardsEvening {
  /** "25/26". */
  season: string;
  /** 1 for the first awards evening. */
  number: number;
  /** "categories": awards listed, winners still to be announced. */
  status: "categories" | "announced";
  awards: Award[];
}

export interface Award {
  /** Absent for a one-off club award. */
  category?: string;
  name: string;
  group: string;
  /** A competition label; absent for a club-wide award. */
  competition?: string;
  stat?: "goals" | "assists" | "points";
  /** Empty until announced; more than one for a shared award. `total` is
   *  set on stat awards unless the portal hides it. */
  winners: { playerId: string; total?: number }[];
  /** A photo from the night: an S3 key, resolved through the CDN. */
  photo?: { key: string; alt: string };
  note?: string;
}

/** One slide of the home page carousel, from home-slides.json. */
export interface HomeSlide {
  /** An S3 key, resolved through the CDN. */
  key: string;
  /** Shown under the photo, and used as its alt text. */
  caption: string;
}

/** A photo from the portal: an S3 key, resolved through the CDN. */
export interface HistoryPhoto {
  key: string;
  alt: string;
  caption?: string;
}

export interface HistoryPerson {
  playerId: string;
  name: string;
}

/** history.json: everything the History page shows. Anything left blank in
 *  the portal is absent. */
export interface HistoryFile {
  intro: { heading?: string; text?: string; photo?: HistoryPhoto };
  /** Newest first. */
  seasons: HistorySeason[];
}

export interface HistorySeason {
  /** "25/26". */
  season: string;
  headline?: string;
  /** The active season, whose record is "so far". */
  inProgress: boolean;
  /** Absent before the season's first game. */
  record?: { games: number; wins: number; draws: number; losses: number };
  captain?: HistoryPerson;
  alternates: HistoryPerson[];
  staff: { role: string; name: string }[];
  /** Empty until the season's awards are announced. */
  mvps: (HistoryPerson & { competition?: string })[];
  photo?: HistoryPhoto;
  /** Newest first. */
  events: HistoryEvent[];
}

export interface HistoryEvent {
  /** "2026-06-13". */
  date: string;
  /** Shown instead of the date, e.g. "Season". */
  dateLabel?: string;
  title: string;
  text?: string;
  /** Shown with a larger title. */
  featured: boolean;
  game?: {
    /** The game's date as in results.json, which addresses its report. */
    id: string;
    opponent: string;
    location: "HOME" | "AWAY";
    warriorsScore: number;
    opponentScore: number;
  };
}
