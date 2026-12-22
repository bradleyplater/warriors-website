/**
 * The CDN URL of a player's photo, or undefined when they have none (the
 * page then shows the silhouette). The portal publishes the photo as an S3
 * key in players.json, like opponent logos and game photos.
 */
export function playerPhotoUrl(
  player: { photo?: string },
  assetUrl: (key: string) => string,
): string | undefined {
  return player.photo ? assetUrl(player.photo) : undefined;
}
