// Screen 2, the replay: open a finished duel from its seed (or from an
// imported log) and step through every one of the 60 settled orders, with
// a plain sentence on why each order was won or lost. Because the engine
// is deterministic, reopening the same seed with the same bots rebuilds
// the identical log; the seed and the log hash are set large at the top so
// anyone can check the replay is the duel they mean.

import { playDuel, explainEvent, summariseDuel, ORDERS_PER_DUEL } from "./engine.js";
import { botName } from "./bots.js";
import { el, botSelect, seedInput, duelIdentityBar, botCard, orderStrip, settledOrderRow, settledOrderHeader } from "./ui.js";

/** Replay state: either a seed+bots to rebuild, or an imported log. */
export function createReplayState(botAId, botBId, seed) {
  return { botAId, botBId, seed: String(seed), importedLog: null, playingIndex: 0, cursor: 1, notice: "" };
}

/** The log the replay is showing: the imported one, or rebuilt from seed. */
export function replayLog(state, bots) {
  if (state.importedLog) return state.importedLog;
  const botA = bots.find((b) => b.id === state.botAId) || bots[0];
  const botB = bots.find((b) => b.id === state.botBId) || bots[1];
  return playDuel(botA, botB, state.seed);
}

/** Render the replay screen into `root`. */
export function renderReplayScreen(root, state, ctx) {
  const bots = ctx.allBots();
  const log = replayLog(state, bots);
  const playing = log.playings[state.playingIndex];
  const nameOfSeat = (seat) => botName(playing.seats[seat]);
  const event = playing.events[state.cursor - 1];
  const summary = summariseDuel(log);
  const rerender = () => renderReplayScreen(root, state, ctx);
  const move = (delta) => {
    let playingIndex = state.playingIndex;
    let cursor = state.cursor + delta;
    if (cursor > ORDERS_PER_DUEL && playingIndex === 0) { playingIndex = 1; cursor = 1; }
    if (cursor < 1 && playingIndex === 1) { playingIndex = 0; cursor = ORDERS_PER_DUEL; }
    state.playingIndex = playingIndex;
    state.cursor = Math.max(1, Math.min(ORDERS_PER_DUEL, cursor));
    rerender();
  };

  root.replaceChildren(
    el("section", { class: "screen replay-screen" }, [
      el("div", { class: "controls-bar" }, [
        botSelect("Bot A", bots, state.botAId, (id) => {
          state.botAId = id; state.importedLog = null; state.cursor = 1; state.playingIndex = 0; rerender();
        }),
        el("span", { class: "versus", text: "vs" }),
        botSelect("Bot B", bots, state.botBId, (id) => {
          state.botBId = id; state.importedLog = null; state.cursor = 1; state.playingIndex = 0; rerender();
        }),
        seedInput("Replay seed", state.seed, (seed) => {
          state.seed = seed; state.importedLog = null; state.cursor = 1; state.playingIndex = 0; rerender();
        }),
        el("button", {
          class: "btn btn-ghost",
          text: "Verify determinism",
          onclick: () => {
            const rebuilt = playDuel(
              bots.find((b) => b.id === log.bots[0]) || bots[0],
              bots.find((b) => b.id === log.bots[1]) || bots[1],
              log.seed,
            );
            state.notice = rebuilt.hash === log.hash
              ? "Rebuilt from seed " + log.seed + " just now: hash #" + rebuilt.hash +
                " matches this replay byte for byte. Same seed + bots = same duel."
              : "Rebuilt hash #" + rebuilt.hash + " differs — this log came from other bots or an edit.";
            rerender();
          },
        }),
      ]),
      state.notice ? el("p", { class: "notice-line", text: state.notice }) : null,
      state.importedLog
        ? el("p", { class: "notice-line", text: "Showing an imported duel log (hash verified on import). Pick bots or a seed above to rebuild a duel from its seed instead." })
        : null,

      duelIdentityBar(log,
        "Replay of " + botName(log.bots[0]) + " vs " + botName(log.bots[1]) +
        " · final " + log.totals[log.bots[0]] + " — " + log.totals[log.bots[1]] +
        (log.draw ? " · draw" : " · " + botName(log.winnerId) + " won") +
        " · orders taken " + summary.ordersWon.A + " by seat A / " + summary.ordersWon.B + " by seat B across both playings, " +
        summary.ties + " settled by seat priority"),

      el("div", { class: "playing-tabs" }, [0, 1].map((index) =>
        el("button", {
          class: "playing-tab" + (index === state.playingIndex ? " playing-tab-active" : ""),
          text: "Playing " + (index + 1) + ": " + botName(log.playings[index].seats.A) +
            " (A) vs " + botName(log.playings[index].seats.B) + " (B) — " +
            log.playings[index].score.A + " : " + log.playings[index].score.B,
          onclick: () => { state.playingIndex = index; rerender(); },
        }))),

      el("div", { class: "arena-stage" }, [
        botCard(nameOfSeat("A"), "SEAT A · tie priority", event.scoreAfter.A, event.capacityAfter.A, "seat-a", ""),
        el("div", { class: "order-stage" }, [
          el("div", {
            class: "order-stage-kicker",
            text: "Playing " + (state.playingIndex + 1) + " · order " + event.n + " of 30 · size " +
              event.size + " · ceiling " + event.ceiling + " · cost " + event.cost,
          }),
          el("p", { class: "explain-big", text: explainEvent(event, nameOfSeat) }),
          el("div", { class: "transport" }, [
            el("button", { class: "btn", text: "⏮ First", onclick: () => { state.playingIndex = 0; state.cursor = 1; rerender(); } }),
            el("button", { class: "btn", text: "◀ Prev order", onclick: () => move(-1) }),
            el("input", {
              class: "replay-slider",
              type: "range",
              min: "1",
              max: String(ORDERS_PER_DUEL),
              value: String(state.cursor),
              oninput: (e) => { state.cursor = Number(e.target.value); rerender(); },
            }),
            el("button", { class: "btn btn-primary", text: "Next order ▶", onclick: () => move(1) }),
            el("button", { class: "btn", text: "Last ⏭", onclick: () => { state.playingIndex = 1; state.cursor = ORDERS_PER_DUEL; rerender(); } }),
          ]),
          el("div", { class: "duel-total" }, [
            el("span", { text: "Running score this playing: " }),
            el("strong", { text: nameOfSeat("A") + " " + event.scoreAfter.A + " — " + event.scoreAfter.B + " " + nameOfSeat("B") }),
            el("span", { text: " · capacity left " + event.capacityAfter.A + " / " + event.capacityAfter.B }),
          ]),
        ]),
        botCard(nameOfSeat("B"), "SEAT B", event.scoreAfter.B, event.capacityAfter.B, "seat-b", ""),
      ]),

      orderStrip(playing, state.cursor, nameOfSeat, (n) => { state.cursor = n; rerender(); }),

      el("div", { class: "history-wrap" }, [
        el("h3", { text: "Every order — playing " + (state.playingIndex + 1) + " (click a chip above to jump)" }),
        el("table", { class: "orders-table" }, [
          el("thead", {}, [settledOrderHeader(nameOfSeat("A"), nameOfSeat("B"))]),
          el("tbody", {}, playing.events.map((row) => settledOrderRow(row, nameOfSeat, row.n === state.cursor))),
        ]),
      ]),
    ]),
  );
}
