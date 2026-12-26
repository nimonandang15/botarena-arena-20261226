// BotArena duel engine: the sealed-bid delivery duel, exactly as briefed.
//
// A duel is one sequence of exactly 30 delivery orders, played twice with
// the bots' seats swapped. Every order needs 1-5 capacity units and pays at
// most a price ceiling of 8-28 points. Each bot starts each playing with 24
// capacity units. For every order both bots see the order size, the price
// ceiling and their own remaining capacity, then submit a hidden integer
// bid or pass. A bid is valid only when it is above the bot's cost of 3
// points per capacity unit, at or below the ceiling, and the bot still has
// enough capacity. The lowest valid bid wins the order; equal bids go to
// the fixed seat priority (seat A, the left seat, always). The winner
// spends the capacity and earns bid minus cost. An order nobody bids on
// validly goes to nobody. The higher total over both playings wins the
// duel; equal totals are a draw.
//
// Everything here is deterministic: the order sequence comes from the seed
// alone, every built-in bot is a pure function of the visible state (the
// seeded bot draws from a PRNG seeded by the duel seed), and the duel log
// carries a short hash so a replay can prove it is the same duel.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const MIN_ORDER_SIZE = 1;
export const MAX_ORDER_SIZE = 5;
export const MIN_CEILING = 8;
export const MAX_CEILING = 28;
export const SEAT_PRIORITY = "A"; // fixed: on equal bids seat A wins the order
export const LOG_VERSION = 1;

