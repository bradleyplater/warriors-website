import { useEffect } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/history";
import { assetUrl, getHistory } from "~/data/client";
import type { HistoryEvent, HistoryFile, HistorySeason } from "~/data/types";
import { Stripe } from "~/components/ds/Stripe";
import {
  eventFixture,
  eventWhen,
  fullSeasonName,
  gamePath,
  keepScoresTogether,
  recordLine,
  seasonAnchor,
  seasonLeadership,
} from "~/helpers/history";
import { seoMeta } from "~/helpers/seo";
import "./history.css";

export function meta({}: Route.MetaArgs) {
  return seoMeta({
    path: "/history/",
    title: "History — Peterborough Warriors",
    description:
      "The story of Peterborough Warriors, season by season: the big games, the records and the people who led the club.",
  });
}

export async function clientLoader({}: Route.ClientLoaderArgs) {
  return { history: await getHistory() };
}

function Moment({ event }: { event: HistoryEvent }) {
  const { game, text } = event;
  const about = [eventFixture(event), text && keepScoresTogether(text)].filter(Boolean).join(" ");
  return (
    <li className={`hs-moment${game ? " hs-moment-game" : ""}`}>
      <span className="t-data muted">{eventWhen(event)}</span>
      <div className="hs-moment-text">
        <h3 className={`hs-nameplate ${event.featured ? "hs-moment-featured" : "hs-moment-title"}`}>
          {game ? (
            <Link to={gamePath(game.id)} className="hs-link hs-moment-link">{event.title}</Link>
          ) : (
            event.title
          )}
        </h3>
        {about && <p className="muted hs-moment-about">{about}</p>}
      </div>
      {game && (
        <span className="hs-score">
          <span className="visually-hidden">Warriors </span>
          {game.warriorsScore}
          <span aria-hidden="true"> — </span>
          <span className="visually-hidden">, {game.opponent} </span>
          {game.opponentScore}
        </span>
      )}
    </li>
  );
}

function Leadership({ season }: { season: HistorySeason }) {
  const people = seasonLeadership(season);
  if (!people) return null;
  return (
    <aside className="hs-people" aria-label={`Leadership ${fullSeasonName(season.season)}`}>
      {people.letters.map((player) => (
        <div key={player.playerId} className="hs-lead">
          <span aria-hidden="true" className={`hs-patch${player.letter === "A" ? " hs-patch-a" : ""}`}>
            {player.letter}
          </span>
          <span className="hs-lead-text">
            <span className="t-label muted hs-lead-role">{player.role}</span>
            <Link to={`/roster/${player.playerId}`} className="hs-nameplate hs-link">{player.name}</Link>
          </span>
        </div>
      ))}
      {people.others.length > 0 && (
        <dl className="hs-staff">
          {people.others.map(({ role, name, playerId }) => (
            <div key={`${role}-${playerId ?? name}`} className="hs-staff-row">
              <dt className="t-label muted">{role}</dt>
              <dd>
                {playerId ? <Link to={`/roster/${playerId}`} className="hs-link">{name}</Link> : name}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}

function Season({ season }: { season: HistorySeason }) {
  const id = seasonAnchor(season.season);
  const record = recordLine(season);
  return (
    <article className="hs-season" id={id} aria-labelledby={`${id}-h`}>
      <div className="hs-year">
        <h2 id={`${id}-h`} className="t-display hs-year-name">{season.season}</h2>
        {season.headline && <p className="hs-nameplate hs-year-headline">{season.headline}</p>}
        {record && <p className="t-data muted">{record}</p>}
      </div>
      {(season.events.length > 0 || season.photo) && (
        <div className="hs-story">
          {season.events.length > 0 && (
            <ol className="hs-moments">
              {season.events.map((event, index) => (
                <Moment key={`${event.date}-${index}`} event={event} />
              ))}
            </ol>
          )}
          {season.photo && (
            <figure className="hs-figure">
              <img
                className="hs-photo"
                src={assetUrl(season.photo.key)}
                alt={season.photo.alt}
                loading="lazy"
                decoding="async"
              />
              {season.photo.caption && <figcaption className="muted">{season.photo.caption}</figcaption>}
            </figure>
          )}
        </div>
      )}
      <Leadership season={season} />
    </article>
  );
}

/** Whether the page has been shown since the site loaded. Coming back to it
 *  returns to where the reader was, not to the season in the address. */
let opened = false;

export default function History({ loaderData }: Route.ComponentProps) {
  const { intro, seasons } = loaderData.history as HistoryFile;

  // Opening /history#s2425 directly: the seasons weren't on the page yet when
  // the browser looked for that one.
  useEffect(() => {
    if (opened) return;
    opened = true;
    if (!window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }, []);

  return (
    <div className="hs-root">
      <section className={`hs-hero${intro.photo ? "" : " hs-hero-plain"}`}>
        <div className="hs-hero-text">
          <div className="hs-hero-copy">
            <h1 className="t-display hs-h1">{keepScoresTogether(intro.heading ?? "History")}</h1>
            {intro.text && <p className="hs-hero-intro">{keepScoresTogether(intro.text)}</p>}
          </div>
          {seasons.length > 0 && (
            <nav className="hs-chips" aria-label="Seasons">
              {seasons.map(({ season }) => (
                <a key={season} className="hs-chip" href={`#${seasonAnchor(season)}`}>{season}</a>
              ))}
            </nav>
          )}
        </div>
        {intro.photo && (
          <div className="hs-hero-photo">
            <img src={assetUrl(intro.photo.key)} alt={intro.photo.alt} />
          </div>
        )}
      </section>
      <Stripe />
      <div className="hs-wrap">
        {seasons.length > 0 ? (
          seasons.map((season) => <Season key={season.season} season={season} />)
        ) : (
          <p className="muted hs-empty">The club’s history is being written. Check back soon.</p>
        )}
      </div>
    </div>
  );
}
