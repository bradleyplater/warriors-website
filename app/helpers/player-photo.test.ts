import { describe, expect, it } from "vitest";
import { assetUrl, DATA_BASE_URL } from "../data/client";
import { playerPhotoUrl } from "./player-photo";

describe("playerPhotoUrl", () => {
  it("resolves a published photo key through the CDN", () => {
    expect(
      playerPhotoUrl({ photo: "players/PLR026982/photo-1761500000000.webp" }, assetUrl),
    ).toBe(`${DATA_BASE_URL}/players/PLR026982/photo-1761500000000.webp`);
  });

  it("is undefined for a player without a photo, so the silhouette shows", () => {
    expect(playerPhotoUrl({}, assetUrl)).toBeUndefined();
  });
});
