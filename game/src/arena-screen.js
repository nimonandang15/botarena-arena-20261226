// Screen 1, the arena: pick two bots and a seed, then watch the duel order
// by order. The whole duel is computed by the engine up front (it is
// deterministic, so there is nothing to wait for); the arena is a cursor
// over that log with play, pause, step forward and step back, across both
// playings of the sequence. Every settled order shows both hidden bids,
// who took it, the capacity spent and the running score.

import { playDuel, explainEvent, ORDERS_PER_DUEL } from "./engine.js";
import { botName } from "./bots.js";
import { el, botSelect, seedInput, duelIdentityBar, botCard, orderStrip, settledOrderRow, settledOrderHeader, bidCellText } from "./ui.js";

/** Fresh arena state: a duel ready at order 1 of the first playing. */
export function createArenaState(botAId, botBId, seed) {
  return { botAId, botBId, seed: String(seed), playingIndex: 0, cursor: 0, timer: null, speedMs: 900 };
}

/** (Re)compute the duel log for the state's bots and seed. */
export function arenaLog(state, bots) {
  const botA = bots.find((b) => b.id === state.botAId) || bots[0];
  const botB = bots.find((b) => b.id === state.botBId) || bots[1];
  return playDuel(botA, botB, state.seed);
}

function stopTimer(state) {
  if (state.timer !== null) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

/** Render the arena screen into `root`; `ctx` carries roster + navigation. */
export function renderArenaScreen(root, state, ctx) {
  const bots = ctx.allBots();
  const log = arenaLog(state, bots);
  const playing = log.playings[state.playingIndex];
  const nameOfSeat = (seat) => botName(playing.seats[seat]);
  const settled = playing.events.slice(0, state.cursor);
  const current = state.cursor > 0 ? playing.events[state.cursor - 1] : null;
  const next = state.cursor < ORDERS_PER_DUEL ? playing.events[state.cursor] : null;
  const scoreNow = current ? current.scoreAfter : { A: 0, B: 0 };
  const capacityNow = current ? current.capacityAfter : { A: 24, B: 24 };
  const rerender = () => renderArenaScreen(root, state, ctx);

  const stepForward = () => {
    if (state.cursor < ORDERS_PER_DUEL) state.cursor++;
    else if (state.playingIndex === 0) {
      state.playingIndex = 1;
      state.cursor = 0;
    } else stopTimer(state);
    rerender();
  };
  const stepBack = () => {
    stopTimer(state);
    if (state.cursor > 0) state.cursor--;
    else if (state.playingIndex === 1) {
      state.playingIndex = 0;
      state.cursor = ORDERS_PER_DUEL;
    }
    rerender();
  };
  const togglePlay = () => {
    if (state.timer !== null) {
      stopTimer(state);
      rerender();
      return;
    }
    if (state.playingIndex === 1 && state.cursor >= ORDERS_PER_DUEL) {
      state.playingIndex = 0;
      state.cursor = 0;
    }
    state.timer = setInterval(stepForward, state.speedMs);
    rerender();
  };

  root.replaceChildren(
    el("section", { class: "screen arena-screen" }, [
      el("div", { class: "controls-bar" }, [
        botSelect("Bot A (seat A first)", bots, state.botAId, (id) => {
          stopTimer(state); state.botAId = id; state.cursor = 0; state.playingIndex = 0; rerender();
        }),
        el("span", { class: "versus", text: "vs" }),
        botSelect("Bot B", bots, state.botBId, (id) => {
          stopTimer(state); state.botBId = id; state.cursor = 0; state.playingIndex = 0; rerender();
        }),
        seedInput("Seed", state.seed, (seed) => {
          stopTimer(state); state.seed = seed; state.cursor = 0; state.playingIndex = 0; rerender();
        }),
        el("button", {
          class: "btn btn-ghost",
          text: "🎲 Random seed",
          onclick: () => {
            stopTimer(state);
            state.seed = String(Math.floor(Math.random() * 900000) + 100000);
            state.cursor = 0; state.playingIndex = 0; rerender();
          },
        }),
        el("button", {
          class: "btn btn-ghost",
          text: "Open in replay",
          onclick: () => ctx.openReplay(log, state.playingIndex, Math.max(1, state.cursor)),
        }),
      ]),

      duelIdentityBar(log,
        botName(log.bots[0]) + " vs " + botName(log.bots[1]) +
        " · 30 orders played twice, seats swapped · equal bids go to seat A · " +
        "same seed + bots = same log, every time"),

      el("div", { class: "playing-tabs" }, [0, 1].map((index) =>
        el("button", {
          class: "playing-tab" + (index === state.playingIndex ? " playing-tab-active" : ""),
          text: "Playing " + (index + 1) + ": " + botName(log.playings[index].seats.A) +
            " (A) vs " + botName(log.playings[index].seats.B) + " (B) — " +
            log.playings[index].score.A + " : " + log.playings[index].score.B,
          onclick: () => { stopTimer(state); state.playingIndex = index; state.cursor = 0; rerender(); },
        }))),

      el("div", { class: "arena-stage" }, [
        botCard(nameOfSeat("A"), "SEAT A · tie priority", scoreNow.A, capacityNow.A, "seat-a",
          current && current.winnerSeat === "A" ? "took order " + current.n + " for +" + current.profit : ""),
        el("div", { class: "order-stage" }, [
          next && !current
            ? el("div", { class: "order-stage-kicker", text: "Next order " + next.n + " of 30" })
            : el("div", {
                class: "order-stage-kicker",
                text: current
                  ? "Order " + current.n + " of 30 settled" + (next ? " · next is order " + next.n : " · playing complete")
                  : "Ready",
              }),
          orderFocusCard(current, next, nameOfSeat),
          el("div", { class: "transport" }, [
            el("button", { class: "btn", text: "⏮ Back", onclick: stepBack }),
            el("button", {
              class: "btn btn-primary",
              text: state.timer !== null ? "⏸ Pause" : "▶ Play",
              onclick: togglePlay,
            }),
            el("button", { class: "btn", text: "Step ⏭", onclick: () => { stopTimer(state); stepForward(); } }),
            el("label", { class: "speed-field" }, [
              el("span", { text: "Speed" }),
              el("select", {
                onchange: (event) => {
                  state.speedMs = Number(event.target.value);
                  if (state.timer !== null) { stopTimer(state); togglePlay(); }
                },
              }, [
                el("option", { value: "1400", text: "Slow" }),
                el("option", { value: "900", text: "Normal", selected: state.speedMs === 900 ? "selected" : null }),
                el("option", { value: "350", text: "Fast" }),
              ]),
            ]),
          ]),
          el("div", { class: "duel-total" }, [
            el("span", { text: "Duel total (both playings): " }),
            el("strong", {
              text: botName(log.bots[0]) + " " + log.totals[log.bots[0]] + " — " +
                log.totals[log.bots[1]] + " " + botName(log.bots[1]),
            }),
            el("span", {
              class: "duel-verdict",
              text: log.draw ? " · draw" : " · " + botName(log.winnerId) + " wins the duel",
            }),
          ]),
        ]),
        botCard(nameOfSeat("B"), "SEAT B", scoreNow.B, capacityNow.B, "seat-b",
          current && current.winnerSeat === "B" ? "took order " + current.n + " for +" + current.profit : ""),
      ]),

      orderStrip(playing, state.cursor, nameOfSeat, (n) => {
        stopTimer(state); state.cursor = n; rerender();
      }),

      el("div", { class: "history-wrap" }, [
        el("h3", { text: "Settled orders — playing " + (state.playingIndex + 1) }),
        settled.length === 0
          ? el("p", { class: "muted", text: "No order settled yet. Press Play or Step: both bots bid in secret, the lowest valid bid takes the order." })
          : el("table", { class: "orders-table" }, [
              el("thead", {}, [settledOrderHeader(nameOfSeat("A"), nameOfSeat("B"))]),
              el("tbody", {}, settled.slice(-10).map((event) =>
                settledOrderRow(event, nameOfSeat, current !== null && event.n === current.n))),
            ]),
        current
          ? el("p", { class: "explain-line", text: explainEvent(current, nameOfSeat) })
          : null,
      ]),
    ]),
  );
}

/** The big centre card: the order on the table and, once settled, its bids. */
function orderFocusCard(current, next, nameOfSeat) {
  const focus = current || next;
  if (!focus) return el("div", { class: "order-focus", text: "Playing complete." });
  const rows = [
    el("div", { class: "order-focus-numbers" }, [
      el("div", { class: "order-stat" }, [
        el("span", { class: "order-stat-value", text: String(focus.size) }),
        el("span", { class: "order-stat-label", text: "capacity needed" }),
      ]),
      el("div", { class: "order-stat" }, [
        el("span", { class: "order-stat-value", text: String(focus.ceiling) }),
        el("span", { class: "order-stat-label", text: "price ceiling" }),
      ]),
      el("div", { class: "order-stat" }, [
        el("span", { class: "order-stat-value", text: String(focus.cost) }),
        el("span", { class: "order-stat-label", text: "cost (3 × size)" }),
      ]),
    ]),
  ];
  if (current) {
    rows.push(el("div", { class: "revealed-bids" }, [
      el("div", { class: "revealed-bid seat-a" + (current.winnerSeat === "A" ? " revealed-winner" : "") }, [
        el("span", { class: "revealed-name", text: nameOfSeat("A") }),
        el("span", { class: "revealed-value", text: bidCellText(current, "A") }),
      ]),
      el("div", { class: "revealed-vs", text: current.winnerSeat === null ? "nobody" : "→ " + nameOfSeat(current.winnerSeat) }),
      el("div", { class: "revealed-bid seat-b" + (current.winnerSeat === "B" ? " revealed-winner" : "") }, [
        el("span", { class: "revealed-name", text: nameOfSeat("B") }),
        el("span", { class: "revealed-value", text: bidCellText(current, "B") }),
      ]),
    ]));
  } else {
    rows.push(el("p", {
      class: "muted order-focus-hint",
      text: "Both bots see this size and ceiling plus their own capacity, then bid in secret. A valid bid is above cost " +
        focus.cost + ", at or below " + focus.ceiling + ", with capacity to serve it.",
    }));
  }
  return el("div", { class: "order-focus" }, rows);
}
