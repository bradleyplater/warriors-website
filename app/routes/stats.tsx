import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/stats";
import { getPlayers, getResults, getRosterConfig, getSeasons } from "~/data/client";
import { playsGoal, playsSkater, withActivePlayers } from "~/helpers/active-roster";
import { currentSeason, seasonOptions } from "~/helpers/seasons";
import { BarChart } from "~/components/ds/BarChart";
import { DataTable, type DataTableColumn } from "~/components/ds/DataTable";
import { SectionHead } from "~/components/ds/SectionHead";
import { Stripe } from "~/components/ds/Stripe";
import { DeadliestDuos } from "~/components/DeadliestDuos/DeadliestDuos";
import type { Result } from "~/data/types";
import { getClutchGoals, LATE_FROM_MINUTE, type ClutchLine } from "~/helpers/clutch";
import { getTeamRecords, goalDiffPerGame, winPercent } from "~/helpers/team-record";
import { getPenaltyProfiles, mostCommon } from "~/helpers/penalty-profile";
import { getNetminderLines, perGameAverage } from "~/helpers/netminder";
import "./stats.css";
import { seoMeta } from "~/helpers/seo";

export function meta() {
  return seoMeta({
    path: "/stats/",
    title: "Stats — Peterborough Warriors",
    description: "Peterborough Warriors player statistics: goals, assists, points, penalty minutes and goaltending, by season and competition.",
  });
}

export async function clientLoader() {
  const [players, results, seasons, rosterConfig] = await Promise.all([
    getPlayers<unknown[]>(),
    getResults<unknown[]>(),
    getSeasons(),
    getRosterConfig<{ activePlayers: string[] }>(),
  ]);
  return { players, results, seasons, rosterConfig };
}

// ── Types ─────────────────────────────────────────────────────────────────────

type GoalEntry = { playerId: string; assists?: string[] };
type PenaltyEntry = { offender: string; duration: number };
type PeriodData = { goals?: GoalEntry[]; penalties?: PenaltyEntry[] };

type RawResult = {
  season: string;
  date: string;
  competition: string;
  roster: string[];
  netminderPlayerId: string;
  manOfTheMatchPlayerId: string;
  warriorOfTheGamePlayerId: string;
  score: {
    warriorsScore: number;
    opponentScore: number;
    period?: { one?: PeriodData; two?: PeriodData; three?: PeriodData };
    shootout?: { goals?: GoalEntry[] };
  };
};

type PlayerInfo = { id: string; name: string; number: number; position: string };

type SkaterRow = {
  playerId: string;
  name: string;
  number: number;
  position: string;
  gp: number;
  goals: number;
  assists: number;
  points: number;
  ppg: number;
  pims: number;
  motm: number;
  wotg: number;
};

type GoalieRow = {
  playerId: string;
  name: string;
  number: number;
  gp: number;
  w: number;
  l: number;
  d: number;
  ga: number;
  gaa: number;
  so: number;
};

type SkaterSort = keyof Pick<
  SkaterRow,
  "name" | "number" | "gp" | "goals" | "assists" | "points" | "ppg" | "pims" | "motm" | "wotg"
>;
type GoalieSort = keyof Pick<
  GoalieRow,
  "name" | "number" | "gp" | "w" | "l" | "d" | "ga" | "gaa" | "so"
>;
type SortDir = "asc" | "desc";
type Metric = "points" | "goals" | "assists" | "pims";

/** Sentinel season value for the "All time" chip. */
const ALL_TIME = "All";

// ── Preparation ───────────────────────────────────────────────────────────────

type Prepared = {
  games: RawResult[]; // chronological, oldest first
  playerInfoMap: Map<string, PlayerInfo>;
  seasons: string[]; // newest first
  competitions: string[];
};

function prepare(results: RawResult[], players: PlayerInfo[]): Prepared {
  const playerInfoMap = new Map(players.map((p) => [p.id, p]));

  const games = results
    .filter((r) => r?.score && Array.isArray(r.roster) && r.roster.length > 0)
    .slice()
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const seasons = Array.from(new Set(games.map((g) => g.season || "Unknown"))).sort(
    (a, b) => parseInt(b.split("/")[0], 10) - parseInt(a.split("/")[0], 10)
  );
  const competitions = Array.from(new Set(games.map((g) => g.competition || "Unknown"))).sort();

  return { games, playerInfoMap, seasons, competitions };
}

function periodsOf(game: RawResult): PeriodData[] {
  const p = game.score.period;
  return p ? ([p.one, p.two, p.three].filter(Boolean) as PeriodData[]) : [];
}

/** "MISSING" is the pipeline's null — treat it as no netminder recorded. */
function netminderOf(game: RawResult): string | null {
  const n = game.netminderPlayerId;
  return n && n !== "MISSING" ? n : null;
}

function tallyInGame(game: RawResult, playerId: string) {
  let goals = 0;
  let assists = 0;
  let pims = 0;
  for (const period of periodsOf(game)) {
    for (const goal of period.goals ?? []) {
      if (goal.playerId === playerId) goals++;
      if (goal.assists?.includes(playerId)) assists++;
    }
    for (const pen of period.penalties ?? []) {
      if (pen.offender === playerId) pims += pen.duration;
    }
  }
  // Shootout goals count towards goals and assists, as in players.json.
  for (const goal of game.score.shootout?.goals ?? []) {
    if (goal.playerId === playerId) goals++;
    if (goal.assists?.includes(playerId)) assists++;
  }
  return { goals, assists, pims };
}

