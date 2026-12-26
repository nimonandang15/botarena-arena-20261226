// Screen 5, the developer page: the bot interface in full, a builder that
// turns markup settings into a real roster bot, every built-in bot's
// strategy notes, and JSON export/import of a complete duel log. The
// export is the exact log object the engine produced, hash included; the
// import re-hashes what it was given and refuses anything edited, then
// opens the verified log in the replay.

import { playDuel } from "./engine.js";
import { BUILT_IN_BOTS, botName } from "./bots.js";
import { BOT_INTERFACE_EXAMPLE, registerCustomBot, listCustomBots, exportDuelLogJson, importDuelLogJson } from "./bot-interface.js";
import { el, botSelect, seedInput } from "./ui.js";

/** Developer-screen state: builder fields plus the export/import boxes. */
export function createDeveloperState() {
  return {
    botName: "Sprint-2",
    markupBySize: { 1: 2, 2: 2, 3: 1, 4: 1, 5: 1 },
    minMargin: 2,
    lateMarkup: 1,
    exportBotAId: "taktik",
    exportBotBId: "sprint",
    exportSeed: "20261226",
    importText: "",
    notice: "",
  };
}

function numberField(label, value, min, max, onChange) {
  return el("label", { class: "field" }, [
    el("span", { class: "field-label", text: label }),
    el("input", {
      class: "number-input",
      type: "number",
      min: String(min),
      max: String(max),
      value: String(value),
      onchange: (event) => onChange(Number(event.target.value)),
    }),
  ]);
}

