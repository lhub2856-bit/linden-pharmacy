// River Rail demo page. The page's buttons and the assistant call the same methods on
// App.page, so both follow one set of rules. All trains and prices are made up.

import { TRAINS, MAX_TICKETS, euro } from "./timetable.js";
import { EasyPassUI } from "./easy-pass-ui.js";

export { TRAINS, MAX_TICKETS, euro };

/**
 * The demo Easy Pass used until the Easy Pass website is linked. It holds only what the
 * traveller chose to share with websites.
 */
export const DEMO_PASS = {
  name: "Ingrid",
  largeText: true,
  highContrast: true,
  simpleWords: true,
  stepFree: true,
  budgetEuros: 50,
};

/**
 * Escape text for HTML.
 *
 * :param value: Any value.
 * :return: Safe text.
 */
function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/**
 * Say a time of day in plain words, such as "8:15 in the morning".
 *
 * :param time: "HH:MM".
 * :return: Plain words.
 */
export function plainTime(time) {
  const [h, m] = time.split(":").map(Number);
  const part = h < 12 ? "in the morning" : h < 17 ? "in the afternoon" : "in the evening";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${part}`;
}

/**
 * Say a journey length in plain words.
 *
 * :param hours: Hours as a number.
 * :return: Plain words, such as "about 4 and a half hours".
 */
export function plainHours(hours) {
  const whole = Math.floor(hours);
  const rest = hours - whole;
  if (rest >= 0.75) return `about ${whole + 1} hours`;
  if (rest >= 0.25) return `about ${whole} and a half hours`;
  return `about ${whole} hours`;
}

/**
 * The River Rail page: timetable, basket, demo purchase and the visitor's Easy Pass.
 */
export class RiverRail {
  constructor() {
    this.basket = new Map();
    this.version = 0;
    this.lastPurchase = null;
    this.easyPass = null;
  }

  /**
   * The ids of every train, for the assistant's input schemas.
   *
   * :return: The train ids.
   */
  trainIds() {
    return TRAINS.map((train) => train.id);
  }

  /**
   * One train as plain data, with readable text.
   *
   * :param train: A timetable entry.
   * :return: A copy for the state reader.
   */
  static describe(train) {
    return {
      id: train.id,
      from: train.from,
      to: train.to,
      departs: train.time,
      hours: train.hours,
      price: euro(train.price),
      priceEuros: train.price,
      boarding: train.stepFree ? "Step-free boarding" : "Has steps to board",
      stepFree: train.stepFree,
    };
  }

  /**
   * Whether a train suits the active Easy Pass, and why not.
   *
   * :param train: A timetable entry.
   * :return: {fits, reason}.
   */
  fitsPass(train) {
    const pass = this.easyPass;
    if (!pass) return { fits: true, reason: "" };
    if (pass.stepFree && !train.stepFree) return { fits: false, reason: "Has steps to get on" };
    if (typeof pass.budgetEuros === "number" && train.price > pass.budgetEuros) return { fits: false, reason: `Costs more than your ${euro(pass.budgetEuros)} budget` };
    return { fits: true, reason: "" };
  }

  /**
   * The basket as plain data.
   *
   * :return: The items and total.
   */
  basketSummary() {
    const items = [];
    let total = 0;
    for (const [id, quantity] of this.basket) {
      const train = TRAINS.find((candidate) => candidate.id === id);
      items.push({ ...RiverRail.describe(train), quantity: quantity, subtotal: euro(train.price * quantity) });
      total += train.price * quantity;
    }
    return { items: items, total: euro(total), totalEuros: total };
  }

  /**
   * A fresh copy of everything the page shows.
   *
   * :return: Plain JSON data.
   */
  getState() {
    const contact = typeof document !== "undefined" ? document.querySelector("#contact")?.textContent.trim() || "" : "";
    return {
      trains: TRAINS.map((train) => ({ ...RiverRail.describe(train), fitsEasyPass: this.fitsPass(train).fits })),
      basket: this.basketSummary(),
      version: this.version,
      lastPurchase: this.lastPurchase ? { ...this.lastPurchase } : null,
      easyPass: this.easyPass ? { active: true, ...this.easyPass } : { active: false },
      contact: contact,
    };
  }

  /**
   * Find trains that match. Changes nothing.
   *
   * :param filters: Optional from, to, stepFreeOnly and maxPriceEuros.
   * :return: The matching trains.
   */
  searchTrains(filters = {}) {
    const from = (filters.from || "").trim().toLowerCase();
    const to = (filters.to || "").trim().toLowerCase();
    const matches = TRAINS.filter((train) => {
      if (from && train.from.toLowerCase() !== from) return false;
      if (to && train.to.toLowerCase() !== to) return false;
      if (filters.stepFreeOnly && !train.stepFree) return false;
      if (typeof filters.maxPriceEuros === "number" && train.price > filters.maxPriceEuros) return false;
      return true;
    });
    return { ok: true, trains: matches.map(RiverRail.describe), count: matches.length };
  }

  /**
   * Add tickets for one train to the basket.
   *
   * :param id: The train id.
   * :param quantity: How many tickets to add.
   * :return: The new state, or ok false with a reason.
   */
  addToBasket(id, quantity = 1) {
    const train = TRAINS.find((candidate) => candidate.id === id);
    if (!train) {
      return { ok: false, reason: `There is no train ${id}.`, field: "id" };
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      return { ok: false, reason: "Add at least one ticket.", field: "quantity" };
    }
    const now = this.basket.get(id) || 0;
    if (now + quantity > MAX_TICKETS) {
      return { ok: false, reason: `You can buy at most ${MAX_TICKETS} tickets for one train.`, field: "quantity" };
    }
    this.basket.set(id, now + quantity);
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  /**
   * Remove one train from the basket.
   *
   * :param id: The train id.
   * :return: The new state, or ok false with a reason.
   */
  removeFromBasket(id) {
    if (!this.basket.has(id)) {
      return { ok: false, reason: `Train ${id} is not in the basket.`, field: "id" };
    }
    this.basket.delete(id);
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  /**
   * Check a purchase without making it.
   *
   * :param details: name and expectedVersion.
   * :return: ok with the items and total, or ok false with a reason.
   */
  checkPurchase(details) {
    const name = String(details.name || "").trim();
    if (!name) {
      return { ok: false, reason: "Please give the traveller's name.", field: "name" };
    }
    if (name.length > 80) {
      return { ok: false, reason: "The name can be at most 80 characters.", field: "name" };
    }
    if (this.basket.size === 0) {
      return { ok: false, reason: "The basket is empty.", field: "basket" };
    }
    if (details.expectedVersion !== this.version) {
      return { ok: false, reason: "The basket changed. Read it again before buying.", field: "expectedVersion" };
    }
    const summary = this.basketSummary();
    return { ok: true, name: name, items: summary.items, total: summary.total };
  }

  /**
   * Buy the tickets in the basket. Demo only: nothing is charged.
   *
   * :param details: name and expectedVersion.
   * :return: The receipt, or ok false with a reason.
   */
  buyTickets(details) {
    const check = this.checkPurchase(details);
    if (!check.ok) {
      return check;
    }
    const code = `RR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    this.lastPurchase = {
      code: code,
      name: check.name,
      tickets: check.items.map((item) => `${item.quantity} × ${item.from} → ${item.to} at ${item.departs}`),
      total: check.total,
    };
    this.basket.clear();
    this.version += 1;
    this.render();
    return { ok: true, receipt: { ...this.lastPurchase }, note: "Demo purchase: nothing was charged." };
  }

  /**
   * Turn on an Easy Pass. The page changes for the traveller at once.
   *
   * :param pass: The shared needs.
   * :return: The new state.
   */
  setEasyPass(pass) {
    this.easyPass = { ...pass };
    this.render();
    return { ok: true, ...this.getState() };
  }

  /**
   * Turn the Easy Pass off.
   *
   * :return: The new state.
   */
  clearEasyPass() {
    this.easyPass = null;
    this.render();
    return { ok: true, ...this.getState() };
  }

  /**
   * One train card.
   *
   * :param train: A timetable entry.
   * :return: HTML.
   */
  trainCard(train) {
    const pass = this.easyPass;
    const simple = pass && pass.simpleWords;
    const fit = this.fitsPass(train);
    const board = train.stepFree
      ? `<span class="tag ok">${simple ? "No steps. Easy to get on." : "Step-free boarding"}</span>`
      : `<span class="tag warn">${simple ? "Has steps to get on" : "Steps to board"}</span>`;
    const detail = simple
      ? `<p class="plain">Leaves at <b>${esc(plainTime(train.time))}</b>. The trip takes ${esc(plainHours(train.hours))}.</p>`
      : `<div class="meta"><span>${train.hours} h</span><span class="dot"></span><span>Direct</span><span class="dot"></span><span>${train.id}</span></div>`;
    return `
      <article class="train ${fit.fits ? "" : "dim"}" aria-label="${esc(train.from)} to ${esc(train.to)}">
        <div class="route">
          <div class="time">${esc(train.time)}</div>
          <div class="line"><span></span></div>
          <div class="cities"><b>${esc(train.from)}</b> <span class="arrow">→</span> <b>${esc(train.to)}</b></div>
          ${detail}
          ${board}
          ${fit.fits ? (pass ? `<span class="tag fit">Fits your Easy Pass</span>` : "") : `<span class="tag nofit">Not for you: ${esc(fit.reason)}</span>`}
        </div>
        <div class="buy">
          <div class="price">${euro(train.price)}</div>
          <button type="button" data-add="${train.id}">${simple ? "Choose this train" : "Add to basket"}</button>
        </div>
      </article>`;
  }

  /**
   * Draw the whole page from state.
   */
  render() {
    if (typeof document === "undefined") return;
    const pass = this.easyPass;
    const body = document.body;
    if (body && body.classList) {
      body.classList.toggle("ep-on", Boolean(pass));
      body.classList.toggle("ep-large", Boolean(pass && pass.largeText));
      document.documentElement.classList.toggle("ep-large", Boolean(pass && pass.largeText));
      body.classList.toggle("ep-contrast", Boolean(pass && pass.highContrast));
    }
    const list = document.querySelector("#trains");
    if (list) {
      const order = [...TRAINS].sort((a, b) => Number(this.fitsPass(b).fits) - Number(this.fitsPass(a).fits));
      list.innerHTML = order.map((train) => this.trainCard(train)).join("");
    }
    const banner = document.querySelector("#pass-banner");
    if (banner) {
      banner.hidden = !pass;
      if (pass) {
        const chips = [
          pass.largeText && "Big text",
          pass.highContrast && "High contrast",
          pass.simpleWords && "Simple words",
          pass.stepFree && "Step-free only",
          typeof pass.budgetEuros === "number" && `Budget ${euro(pass.budgetEuros)}`,
        ].filter(Boolean);
        const title = document.querySelector("#pass-title");
        if (title) title.textContent = `Easy Pass on${pass.name ? ` for ${pass.name}` : ""}. This page now fits you.`;
        const list2 = document.querySelector("#pass-chips");
        if (list2) list2.innerHTML = chips.map((chip) => `<li>${esc(chip)}</li>`).join("");
      }
    }
    const offer = document.querySelector("#pass-offer");
    if (offer) offer.hidden = Boolean(pass);
    const basket = document.querySelector("#basket");
    if (basket) {
      const summary = this.basketSummary();
      basket.innerHTML = summary.items.length
        ? `<ul class="lines">${summary.items.map((item) => `
            <li><span>${item.quantity} × ${esc(item.from)} → ${esc(item.to)} · ${esc(item.departs)}</span>
            <span>${esc(item.subtotal)} <button type="button" class="link" data-remove="${item.id}">Remove</button></span></li>`).join("")}</ul>
            <div class="total"><span>Total</span><b>${esc(summary.total)}</b></div>`
        : `<p class="empty">${pass && pass.simpleWords ? "You have not chosen a train yet." : "Your basket is empty."}</p>`;
    }
    const receipt = document.querySelector("#receipt");
    if (receipt) {
      receipt.textContent = this.lastPurchase
        ? `Booked! Code ${this.lastPurchase.code} for ${this.lastPurchase.name}: ${this.lastPurchase.tickets.join(", ")}. Total ${this.lastPurchase.total} (demo, nothing charged).`
        : "";
    }
  }
}

