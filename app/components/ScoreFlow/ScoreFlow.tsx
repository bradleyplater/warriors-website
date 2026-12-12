import { useEffect, useRef, useState } from "react";
import { shortHandedUntil } from "~/helpers/game-flow";
import "./ScoreFlow.css";

/** One clocked goal, with the score straight after it. */
export type ScoreFlowGoal = {
  id: string;
  ours: boolean;
  minute: number;
  second: number;
  /** How the page labels the goal's time, e.g. "3rd 07:19". */
  clock: string;
  scorerName: string;
  warriorsRunning: number;
  opponentRunning: number;
};

/** One penalty off the sheet. */
export type ScoreFlowPenalty = {
  id: string;
  ours: boolean;
  minute: number;
  second: number;
  /** How the page labels the penalty's time, e.g. "2nd 04:10". */
  clock: string;
  who: string;
  offence: string;
  mins: number;
};

type Props = { goals: ScoreFlowGoal[]; penalties?: ScoreFlowPenalty[]; opponentTeam: string };

type Active = { kind: "goal" | "penalty"; id: string } | null;

const GAME_SECONDS = 60 * 60;
const PERIOD_SECONDS = 20 * 60;
const PAD = { top: 16, right: 16, left: 40 };
const PLOT_HEIGHT = 156;
const LANE_GAP = 14;
const LANE_HEIGHT = 12;
const LANE_SPACING = 6;
const AXIS_HEIGHT = 28;

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

function seconds(e: { minute: number; second: number }): number {
  return e.minute * 60 + e.second;
}

/** Same short code the game page's team tags use, e.g. "LIG". */
function teamCode(name: string): string {
  return (name.trim().split(/\s+/).pop() ?? "").slice(0, 3).toUpperCase();
}

/**
 * The goal margin across the game as a step line: above the zero line the
 * Warriors lead, below it they trail. One marker per goal, filled for ours
 * and hollow for theirs. Underneath, on the same clock, one lane per team
 * shows its penalties as the time it spent short-handed. Every mark has a
 * hover/focus tooltip; the Scoring and Penalties lists are the table view.
 */