/** Skater and goaltending tables for one filtered set of games, in one pass. */
function buildRows(games: RawResult[], playerInfoMap: Map<string, PlayerInfo>) {
  const skaterMap = new Map<string, SkaterRow>();
  const goalieMap = new Map<string, GoalieRow>();

  for (const game of games) {
    const net = netminderOf(game);
    const info = net ? playerInfoMap.get(net) : undefined;

    if (net && info) {
      const row =
        goalieMap.get(net) ??
        { playerId: net, name: info.name, number: info.number, gp: 0, w: 0, l: 0, d: 0, ga: 0, gaa: 0, so: 0 };
      row.gp++;
      row.ga += game.score.opponentScore;
      if (game.score.warriorsScore > game.score.opponentScore) row.w++;
      else if (game.score.warriorsScore < game.score.opponentScore) row.l++;
      else row.d++;
      if (game.score.opponentScore === 0) row.so++;
      goalieMap.set(net, row);
    }

    // The netminder is excluded from this game's skater tally.
    for (const playerId of game.roster) {
      if (playerId === net) continue;
      const skater = playerInfoMap.get(playerId);
      if (!skater) continue;

      const row =
        skaterMap.get(playerId) ??
        {
          playerId,
          name: skater.name,
          number: skater.number,
          position: skater.position,
          gp: 0, goals: 0, assists: 0, points: 0, ppg: 0, pims: 0, motm: 0, wotg: 0,
        };
      const tally = tallyInGame(game, playerId);
      row.gp++;
      row.goals += tally.goals;
      row.assists += tally.assists;
      row.pims += tally.pims;
      if (game.manOfTheMatchPlayerId === playerId) row.motm++;
      if (game.warriorOfTheGamePlayerId === playerId) row.wotg++;
      skaterMap.set(playerId, row);
    }
  }

  const skaters = Array.from(skaterMap.values()).map((r) => ({
    ...r,
    points: r.goals + r.assists,
    ppg: r.gp ? (r.goals + r.assists) / r.gp : 0,
  }));
  const goalies = Array.from(goalieMap.values()).map((r) => ({
    ...r,
    gaa: r.gp ? r.ga / r.gp : 0,
  }));

  return { skaters, goalies };
}

// ── Small helpers ─────────────────────────────────────────────────────────────

const POS_SHORT: Record<string, string> = { Forward: "F", Defence: "D", Goaltender: "G" };

/** "Forward / Defence" → "F/D". */
function posAbbrev(position: string) {
  return position
    .split("/")
    .map((part) => POS_SHORT[part.trim()] ?? part.trim().charAt(0).toUpperCase())
    .join("/");
}

function lastName(name: string) {
  return name.trim().split(/\s+/).slice(-1)[0];
}

function sortRows<T extends SkaterRow | GoalieRow>(rows: T[], key: keyof T, dir: SortDir): T[] {
  return rows.slice().sort((a, b) => {
    // A netminder yet to play shows a 0.00 average; keep them below anyone
    // with a real one rather than letting them top an ascending GAA sort.
    if (key === "gaa" && (a.gp === 0) !== (b.gp === 0)) return a.gp === 0 ? 1 : -1;
    const av = a[key];
    const bv = b[key];
    const cmp =
      typeof av === "string" && typeof bv === "string"
        ? av.localeCompare(bv)
        : (av as number) - (bv as number);
    return dir === "asc" ? cmp : -cmp;
  });
}

// ── Filter option tables ──────────────────────────────────────────────────────

const POS_FILTERS: { label: string; value: string }[] = [
  { label: "All", value: "All" },
  { label: "Forwards", value: "Forward" },
  { label: "Defence", value: "Defence" },
  { label: "Goaltenders", value: "Goaltender" },
];

const SORT_CHIPS: { label: string; field: SkaterSort }[] = [
  { label: "Points", field: "points" },
  { label: "Goals", field: "goals" },
  { label: "Assists", field: "assists" },
  { label: "Per game", field: "ppg" },
  { label: "PIM", field: "pims" },
  { label: "Number", field: "number" },
];

const METRIC_CHIPS: { label: string; value: Metric }[] = [
  { label: "Points", value: "points" },
  { label: "Goals", value: "goals" },
  { label: "Assists", value: "assists" },
  { label: "PIM", value: "pims" },
];

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

// Chart geometry, in viewBox units. Tick labels are real HTML positioned over
// the plot as a percentage, so they keep the token type and stay crisp.
const VW = 760;
const VH = 300;
const PAD_L = 46;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 34;

