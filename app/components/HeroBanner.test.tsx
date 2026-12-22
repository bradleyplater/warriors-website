// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DATA_BASE_URL } from "../data/client";
import type { HomeSlide } from "../data/types";
import { FALLBACK_SLIDE } from "../helpers/hero-slides";
import { HeroBanner, HeroBannerFrame } from "./HeroBanner";

const CSS = readFileSync(join(process.cwd(), "app", "components", "HeroBanner.css"), "utf-8");

const slide = (name: string): HomeSlide => ({ key: `home/slides/${name}.webp`, caption: `Caption ${name}` });
const url = (name: string) => `${DATA_BASE_URL}/home/slides/${name}.webp`;

let root: Root;
let container: HTMLElement;

function render(slides: HomeSlide[]) {
  act(() => root.render(<HeroBanner published={slides} />));
}
const images = () => [...container.querySelectorAll("img")];
const sources = () => images().map((img) => img.getAttribute("src"));
const caption = () => container.querySelector(".hero-banner-caption-copy p")?.textContent;
const counter = () => container.querySelector(".hero-banner-counter")?.textContent;
const click = (label: string) =>
  act(() => container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click());
const failToLoad = (src: string) =>
  act(() => {
    images().find((img) => img.getAttribute("src") === src)!.dispatchEvent(new Event("error"));
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.useFakeTimers();
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("HeroBanner", () => {
  it("shows the published slides in order, from the CDN, captioned", () => {
    render([slide("a"), slide("b"), slide("c")]);

    expect(sources()).toEqual([url("a"), url("b"), url("c")]);
    expect(images().map((img) => img.alt)).toEqual(["Caption a", "Caption b", "Caption c"]);
    expect(caption()).toBe("Caption a");
    expect(counter()).toBe("01 / 03");
  });

  it("moves with the arrows, wrapping round, and by itself", () => {
    render([slide("a"), slide("b")]);
    click("Previous slide");
    expect(caption()).toBe("Caption b");
    click("Next slide");
    expect(caption()).toBe("Caption a");
    act(() => vi.advanceTimersByTime(5000));
    expect(caption()).toBe("Caption b");
  });

  it("shows a single slide without controls or autoplay", () => {
    render([slide("a")]);

    expect(caption()).toBe("Caption a");
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(counter()).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows the squad photo when nothing is published", () => {
    render([]);

    expect(sources()).toEqual([FALLBACK_SLIDE.image]);
    expect(caption()).toBe("The 2025/26 squad");
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("drops a slide whose photo fails to load, even while it's showing", () => {
    render([slide("a"), slide("b"), slide("c")]);
    click("Previous slide");
    failToLoad(url("c"));

    expect(sources()).toEqual([url("a"), url("b")]);
    expect(caption()).toBe("Caption a");
    expect(counter()).toBe("01 / 02");
  });

  it("falls back to the squad photo when every photo fails", () => {
    render([slide("a"), slide("b")]);
    failToLoad(url("a"));
    failToLoad(url("b"));

    expect(sources()).toEqual([FALLBACK_SLIDE.image]);
  });

  it("has the squad photo on disk", () => {
    expect(existsSync(join(process.cwd(), "public", FALLBACK_SLIDE.image))).toBe(true);
  });

  it("shows no photo in the loading frame", () => {
    act(() => root.render(<HeroBannerFrame />));

    expect(images()).toEqual([]);
    expect(container.querySelector(".hero-banner-viewport")).not.toBeNull();
  });
});

describe("hero image sizing", () => {
  // Guards the fix for photos being cropped (heads cut off) and upscaled (blurry).
  it("uses object-fit: scale-down so photos are never cropped or upscaled", () => {
    expect(CSS).toMatch(/\.hero-banner-image\s*\{[^}]*object-fit:\s*scale-down/);
  });

  it("never falls back to object-fit: cover, which crops the photo", () => {
    expect(CSS).not.toMatch(/\.hero-banner-image\s*\{[^}]*object-fit:\s*cover/);
    expect(CSS).not.toMatch(/\.hero-banner-slide\s*\{[^}]*background-size:\s*cover/);
  });
});
