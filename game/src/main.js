// BotArena entry point: the five screens (arena, replay, leaderboard,
// version comparison, developer page) over one deterministic engine, with
// a shared roster of built-in plus session-registered custom bots. The
// ?shot= parameter opens a screen in a fixed, seeded state so screenshots
// are real captures of the running app, reproducible from the URL alone.

import { BUILT_IN_BOTS } from "./bots.js";
import { listCustomBots } from "./bot-interface.js";
import { createArenaState, renderArenaScreen } from "./arena-screen.js";
import { createReplayState, renderReplayScreen } from "./replay-screen.js";
import { createLeaderboardState, renderLeaderboardScreen } from "./leaderboard-screen.js";
import { createCompareState, renderCompareScreen } from "./compare-screen.js";
import { createDeveloperState, renderDeveloperScreen } from "./developer-screen.js";
import { el } from "./ui.js";

const SCREENS = [
  { id: "arena", label: "⚔ Arena" },
  { id: "replay", label: "⏪ Replay" },
  { id: "leaderboard", label: "🏆 Leaderboard" },
  { id: "compare", label: "⇄ Version comparison" },
  { id: "developer", label: "</> Developer" },
];

const params = new URLSearchParams(location.search);
const shotSeed = params.get("seed") || "20261226";

const app = {
  screen: "arena",
  arena: createArenaState("taktik", "sprint", shotSeed),
  replay: createReplayState("taktik", "sprint", shotSeed),
  leaderboard: createLeaderboardState(shotSeed),
  compare: createCompareState("taktik", "marge", ["sprint", "kalkuel", "wache"], shotSeed),
  developer: createDeveloperState(),
};

/** Fixed opening states for screenshots: real screens, seeded duels. */
function applyShotPreset(shot) {
  if (shot === "arena") {
    app.screen = "arena";
    app.arena.playingIndex = 0;
    app.arena.cursor = 17;
  } else if (shot === "replay") {
    app.screen = "replay";
    app.replay.playingIndex = 1;
    app.replay.cursor = 17;
  } else if (shot === "leaderboard") {
    app.screen = "leaderboard";
  } else if (shot === "compare") {
    app.screen = "compare";
  } else if (shot === "developer") {
    app.screen = "developer";
  }
}
applyShotPreset(params.get("shot"));

const ctx = {
  allBots: () => [...BUILT_IN_BOTS, ...listCustomBots()],
  refreshRoster: () => {},
  openReplay: (log, playingIndex, cursor) => {
    app.replay.botAId = log.bots[0];
    app.replay.botBId = log.bots[1];
    app.replay.seed = log.seed;
    app.replay.importedLog = null;
    app.replay.playingIndex = playingIndex;
    app.replay.cursor = cursor;
    app.screen = "replay";
    render();
  },
  openImportedReplay: (log) => {
    app.replay.importedLog = log;
    app.replay.botAId = log.bots[0];
    app.replay.botBId = log.bots[1];
    app.replay.seed = log.seed;
    app.replay.playingIndex = 0;
    app.replay.cursor = 1;
    app.screen = "replay";
    render();
  },
};

function renderHeader() {
  return el("header", { class: "app-header" }, [
    el("div", { class: "app-title-block" }, [
      el("h1", { class: "app-title", text: "BotArena" }),
      el("p", {
        class: "app-subtitle",
        text: "A replayable sealed-bid duel arena for autonomous bots — 30 delivery orders, played twice with seats swapped.",
      }),
    ]),
    el("nav", { class: "screen-nav" }, SCREENS.map((screen) =>
      el("button", {
        class: "nav-tab" + (app.screen === screen.id ? " nav-tab-active" : ""),
        text: screen.label,
        onclick: () => { app.screen = screen.id; render(); },
      }))),
  ]);
}

function renderRulesStrip() {
  const rules = [
    "30 orders, sizes 1–5, ceilings 8–28",
    "24 capacity per bot, per playing",
    "Cost 3 points per capacity unit",
    "Hidden integer bid or pass",
    "Valid: above cost, ≤ ceiling, capacity to serve",
    "Lowest valid bid wins · equal bids → seat A",
    "Winner earns bid − cost",
    "Same sequence twice, seats swapped · higher total wins",
  ];
  return el("div", { class: "rules-strip" }, rules.map((rule) =>
    el("span", { class: "rule-chip", text: rule })));
}

function renderFooter() {
  return el("footer", { class: "app-footer" }, [
    el("span", {
      text: "Deterministic by design: the seed deals the orders, every bot is a pure function of the visible " +
        "state (Zufall-fix rolls dice seeded by the duel seed), and each duel log carries a short hash. " +
        "No network, no accounts, no tracking — the whole arena runs from these files.",
    }),
  ]);
}

function render() {
  const root = document.getElementById("app");
  const screenRoot = el("main", { class: "screen-root" });
  root.replaceChildren(renderHeader(), renderRulesStrip(), screenRoot, renderFooter());
  if (app.screen === "arena") renderArenaScreen(screenRoot, app.arena, ctx);
  else if (app.screen === "replay") renderReplayScreen(screenRoot, app.replay, ctx);
  else if (app.screen === "leaderboard") renderLeaderboardScreen(screenRoot, app.leaderboard, ctx);
  else if (app.screen === "compare") renderCompareScreen(screenRoot, app.compare, ctx);
  else renderDeveloperScreen(screenRoot, app.developer, ctx);
}

render();
