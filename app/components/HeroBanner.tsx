import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../data/client";
import type { HomeSlide } from "../data/types";
import { heroSlides } from "../helpers/hero-slides";
import "./HeroBanner.css";

const CLUB_LINE = "Peterborough Warriors · Est. 2013 · Planet Ice Peterborough";

/** The banner with nothing in it yet: same height, so nothing moves when the
 *  slides arrive. */
export function HeroBannerFrame() {
  return (
    <div className="hero-banner">
      <div className="hero-banner-viewport" />
      <div className="hero-banner-caption-bar">
        <div className="hero-banner-caption-inner">
          <div className="hero-banner-caption-copy">
            <span className="t-label muted">{CLUB_LINE}</span>
            <p aria-hidden="true">&nbsp;</p>
          </div>
          <div className="hero-banner-controls" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

/** The home page carousel. `published` is home-slides.json; with nothing to
 *  show it falls back to the squad photo. */
export function HeroBanner({ published }: { published: HomeSlide[] }) {
  // Photos that didn't load, e.g. deleted in the portal but not yet
  // republished. Their slides are dropped.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const slides = heroSlides(published, failed, assetUrl);
  const count = slides.length;
  const [current, setCurrent] = useState(0);
  // Dropping a slide can leave the position past the end.
  const slide = current % count;
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || paused || count < 2) return;
    const id = window.setInterval(() => {
      setCurrent((s) => (s + 1) % count);
    }, 5000);
    return () => window.clearInterval(id);
  }, [paused, count]);

  function go(i: number) {
    setCurrent(((i % count) + count) % count);
  }

  return (
    <div className="hero-banner">
      <section
        aria-label="Club photography"
        tabIndex={0}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") { e.preventDefault(); go(slide - 1); }
          if (e.key === "ArrowRight") { e.preventDefault(); go(slide + 1); }
        }}
        onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchStartX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          if (Math.abs(dx) > 40) go(slide + (dx < 0 ? 1 : -1));
          touchStartX.current = null;
        }}
      >
        <div className="hero-banner-viewport">
          <div className="hero-banner-track" style={{ transform: `translateX(-${slide * 100}%)` }}>
            {slides.map((s, i) => (
              <div key={s.image} className="hero-banner-slide">
                <img
                  src={s.image}
                  alt={s.caption}
                  className="hero-banner-image"
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                  onError={() => setFailed((urls) => new Set(urls).add(s.image))}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="hero-banner-caption-bar">
          <div className="hero-banner-caption-inner">
            <div className="hero-banner-caption-copy">
              <span className="t-label muted">{CLUB_LINE}</span>
              <p>{slides[slide].caption}</p>
            </div>
            {count > 1 && (
              <div className="hero-banner-controls">
                <div className="hero-banner-dots" role="tablist" aria-label="Slides">
                  {slides.map((s, i) => (
                    <button
                      key={s.image}
                      type="button"
                      role="tab"
                      aria-selected={i === slide}
                      aria-label={`Slide ${i + 1}: ${s.caption}`}
                      onClick={() => go(i)}
                      className="hero-banner-dot"
                    />
                  ))}
                </div>
                <span className="t-data hero-banner-counter">
                  {String(slide + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                </span>
                <div className="hero-banner-arrows">
                  <button type="button" aria-label="Previous slide" className="hero-banner-arrow" onClick={() => go(slide - 1)}>←</button>
                  <button type="button" aria-label="Next slide" className="hero-banner-arrow" onClick={() => go(slide + 1)}>→</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
