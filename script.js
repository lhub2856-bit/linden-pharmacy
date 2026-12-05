// Linden Pharmacy demo page. The page's buttons and the assistant call the same methods
// on App.page, so both follow one set of rules. All products and prices are made up.

import { PRODUCTS, MAX_ITEMS, euro, DELIVERY } from "./catalog.js";
import { EasyPassUI } from "./easy-pass-ui.js";

export { PRODUCTS, MAX_ITEMS, euro };

/** The demo Easy Pass, used when this browser has no saved pass. */
export const DEMO_PASS = {
  name: "Ingrid",
  largeText: true,
  highContrast: true,
  simpleWords: true,
  stepFree: true,
  budgetEuros: 50,
};

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/**
 * The Linden Pharmacy page: shelf, basket, demo order and the visitor's Easy Pass.
 */
// A picture for each product card. Decoration only: screen readers skip it.
const PRODUCT_ICONS = {
  LP01: ["👁️", "blue"], LP02: ["❤️", "rose"], LP03: ["💊", "amber"], LP04: ["☀️", "amber"],
  LP05: ["👓", "blue"], LP06: ["🦯", "green"], LP07: ["💆", "rose"],
};

export class Pharmacy {
  constructor() {
    this.basket = new Map();
    this.version = 0;
    this.lastOrder = null;
    this.easyPass = null;
  }

  productIds() {
    return PRODUCTS.map((p) => p.id);
  }

  static describe(p) {
    return {
      id: p.id,
      name: p.name,
      plainDescription: p.plain,
      detail: p.detail,
      price: euro(p.price),
      priceEuros: p.price,
      homeDelivery: p.homeDelivery,
      howToGetIt: p.homeDelivery ? "Free home delivery" : "Pickup in the shop only (two steps at the door)",
    };
  }

  /**
   * Whether a product suits the active Easy Pass, and why not.
   */
  fitsPass(p) {
    const pass = this.easyPass;
    if (!pass) return { fits: true, reason: "" };
    if (pass.stepFree && !p.homeDelivery) return { fits: false, reason: "Pickup only, and the shop has steps" };
    if (typeof pass.budgetEuros === "number" && p.price > pass.budgetEuros) return { fits: false, reason: `Costs more than your budget of ${euro(pass.budgetEuros)}` };
    return { fits: true, reason: "" };
  }

  basketSummary() {
    const items = [];
    let total = 0;
    for (const [id, quantity] of this.basket) {
      const p = PRODUCTS.find((c) => c.id === id);
      items.push({ ...Pharmacy.describe(p), quantity, subtotal: euro(p.price * quantity) });
      total += p.price * quantity;
    }
    return { items, total: euro(total), totalEuros: total };
  }

  getState() {
    const contact = typeof document !== "undefined" ? document.querySelector("#contact")?.textContent.trim() || "" : "";
    return {
      products: PRODUCTS.map((p) => ({ ...Pharmacy.describe(p), fitsEasyPass: this.fitsPass(p).fits })),
      basket: this.basketSummary(),
      version: this.version,
      lastOrder: this.lastOrder ? { ...this.lastOrder } : null,
      easyPass: this.easyPass ? { active: true, ...this.easyPass } : { active: false },
      shop: "Linden Pharmacy, Lindenstrasse 12, Berlin. Two steps at the door.",
      delivery: DELIVERY,
      contact,
    };
  }

  searchProducts(filters = {}) {
    const words = String(filters.query || "").toLowerCase().split(/[^a-z0-9+.]+/).filter((w) => w.length > 2);
    const matches = PRODUCTS.filter((p) => {
      const text = `${p.name} ${p.plain} ${p.detail}`.toLowerCase();
      if (words.length && !words.some((w) => text.includes(w))) return false;
      if (filters.homeDeliveryOnly && !p.homeDelivery) return false;
      if (typeof filters.maxPriceEuros === "number" && p.price > filters.maxPriceEuros) return false;
      return true;
    });
    return { ok: true, products: matches.map(Pharmacy.describe), count: matches.length };
  }

