// Screen 4, version comparison: is the new version of a bot actually
// better? Bot X and bot Y face the same three opponents on the same seeds,
// so the order sequences are identical and every point of difference is
// the version, not the draw. The screen shows per-fixture scores, the
// total difference, and the individual orders whose bid or winner changed
// between the two versions — the exact orders a tweak won or threw away.

import { compareBotVersions } from "./engine.js";
import { botName } from "./bots.js";
import { el, botSelect, seedInput, meterBar, signed, bidCellText } from "./ui.js";

/** Comparison state: two versions, three shared opponents, shared seeds. */
export function createCompareState(botXId, botYId, opponentIds, seedBase) {
  return { botXId, botYId, opponentIds: [...opponentIds], seedBase: String(seedBase), seedCount: 3 };
}

/** Render the version-comparison screen into `root`. */
export function renderCompareScreen(root, state, ctx) {
  const bots = ctx.allBots();
  const botX = bots.find((b) => b.id === state.botXId) || bots[0];
  const botY = bots.find((b) => b.id === state.botYId) || bots[1];
  const opponents = state.opponentIds
    .map((id) => bots.find((b) => b.id === id))
    .filter(Boolean)
    .slice(0, 3);
  const seeds = Array.from({ length: state.seedCount }, (_, i) => state.seedBase + "-" + (i + 1));
  const report = compareBotVersions(botX, botY, opponents, seeds);
  const rerender = () => renderCompareScreen(root, state, ctx);
  const maxTotal = Math.max(1, report.totalX, report.totalY);
  const verdict = report.difference > 0
    ? botY.name + " (Y) outscores " + botX.name + " (X) by " + report.difference + " points on identical orders."
    : report.difference < 0
      ? botX.name + " (X) outscores " + botY.name + " (Y) by " + (-report.difference) + " points on identical orders."
      : "Dead level: both versions score " + report.totalX + " on identical orders.";

  const fixtureRows = report.fixtures.map((fixture) =>
    el("tr", {}, [
      el("td", { text: botName(fixture.opponentId) }),
      el("td", { class: "cell-mono", text: fixture.seed }),
      el("td", { text: fixture.scoreX + " (" + fixture.resultX + ")" }),
      el("td", { text: fixture.scoreY + " (" + fixture.resultY + ")" }),
      el("td", { class: fixture.scoreY > fixture.scoreX ? "cell-up" : fixture.scoreY < fixture.scoreX ? "cell-down" : "", text: signed(fixture.scoreY - fixture.scoreX) }),
      el("td", { text: String(fixture.changed.length) }),
      el("td", { class: "cell-mono cell-hash", text: "#" + fixture.hashX + " / #" + fixture.hashY }),
    ]));

  const changedRows = [];
  for (const fixture of report.fixtures) {
    for (const change of fixture.changed.slice(0, 6)) {
      changedRows.push(el("tr", {}, [
        el("td", { text: botName(fixture.opponentId) + " · " + fixture.seed }),
        el("td", { text: "P" + change.playing + " #" + change.n }),
        el("td", { text: String(change.size) }),
        el("td", { text: String(change.ceiling) }),
        el("td", { class: change.wonX ? "cell-winner-a" : "", text: change.bidX === null ? "pass" : String(change.bidX) }),
        el("td", { class: change.wonY ? "cell-winner-b" : "", text: change.bidY === null ? "pass" : String(change.bidY) }),
        el("td", { text: (change.wonX ? "X took it" : "X missed") + " → " + (change.wonY ? "Y took it" : "Y missed") }),
        el("td", { class: change.profitY > change.profitX ? "cell-up" : change.profitY < change.profitX ? "cell-down" : "", text: signed(change.profitY - change.profitX) }),
      ]));
    }
  }

  root.replaceChildren(
    el("section", { class: "screen compare-screen" }, [
      el("div", { class: "controls-bar" }, [
        botSelect("Version X (old)", bots, state.botXId, (id) => { state.botXId = id; rerender(); }),
        el("span", { class: "versus", text: "→" }),
        botSelect("Version Y (new)", bots, state.botYId, (id) => { state.botYId = id; rerender(); }),
        seedInput("Seed base", state.seedBase, (seed) => { state.seedBase = seed; rerender(); }),
        el("label", { class: "field" }, [
          el("span", { class: "field-label", text: "Seeds per opponent" }),
          el("select", {
            class: "bot-select",
            onchange: (event) => { state.seedCount = Number(event.target.value); rerender(); },
          }, [1, 2, 3, 5, 8].map((count) =>
            el("option", { value: String(count), text: String(count), selected: count === state.seedCount ? "selected" : null }))),
        ]),
      ]),
      el("div", { class: "controls-bar controls-bar-opponents" }, [
        el("span", { class: "field-label", text: "Same 3 opponents for both versions:" }),
        ...[0, 1, 2].map((slot) =>
          botSelect("Opponent " + (slot + 1), bots, state.opponentIds[slot], (id) => {
            state.opponentIds[slot] = id; rerender();
          })),
      ]),

      el("h2", { class: "screen-title", text: "Version comparison — same opponents, same seeds" }),
      el("div", { class: "compare-headline" }, [
        el("div", { class: "compare-total seat-a" }, [
          el("span", { class: "compare-total-name", text: "X · " + botX.name }),
          el("span", { class: "compare-total-value", text: String(report.totalX) }),
          meterBar(report.totalX, maxTotal, "seat-a"),
        ]),
        el("div", { class: "compare-diff" }, [
          el("span", { class: "compare-diff-value", text: signed(report.difference) }),
          el("span", { class: "compare-diff-label", text: "points, Y − X · " + report.changedOrders + " orders changed" }),
        ]),
        el("div", { class: "compare-total seat-b" }, [
          el("span", { class: "compare-total-name", text: "Y · " + botY.name }),
          el("span", { class: "compare-total-value", text: String(report.totalY) }),
          meterBar(report.totalY, maxTotal, "seat-b"),
        ]),
      ]),
      el("p", { class: "explain-big", text: verdict }),

      el("h3", { text: "Fixtures — identical order sequences for X and Y" }),
      el("table", { class: "league-table" }, [
        el("thead", {}, [
          el("tr", {}, [
            el("th", { text: "Opponent" }),
            el("th", { text: "Seed" }),
            el("th", { class: "th-a", text: "X score" }),
            el("th", { class: "th-b", text: "Y score" }),
            el("th", { text: "Y − X" }),
            el("th", { text: "Orders changed" }),
            el("th", { text: "Log hashes X / Y" }),
          ]),
        ]),
        el("tbody", {}, fixtureRows),
      ]),

      el("h3", { text: "Orders where the result changed (first few per fixture)" }),
      changedRows.length === 0
        ? el("p", { class: "muted", text: "No order changed: the two versions bid identically on every shared seed. Pick two different bots, or build a variant on the developer screen and compare it against its parent." })
        : el("table", { class: "orders-table" }, [
            el("thead", {}, [
              el("tr", {}, [
                el("th", { text: "Fixture" }),
                el("th", { text: "Order" }),
                el("th", { text: "Size" }),
                el("th", { text: "Ceiling" }),
                el("th", { class: "th-a", text: "X bid" }),
                el("th", { class: "th-b", text: "Y bid" }),
                el("th", { text: "What changed" }),
                el("th", { text: "Profit Δ" }),
              ]),
            ]),
            el("tbody", {}, changedRows),
          ]),
    ]),
  );
}