export function ScoreFlow({ goals, penalties = [], opponentTeam }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<Active>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hasLanes = penalties.length > 0;
  const plotBottom = PAD.top + PLOT_HEIGHT;
  const laneTop = (ours: boolean) => plotBottom + LANE_GAP + (ours ? 0 : LANE_HEIGHT + LANE_SPACING);
  const lanesBottom = hasLanes ? laneTop(false) + LANE_HEIGHT : plotBottom;
  const height = lanesBottom + AXIS_HEIGHT;

  const margins = goals.map((g) => g.warriorsRunning - g.opponentRunning);
  const top = Math.max(2, ...margins.map(Math.abs));
  const plotW = width - PAD.left - PAD.right;
  const x = (s: number) => PAD.left + (Math.min(s, GAME_SECONDS) / GAME_SECONDS) * plotW;
  const y = (margin: number) => PAD.top + ((top - margin) / (2 * top)) * PLOT_HEIGHT;

  let d = `M${x(0)},${y(0)}`;
  goals.forEach((g, i) => {
    d += ` H${x(seconds(g))} V${y(margins[i])}`;
  });
  d += ` H${x(GAME_SECONDS)}`;

  // Whole goals, thinned out for blowouts so labels never crowd.
  const step = top <= 4 ? 1 : Math.ceil(top / 4);
  const ticks: number[] = [];
  for (let t = -Math.floor(top / step) * step; t <= top; t += step) ticks.push(t);

  const goalTimes = goals.map((g) => ({ ours: g.ours, at: seconds(g) }));
  const spells = penalties.map((p) => {
    const start = seconds(p);
    const end = shortHandedUntil({ ours: p.ours, at: start, mins: p.mins }, goalTimes);
    const cutShort = end !== null && end < Math.min(start + p.mins * 60, GAME_SECONDS);
    return { ...p, start, end, cutShort };
  });

  const final = margins.length ? margins[margins.length - 1] : 0;
  const summary =
    `Goal margin across the game: ${goals.length} goals, finishing ${signed(final)} for the Warriors` +
    (hasLanes ? `, with ${penalties.length} penalties shown underneath.` : ".");

  const shownGoal = active?.kind === "goal" ? goals.find((g) => g.id === active.id) : undefined;
  const shownSpell = active?.kind === "penalty" ? spells.find((p) => p.id === active.id) : undefined;
  const clamp = (left: number) => Math.min(Math.max(left, 90), width - 90);

  const focusHandlers = (next: Active) => ({
    tabIndex: 0,
    onMouseEnter: () => setActive(next),
    onFocus: () => setActive(next),
    onBlur: () => setActive(null),
  });

  return (
    <div className="score-flow" ref={wrap}>
      <div className="score-flow-legend t-label muted">
        <span className="score-flow-key">
          <span aria-hidden="true" className="score-flow-dot score-flow-dot--ours" />
          Warriors goal
        </span>
        <span className="score-flow-key">
          <span aria-hidden="true" className="score-flow-dot score-flow-dot--theirs" />
          {opponentTeam} goal
        </span>
        {hasLanes && (
          <span className="score-flow-key">
            <span aria-hidden="true" className="score-flow-bar-key" />
            Penalty · time short-handed
          </span>
        )}
      </div>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={summary}
        className="score-flow-svg"
        onMouseLeave={() => setActive(null)}
      >
        {/* Highlight the active penalty's spell across the whole chart. */}
        {shownSpell && (
          <rect
            x={x(shownSpell.start)}
            y={PAD.top}
            width={Math.max(2, x(shownSpell.end ?? shownSpell.start) - x(shownSpell.start))}
            height={lanesBottom - PAD.top}
            className="score-flow-band"
          />
        )}

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(t)}
              y2={y(t)}
              className={t === 0 ? "score-flow-zero" : "score-flow-grid"}
            />
            <text x={PAD.left - 8} y={y(t)} dy="0.35em" textAnchor="end" className="score-flow-axis">
              {signed(t)}
            </text>
          </g>
        ))}
        {[1, 2].map((n) => (
          <line
            key={n}
            x1={x(n * PERIOD_SECONDS)}
            x2={x(n * PERIOD_SECONDS)}
            y1={PAD.top}
            y2={lanesBottom}
            className="score-flow-period"
          />
        ))}
        {["1st", "2nd", "3rd"].map((label, i) => (
          <text
            key={label}
            x={x((i + 0.5) * PERIOD_SECONDS)}
            y={height - 8}
            textAnchor="middle"
            className="score-flow-axis"
          >
            {label}
          </text>
        ))}

        {hasLanes &&
          [true, false].map((ours) => (
            <g key={String(ours)}>
              <rect
                x={PAD.left}
                y={laneTop(ours)}
                width={plotW}
                height={LANE_HEIGHT}
                rx={2}
                className="score-flow-lane"
              />
              <text
                x={PAD.left - 8}
                y={laneTop(ours) + LANE_HEIGHT / 2}
                dy="0.35em"
                textAnchor="end"
                className="score-flow-axis score-flow-lane-label"
              >
                {ours ? "WAR" : teamCode(opponentTeam)}
              </text>
            </g>
          ))}

        {spells.map((p) => {
          const laneY = laneTop(p.ours);
          const x0 = x(p.start);
          const isActive = active?.kind === "penalty" && active.id === p.id;
          const tone = `score-flow-pen--${p.ours ? "ours" : "theirs"}${isActive ? " is-active" : ""}`;
          const w = p.end === null ? 3 : Math.max(3, x(p.end) - x0);
          return (
            <g key={p.id}>
              <rect
                x={p.end === null ? x0 - 1.5 : x0}
                y={laneY}
                width={w}
                height={LANE_HEIGHT}
                rx={2}
                className={`score-flow-pen ${tone}`}
              />
              <rect
                x={x0 - 6}
                y={laneY - 4}
                width={Math.max(12, w + 12)}
                height={LANE_HEIGHT + 8}
                className="score-flow-hit"
                aria-label={`${p.clock}, ${p.ours ? "Warriors" : opponentTeam} penalty: ${p.who}, ${p.offence}, ${p.mins} minutes`}
                {...focusHandlers({ kind: "penalty", id: p.id })}
              />
            </g>
          );
        })}

        <path d={d} className="score-flow-line" />

        {goals.map((g, i) => {
          const cx = x(seconds(g));
          const cy = y(margins[i]);
          const isActive = active?.kind === "goal" && active.id === g.id;
          return (
            <g key={g.id}>
              <circle
                cx={cx}
                cy={cy}
                r={5}
                className={`score-flow-marker score-flow-marker--${g.ours ? "ours" : "theirs"}${isActive ? " is-active" : ""}`}
              />
              <circle
                cx={cx}
                cy={cy}
                r={12}
                className="score-flow-hit"
                aria-label={`${g.clock}, ${g.ours ? "Warriors" : opponentTeam} goal by ${g.scorerName}, ${g.warriorsRunning}–${g.opponentRunning}`}
                {...focusHandlers({ kind: "goal", id: g.id })}
              />
            </g>
          );
        })}
      </svg>

      {shownGoal && (
        <div
          className="score-flow-tip"
          role="status"
          style={{ left: clamp(x(seconds(shownGoal))), top: y(margins[goals.indexOf(shownGoal)]) - 12 }}
        >
          <span className="t-data score-flow-tip-score">
            {shownGoal.warriorsRunning}–{shownGoal.opponentRunning}
          </span>
          <span className="score-flow-tip-who">{shownGoal.scorerName}</span>
          <span className="t-label muted">
            {shownGoal.clock} · {shownGoal.ours ? "Warriors" : opponentTeam}
          </span>
        </div>
      )}
      {shownSpell && (
        <div
          className="score-flow-tip"
          role="status"
          style={{ left: clamp(x(shownSpell.start)), top: laneTop(shownSpell.ours) - 8 }}
        >
          <span className="score-flow-tip-who">{shownSpell.who}</span>
          <span className="t-data score-flow-tip-score">
            {shownSpell.offence} · {shownSpell.mins}&apos;
          </span>
          <span className="t-label muted">
            {shownSpell.clock} · {shownSpell.ours ? "Warriors" : opponentTeam}
          </span>
          {shownSpell.end === null && <span className="t-label muted">Not short-handed</span>}
          {shownSpell.cutShort && <span className="t-label muted">Ended by a power-play goal</span>}
        </div>
      )}
    </div>
  );
}