/**
 * Holds the one page object and wires the page's own buttons to it.
 */
export class App {
  static page = new RiverRail();

  static start() {
    if (typeof document === "undefined") return;
    App.page.render();
    document.querySelector("#trains")?.addEventListener("click", (event) => {
      const id = event.target?.dataset?.add;
      if (id) App.page.addToBasket(id, 1);
    });
    document.querySelector("#basket")?.addEventListener("click", (event) => {
      const id = event.target?.dataset?.remove;
      if (id) App.page.removeFromBasket(id);
    });
    EasyPassUI.start({ siteId: "river-rail", siteName: "River Rail", page: App.page, demoPass: DEMO_PASS });
    document.querySelector("#buy-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = document.querySelector("#buyer-name");
      const error = document.querySelector("#buy-error");
      const details = { name: input.value, expectedVersion: App.page.version };
      const check = App.page.checkPurchase(details);
      if (!check.ok) {
        if (error) error.textContent = check.reason;
        return;
      }
      const simple = App.page.easyPass?.simpleWords;
      const yes = await EasyPassUI.calmConfirm({
        title: simple ? "Buy these tickets now?" : "Buy these tickets?",
        sentence: simple ? "Please check. Press Yes only if this is right. This is a demo. You pay nothing." : "We will book the tickets below. This is a demo, so nothing is charged.",
        lines: { "Tickets": check.items.map((item) => `${item.quantity} × ${item.from} → ${item.to} at ${item.departs}`).join("; "), "Total": check.total, "Traveller": check.name },
        warning: EasyPassUI.moneyWarning(App.page.basketSummary().totalEuros),
        confirm: "Yes, buy the tickets",
        decline: "No, go back",
      });
      if (!yes) return;
      const result = App.page.buyTickets(details);
      if (error) error.textContent = result.ok ? "" : result.reason;
    });
  }
}

App.start();