  addToBasket(id, quantity = 1) {
    const p = PRODUCTS.find((c) => c.id === id);
    if (!p) return { ok: false, reason: `There is no product ${id}.`, field: "id" };
    if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, reason: "Add at least one.", field: "quantity" };
    const now = this.basket.get(id) || 0;
    if (now + quantity > MAX_ITEMS) return { ok: false, reason: `You can order at most ${MAX_ITEMS} of one product.`, field: "quantity" };
    this.basket.set(id, now + quantity);
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  removeFromBasket(id) {
    if (!this.basket.has(id)) return { ok: false, reason: `Product ${id} is not in the basket.`, field: "id" };
    this.basket.delete(id);
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  checkOrder(details) {
    const name = String(details.name || "").trim();
    if (!name) return { ok: false, reason: "Please give the customer's name.", field: "name" };
    if (name.length > 80) return { ok: false, reason: "The name can be at most 80 characters.", field: "name" };
    if (this.basket.size === 0) return { ok: false, reason: "The basket is empty.", field: "basket" };
    if (details.expectedVersion !== this.version) return { ok: false, reason: "The basket changed. Read it again before ordering.", field: "expectedVersion" };
    const summary = this.basketSummary();
    const pickup = summary.items.some((item) => !item.homeDelivery);
    return { ok: true, name, items: summary.items, total: summary.total, delivery: pickup ? "Pickup in the shop" : "Free home delivery tomorrow" };
  }

  placeOrder(details) {
    const check = this.checkOrder(details);
    if (!check.ok) return check;
    this.lastOrder = {
      code: `LP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      name: check.name,
      items: check.items.map((item) => `${item.quantity} × ${item.name}`),
      total: check.total,
      delivery: check.delivery,
    };
    this.basket.clear();
    this.version += 1;
    this.render();
    return { ok: true, receipt: { ...this.lastOrder }, note: "Demo order: nothing was charged." };
  }

  setEasyPass(pass) {
    this.easyPass = { ...pass };
    this.render();
    return { ok: true, ...this.getState() };
  }

  clearEasyPass() {
    this.easyPass = null;
    this.render();
    return { ok: true, ...this.getState() };
  }

  productCard(p) {
    const pass = this.easyPass;
    const simple = pass && pass.simpleWords;
    const fit = this.fitsPass(p);
    const how = p.homeDelivery
      ? `<span class="tag ok">${simple ? "We bring it to your home" : "Free home delivery"}</span>`
      : `<span class="tag warn">${simple ? "You must come to the shop" : "Pickup only"}</span>`;
    return `
      <article class="train ${fit.fits ? "" : "dim"}" aria-label="${esc(p.name)}">
        <div class="p-icon" data-tone="${PRODUCT_ICONS[p.id]?.[1] || "green"}" aria-hidden="true">${PRODUCT_ICONS[p.id]?.[0] || "✚"}</div>
        <div class="route">
          <div class="cities"><b>${esc(p.name)}</b></div>
          <p class="plain">${esc(simple ? p.plain : p.detail)}</p>
          ${how}
          ${fit.fits ? (pass ? `<span class="tag fit">Fits your Easy Pass</span>` : "") : `<span class="tag nofit">Not for you: ${esc(fit.reason)}</span>`}
        </div>
        <div class="buy">
          <div class="price">${euro(p.price)}</div>
          <button type="button" data-add="${p.id}">${simple ? "I want this" : "Add to basket"}</button>
        </div>
      </article>`;
  }

  render() {
    if (typeof document === "undefined") return;
    const pass = this.easyPass;
    const body = document.body;
    body.classList.toggle("ep-on", Boolean(pass));
    body.classList.toggle("ep-large", Boolean(pass && pass.largeText));
    document.documentElement.classList.toggle("ep-large", Boolean(pass && pass.largeText));
    body.classList.toggle("ep-contrast", Boolean(pass && pass.highContrast));
    const list = document.querySelector("#trains");
    if (list) {
      const order = [...PRODUCTS].sort((a, b) => Number(this.fitsPass(b).fits) - Number(this.fitsPass(a).fits));
      list.innerHTML = order.map((p) => this.productCard(p)).join("");
    }
    const banner = document.querySelector("#pass-banner");
    if (banner) {
      banner.hidden = !pass;
      if (pass) {
        const chips = [
          pass.largeText && "Big text",
          pass.highContrast && "High contrast",
          pass.simpleWords && "Simple words",
          pass.stepFree && "Home delivery only",
          typeof pass.budgetEuros === "number" && `Budget ${euro(pass.budgetEuros)}`,
        ].filter(Boolean);
        document.querySelector("#pass-title").textContent = `Easy Pass on${pass.name ? ` for ${pass.name}` : ""}. This page now fits you.`;
        document.querySelector("#pass-chips").innerHTML = chips.map((chip) => `<li>${esc(chip)}</li>`).join("");
      }
    }
    const offer = document.querySelector("#pass-offer");
    if (offer) offer.hidden = Boolean(pass);
    const basket = document.querySelector("#basket");
    if (basket) {
      const summary = this.basketSummary();
      basket.innerHTML = summary.items.length
        ? `<ul class="lines">${summary.items.map((item) => `
            <li><span>${item.quantity} × ${esc(item.name)}</span>
            <span>${esc(item.subtotal)} <button type="button" class="link" data-remove="${item.id}">Remove</button></span></li>`).join("")}</ul>
            <div class="total"><span>Total</span><b>${esc(summary.total)}</b></div>`
        : `<p class="empty">${pass && pass.simpleWords ? "You have not chosen anything yet." : "Your basket is empty."}</p>`;
    }
    const receipt = document.querySelector("#receipt");
    if (receipt) {
      receipt.textContent = this.lastOrder
        ? `Ordered! Code ${this.lastOrder.code} for ${this.lastOrder.name}: ${this.lastOrder.items.join(", ")}. Total ${this.lastOrder.total}. ${this.lastOrder.delivery} (demo, nothing charged).`
        : "";
    }
    EasyPassUI.invoiceTools(this.lastOrder && { site: "Linden Pharmacy", code: this.lastOrder.code, name: this.lastOrder.name,
      lines: this.lastOrder.items, total: this.lastOrder.total, extra: this.lastOrder.delivery });
  }
}

/**
 * Holds the one page object and wires the page's own buttons to it.
 */
export class App {
  static page = new Pharmacy();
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
    EasyPassUI.start({ siteId: "linden-pharmacy", siteName: "Linden Pharmacy", page: App.page, demoPass: DEMO_PASS });
    document.querySelector("#buy-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = document.querySelector("#buyer-name");
      const error = document.querySelector("#buy-error");
      const details = { name: input.value, expectedVersion: App.page.version };
      const check = App.page.checkOrder(details);
      if (!check.ok) {
        if (error) error.textContent = check.reason;
        return;
      }
      const simple = App.page.easyPass?.simpleWords;
      const yes = await EasyPassUI.calmConfirm({
        title: simple ? "Order these things now?" : "Place this order?",
        sentence: simple ? "Please check. Press Yes only if this is right. This is a demo. You pay nothing." : "We will order the products below. This is a demo, so nothing is charged.",
        lines: { "Products": check.items.map((item) => `${item.quantity} × ${item.name}`).join("; "), "Total": check.total, "Delivery": check.delivery, "Customer": check.name },
        warning: EasyPassUI.moneyWarning(App.page.basketSummary().totalEuros),
        confirm: "Yes, place the order",
        decline: "No, go back",
      });
      if (!yes) return;
      const result = App.page.placeOrder(details);
      if (error) error.textContent = result.ok ? "" : result.reason;
    });
  }
}

App.start();