/** FNV-1a over the seed text, so any seed string maps to one uint32. */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a tiny deterministic PRNG, identical in every browser. */
export function mulberry32(state) {
  let a = state >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The 30 orders of a duel, from the seed alone. Sizes run 1-5; ceilings run
 * 8-28 and are dealt around the order's cost, so most orders carry a real
 * margin, a few are fat, and a large order with a low ceiling can leave no
 * valid bid at all (it then goes to nobody, as the rules provide).
 */
export function generateOrders(seed) {
  const random = mulberry32(hashSeed("botarena-orders:" + String(seed)));
  const orders = [];
  for (let n = 0; n < ORDERS_PER_DUEL; n++) {
    const size = MIN_ORDER_SIZE + Math.floor(random() * (MAX_ORDER_SIZE - MIN_ORDER_SIZE + 1));
    const cost = COST_PER_UNIT * size;
    const margin = Math.floor(Math.pow(random(), 1.25) * 17) - 2; // -2 .. 14
    const ceiling = Math.max(MIN_CEILING, Math.min(MAX_CEILING, cost + margin));
    orders.push({ n: n + 1, size, ceiling, cost });
  }
  return orders;
}

/** Why a bid is or is not valid, in the rules' own terms. */
export function validateBid(bid, order, capacity) {
  if (bid === null || bid === undefined) return { valid: false, passed: true, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, passed: false, reason: "not an integer bid" };
  if (capacity < order.size) return { valid: false, passed: false, reason: "not enough capacity left" };
  if (bid <= order.cost) return { valid: false, passed: false, reason: "bid is not above cost " + order.cost };
  if (bid > order.ceiling) return { valid: false, passed: false, reason: "bid is above the ceiling " + order.ceiling };
  return { valid: true, passed: false, reason: "valid bid" };
}

/** The visible state one bot is handed for one order: nothing hidden leaks. */
export function visibleStateFor(order, seat, capacity, score) {
  return {
    orderNumber: order.n,
    ordersLeft: ORDERS_PER_DUEL - order.n + 1,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    costPerUnit: COST_PER_UNIT,
    capacity,
    score,
    seat,
  };
}

/**
 * One playing of the sequence: botInSeatA and botInSeatB are bid functions
 * (state) -> integer bid or null for pass. Returns every order's event.
 */
export function playPlaying(orders, botInSeatA, botInSeatB) {
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const events = [];
  for (const order of orders) {
    const bidA = botInSeatA(visibleStateFor(order, "A", capacity.A, score.A));
    const bidB = botInSeatB(visibleStateFor(order, "B", capacity.B, score.B));
    const checkA = validateBid(bidA, order, capacity.A);
    const checkB = validateBid(bidB, order, capacity.B);
    let winnerSeat = null;
    let tieBroken = false;
    if (checkA.valid && checkB.valid) {
      if (bidA < bidB) winnerSeat = "A";
      else if (bidB < bidA) winnerSeat = "B";
      else {
        winnerSeat = SEAT_PRIORITY;
        tieBroken = true;
      }
    } else if (checkA.valid) winnerSeat = "A";
    else if (checkB.valid) winnerSeat = "B";
    let profit = 0;
    if (winnerSeat !== null) {
      const winningBid = winnerSeat === "A" ? bidA : bidB;
      profit = winningBid - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    events.push({
      n: order.n,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids: { A: bidA ?? null, B: bidB ?? null },
      valid: { A: checkA.valid, B: checkB.valid },
      bidReasons: { A: checkA.reason, B: checkB.reason },
      winnerSeat,
      tieBroken,
      profit,
      capacityAfter: { A: capacity.A, B: capacity.B },
      scoreAfter: { A: score.A, B: score.B },
    });
  }
  return { events, score: { A: score.A, B: score.B }, capacityLeft: { A: capacity.A, B: capacity.B } };
}

/**
 * A full duel between two bot definitions ({ id, createBidFunction(seed,
 * seat) }). The same 30 orders are played twice, seats swapped, each bot
 * back at 24 capacity. The returned log is the whole duel, hash included.
 */
export function playDuel(botOne, botTwo, seed) {
  const orders = generateOrders(seed);
  const first = playPlaying(
    orders,
    botOne.createBidFunction(seed, "A"),
    botTwo.createBidFunction(seed, "B"),
  );
  const second = playPlaying(
    orders,
    botTwo.createBidFunction(seed, "A"),
    botOne.createBidFunction(seed, "B"),
  );
  const totals = {
    [botOne.id]: first.score.A + second.score.B,
    [botTwo.id]: first.score.B + second.score.A,
  };
  const winnerId =
    totals[botOne.id] > totals[botTwo.id] ? botOne.id
    : totals[botTwo.id] > totals[botOne.id] ? botTwo.id
    : null;
  const log = {
    version: LOG_VERSION,
    seed: String(seed),
    bots: [botOne.id, botTwo.id],
    seatPriority: SEAT_PRIORITY,
    orders,
    playings: [
      { seats: { A: botOne.id, B: botTwo.id }, events: first.events, score: first.score, capacityLeft: first.capacityLeft },
      { seats: { A: botTwo.id, B: botOne.id }, events: second.events, score: second.score, capacityLeft: second.capacityLeft },
    ],
    totals,
    winnerId,
    draw: winnerId === null,
  };
  log.hash = duelLogHash(log);
  return log;
}

/** Canonical text of a duel log: the bytes the hash and the export share. */
export function canonicalDuelLogText(log) {
  const core = {
    version: log.version,
    seed: log.seed,
    bots: log.bots,
    seatPriority: log.seatPriority,
    orders: log.orders,
    playings: log.playings,
    totals: log.totals,
    winnerId: log.winnerId,
  };
  return JSON.stringify(core);
}

/** Short hash of the duel log (cyrb53, 10 hex digits): same seed, same hash. */
export function duelLogHash(log) {
  const text = canonicalDuelLogText(log);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return combined.toString(16).padStart(10, "0").slice(0, 10);
}

/** One plain sentence on why an order went the way it did (replay screen). */
export function explainEvent(event, nameOfSeat) {
  const a = nameOfSeat("A");
  const b = nameOfSeat("B");
  const bidText = (seat) => {
    const bid = event.bids[seat];
    if (bid === null) return "passed";
    return event.valid[seat] ? "bid " + bid : "bid " + bid + " (" + event.bidReasons[seat] + ")";
  };
  const head = a + " " + bidText("A") + ", " + b + " " + bidText("B") + ". ";
  if (event.winnerSeat === null) {
    return head + "No valid bid, so the order goes to nobody and no capacity is spent.";
  }
  const winner = nameOfSeat(event.winnerSeat);
  const winningBid = event.bids[event.winnerSeat];
  if (event.tieBroken) {
    return head + "Equal bids: the fixed seat priority (seat A) gives the order to " + winner +
      ", who spends " + event.size + " capacity and earns " + winningBid + " - " + event.cost +
      " = " + event.profit + " points.";
  }
  const loserSeat = event.winnerSeat === "A" ? "B" : "A";
  if (!event.valid[loserSeat]) {
    return head + "Only " + winner + " bid validly, so " + winner + " takes the order, spends " +
      event.size + " capacity and earns " + winningBid + " - " + event.cost + " = " + event.profit + " points.";
  }
  return head + "The lowest valid bid wins: " + winner + " takes the order, spends " + event.size +
    " capacity and earns " + winningBid + " - " + event.cost + " = " + event.profit + " points.";
}

/** League points for one duel result: 3 for a win, 1 for a draw, 0 for a loss. */
export function leaguePointsFor(result) {
  return result === "W" ? 3 : result === "D" ? 1 : 0;
}

/**
 * Round-robin league: every pair of bots meets in both seat assignments
 * (each duel already plays the sequence twice with seats swapped, so a pair
 * is settled over four playings), on seeds derived from one league seed.
 */
export function runRoundRobin(bots, leagueSeed) {
  const table = new Map();
  for (const bot of bots) {
    table.set(bot.id, { id: bot.id, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scored: 0, conceded: 0 });
  }
  const matches = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      const home = bots[i];
      const away = bots[j];
      const seed = String(leagueSeed) + ":" + home.id + "-vs-" + away.id;
      const log = playDuel(home, away, seed);
      matches.push({ homeId: home.id, awayId: away.id, seed, log });
      const homeRow = table.get(home.id);
      const awayRow = table.get(away.id);
      homeRow.played++;
      awayRow.played++;
      homeRow.scored += log.totals[home.id];
      homeRow.conceded += log.totals[away.id];
      awayRow.scored += log.totals[away.id];
      awayRow.conceded += log.totals[home.id];
      if (log.draw) {
        homeRow.drawn++;
        awayRow.drawn++;
        homeRow.points += leaguePointsFor("D");
        awayRow.points += leaguePointsFor("D");
      } else if (log.winnerId === home.id) {
        homeRow.won++;
        awayRow.lost++;
        homeRow.points += leaguePointsFor("W");
      } else {
        awayRow.won++;
        homeRow.lost++;
        awayRow.points += leaguePointsFor("W");
      }
    }
  }
  const rows = [...table.values()].map((row) => ({
    ...row,
    averageScore: row.played === 0 ? 0 : row.scored / row.played,
    scoreDifference: row.scored - row.conceded,
  }));
  rows.sort((x, y) =>
    y.points - x.points ||
    y.scoreDifference - x.scoreDifference ||
    y.averageScore - x.averageScore ||
    x.id.localeCompare(y.id));
  return { leagueSeed: String(leagueSeed), rows, matches };
}