function Chip({
  label,
  active,
  onClick,
  variant = "label",
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  variant?: "label" | "data";
}) {
  return (
    <button
      type="button"
      className={`ds-chip ${variant === "data" ? "t-data stats-chip-data" : "t-label"}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

type ClutchSort = keyof ClutchLine | "name";

const CLUTCH_COLUMNS: { key: keyof ClutchLine; header: string }[] = [
  { key: "opening", header: "Opening" },
  { key: "goAhead", header: "Go-ahead" },
  { key: "equaliser", header: "Equaliser" },
  { key: "insurance", header: "Insurance" },
  { key: "late", header: "Late" },
];

/** Every scorer with a clutch goal in the filtered games, sortable. */
function ClutchTable({ games, players }: { games: RawResult[]; players: Map<string, PlayerInfo> }) {
  const [sort, setSort] = useState<ClutchSort>("goAhead");
  const [dir, setDir] = useState<SortDir>("desc");

  const rows = useMemo(() => {
    const lines = [...getClutchGoals(games as unknown as Result[])]
      .map(([id, line]) => ({ id, name: players.get(id)?.name ?? "Former player", number: players.get(id)?.number, ...line }))
      .filter((r) => CLUTCH_COLUMNS.some((c) => r[c.key] > 0));
    const sign = dir === "asc" ? 1 : -1;
    return lines.sort((a, b) =>
      sort === "name"
        ? sign * a.name.localeCompare(b.name)
        : sign * (a[sort] - b[sort]) || b.goAhead - a.goAhead || b.equaliser - a.equaliser || a.name.localeCompare(b.name)
    );
  }, [games, players, sort, dir]);

  function pick(key: ClutchSort) {
    if (key === sort) return setDir((d) => (d === "asc" ? "desc" : "asc"));
    setSort(key);
    setDir(key === "name" ? "asc" : "desc");
  }

  if (rows.length === 0) return <p className="stats-empty">No clutch goals in these games.</p>;

  return (
    <>
      <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
      <div className="stats-table-scroll">
        <DataTable
          className="stats-table-clutch"
          columns={[
            { header: "Player", sortKey: "name" },
            ...CLUTCH_COLUMNS.map((c) => ({
              header: c.header,
              numeric: true,
              align: "right" as const,
              strong: c.key === sort,
              sortKey: c.key,
            })),
          ]}
          sortKey={sort}
          sortDirection={dir}
          onSort={(key) => pick(key as ClutchSort)}
          rows={rows.map((r) => [
            <span key={r.id} className="stats-player-cell">
              <Link to={`/roster/${r.id}`} className="stats-player-link">{r.name}</Link>
              {r.number !== undefined && <span className="t-label stats-muted stats-player-sub">#{r.number}</span>}
            </span>,
            ...CLUTCH_COLUMNS.map((c) => (r[c.key] > 0 ? r[c.key] : "—")),
          ])}
        />
      </div>
    </>
  );
}

/** Fewer games than this and a win rate says too little: at least 3, or a
 *  tenth of the games in the filters, whichever is more. Applies to both
 *  sides — the gap only shows when "without" has as many games. */
function minGamesFor(totalGames: number) {
  return Math.max(3, Math.ceil(totalGames * 0.1));
}

type ImpactSort = "name" | "gp" | "winWith" | "winWithout" | "gap" | "diffWith" | "diffWithout";

/** Team results with and without each player, sortable by the gap. */
function WithWithoutTable({ games, players }: { games: RawResult[]; players: Map<string, PlayerInfo> }) {
  const [sort, setSort] = useState<ImpactSort>("gap");
  const [dir, setDir] = useState<SortDir>("desc");

  const minGames = minGamesFor(games.length);
  const rows = useMemo(() => {
    const lines = [...getTeamRecords(games as unknown as Result[])]
      .filter(([, r]) => r.with.games >= minGames)
      .map(([id, r]) => {
        const winWith = winPercent(r.with)!;
        const winWithout = r.without.games >= minGames ? winPercent(r.without) : null;
        return {
          id,
          name: players.get(id)?.name ?? "Former player",
          number: players.get(id)?.number,
          record: r.with,
          gp: r.with.games,
          gpWithout: r.without.games,
          winWith,
          winWithout,
          gap: winWithout === null ? null : winWith - winWithout,
          diffWith: goalDiffPerGame(r.with)!,
          diffWithout: r.without.games >= minGames ? goalDiffPerGame(r.without) : null,
        };
      });
    const sign = dir === "asc" ? 1 : -1;
    return lines.sort((a, b) => {
      if (sort === "name") return sign * a.name.localeCompare(b.name);
      const av = a[sort];
      const bv = b[sort];
      // Too few games without the player to compare: always last.
      if (av !== null && bv !== null && av !== bv) return sign * (av - bv);
      if ((av === null) !== (bv === null)) return av === null ? 1 : -1;
      return b.gp - a.gp || a.name.localeCompare(b.name);
    });
  }, [games, players, sort, dir, minGames]);

  function pick(key: ImpactSort) {
    if (key === sort) return setDir((d) => (d === "asc" ? "desc" : "asc"));
    setSort(key);
    setDir(key === "name" ? "asc" : "desc");
  }

  if (rows.length === 0) {
    return <p className="stats-empty">No one has {minGames} games in these filters yet.</p>;
  }

  const signed = (n: number | null, digits = 0, unit = "") =>
    n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}${unit}`;

  return (
    <>
      <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
      <div className="stats-table-scroll">
        <DataTable
          className="stats-table-impact"
          columns={[
            { header: "Player", sortKey: "name" },
            { header: "GP", numeric: true, align: "right", sortKey: "gp" },
            { header: "W–L–D", numeric: true, align: "right" },
            { header: "Win % with", numeric: true, align: "right", sortKey: "winWith" },
            { header: "Win % without", numeric: true, align: "right", sortKey: "winWithout" },
            { header: "Gap", numeric: true, align: "right", strong: true, sortKey: "gap" },
            { header: "Diff/GP with", numeric: true, align: "right", sortKey: "diffWith" },
            { header: "Diff/GP without", numeric: true, align: "right", sortKey: "diffWithout" },
          ]}
          sortKey={sort}
          sortDirection={dir}
          onSort={(key) => pick(key as ImpactSort)}
          rows={rows.map((r) => [
            <span key={r.id} className="stats-player-cell">
              <Link to={`/roster/${r.id}`} className="stats-player-link">{r.name}</Link>
              {r.number !== undefined && <span className="t-label stats-muted stats-player-sub">#{r.number}</span>}
            </span>,
            r.gp,
            `${r.record.wins}–${r.record.losses}–${r.record.draws}`,
            `${r.winWith}%`,
            r.winWithout === null ? "—" : `${r.winWithout}%`,
            r.gap === null ? "—" : signed(r.gap, 0, " pts"),
            signed(r.diffWith, 2),
            signed(r.diffWithout, 2),
          ])}
        />
      </div>
    </>
  );
}

type DisciplineSort = "name" | "gp" | "penalties" | "pims" | "pimPerGame" | "ppGoalsAgainst" | "costlyPercent";

/** Everyone who took a penalty in the filtered games, sortable. */
function DisciplineTable({ games, players }: { games: RawResult[]; players: Map<string, PlayerInfo> }) {
  const [sort, setSort] = useState<DisciplineSort>("pims");
  const [dir, setDir] = useState<SortDir>("desc");

  const rows = useMemo(() => {
    const gp = new Map<string, number>();
    for (const g of games) for (const id of new Set(g.roster)) gp.set(id, (gp.get(id) ?? 0) + 1);
    const lines = [...getPenaltyProfiles(games as unknown as Result[])]
      .filter(([, p]) => p.penalties > 0)
      .map(([id, p]) => {
        const games = gp.get(id) ?? 0;
        return {
          id,
          name: players.get(id)?.name ?? "Former player",
          number: players.get(id)?.number,
          gp: games,
          penalties: p.penalties,
          pims: p.pims,
          pimPerGame: games > 0 ? p.pims / games : 0,
          most: mostCommon(p),
          ppGoalsAgainst: p.ppGoalsAgainst,
          costlyPercent: Math.round((p.costly / p.penalties) * 100),
        };
      });
    const sign = dir === "asc" ? 1 : -1;
    return lines.sort((a, b) =>
      sort === "name"
        ? sign * a.name.localeCompare(b.name)
        : sign * (a[sort] - b[sort]) || b.pims - a.pims || a.name.localeCompare(b.name)
    );
  }, [games, players, sort, dir]);

  function pick(key: DisciplineSort) {
    if (key === sort) return setDir((d) => (d === "asc" ? "desc" : "asc"));
    setSort(key);
    setDir(key === "name" ? "asc" : "desc");
  }

  if (rows.length === 0) return <p className="stats-empty">No penalties in these games.</p>;

  return (
    <>
      <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
      <div className="stats-table-scroll">
        <DataTable
          className="stats-table-discipline"
          columns={[
            { header: "Player", sortKey: "name" },
            { header: "GP", numeric: true, align: "right", sortKey: "gp" },
            { header: "Pen", numeric: true, align: "right", sortKey: "penalties" },
            { header: "PIM", numeric: true, align: "right", strong: true, sortKey: "pims" },
            { header: "PIM/GP", numeric: true, align: "right", sortKey: "pimPerGame" },
            { header: "Most common" },
            { header: "PPGA", numeric: true, align: "right", sortKey: "ppGoalsAgainst" },
            { header: "Costly", numeric: true, align: "right", sortKey: "costlyPercent" },
          ]}
          sortKey={sort}
          sortDirection={dir}
          onSort={(key) => pick(key as DisciplineSort)}
          rows={rows.map((r) => [
            <span key={r.id} className="stats-player-cell">
              <Link to={`/roster/${r.id}`} className="stats-player-link">{r.name}</Link>
              {r.number !== undefined && <span className="t-label stats-muted stats-player-sub">#{r.number}</span>}
            </span>,
            r.gp,
            r.penalties,
            r.pims,
            r.pimPerGame.toFixed(2),
            r.most,
            r.ppGoalsAgainst > 0 ? r.ppGoalsAgainst : "—",
            r.ppGoalsAgainst > 0 ? `${r.costlyPercent}%` : "—",
          ])}
        />
      </div>
    </>
  );
}

/** Where each netminder's goals against came from, most games first. */
function NetminderDetail({ games, players }: { games: RawResult[]; players: Map<string, PlayerInfo> }) {
  const rows = useMemo(
    () =>
      [...getNetminderLines(games as unknown as Result[])]
        .map(([id, n]) => ({ id, name: players.get(id)?.name ?? "Former player", number: players.get(id)?.number, n }))
        .sort((a, b) => b.n.games - a.n.games || a.name.localeCompare(b.name)),
    [games, players]
  );
  if (rows.length === 0) return null;

  return (
    <>
      <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
      <div className="stats-table-scroll">
        <DataTable
          className="stats-table-netminders"
          columns={[
            { header: "Goaltender" },
            { header: "GP", numeric: true, align: "right" },
            { header: "1st", numeric: true, align: "right" },
            { header: "2nd", numeric: true, align: "right" },
            { header: "3rd", numeric: true, align: "right" },
            { header: "EV", numeric: true, align: "right" },
            { header: "PK", numeric: true, align: "right" },
            { header: "SH", numeric: true, align: "right" },
            { header: "Clean", numeric: true, align: "right", strong: true },
            { header: "Support", numeric: true, align: "right" },
            { header: "SO W–L", numeric: true, align: "right" },
          ]}
          rows={rows.map(({ id, name, number, n }) => [
            <span key={id} className="stats-player-cell">
              <Link to={`/roster/${id}`} className="stats-player-link">{name}</Link>
              {number !== undefined && <span className="t-label stats-muted stats-player-sub">#{number} · G</span>}
            </span>,
            n.games,
            n.byPeriod[0],
            n.byPeriod[1],
            n.byPeriod[2],
            n.evenStrength,
            n.penaltyKill,
            n.shortHanded,
            `${n.cleanPeriods}/${n.games * 3}`,
            perGameAverage(n.goalsFor, n.games),
            n.shootoutWins + n.shootoutLosses > 0 ? `${n.shootoutWins}–${n.shootoutLosses}` : "—",
          ])}
        />
      </div>
    </>
  );
}

function SectionBar({ title, note }: { title: string; note: ReactNode }) {
  return (
    <div className="stats-section-bar">
      <h2 className="t-heading stats-section-title">{title}</h2>
      <span className="t-label stats-muted">{note}</span>
    </div>
  );
}

/** One row per player with a proportional bar: the phone stand-in for the
 *  line and column charts, which can't fit full names at 390px. */
type RankedItem = { key: string; name: string; meta?: string; value: number; display?: string };

function RankedList({ items, caption }: { items: RankedItem[]; caption?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="stats-ranked">
      {caption && <span className="t-label stats-muted">{caption}</span>}
      <ol className="stats-ranked-list">
        {items.map((item, i) => (
          <li key={item.key} className="stats-ranked-row">
            <span className="t-data stats-muted stats-ranked-rank">{i + 1}</span>
            <span className="stats-ranked-who">
              <span className="stats-ranked-name">{item.name}</span>
              {item.meta && <span className="t-label stats-muted">{item.meta}</span>}
            </span>
            <span className="stats-ranked-value">{item.display ?? item.value}</span>
            <span className="stats-ranked-bar" aria-hidden="true">
              <span style={{ width: `${((item.value / max) * 100).toFixed(1)}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Stats({ loaderData }: Route.ComponentProps) {
  const { games, playerInfoMap, seasons: playedSeasons, competitions } = useMemo(
    () => prepare(loaderData.results as RawResult[], loaderData.players as PlayerInfo[]),
    [loaderData.results, loaderData.players]
  );
  const seasons = useMemo(
    () => seasonOptions(loaderData.seasons, playedSeasons),
    [loaderData.seasons, playedSeasons]
  );

  // null means "not chosen yet" — the page opens on the portal's active season.
  const [pickedSeason, setSeason] = useState<string | null>(null);
  const thisSeason = currentSeason(loaderData.seasons, playedSeasons);
  const season = pickedSeason ?? thisSeason ?? "";
  const allTime = season === ALL_TIME;
  // "?competition=BOTBC" (from the home page's season leaders) opens on that competition.
  const [searchParams] = useSearchParams();
  const linkedCompetition = searchParams.get("competition");
  const [competition, setCompetition] = useState(
    linkedCompetition && competitions.includes(linkedCompetition) ? linkedCompetition : "All"
  );
  const [pos, setPos] = useState("All");
  const [skaterSort, setSkaterSort] = useState<SkaterSort>("points");
  const [skaterDir, setSkaterDir] = useState<SortDir>("desc");
  const [goalieSort, setGoalieSort] = useState<GoalieSort>("gaa");
  const [goalieDir, setGoalieDir] = useState<SortDir>("asc");
  const [metric, setMetric] = useState<Metric>("points");

  /** The season and competition chips scope every section on the page. */
  const scopedGames = useMemo(
    () =>
      games.filter(
        (g) =>
          (allTime || g.season === season) &&
          (competition === "All" || g.competition === competition)
      ),
    [games, allTime, season, competition]
  );

  const { skaters, goalies } = useMemo(
    () => buildRows(scopedGames, playerInfoMap),
    [scopedGames, playerInfoMap]
  );

  // The current season's tables list the whole active squad, zeroed until
  // they play. Past seasons and all-time show only who actually played, and
  // the leaders and charts below always use real rows only.
  const activeRoster = useMemo(
    () =>
      loaderData.rosterConfig.activePlayers
        .map((id) => playerInfoMap.get(id))
        .filter((p): p is PlayerInfo => p !== undefined),
    [loaderData.rosterConfig, playerInfoMap]
  );
  const padTables = !allTime && season === thisSeason;
  const tableSkaters = useMemo(
    () =>
      padTables
        ? withActivePlayers(
            skaters,
            activeRoster.filter((p) => playsSkater(p.position)),
            (p): SkaterRow => ({
              playerId: p.id,
              name: p.name,
              number: p.number,
              position: p.position,
              gp: 0, goals: 0, assists: 0, points: 0, ppg: 0, pims: 0, motm: 0, wotg: 0,
            })
          )
        : skaters,
    [padTables, skaters, activeRoster]
  );
  const tableGoalies = useMemo(
    () =>
      padTables
        ? withActivePlayers(
            goalies,
            activeRoster.filter((p) => playsGoal(p.position)),
            (p): GoalieRow => ({
              playerId: p.id,
              name: p.name,
              number: p.number,
              gp: 0, w: 0, l: 0, d: 0, ga: 0, gaa: 0, so: 0,
            })
          )
        : goalies,
    [padTables, goalies, activeRoster]
  );

  const filteredSkaters = useMemo(
    () => (pos === "All" ? tableSkaters : tableSkaters.filter((r) => r.position.includes(pos))),
    [tableSkaters, pos]
  );
  const skaterRows = useMemo(
    () => sortRows(filteredSkaters, skaterSort, skaterDir),
    [filteredSkaters, skaterSort, skaterDir]
  );
  const goalieRows = useMemo(
    () => sortRows(tableGoalies, goalieSort, goalieDir),
    [tableGoalies, goalieSort, goalieDir]
  );

  // ── Season leaders ─────────────────────────────────────────────────────────

  // A netminder with one appearance can post a flattering average, so the GAA
  // leader has to have played a share of the games in scope.
  const gaaMinGP = Math.max(3, Math.round(scopedGames.length * 0.1));

  const leaders = useMemo(() => {
    const best = (key: "goals" | "assists" | "points") =>
      skaters.slice().sort((a, b) => b[key] - a[key])[0];
    const byGaa = (rows: GoalieRow[]) => rows.slice().sort((a, b) => a.gaa - b.gaa || b.gp - a.gp)[0];
    const qualified = goalies.filter((g) => g.gp >= gaaMinGP);
    const keeper = byGaa(qualified.length ? qualified : goalies);

    const skaterLeader = (title: string, key: "goals" | "assists" | "points") => {
      const p = best(key);
      return {
        title,
        value: p ? String(p[key]) : "—",
        name: p ? p.name : "No games recorded",
        meta: p ? `#${p.number} · ${posAbbrev(p.position)} · ${p.gp} GP` : "",
      };
    };

    return [
      skaterLeader("Goals", "goals"),
      skaterLeader("Assists", "assists"),
      skaterLeader("Points", "points"),
      {
        title: "Goals against average",
        value: keeper ? keeper.gaa.toFixed(2) : "—",
        name: keeper ? keeper.name : "No netminder recorded",
        meta: keeper ? `#${keeper.number} · G · ${keeper.gp} GP` : "",
      },
    ];
  }, [skaters, goalies, gaaMinGP]);

  // ── Progression chart ──────────────────────────────────────────────────────

  const seasonsAsc = useMemo(
    () => Array.from(new Set(scopedGames.map((g) => g.season))),
    [scopedGames]
  );

  const chart = useMemo(() => {
    const picked = skaters
      .slice()
      .sort((a, b) => b[metric] - a[metric])
      .slice(0, 4)
      .filter((p) => p[metric] > 0);

    const valueInGame = (game: RawResult, playerId: string) => {
      if (netminderOf(game) === playerId || !game.roster.includes(playerId)) return 0;
      const t = tallyInGame(game, playerId);
      if (metric === "goals") return t.goals;
      if (metric === "assists") return t.assists;
      if (metric === "pims") return t.pims;
      return t.goals + t.assists;
    };

    // The axis is always one step per game; the range toggle only changes which
    // games are on it.
    const series = picked.map((player) => {
      const cum = [0];
      let run = 0;
      for (const game of scopedGames) {
        run += valueInGame(game, player.playerId);
        cum.push(run);
      }
      return { player, cum };
    });

    const steps = Math.max(1, scopedGames.length);
    const peak = Math.max(1, ...series.map((s) => s.cum[s.cum.length - 1]));
    const grain = peak > 40 ? 5 : 2;
    const step = Math.max(1, Math.ceil(peak / 4 / grain) * grain);
    const niceMax = step * 4;

    const px = (i: number) => PAD_L + (i * (VW - PAD_L - PAD_R)) / steps;
    const py = (v: number) => VH - PAD_B - (v / niceMax) * (VH - PAD_B - PAD_T);

    const lines = series.map((s, i) => ({
      key: s.player.playerId,
      name: s.player.name,
      meta: `#${s.player.number} · ${posAbbrev(s.player.position)}`,
      color: SERIES[i],
      total: s.cum[s.cum.length - 1],
      d: s.cum.map((v, j) => `${j ? "L" : "M"}${px(j).toFixed(1)} ${py(v).toFixed(1)}`).join(" "),
      endX: px(s.cum.length - 1).toFixed(1),
      endY: py(s.cum[s.cum.length - 1]).toFixed(1),
    }));

    const yTicks = [0, 1, 2, 3, 4].map((k) => ({
      v: step * k,
      y: py(step * k).toFixed(1),
      top: `${((py(step * k) / VH) * 100).toFixed(2)}%`,
    }));

    const xStep = Math.max(1, Math.ceil(steps / 12));
    const xTicks: { key: string; label: string; left: string }[] = [];
    for (let j = xStep; j <= steps; j += xStep) {
      xTicks.push({ key: String(j), label: String(j), left: `${((px(j) / VW) * 100).toFixed(2)}%` });
    }

    // Dividers mark where one season hands over to the next — all-time only.
    let acc = 0;
    const seasonMarks =
      seasonsAsc.length > 1
        ? seasonsAsc
            .map((label) => {
              const at = acc;
              acc += scopedGames.filter((g) => g.season === label).length;
              return {
                label,
                x: px(at).toFixed(1),
                left: `${((px(at) / VW) * 100).toFixed(2)}%`,
                show: at > 0,
              };
            })
            .filter((m) => m.show)
        : [];

    return { lines, yTicks, xTicks, seasonMarks, steps };
  }, [skaters, scopedGames, seasonsAsc, metric]);

  // ── Points breakdown and the two rate charts ───────────────────────────────

  const breakdown = useMemo(() => {
    const top = skaters.slice().sort((a, b) => b.points - a.points).slice(0, 10);
    const max = Math.max(1, ...top.map((p) => p.points));
    return top.map((p) => ({
      ...p,
      goalWidth: `${((p.goals / max) * 100).toFixed(1)}%`,
      assistWidth: `${((p.assists / max) * 100).toFixed(1)}%`,
    }));
  }, [skaters]);

  const pimData = useMemo(
    () =>
      skaters
        .slice()
        .sort((a, b) => b.pims - a.pims)
        .slice(0, 6)
        .filter((p) => p.pims > 0)
        .map((p) => ({ label: lastName(p.name), value: p.pims })),
    [skaters]
  );

  const ppgMinGP = Math.max(3, Math.round(scopedGames.length * 0.4));
  const ppgData = useMemo(
    () =>
      skaters
        .filter((p) => p.gp >= ppgMinGP)
        .sort((a, b) => b.ppg - a.ppg)
        .slice(0, 6)
        .map((p) => ({
          label: lastName(p.name),
          value: Number(p.ppg.toFixed(2)),
          name: p.name,
          key: p.playerId,
          meta: `#${p.number} · ${posAbbrev(p.position)} · ${p.gp} GP`,
        })),
    [skaters, ppgMinGP]
  );

  // Phone versions of the charts: ranked lists with full names.
  const progressionRanked = useMemo<RankedItem[]>(
    () =>
      skaters
        .slice()
        .sort((a, b) => b[metric] - a[metric])
        .filter((p) => p[metric] > 0)
        .slice(0, 8)
        .map((p) => ({ key: p.playerId, name: p.name, meta: `#${p.number} · ${posAbbrev(p.position)}`, value: p[metric] })),
    [skaters, metric]
  );
  const pimRanked = useMemo<RankedItem[]>(
    () =>
      skaters
        .slice()
        .sort((a, b) => b.pims - a.pims)
        .filter((p) => p.pims > 0)
        .slice(0, 6)
        .map((p) => ({ key: p.playerId, name: p.name, meta: `#${p.number} · ${posAbbrev(p.position)}`, value: p.pims })),
    [skaters]
  );

  // ── Copy ───────────────────────────────────────────────────────────────────

  const gameCount = `${scopedGames.length} game${scopedGames.length === 1 ? "" : "s"}`;
  const seasonNote = allTime
    ? `${gameCount} · ${seasonsAsc.length} season${seasonsAsc.length === 1 ? "" : "s"}`
    : gameCount;
  const metricLabel = METRIC_CHIPS.find((m) => m.value === metric)!.label;
  const chartNote = `Cumulative ${metricLabel.toLowerCase()} · top four · ${gameCount}`;
  const rangeNote = `${allTime ? "All time" : season} · ${
    competition === "All" ? "All competitions" : competition
  }`;
  const axisFoot = allTime
    ? `Horizontal axis is game number, running from the first game of ${seasonsAsc[0] ?? "the record"} to the latest. A flat run is a game missed.`
    : "Horizontal axis is game number. A flat run is a game missed.";

  // ── Sort handling ──────────────────────────────────────────────────────────

  function pickSkaterSort(field: SkaterSort) {
    if (field === skaterSort) {
      setSkaterDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSkaterSort(field);
    setSkaterDir(field === "name" || field === "number" ? "asc" : "desc");
  }

  function pickGoalieSort(field: GoalieSort) {
    if (field === goalieSort) {
      setGoalieDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setGoalieSort(field);
    setGoalieDir(field === "name" || field === "number" || field === "gaa" || field === "ga" ? "asc" : "desc");
  }

  // ── Table definitions ──────────────────────────────────────────────────────

  const skaterColumns: DataTableColumn[] = [
    { header: "#", numeric: true, align: "right", sortKey: "number" },
    { header: "Player", sortKey: "name" },
    { header: "Pos" },
    { header: "GP", numeric: true, align: "right", sortKey: "gp" },
    { header: "G", numeric: true, align: "right", sortKey: "goals" },
    { header: "A", numeric: true, align: "right", sortKey: "assists" },
    { header: "PTS", numeric: true, align: "right", strong: true, sortKey: "points" },
    { header: "PPG", numeric: true, align: "right", sortKey: "ppg" },
    { header: "PIM", numeric: true, align: "right", sortKey: "pims" },
    { header: "POTG", numeric: true, align: "right", sortKey: "motm" },
    { header: "WOTG", numeric: true, align: "right", sortKey: "wotg" },
  ];

  const goalieColumns: DataTableColumn[] = [
    { header: "#", numeric: true, align: "right", sortKey: "number" },
    { header: "Goaltender", sortKey: "name" },
    { header: "GP", numeric: true, align: "right", sortKey: "gp" },
    { header: "W", numeric: true, align: "right", sortKey: "w" },
    { header: "L", numeric: true, align: "right", sortKey: "l" },
    { header: "D", numeric: true, align: "right", sortKey: "d" },
    { header: "GA", numeric: true, align: "right", sortKey: "ga" },
    { header: "GAA", numeric: true, align: "right", strong: true, sortKey: "gaa" },
    { header: "SO", numeric: true, align: "right", sortKey: "so" },
  ];

  return (
    <div className="stats-page">
      <section className="stats-intro">
        <SectionHead title="Player statistics">
          Scoring is taken from the official game sheets. A netminder's appearances count
          towards their goaltending record, not their skater record.
        </SectionHead>

        <div className="stats-filter-row" role="group" aria-label="Season">
          <span className="t-label stats-muted">Season</span>
          <div className="stats-chip-set">
            <Chip
              label="All time"
              active={allTime}
              onClick={() => setSeason(ALL_TIME)}
              variant="data"
            />
            {seasons.map((s) => (
              <Chip key={s} label={s} active={season === s} onClick={() => setSeason(s)} variant="data" />
            ))}
          </div>
          <span className="t-label stats-muted stats-filter-note">{seasonNote}</span>
        </div>

        <div className="stats-filter-row" role="group" aria-label="Competition">
          <span className="t-label stats-muted">Competition</span>
          <div className="stats-chip-set">
            <Chip label="All" active={competition === "All"} onClick={() => setCompetition("All")} />
            {competitions.map((c) => (
              <Chip key={c} label={c} active={competition === c} onClick={() => setCompetition(c)} />
            ))}
          </div>
        </div>
      </section>

      <section className="stats-leaders" aria-label="Leaders">
        <div className="stats-leaders-inner">
          {leaders.map((l) => (
            <div className="stats-leader" key={l.title}>
              <span className="t-label stats-muted">{l.title}</span>
              <span className="stats-leader-value">{l.value}</span>
              <span className="t-heading stats-leader-name">{l.name}</span>
              <span className="t-label stats-muted">{l.meta}</span>
            </div>
          ))}
        </div>
      </section>

      <Stripe />

      <section className="stats-section stats-section-top">
        <SectionBar
          title="Goaltending"
          note={`${goalieRows.length} goaltender${goalieRows.length === 1 ? "" : "s"} · ${scopedGames.length} games`}
        />
        {goalieRows.length === 0 ? (
          <p className="stats-empty">No goaltending recorded for these filters.</p>
        ) : (
          <>
          <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
          <div className="stats-table-scroll">
            <DataTable
              className="stats-table-goalies"
              columns={goalieColumns}
              sortKey={goalieSort}
              sortDirection={goalieDir}
              onSort={(key) => pickGoalieSort(key as GoalieSort)}
              rows={goalieRows.map((r) => [
                r.number,
                <span key={r.playerId} className="stats-player-cell">
                  <Link to={`/roster/${r.playerId}`} className="stats-player-link">{r.name}</Link>
                  <span className="t-label stats-muted stats-player-sub">#{r.number} · G</span>
                </span>,
                r.gp,
                r.w,
                r.l,
                r.d,
                r.ga,
                r.gaa.toFixed(2),
                r.so,
              ])}
            />
          </div>
          </>
        )}
        <p className="t-label stats-muted stats-legend">
          GP games played · W wins · L losses · D draws · GA goals against · GAA goals against
          average · SO shutouts
        </p>

        <h3 className="t-label stats-muted stats-subhead">Netminder detail</h3>
        <NetminderDetail games={scopedGames} players={playerInfoMap} />
        <p className="t-label stats-muted stats-legend">
          1st 2nd 3rd goals against by period · EV even strength · PK on the penalty kill · SH while
          the Warriors were on the power play · Clean periods without conceding · Support Warriors
          goals per game · SO W–L shootout record · games with no netminder recorded aren't counted
        </p>
      </section>

      <section className="stats-section">
        <SectionBar
          title="Skater scoring"
          note={`${skaterRows.length} skater${skaterRows.length === 1 ? "" : "s"} · ${scopedGames.length} games`}
        />
        {/* Phones get the two chip sets as dropdowns; CSS shows one or the other. */}
        <div className="stats-controls stats-controls-select">
          <label className="stats-select">
            <span className="t-label stats-muted">Sort by</span>
            <select
              className="ds-select"
              value={SORT_CHIPS.some((c) => c.field === skaterSort) ? skaterSort : ""}
              onChange={(e) => pickSkaterSort(e.target.value as SkaterSort)}
            >
              {!SORT_CHIPS.some((c) => c.field === skaterSort) && <option value="" disabled>Column</option>}
              {SORT_CHIPS.map((c) => (
                <option key={c.field} value={c.field}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="stats-select">
            <span className="t-label stats-muted">Show</span>
            <select className="ds-select" value={pos} onChange={(e) => setPos(e.target.value)}>
              {POS_FILTERS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="stats-controls stats-controls-chips" role="group" aria-label="Sort and filter skaters">
          <span className="t-label stats-muted">Sort by</span>
          <div className="stats-chip-set">
            {SORT_CHIPS.map((s) => (
              <Chip
                key={s.field}
                label={s.label}
                active={skaterSort === s.field}
                onClick={() => pickSkaterSort(s.field)}
              />
            ))}
          </div>
          <div className="stats-chip-set stats-chip-set-end">
            {POS_FILTERS.map((p) => (
              <Chip key={p.value} label={p.label} active={pos === p.value} onClick={() => setPos(p.value)} />
            ))}
          </div>
        </div>
        {skaterRows.length === 0 ? (
          <p className="stats-empty">No skaters match these filters.</p>
        ) : (
          <>
          <p className="t-label stats-muted stats-swipe-hint" aria-hidden="true">Swipe for more →</p>
          <div className="stats-table-scroll">
            <DataTable
              className="stats-table-skaters"
              columns={skaterColumns}
              sortKey={skaterSort}
              sortDirection={skaterDir}
              onSort={(key) => pickSkaterSort(key as SkaterSort)}
              rows={skaterRows.map((r) => [
                r.number,
                <span key={r.playerId} className="stats-player-cell">
                  <Link to={`/roster/${r.playerId}`} className="stats-player-link">{r.name}</Link>
                  <span className="t-label stats-muted stats-player-sub">#{r.number} · {posAbbrev(r.position)}</span>
                </span>,
                posAbbrev(r.position),
                r.gp,
                r.goals,
                r.assists,
                r.points,
                r.ppg.toFixed(2),
                r.pims,
                r.motm > 0 ? r.motm : "—",
                r.wotg > 0 ? r.wotg : "—",
              ])}
            />
          </div>
          </>
        )}
        <p className="t-label stats-muted stats-legend">
          GP games played · G goals · A assists · PTS points · PPG points per game · PIM penalties
          in minutes · POTG player of the game · WOTG warrior of the game
        </p>
      </section>

      <Stripe />

      <section id="duos" className="stats-section stats-section-top" aria-label="Deadliest duos">
        <SectionBar title="Deadliest duos" note="Goals both players got a point on" />
        <DeadliestDuos games={scopedGames as unknown as Result[]} players={playerInfoMap} />
      </section>

      <Stripe />

      <section id="clutch" className="stats-section stats-section-top" aria-label="Clutch scoring">
        <SectionBar title="Clutch scoring" note="Goals by the score when they went in" />
        <ClutchTable games={scopedGames} players={playerInfoMap} />
        <p className="t-label stats-muted stats-legend">
          Opening first goal of the game · Go-ahead breaks a tie after that · Equaliser levels from one
          behind · Insurance takes a one-goal lead to two · Late last {60 - LATE_FROM_MINUTE} minutes
          of the 3rd · shootout goals not included
        </p>
      </section>

      <Stripe />

      <section id="with-without" className="stats-section stats-section-top" aria-label="Team with and without">
        <SectionBar title="Team with and without" note="Team results with each player in the lineup" />
        <WithWithoutTable games={scopedGames} players={playerInfoMap} />
        <p className="t-label stats-muted stats-legend">
          GP games with the player · W–L–D the team's record in them · Gap win % with minus without ·
          Diff/GP goal difference per game · without counts the team's other games in seasons the
          player played · lists players with at least 3 games or a tenth of the games shown, and
          compares only when the team has played that many without them · shootout results count
          as wins and losses
        </p>
      </section>

      <Stripe />

      <section id="discipline" className="stats-section stats-section-top" aria-label="Discipline">
        <SectionBar title="Discipline" note="Penalties by player" />
        <DisciplineTable games={scopedGames} players={playerInfoMap} />
        <p className="t-label stats-muted stats-legend">
          GP games played · Pen penalties · PIM penalty minutes · Most common the type taken most ·
          PPGA opponent power play goals scored while the player was in the box · Costly share of
          penalties that led to a power play goal · misconducts don't leave the team short, so never
          count as costly
        </p>
      </section>

      <Stripe />

      <section className="stats-section stats-section-top" aria-label="Scoring progression">
        <SectionBar
          title={allTime ? "All-time progression" : "Season progression"}
          note={
            <>
              <span className="stats-desktop-only">{chartNote}</span>
              <span className="stats-phone-only">{gameCount}</span>
            </>
          }
        />

        <div className="stats-controls">
          <div className="stats-control-group" role="group" aria-label="Metric">
            <span className="t-label stats-muted">Metric</span>
            {METRIC_CHIPS.map((m) => (
              <Chip key={m.value} label={m.label} active={metric === m.value} onClick={() => setMetric(m.value)} />
            ))}
          </div>
          <span className="t-label stats-muted stats-filter-note">{rangeNote}</span>
        </div>

        {progressionRanked.length > 0 && (
          <div className="stats-phone-only">
            <RankedList
              items={progressionRanked}
              caption={`Top ${progressionRanked.length} by ${metric === "pims" ? "penalty minutes" : metricLabel.toLowerCase()}`}
            />
          </div>
        )}
        {chart.lines.length === 0 ? (
          <p className="stats-empty">Nothing to plot for these filters.</p>
        ) : (
          <div className="stats-chart-card stats-desktop-only">
            <div className="stats-chart-scroll">
              <div className="stats-chart-plot">
                <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={chartNote}>
                  {chart.yTicks.map((t) => (
                    <line
                      key={t.v}
                      x1={PAD_L}
                      x2={VW - PAD_R}
                      y1={t.y}
                      y2={t.y}
                      style={{ stroke: "var(--border-hairline)" }}
                      strokeWidth={1}
                    />
                  ))}
                  {chart.seasonMarks.map((m) => (
                    <line
                      key={m.label}
                      x1={m.x}
                      x2={m.x}
                      y1={PAD_T}
                      y2={VH - PAD_B}
                      style={{ stroke: "var(--border-functional)" }}
                      strokeWidth={1}
                      strokeDasharray="3 4"
                    />
                  ))}
                  {chart.lines.map((l) => (
                    <g key={l.key}>
                      <path
                        d={l.d}
                        fill="none"
                        style={{ stroke: l.color }}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      <circle cx={l.endX} cy={l.endY} r={4} style={{ fill: l.color }} />
                    </g>
                  ))}
                </svg>
                {chart.yTicks.map((t) => (
                  <span
                    key={t.v}
                    className="stats-chart-ytick"
                    style={{ top: t.top, right: `calc(100% - ${(((PAD_L - 6) / VW) * 100).toFixed(2)}%)` }}
                  >
                    {t.v}
                  </span>
                ))}
                {chart.xTicks.map((t) => (
                  <span key={t.key} className="stats-chart-xtick" style={{ left: t.left }}>
                    {t.label}
                  </span>
                ))}
                {chart.seasonMarks.map((m) => (
                  <span key={m.label} className="t-label stats-chart-seasonmark" style={{ left: m.left }}>
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="stats-chart-legend">
              {chart.lines.map((l) => (
                <div className="stats-chart-legend-item" key={l.key}>
                  <span aria-hidden="true" className="stats-chart-swatch" style={{ background: l.color }} />
                  <span className="t-label">{l.name}</span>
                  <span className="t-label stats-muted">{l.meta}</span>
                  <span className="stats-chart-total">{l.total}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="t-label stats-muted stats-legend stats-desktop-only">
          {axisFoot} Vertical axis is cumulative {metric === "pims" ? "penalty minutes" : metricLabel.toLowerCase()}.
        </p>
      </section>

      <section className="stats-section" aria-label="Points breakdown">
        <div className="stats-section-bar">
          <h2 className="t-heading stats-section-title">
            {allTime ? "All-time goals and assists" : "Goals and assists"}
          </h2>
          <div className="stats-key">
            <span className="t-label stats-muted stats-key-item">
              <span aria-hidden="true" className="stats-key-swatch stats-key-goals" />
              Goals
            </span>
            <span className="t-label stats-muted stats-key-item">
              <span aria-hidden="true" className="stats-key-swatch stats-key-assists" />
              Assists
            </span>
          </div>
        </div>
        {breakdown.length === 0 ? (
          <p className="stats-empty">No scoring recorded for these filters.</p>
        ) : (
          <div className="stats-breakdown">
            {breakdown.map((b) => (
              <div className="stats-breakdown-row" key={b.playerId}>
                <div className="stats-breakdown-who">
                  <span className="t-heading stats-breakdown-name">{b.name}</span>
                  <span className="t-label stats-muted">
                    #{b.number} · {posAbbrev(b.position)}
                  </span>
                </div>
                <div className="stats-breakdown-bar">
                  <span className="stats-breakdown-goals" style={{ width: b.goalWidth }} />
                  <span className="stats-breakdown-assists" style={{ width: b.assistWidth }} />
                </div>
                <div className="stats-breakdown-figures">
                  <span className="stats-muted">
                    {b.goals}·{b.assists}
                  </span>
                  <span className="stats-breakdown-points">{b.points}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="t-label stats-muted stats-legend">
          Top ten by points. Figures read goals · assists, then total points.
        </p>
      </section>

      <section className="stats-section stats-rates stats-section-foot" aria-label="Discipline and rate">
        <div>
          <SectionBar title="Penalty minutes" note="Top six" />
          {pimData.length === 0 ? (
            <p className="stats-empty">No penalties recorded.</p>
          ) : (
            <>
              <div className="stats-desktop-only"><BarChart data={pimData} height={200} /></div>
              <div className="stats-phone-only"><RankedList items={pimRanked} /></div>
            </>
          )}
          <p className="t-label stats-muted stats-legend">Minutes served across the selected games.</p>
        </div>
        <div>
          <SectionBar title="Points per game" note={`Top six · minimum ${ppgMinGP} GP`} />
          {ppgData.length === 0 ? (
            <p className="stats-empty">No skater has reached {ppgMinGP} games.</p>
          ) : (
            <>
              <div className="stats-desktop-only">
                <BarChart data={ppgData} height={200} formatValue={(v) => v.toFixed(2)} />
              </div>
              <div className="stats-phone-only">
                <RankedList items={ppgData.map((d) => ({ ...d, display: d.value.toFixed(2) }))} />
              </div>
            </>
          )}
          <p className="t-label stats-muted stats-legend">
            Scoring rate rather than volume, so part-season players are comparable.
          </p>
        </div>
      </section>

    </div>
  );
}
