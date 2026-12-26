# BotArena — replayable sealed-bid duel arena: 5 screens, 6 deterministic bots, 30 orders × 2 playings, round-robin league, version comparison, JSON log export/import

[![Competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/nimonandang15/botarena-arena-20261226/rank.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/nimonandang15/botarena-arena-20261226/reward.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete, offline browser app for autonomous-bot duels under sealed-bid
delivery rules, entered in
[Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
on make.fun. No network requests, no accounts, no tracking, no build step:
the app is the static files under `game/`.

## The duel

- A duel is exactly **30 delivery orders**, each needing **1–5 capacity**
  and paying at most a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity**. Per order, both bots
  see the order size, the price ceiling and their own remaining capacity,
  then submit a hidden integer bid or pass.
- A bid is valid only when it is **above the bot's cost (3 points per
  capacity unit)**, at or below the ceiling, and the bot has the capacity.
- The **lowest valid bid wins**; equal bids go to the fixed seat priority
  (**seat A**). The winner spends the capacity and earns **bid − cost**.
  An order with no valid bid goes to nobody.
- The same 30 orders are **played twice with seats swapped**; the higher
  total wins, equal totals are a draw.
- **Determinism:** the seed deals the orders, every bot is a pure function
  of the visible state (Zufall-fix rolls dice seeded by the duel seed), and
  each duel log carries a short hash. Same seed + bots = identical log.

## The five screens

1. **Arena** — pick bot A, bot B and a seed; play order by order with both
   bids, the winner, capacity and running score visible; play, pause, step
   forward/back, jump by clicking an order chip, switch playings.
2. **Replay** — open a finished duel from its seed (or an imported log),
   step through all 60 settled orders with a plain sentence on why each
   was won or lost, and verify determinism by rebuilding from the seed.
   Seed and log hash are set large at the top.
3. **Leaderboard** — round-robin over the whole roster: every pair in both
   seat assignments, W/D/L, league points 3/1/0, scored/conceded, average
   score; every fixture opens in the replay.
4. **Version comparison** — bot X vs bot Y against the same 3 opponents on
   the same seeds: per-fixture scores, total difference, and the individual
   orders whose bid or winner changed.
5. **Developer page** — the bot interface, a no-code bot builder that joins
   the roster immediately, every built-in bot's strategy notes, and JSON
   export/import of a full duel log (imports are hash-verified).

## The bots

| Bot | Temperament |
| --- | --- |
| **Sprint** | Lowest valid bid (cost + 1) on everything: volume over margin. |
| **Marge** | Holds out for margin: passes under 5 points of margin, bids cost + 6. |
| **Taktik** | Prices remaining capacity against orders left; cautious early, sprinter late. |
| **Zufall-fix** | Seeded PRNG: random markup, occasional pass — still exactly replayable. |
| **Kalkül** | Profit per capacity unit: cheap on big orders, demanding on size 1. |
| **Wache** | Waits for fat orders (≥ 7 margin), then strikes at cost + 3. |

## How to open

Serve `game/` with any static HTTP server and open it in desktop Chrome
(ES modules do not load from a double-clicked file):

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Screenshot states are reproducible from the URL, e.g.
`?shot=arena&seed=20261226`, `?shot=replay&seed=20261226`,
`?shot=leaderboard&seed=20261226`, `?shot=compare&seed=20261226`.

## Bot interface

A bot is a module whose `createBidFunction(seed, seat)` is called once per
playing and returns `bid(state)`, called once per order. The state carries
only what a bot may see: `size`, `ceiling`, `cost`, `costPerUnit`,
`capacity` (its own, 24 at the start), `score` (its own), `orderNumber`,
`ordersLeft` and `seat`. Return an integer bid, or `null` to pass.

```js
export const myBot = {
  id: "my-bot",
  name: "My Bot",
  createBidFunction(seed, seat) {
    return function bid(state) {
      if (state.capacity < state.size) return null; // pass
      const wanted = state.cost + 2;
      return wanted <= state.ceiling ? wanted : null;
    };
  },
};
```

## How to add a bot

- **In code:** drop a module like the one above into `game/src/`, import it
  in `game/src/bots.js` and add it to `BUILT_IN_BOTS`. It then appears on
  every screen. Seed any randomness from the duel seed (see Zufall-fix) so
  the bot stays replayable.
- **No code:** use the builder on the developer page — name, markup per
  order size, minimum margin, late-duel markup — and the bot joins the
  roster for the session, ready for the arena, league and comparison.

## Layout

- `game/index.html`, `game/style.css` — the app shell and styling.
- `game/src/engine.js` — the deterministic duel engine (orders, validity,
  seat swap, log hash, round-robin, version comparison).
- `game/src/bots.js` — the six built-in bots and their strategy notes.
- `game/src/bot-interface.js` — custom-bot registration, JSON log
  export/import with hash verification.
- `game/src/*-screen.js`, `game/src/ui.js`, `game/src/main.js` — the five
  screens and shared components.
- `main.ts` — hand-in program (Node 22, standard library only): copies
  `game/` and `screenshots/` to `/output` and writes `dossier.json` with
  the vendored make.fun library in `vendor/`.
- `screenshots/` — real captures of the running app (arena, replay,
  leaderboard, version comparison), seed and log hash readable in the
  first two.

## License

MIT — see [LICENSE](LICENSE). No third-party libraries are used.