/**
 * Version comparison: bot X and bot Y each face the same opponents on the
 * same seeds, so every difference is the version, not the draw. Reports
 * totals, the score difference, and the orders whose winner changed.
 */
export function compareBotVersions(botX, botY, opponents, seeds) {
  const fixtures = [];
  let totalX = 0;
  let totalY = 0;
  let changedOrders = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const duelX = playDuel(botX, opponent, seed);
      const duelY = playDuel(botY, opponent, seed);
      totalX += duelX.totals[botX.id];
      totalY += duelY.totals[botY.id];
      const changed = [];
      for (let p = 0; p < 2; p++) {
        for (let n = 0; n < ORDERS_PER_DUEL; n++) {
          const eventX = duelX.playings[p].events[n];
          const eventY = duelY.playings[p].events[n];
          // Compare from the tested bot's side: it sits in seat A of playing
          // 1 and seat B of playing 2 in both duels.
          const seat = p === 0 ? "A" : "B";
          const wonX = eventX.winnerSeat === seat;
          const wonY = eventY.winnerSeat === seat;
          if (wonX !== wonY || eventX.bids[seat] !== eventY.bids[seat]) {
            changed.push({
              playing: p + 1,
              n: eventX.n,
              size: eventX.size,
              ceiling: eventX.ceiling,
              bidX: eventX.bids[seat],
              bidY: eventY.bids[seat],
              wonX,
              wonY,
              profitX: wonX ? eventX.profit : 0,
              profitY: wonY ? eventY.profit : 0,
            });
          }
        }
      }
      changedOrders += changed.length;
      fixtures.push({
        opponentId: opponent.id,
        seed: String(seed),
        scoreX: duelX.totals[botX.id],
        scoreY: duelY.totals[botY.id],
        opponentScoreVsX: duelX.totals[opponent.id],
        opponentScoreVsY: duelY.totals[opponent.id],
        resultX: duelX.draw ? "D" : duelX.winnerId === botX.id ? "W" : "L",
        resultY: duelY.draw ? "D" : duelY.winnerId === botY.id ? "W" : "L",
        hashX: duelX.hash,
        hashY: duelY.hash,
        changed,
      });
    }
  }
  return {
    botXId: botX.id,
    botYId: botY.id,
    opponentIds: opponents.map((o) => o.id),
    seeds: seeds.map(String),
    fixtures,
    totalX,
    totalY,
    difference: totalY - totalX,
    changedOrders,
  };
}

/** Summary counts a screen can show without walking the log again. */
export function summariseDuel(log) {
  let ordersWon = { A: 0, B: 0 };
  let ordersToNobody = 0;
  let ties = 0;
  let passes = 0;
  for (const playing of log.playings) {
    for (const event of playing.events) {
      if (event.winnerSeat === null) ordersToNobody++;
      else ordersWon[event.winnerSeat]++;
      if (event.tieBroken) ties++;
      if (event.bids.A === null) passes++;
      if (event.bids.B === null) passes++;
    }
  }
  return { ordersWon, ordersToNobody, ties, passes };
}