/** Render the developer screen into `root`. */
export function renderDeveloperScreen(root, state, ctx) {
  const bots = ctx.allBots();
  const rerender = () => renderDeveloperScreen(root, state, ctx);
  const exportBotA = bots.find((b) => b.id === state.exportBotAId) || bots[0];
  const exportBotB = bots.find((b) => b.id === state.exportBotBId) || bots[1];
  const exportLog = playDuel(exportBotA, exportBotB, state.exportSeed);
  const exportText = exportDuelLogJson(exportLog);

  const interfaceSection = el("div", { class: "dev-card" }, [
    el("h3", { text: "The bot interface" }),
    el("p", {
      text: "A bot is a module with createBidFunction(seed, seat), called once per playing, " +
        "returning bid(state), called once per order. The state carries only what a bot may see: " +
        "the order size (1-5), the price ceiling (8-28), the cost (3 × size), its own remaining " +
        "capacity (24 at the start of each playing), its own score, the order number, the orders " +
        "left, and its seat. Return an integer bid or null to pass. A bid is valid only above cost, " +
        "at or below the ceiling, with capacity to serve the order; the lowest valid bid wins and " +
        "equal bids go to seat A. Seed any randomness from the duel seed, like Zufall-fix does, and " +
        "your bot stays exactly replayable.",
    }),
    el("pre", { class: "code-block", text: BOT_INTERFACE_EXAMPLE }),
    el("p", {
      class: "muted",
      text: "To add a bot in code: drop a module like the one above into game/src/, import it in " +
        "bots.js and add it to BUILT_IN_BOTS. It then appears on every screen. Or build one below, no code needed.",
    }),
  ]);

  const builderSection = el("div", { class: "dev-card" }, [
    el("h3", { text: "Build your own bot (joins the roster immediately)" }),
    el("div", { class: "builder-grid" }, [
      el("label", { class: "field" }, [
        el("span", { class: "field-label", text: "Bot name" }),
        el("input", {
          class: "seed-input",
          type: "text",
          value: state.botName,
          onchange: (event) => { state.botName = event.target.value; },
        }),
      ]),
      ...[1, 2, 3, 4, 5].map((size) =>
        numberField("Markup, size " + size, state.markupBySize[size], 1, 20, (value) => {
          state.markupBySize[size] = value;
        })),
      numberField("Pass below margin", state.minMargin, 0, 20, (value) => { state.minMargin = value; }),
      numberField("Late-duel markup (last 6 orders)", state.lateMarkup, 1, 20, (value) => { state.lateMarkup = value; }),
    ]),
    el("button", {
      class: "btn btn-primary",
      text: "Register bot in the roster",
      onclick: () => {
        const bot = registerCustomBot({
          name: state.botName,
          markupBySize: state.markupBySize,
          minMargin: state.minMargin,
          lateMarkup: state.lateMarkup,
          lateFromOrdersLeft: 6,
        });
        state.notice = bot.name + " registered as " + bot.id + ". It is now selectable in the arena, " +
          "the leaderboard, and the version comparison — compare it against its parent to see if the tweak pays.";
        ctx.refreshRoster();
        rerender();
      },
    }),
    listCustomBots().length > 0
      ? el("p", { class: "muted", text: "Registered this session: " + listCustomBots().map((b) => b.name).join(", ") + "." })
      : null,
  ]);

  const rosterSection = el("div", { class: "dev-card" }, [
    el("h3", { text: "The built-in roster and how each bot thinks" }),
    el("div", { class: "roster-grid" }, BUILT_IN_BOTS.map((bot) =>
      el("div", { class: "roster-card" }, [
        el("div", { class: "roster-name", text: bot.name }),
        el("div", { class: "roster-tag", text: bot.tagline }),
        el("p", { class: "roster-strategy", text: bot.strategy }),
      ]))),
  ]);

  const exportSection = el("div", { class: "dev-card" }, [
    el("h3", { text: "Export a duel log as JSON" }),
    el("div", { class: "controls-bar" }, [
      botSelect("Bot A", bots, state.exportBotAId, (id) => { state.exportBotAId = id; rerender(); }),
      el("span", { class: "versus", text: "vs" }),
      botSelect("Bot B", bots, state.exportBotBId, (id) => { state.exportBotBId = id; rerender(); }),
      seedInput("Seed", state.exportSeed, (seed) => { state.exportSeed = seed; rerender(); }),
      el("span", {
        class: "controls-note",
        text: botName(exportLog.bots[0]) + " " + exportLog.totals[exportLog.bots[0]] + " — " +
          exportLog.totals[exportLog.bots[1]] + " " + botName(exportLog.bots[1]) + " · log #" + exportLog.hash,
      }),
    ]),
    el("textarea", { class: "json-box", readonly: "readonly", rows: "10", text: exportText }),
    el("div", { class: "transport" }, [
      el("button", {
        class: "btn",
        text: "Copy JSON",
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(exportText);
            state.notice = "Duel log copied: seed " + exportLog.seed + ", hash #" + exportLog.hash + ".";
          } catch {
            state.notice = "Clipboard unavailable here; select the JSON above and copy it manually.";
          }
          rerender();
        },
      }),
      el("button", {
        class: "btn",
        text: "Download .json",
        onclick: () => {
          const blob = new Blob([exportText], { type: "application/json" });
          const link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = "botarena-" + exportLog.bots.join("-vs-") + "-seed-" + exportLog.seed + ".json";
          link.click();
          URL.revokeObjectURL(link.href);
        },
      }),
    ]),
  ]);

  const importSection = el("div", { class: "dev-card" }, [
    el("h3", { text: "Import a duel log" }),
    el("p", {
      class: "muted",
      text: "Paste an exported log. Its hash is recomputed from its contents before anything is shown, " +
        "so an edited or truncated log is refused with the reason.",
    }),
    el("textarea", {
      class: "json-box",
      rows: "6",
      placeholder: "Paste duel log JSON here…",
      onchange: (event) => { state.importText = event.target.value; },
    }, [state.importText]),
    el("button", {
      class: "btn btn-primary",
      text: "Verify and open in replay",
      onclick: () => {
        const result = importDuelLogJson(state.importText);
        if (!result.ok) {
          state.notice = "Import refused: " + result.error;
          rerender();
          return;
        }
        ctx.openImportedReplay(result.log);
      },
    }),
  ]);

  root.replaceChildren(
    el("section", { class: "screen developer-screen" }, [
      el("h2", { class: "screen-title", text: "Developer page" }),
      state.notice ? el("p", { class: "notice-line", text: state.notice }) : null,
      interfaceSection,
      builderSection,
      exportSection,
      importSection,
      rosterSection,
    ]),
  );
}
