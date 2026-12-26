// Shared building blocks for the five screens: DOM helpers, the big
// seed-and-hash identity bar every duel carries, capacity pips, the strip
// of 30 order chips, and the settled-order row the arena and the replay
// both render. Keeping them here means the live duel and its replay can
// never drift apart visually: they are the same log, drawn by the same code.

/** Create an element with attributes and children, no innerHTML parsing. */
export function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2), value);
      } else node.setAttribute(key, String(value));
    }
  }
  for (const child of [].concat(children ?? [])) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** A labelled select over the bot roster. */
export function botSelect(label, bots, selectedId, onChange) {
  const select = el("select", { class: "bot-select", onchange: (event) => onChange(event.target.value) });
  for (const bot of bots) {
    const option = el("option", { value: bot.id, text: bot.name });
    if (bot.id === selectedId) option.selected = true;
    select.append(option);
  }
  return el("label", { class: "field" }, [el("span", { class: "field-label", text: label }), select]);
}

/** A labelled text input (seeds are free text: any seed deals a duel). */
export function seedInput(label, value, onChange) {
  const input = el("input", {
    class: "seed-input",
    type: "text",
    value,
    spellcheck: "false",
    onchange: (event) => onChange(event.target.value.trim() || "1"),
  });
  return el("label", { class: "field" }, [el("span", { class: "field-label", text: label }), input]);
}

/**
 * The duel's identity, set large: the seed that deals the orders and the
 * short hash of the whole duel log. Same seed and bots, same hash, on the
 * live screen and in the replay alike.
 */
export function duelIdentityBar(log, caption) {
  return el("div", { class: "identity-bar" }, [
    el("div", { class: "identity-main" }, [
      el("span", { class: "identity-seed", text: "SEED " + log.seed }),
      el("span", { class: "identity-dot", text: "·" }),
      el("span", { class: "identity-hash", text: "LOG #" + log.hash }),
    ]),
    el("div", { class: "identity-caption", text: caption }),
  ]);
}

/** 24 capacity pips, spent ones dimmed, so capacity reads at a glance. */
export function capacityPips(capacityLeft, seatClass) {
  const pips = el("div", { class: "capacity-pips " + seatClass, title: capacityLeft + " capacity left" });
  for (let i = 0; i < 24; i++) {
    pips.append(el("span", { class: "pip" + (i < capacityLeft ? " pip-full" : " pip-spent") }));
  }
  return pips;
}

/** One bot's scoreboard card: name, seat, score, capacity. */
export function botCard(name, seatLabel, score, capacityLeft, seatClass, note) {
  return el("div", { class: "bot-card " + seatClass }, [
    el("div", { class: "bot-card-head" }, [
      el("span", { class: "bot-card-seat", text: seatLabel }),
      el("span", { class: "bot-card-name", text: name }),
    ]),
    el("div", { class: "bot-card-score" }, [
      el("span", { class: "bot-card-points", text: String(score) }),
      el("span", { class: "bot-card-unit", text: "points" }),
    ]),
    capacityPips(capacityLeft, seatClass),
    el("div", { class: "bot-card-capacity", text: capacityLeft + " / 24 capacity left" }),
    note ? el("div", { class: "bot-card-note", text: note }) : null,
  ]);
}

/**
 * The strip of 30 order chips for one playing: size and ceiling on each
 * chip, coloured by who took it, the current order ringed. Clicking a chip
 * jumps the replay (or the arena cursor) to that order.
 */
export function orderStrip(playing, currentN, nameOfSeat, onJump) {
  const strip = el("div", { class: "order-strip" });
  for (const event of playing.events) {
    const settled = event.n <= currentN;
    const winnerClass = !settled ? "chip-pending"
      : event.winnerSeat === "A" ? "chip-won-a"
      : event.winnerSeat === "B" ? "chip-won-b"
      : "chip-nobody";
    const chip = el("button", {
      class: "order-chip " + winnerClass + (event.n === currentN ? " chip-current" : ""),
      title: "Order " + event.n + ": size " + event.size + ", ceiling " + event.ceiling +
        (settled
          ? event.winnerSeat === null
            ? ", went to nobody"
            : ", taken by " + nameOfSeat(event.winnerSeat) + " for " + event.bids[event.winnerSeat]
          : ", not settled yet"),
      onclick: onJump ? () => onJump(event.n) : null,
    }, [
      el("span", { class: "chip-n", text: String(event.n) }),
      el("span", { class: "chip-size", text: "▦".repeat(event.size) }),
      el("span", { class: "chip-ceiling", text: "≤" + event.ceiling }),
    ]);
    strip.append(chip);
  }
  return strip;
}

/** How one bid reads in a table cell: the number, pass, or invalid + why. */
export function bidCellText(event, seat) {
  const bid = event.bids[seat];
  if (bid === null) return "pass";
  if (!event.valid[seat]) return bid + " ✗";
  return String(bid);
}

/** One settled order as a table row, shared by arena history and replay. */
export function settledOrderRow(event, nameOfSeat, isCurrent) {
  const winnerText = event.winnerSeat === null
    ? "nobody"
    : nameOfSeat(event.winnerSeat) + (event.tieBroken ? " (tie → seat A)" : "");
  return el("tr", { class: isCurrent ? "row-current" : "" }, [
    el("td", { text: String(event.n) }),
    el("td", { text: String(event.size) }),
    el("td", { text: String(event.ceiling) }),
    el("td", { text: String(event.cost) }),
    el("td", { class: event.winnerSeat === "A" ? "cell-winner-a" : "", text: bidCellText(event, "A") }),
    el("td", { class: event.winnerSeat === "B" ? "cell-winner-b" : "", text: bidCellText(event, "B") }),
    el("td", { text: winnerText }),
    el("td", { text: event.winnerSeat === null ? "—" : "+" + event.profit }),
    el("td", { text: event.capacityAfter.A + " / " + event.capacityAfter.B }),
    el("td", { class: "cell-score", text: event.scoreAfter.A + " : " + event.scoreAfter.B }),
  ]);
}

/** The header row matching settledOrderRow, named for the two seats. */
export function settledOrderHeader(nameA, nameB) {
  return el("tr", {}, [
    el("th", { text: "#" }),
    el("th", { text: "Size" }),
    el("th", { text: "Ceiling" }),
    el("th", { text: "Cost" }),
    el("th", { class: "th-a", text: nameA + " bid" }),
    el("th", { class: "th-b", text: nameB + " bid" }),
    el("th", { text: "Order to" }),
    el("th", { text: "Profit" }),
    el("th", { text: "Capacity A/B" }),
    el("th", { text: "Score" }),
  ]);
}

/** A small horizontal bar (league points, score difference, comparisons). */
export function meterBar(value, maxValue, seatClass) {
  const pct = maxValue <= 0 ? 0 : Math.max(0, Math.min(100, (value / maxValue) * 100));
  return el("div", { class: "meter " + seatClass }, [
    el("div", { class: "meter-fill", style: "width:" + pct.toFixed(1) + "%" }),
  ]);
}

/** Signed number with an explicit + for positives (differences, deltas). */
export function signed(value) {
  return value > 0 ? "+" + value : String(value);
}
