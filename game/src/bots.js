// The built-in bots. Each one is a factory: createBidFunction(seed, seat)
// returns the bid function the engine calls once per order with the visible
// state ({ orderNumber, ordersLeft, size, ceiling, cost, capacity, score,
// seat }). A bid function returns an integer bid, or null to pass. Five of
// the six are pure functions of that state; Zufall-fix draws from a PRNG
// seeded by the duel seed, so it is just as replayable as the others.
//
// The six temperaments are deliberately far apart, because the duel rewards
// opposite things at once: the lowest valid bid wins, but the winner only
// earns bid minus cost, and 24 capacity over 30 orders means nobody can
// take everything. Sprint buys volume at one point of margin, Marge holds
// out for margin, Taktik prices its remaining capacity against the orders
// left, Kalkül prices profit per capacity unit, Wache waits for fat orders,
// and Zufall-fix rolls seeded dice.

import { hashSeed, mulberry32 } from "./engine.js";

/** Clamp a wanted bid into the valid window, or pass when there is none. */
function bidWithinRules(state, wanted) {
  if (state.capacity < state.size) return null;
  const lowestValid = state.cost + 1;
  if (lowestValid > state.ceiling) return null;
  return Math.max(lowestValid, Math.min(state.ceiling, wanted));
}

/** Margin on offer if this order were won at the ceiling. */
function marginOnOffer(state) {
  return state.ceiling - state.cost;
}

export const sprintBot = {
  id: "sprint",
  name: "Sprint",
  tagline: "Lowest valid bid, every time. Volume over margin.",
  strategy:
    "Sprint bids cost + 1 on every order it can serve. No valid bid can beat " +
    "that, so Sprint takes every order until its 24 capacity runs out; the " +
    "bet is that eight to twelve one-point wins beat a few fat ones, and " +
    "that the opponent wastes capacity answering. Its weakness is the tail: " +
    "once Sprint is empty, the last orders are free for whoever saved room.",
  createBidFunction() {
    return function sprintBid(state) {
      return bidWithinRules(state, state.cost + 1);
    };
  },
};

export const margeBot = {
  id: "marge",
  name: "Marge",
  tagline: "Holds out for margin; passes on thin orders.",
  strategy:
    "Marge only bids when the ceiling leaves at least five points of margin, " +
    "and then bids cost + 6 (capped at the ceiling). Against a volume bot " +
    "she loses the cheap orders on purpose and keeps all 24 capacity for " +
    "the orders worth having; against a cautious bot her six points are " +
    "still low enough to win. She starves when the seed deals thin ceilings.",
  createBidFunction() {
    return function margeBid(state) {
      if (marginOnOffer(state) < 5) return null;
      return bidWithinRules(state, state.cost + 6);
    };
  },
};

export const taktikBot = {
  id: "taktik",
  name: "Taktik",
  tagline: "Prices remaining capacity against the orders left.",
  strategy:
    "Taktik compares its capacity with the orders still to come. Early, " +
    "with more orders than capacity, it is picky and bids cost + 3 only on " +
    "orders with real margin. As the duel runs down, unsold capacity is " +
    "worthless, so the markup falls to cost + 1 and every servable order " +
    "is worth taking. The same bot is cautious in order 3 and a sprinter " +
    "in order 27, which is the whole point of the duel's shape.",
  createBidFunction() {
    return function taktikBid(state) {
      if (state.capacity < state.size) return null;
      const ordersAfterThis = state.ordersLeft - 1;
      const capacityAfterWin = state.capacity - state.size;
      // Can the remaining capacity still serve a fair share of what is left?
      const scarce = capacityAfterWin < ordersAfterThis * 1.6;
      const late = state.ordersLeft <= 6;
      if (late && state.capacity >= state.size) {
        return bidWithinRules(state, state.cost + 1);
      }
      if (scarce && marginOnOffer(state) < 2) return null;
      const markup = scarce ? 3 : 2;
      if (!scarce && marginOnOffer(state) >= 2) return bidWithinRules(state, state.cost + 2);
      if (marginOnOffer(state) < markup) return bidWithinRules(state, state.cost + 1);
      return bidWithinRules(state, state.cost + markup);
    };
  },
};

export const zufallFixBot = {
  id: "zufall-fix",
  name: "Zufall-fix",
  tagline: "Seeded dice: random markup, occasional pass. Still replayable.",
  strategy:
    "Zufall-fix rolls a PRNG seeded from the duel seed and its seat, so the " +
    "same seed always deals it the same dice. It passes about one order in " +
    "ten and otherwise bids cost + 1 to cost + 8 at random. It is the " +
    "control group: any bot that cannot beat seeded dice over both " +
    "playings is not really pricing anything.",
  createBidFunction(seed, seat) {
    const random = mulberry32(hashSeed("zufall-fix:" + String(seed) + ":" + seat));
    return function zufallFixBid(state) {
      const roll = random();
      if (roll < 0.1) return null;
      const markup = 1 + Math.floor(random() * 8);
      return bidWithinRules(state, state.cost + markup);
    };
  },
};

export const kalkuelBot = {
  id: "kalkuel",
  name: "Kalkül",
  tagline: "Profit per capacity unit is the only number that matters.",
  strategy:
    "Kalkül treats capacity as the scarce currency and asks what each unit " +
    "earns. Big orders spread a small markup over more units, so it bids " +
    "cost + 1 on size 4-5 and demands cost + 3 on size 1, where one unit " +
    "must carry the whole margin. It passes size-1 orders whose ceiling " +
    "cannot pay three points, saving the unit for a better rate.",
  createBidFunction() {
    return function kalkuelBid(state) {
      if (state.size === 1 && marginOnOffer(state) < 3) return null;
      const markup = state.size >= 4 ? 1 : state.size === 3 ? 2 : 3;
      return bidWithinRules(state, state.cost + markup);
    };
  },
};

export const wacheBot = {
  id: "wache",
  name: "Wache",
  tagline: "Waits at the gate for fat orders, then strikes at cost + 3.",
  strategy:
    "Wache passes everything whose ceiling leaves under seven points of " +
    "margin, however cheap the order looks. When a fat order finally " +
    "comes it bids cost + 3: low enough to beat margin hunters, high " +
    "enough to bank real points, and it still holds nearly all of its 24 " +
    "capacity for the next one. A thin seed leaves Wache rich and scoreless.",
  createBidFunction() {
    return function wacheBid(state) {
      if (marginOnOffer(state) < 7) return null;
      return bidWithinRules(state, state.cost + 3);
    };
  },
};

/** Every built-in bot, in roster order. */
export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, kalkuelBot, wacheBot];

/** Look a built-in bot up by id; returns undefined for unknown ids. */
export function botById(id) {
  return BUILT_IN_BOTS.find((bot) => bot.id === id);
}

/** Display name for a bot id, falling back to the id itself. */
export function botName(id) {
  const bot = botById(id);
  return bot ? bot.name : String(id);
}
