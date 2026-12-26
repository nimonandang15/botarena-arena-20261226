// Screen 3, the leaderboard: a round-robin league over every bot in the
// roster. Each pair meets in both seat assignments and each duel plays its
// 30 orders twice with seats swapped, so a pair is settled over four
// playings and seat priority can never quietly decide the table. League
// points are 3 for a win, 1 for a draw, 0 for a loss; the table also shows
// wins/draws/losses, total and average score, and score difference. Every
// fixture links into the replay, seed and hash included.

import { runRoundRobin } from "./engine.js";
import { botName } from "./bots.js";
import { el, seedInput, meterBar, signed } from "./ui.js";

/** Leaderboard state: one league seed deals every fixture. */
export function createLeaderboardState(leagueSeed) {
  return { leagueSeed: String(leagueSeed) };
}

/** Render the leaderboard screen into `root`. */
export function renderLeaderboardScreen(root, state, ctx) {
  const bots = ctx.allBots();
  const league = runRoundRobin(bots, state.leagueSeed);
  const maxPoints = Math.max(1, ...league.rows.map((row) => row.points));
  const rerender = () => renderLeaderboardScreen(root, state, ctx);

  const table = el("table", { class: "league-table" }, [
    el("thead", {}, [
      el("tr", {}, [
        el("th", { text: "#" }),
        el("th", { text: "Bot" }),
        el("th", { text: "P" }),
        el("th", { text: "W" }),
        el("th", { text: "D" }),
        el("th", { text: "L" }),
        el("th", { text: "League points (3/1/0)" }),
        el("th", { text: "Scored" }),
        el("th", { text: "Conceded" }),
        el("th", { text: "Diff" }),
        el("th", { text: "Avg score / duel" }),
      ]),
    ]),
    el("tbody", {}, league.rows.map((row, index) => {
      const bot = bots.find((b) => b.id === row.id);
      return el("tr", { class: index === 0 ? "row-champion" : "" }, [
        el("td", { class: "cell-rank", text: String(index + 1) }),
        el("td", { class: "cell-bot" }, [
          el("span", { class: "cell-bot-name", text: (index === 0 ? "🏆 " : "") + botName(row.id) }),
          el("span", { class: "cell-bot-tag", text: bot ? bot.tagline : "" }),
        ]),
        el("td", { text: String(row.played) }),
        el("td", { text: String(row.won) }),
        el("td", { text: String(row.drawn) }),
        el("td", { text: String(row.lost) }),
        el("td", { class: "cell-points" }, [
          el("span", { class: "points-value", text: String(row.points) }),
          meterBar(row.points, maxPoints, "seat-a"),
        ]),
        el("td", { text: String(row.scored) }),
        el("td", { text: String(row.conceded) }),
        el("td", { text: signed(row.scoreDifference) }),
        el("td", { text: row.averageScore.toFixed(1) }),
      ]);
    })),
  ]);

  const fixtures = el("div", { class: "fixture-grid" }, league.matches.map((match) => {
    const log = match.log;
    const verdict = log.draw ? "draw" : botName(log.winnerId) + " won";
    return el("button", {
      class: "fixture-card",
      title: "Open this duel in the replay",
      onclick: () => ctx.openReplay(log, 0, 1),
    }, [
      el("span", { class: "fixture-bots", text: botName(match.homeId) + " vs " + botName(match.awayId) }),
      el("span", {
        class: "fixture-score",
        text: log.totals[match.homeId] + " — " + log.totals[match.awayId] + " · " + verdict,
      }),
      el("span", { class: "fixture-meta", text: "seed " + match.seed + " · log #" + log.hash }),
    ]);
  }));

  root.replaceChildren(
    el("section", { class: "screen leaderboard-screen" }, [
      el("div", { class: "controls-bar" }, [
        seedInput("League seed", state.leagueSeed, (seed) => { state.leagueSeed = seed; rerender(); }),
        el("span", {
          class: "controls-note",
          text: bots.length + " bots · " + league.matches.length + " duels · every pair in both seats · 3 pts win, 1 draw, 0 loss",
        }),
      ]),
      el("h2", { class: "screen-title", text: "Round-robin leaderboard" }),
      el("p", {
        class: "screen-intro",
        text: "Each pair meets twice (once in each seat assignment) and each duel plays its 30 orders twice with seats swapped, " +
          "so no bot can ride seat A's tie priority up the table. Change the league seed and the whole table is re-dealt, deterministically.",
      }),
      table,
      el("h3", { text: "Fixtures — click any duel to replay it order by order" }),
      fixtures,
    ]),
  );
}
