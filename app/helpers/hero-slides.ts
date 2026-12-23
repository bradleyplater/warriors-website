import type { HomeSlide } from "~/data/types";

export type HeroSlide = { image: string; caption: string };

/**
 * Shown when there is no published slide to show. Bundled with the site
 * because it's also the social-share image (see seo.ts).
 */
export const FALLBACK_SLIDE: HeroSlide = {
  image: "/images/team/LLIHC-Team-26.jpg",
  caption: "The 2025/26 squad",
};

/**
 * The slides to show, in order: the published ones, minus any whose photo
 * failed to load (`failed` holds their image URLs), or the squad photo when
 * that leaves none.
 */
export function heroSlides(
  published: HomeSlide[],
  failed: ReadonlySet<string>,
  assetUrl: (key: string) => string,
): HeroSlide[] {
  const slides = published
    .map(({ key, caption }) => ({ image: assetUrl(key), caption }))
    .filter((slide) => !failed.has(slide.image));
  return slides.length > 0 ? slides : [FALLBACK_SLIDE];
}
