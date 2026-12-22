import type { Route } from "./+types/home";
import { HeroBanner, HeroBannerFrame } from "../components/HeroBanner";
import { NextGameCard } from "../components/NextGameCard/NextGameCard";
import { LatestResultCard } from "~/components/LatestResultCard/LatestResultCard";
import { SeasonLeaders } from "~/components/SeasonLeaders/SeasonLeaders";
import { SectionHead } from "~/components/ds/SectionHead";
import { Stripe } from "~/components/ds/Stripe";
import { getHomeSlides, getPlayers, getResults, getRosterConfig, getSeasons, getUpcomingGames } from "~/data/client";
import { MilestoneWatch } from "~/components/MilestoneWatch/MilestoneWatch";
import { milestoneWatch } from "~/helpers/milestones";
import type { Player, UpcomingGame } from "~/data/types";
import { currentSeason, seasonHeading } from "~/helpers/seasons";
import { clubStructuredData, seoMeta } from "~/helpers/seo";
import { RouteLoadingFallback } from "~/components/RouteLoadingFallback/RouteLoadingFallback";
import "./home.css";

/**
 * Club partners. The artwork has baked-in backgrounds of differing colours
 * (see .home-partner-slot), so each logo sits on a constant dark tile rather
 * than a theme-dependent one.
 */
const partners = [
  { name: "Ask 2 Build", image: "/images/sponsor-logos/ask-to-build.png" },
  { name: "Hockaine", image: "/images/sponsor-logos/hockaine.jpg" },
  { name: "Hockey Jam", image: "/images/sponsor-logos/hockey-jam.jpg" },
  { name: "J70 Photography", image: "/images/sponsor-logos/j70.jpg" },
];

export function meta({}: Route.MetaArgs) {
  return [
    ...seoMeta({
      path: "/",
      title: "Peterborough Warriors Ice Hockey Club",
      description:
        "Peterborough Warriors are a recreational ice hockey club playing at Planet Ice Peterborough. Fixtures, results, player stats and club records.",
    }),
    { "script:ld+json": clubStructuredData },
  ];
}

/** The page's heading, for search engines and screen readers; the hero photo
 *  carries the club name visually. */
function HomeHeading() {
  return <h1 className="visually-hidden">Peterborough Warriors Ice Hockey Club</h1>;
}

/**
 * Shown while the stats load, and pre-rendered into the static HTML, so the
 * page a search engine first fetches has the heading rather than a bare
 * spinner. The slides aren't known until home-slides.json loads, so the hero
 * is an empty frame of the same height, which stops the page jumping.
 */
export function HydrateFallback() {
  return (
    <>
      <HomeHeading />
      <HeroBannerFrame />
      <RouteLoadingFallback />
    </>
  );
}

export async function clientLoader() {
  const [homeSlides, players, results, upcomingGames, seasons, rosterConfig] = await Promise.all([
    getHomeSlides(),
    getPlayers<unknown[]>(),
    getResults<unknown[]>(),
    getUpcomingGames<UpcomingGame[]>(),
    getSeasons(),
    // The milestone watch is a nice-to-have: never let it break the home page.
    getRosterConfig<{ activePlayers: string[] }>().catch(() => ({ activePlayers: [] })),
  ]);
  return { homeSlides, players, results, upcomingGames, seasons, rosterConfig };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { homeSlides, players, results, upcomingGames, seasons, rosterConfig } = loaderData;
  const active = new Set(rosterConfig.activePlayers);
  const milestones = milestoneWatch((players as Player[]).filter((p) => active.has(p.id)));
  const season = currentSeason(
    seasons,
    (players as Player[]).flatMap((player) => player.stats.map((line) => line.season))
  );

  return (
    <>
      <HomeHeading />
      <HeroBanner published={homeSlides} />

      <section id="results" aria-label="Matchday" className="home-matchday">
        <div className="home-matchday-inner">
          <LatestResultCard results={results} players={players} />
          <NextGameCard results={results} upcomingGames={upcomingGames} />
        </div>
      </section>

      <Stripe />

      <section id="team" className="home-leaders">
        <SectionHead eyebrow={season ? seasonHeading(season) : undefined} title="Season leaders">
          Skater scoring, split by competition. Goaltending statistics are listed separately on the stats page.
        </SectionHead>
        <SeasonLeaders players={players} results={results} upcomingGames={upcomingGames} season={season} />
      </section>

      {milestones.length > 0 && (
        <section aria-label="Milestone watch" className="home-leaders home-milestones">
          <SectionHead title="Milestone watch">
            Players closing in on a career milestone, all competitions.
          </SectionHead>
          <MilestoneWatch entries={milestones} />
        </section>
      )}

      <section aria-label="Club partners" className="home-partners">
        <span className="t-label home-partners-label">Club partners</span>
        <div className="home-partners-grid">
          {partners.map((partner) => (
            <div key={partner.name} className="home-partner-slot">
              <img src={partner.image} alt={partner.name} className="home-partner-logo" loading="lazy" />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
