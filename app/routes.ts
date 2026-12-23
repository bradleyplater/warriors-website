import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("schedule", "routes/schedule.tsx"),
  route("results", "routes/results.tsx"),
  route("roster", "routes/roster.tsx"),
  route("roster/:playerId", "routes/player.tsx"),
  route("results/:gameId", "routes/game.tsx"),
  route("stats", "routes/stats.tsx"),
  route("team-stats", "routes/team-stats.tsx"),
  route("records", "routes/records.tsx"),
  route("awards", "routes/awards.tsx", { id: "awards" }),
  route("awards/:season", "routes/awards.tsx", { id: "awards-season" }),
  route("history", "routes/history.tsx"),
  route("live", "routes/live.tsx"),
] satisfies RouteConfig;
