// The developer interface: how a bot is written, how a custom bot joins the
// roster, and how a full duel log leaves and re-enters the arena as JSON.
//
// A bot is a small module with one job. In code it looks like this:
//
//   export const myBot = {
//     id: "my-bot",
//     name: "My Bot",
//     createBidFunction(seed, seat) {
//       return function bid(state) {
//         // state: { orderNumber, ordersLeft, size, ceiling, cost,
//         //          costPerUnit, capacity, score, seat }
//         // Return an integer bid, or null to pass.
//         if (state.capacity < state.size) return null;
//         return state.cost + 2 <= state.ceiling ? state.cost + 2 : null;
//       };
//     },
//   };
//
// The engine calls createBidFunction once per playing (so a seeded bot can
// seed its PRNG from the duel seed and stay replayable), then calls the bid
// function once per order with only the visible state: the order size, the
// price ceiling, the bot's own remaining capacity, its own score, the order
// number and the orders left. The opponent's capacity and bid stay hidden
// until the order is settled. A bid counts only when it is an integer above
// cost (3 points per capacity unit), at or below the ceiling, and the bot
// has the capacity; anything else is treated as no valid bid.
//
// On the developer screen the same interface is offered without code: name
// a bot, set its markup per order size, a minimum margin it insists on, and
// a late-duel markup, and it joins the roster everywhere (arena, replay,
// leaderboard, comparison) for the rest of the session.

import { duelLogHash, LOG_VERSION, ORDERS_PER_DUEL } from "./engine.js";

/** The example bot source shown on the developer screen and in the README. */
export const BOT_INTERFACE_EXAMPLE = [
  "export const myBot = {",
  '  id: "my-bot",',
  '  name: "My Bot",',
  "  createBidFunction(seed, seat) {",
  "    return function bid(state) {",
  "      // state.size       capacity units this order needs (1-5)",
  "      // state.ceiling    most the order pays (8-28 points)",
  "      // state.cost       3 * size: a valid bid is above this",
  "      // state.capacity   your remaining capacity (starts at 24)",
  "      // state.ordersLeft orders still to come, this one included",
  "      // state.score      your points so far in this playing",
  "      // state.seat       \"A\" or \"B\" (seat A wins equal bids)",
  "      if (state.capacity < state.size) return null; // pass",
  "      const wanted = state.cost + 2;",
  "      return wanted <= state.ceiling ? wanted : null;",
  "    };",
  "  },",
  "};",
].join("\n");

/** Custom bots registered this session, keyed by id. */
const customBots = new Map();

/**
 * Build a real bot from the developer screen's spec: a markup over cost for
 * each order size 1-5, a minimum margin below which it passes, and an
 * optional late-duel markup once few orders remain.
 */
export function createBotFromSpec(spec) {
  const name = String(spec.name || "Custom bot").trim() || "Custom bot";
  const id = "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const markupBySize = [1, 2, 3, 4, 5].map((size) => {
    const value = Number(spec.markupBySize && spec.markupBySize[size]);
    return Number.isInteger(value) && value >= 1 && value <= 20 ? value : 2;
  });
  const minMargin = Number.isInteger(spec.minMargin) ? Math.max(0, Math.min(20, spec.minMargin)) : 1;
  const lateMarkup = Number.isInteger(spec.lateMarkup) ? Math.max(1, Math.min(20, spec.lateMarkup)) : null;
  const lateFromOrdersLeft = Number.isInteger(spec.lateFromOrdersLeft)
    ? Math.max(1, Math.min(ORDERS_PER_DUEL, spec.lateFromOrdersLeft))
    : 6;
  return {
    id,
    name,
    tagline: "Your bot, built on the developer screen.",
    strategy:
      name + " bids cost + " + markupBySize.join("/") + " for order sizes 1-5, " +
      "passes when the ceiling leaves under " + minMargin + " points of margin" +
      (lateMarkup === null
        ? "."
        : ", and switches to cost + " + lateMarkup + " for the last " + lateFromOrdersLeft + " orders."),
    spec: { name, markupBySize: { 1: markupBySize[0], 2: markupBySize[1], 3: markupBySize[2], 4: markupBySize[3], 5: markupBySize[4] }, minMargin, lateMarkup, lateFromOrdersLeft },
    createBidFunction() {
      return function customBid(state) {
        if (state.capacity < state.size) return null;
        if (state.ceiling - state.cost < minMargin) return null;
        const markup = lateMarkup !== null && state.ordersLeft <= lateFromOrdersLeft
          ? lateMarkup
          : markupBySize[state.size - 1];
        const wanted = state.cost + markup;
        if (wanted > state.ceiling) return state.cost + 1 <= state.ceiling ? state.cost + 1 : null;
        return wanted;
      };
    },
  };
}

/** Register a custom bot so every screen can pick it. Returns the bot. */
export function registerCustomBot(spec) {
  const bot = createBotFromSpec(spec);
  customBots.set(bot.id, bot);
  return bot;
}

/** Every custom bot registered this session. */
export function listCustomBots() {
  return [...customBots.values()];
}

/** Serialise a full duel log to JSON text (the export format). */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/**
 * Parse and verify an exported duel log. The hash is recomputed from the
 * log's contents, so a tampered or truncated log is refused with the
 * reason instead of being replayed as if it were real.
 */
export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    return { ok: false, error: "That is not JSON. Paste a duel log exported from BotArena." };
  }
  if (!log || typeof log !== "object") return { ok: false, error: "The log is not an object." };
  if (log.version !== LOG_VERSION) return { ok: false, error: "Unsupported log version: " + String(log.version) + "." };
  if (typeof log.seed !== "string" || !Array.isArray(log.bots) || log.bots.length !== 2) {
    return { ok: false, error: "The log is missing its seed or its two bots." };
  }
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL) {
    return { ok: false, error: "A duel has exactly " + ORDERS_PER_DUEL + " orders; this log does not." };
  }
  if (!Array.isArray(log.playings) || log.playings.length !== 2) {
    return { ok: false, error: "A duel is played twice with seats swapped; this log has no second playing." };
  }
  for (const playing of log.playings) {
    if (!playing || !Array.isArray(playing.events) || playing.events.length !== ORDERS_PER_DUEL) {
      return { ok: false, error: "Each playing must settle all " + ORDERS_PER_DUEL + " orders." };
    }
  }
  const recomputed = duelLogHash(log);
  if (log.hash !== recomputed) {
    return { ok: false, error: "Hash mismatch: the log says #" + String(log.hash) + " but its contents hash to #" + recomputed + ". It was edited or truncated." };
  }
  return { ok: true, log };
}
