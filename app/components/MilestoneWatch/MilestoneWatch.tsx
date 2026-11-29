import { Link } from "react-router";
import { countdownText, MILESTONE_STATS, type WatchEntry } from "~/helpers/milestones";
import "./MilestoneWatch.css";

/** Players closing in on a career milestone (from `milestoneWatch`). */
export function MilestoneWatch({ entries }: { entries: WatchEntry[] }) {
  return (
    <ul className="mw-list">
      {entries.map((e) => {
        const label = MILESTONE_STATS.find((s) => s.key === e.stat)!.label.toLowerCase();
        return (
          <li key={`${e.player.id}-${e.stat}`} className="mw-row">
            <span className="mw-remaining" aria-hidden="true">{e.remaining}</span>
            <span className="mw-who">
              <Link to={`/roster/${e.player.id}`} className="mw-name">{e.player.name}</Link>
              <span className="t-label mw-muted">
                {countdownText(e)} career {label}
              </span>
            </span>
            <span className="t-label mw-muted mw-progress">
              {e.current} / {e.target}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
