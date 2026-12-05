// Easy Pass store: the traveller's pass lives only in this browser (localStorage).
//
// Three kinds of data, kept apart on purpose:
//   1. The shared pass  (easyPass.v1)          what websites may read after consent.
//   2. The private note (easyPass.private.v1)  never given to any website, AI or agent.
//   3. Consent records  (easyPass.consent.v1)  which site said yes, to which fields, when.
//
// Every change is announced on a BroadcastChannel (and by the browser's own "storage"
// event) so open tabs update at once, without a reload.

const SHARED_KEY = "easyPass.v1";
const PRIVATE_KEY = "easyPass.private.v1";
const CONSENT_KEY = "easyPass.consent.v1";
const CHANNEL = "easy-pass";

export const LANGUAGES = {
  en: "English",
  de: "Deutsch (German)",
  fr: "Français (French)",
  es: "Español (Spanish)",
  it: "Italiano (Italian)",
  nl: "Nederlands (Dutch)",
  pl: "Polski (Polish)",
};

// Prices on River Rail and Linden Pharmacy are set in euros. A visitor can choose to
// see them in their own currency too. These are fixed demo rates (1 euro = rate),
// written here on purpose: the page never calls an outside rate service, so nobody
// learns what currency a visitor chose.
export const CURRENCIES = {
  EUR: { label: "Euro (€)", rate: 1 },
  USD: { label: "US dollar ($)", rate: 1.08 },
  GBP: { label: "British pound (£)", rate: 0.85 },
  PKR: { label: "Pakistani rupee (Rs)", rate: 300 },
  INR: { label: "Indian rupee (₹)", rate: 90 },
  CAD: { label: "Canadian dollar (C$)", rate: 1.47 },
  CHF: { label: "Swiss franc (CHF)", rate: 0.95 },
  PLN: { label: "Polish złoty (zł)", rate: 4.3 },
};
let displayCurrency = "EUR";

function readJson(key, fallback) {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let channel = null;
function getChannel() {
  if (!channel && typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(CHANNEL);
  return channel;
}

export class EasyPassStore {
  /**
   * Keep only known fields with the right types. Anything else is dropped, so a website
   * can never receive a field the traveller did not choose.
   */
  static clean(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const budget = Number(r.budgetEuros);
    return {
      name: String(r.name || "").replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40),
      largeText: r.largeText === true,
      highContrast: r.highContrast === true,
      simpleWords: r.simpleWords === true,
      stepFree: r.stepFree === true,
      budgetEuros: r.budgetEuros !== null && r.budgetEuros !== "" && r.budgetEuros !== undefined && Number.isFinite(budget) && budget >= 0 && budget <= 1000 ? Math.round(budget) : null,
      language: Object.hasOwn(LANGUAGES, r.language) ? r.language : "en",
      currency: Object.hasOwn(CURRENCIES, r.currency) ? r.currency : "EUR",
    };
  }

  /** Show prices in this currency from now on (the site calls this with the pass). */
  static setCurrency(code) {
    displayCurrency = Object.hasOwn(CURRENCIES, code) ? code : "EUR";
  }

  /**
   * A euro amount as the visitor wants to see it, for example "about $53 (€49)".
   * The euro price always stays visible, because that is what the site charges.
   */
  static money(euros, code = displayCurrency) {
    const amount = Number(euros) || 0;
    if (!Object.hasOwn(CURRENCIES, code) || code === "EUR") return `€${amount}`;
    const local = Math.round(amount * CURRENCIES[code].rate);
    let text;
    try {
      text = new Intl.NumberFormat("en-GB", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(local);
    } catch {
      text = `${code} ${local}`;
    }
    return `about ${text} (€${amount})`;
  }

  /** Plain-English list of what the pass shares. */
  static describe(pass) {
    return [
      pass.name && `First name: ${pass.name}`,
      pass.largeText && "Big text",
      pass.highContrast && "High contrast",
      pass.simpleWords && "Simple words",
      pass.stepFree && "Step-free access",
      typeof pass.budgetEuros === "number" && `Budget ${EasyPassStore.money(pass.budgetEuros, pass.currency)}`,
      pass.currency && pass.currency !== "EUR" && `Currency: ${CURRENCIES[pass.currency].label}`,
      pass.language && pass.language !== "en" && `Language: ${LANGUAGES[pass.language]}`,
    ].filter(Boolean);
  }

  // ---- Shared pass ----

  static save(pass, privateNote) {
    const ok = writeJson(SHARED_KEY, EasyPassStore.clean(pass));
    try {
      localStorage.setItem(PRIVATE_KEY, String(privateNote || "").slice(0, 200));
    } catch {
      // The private note simply is not kept.
    }
    EasyPassStore.announce("pass-changed");
    return ok;
  }

  /** The shared pass, or null. Never includes the private note. */
  static load() {
    const raw = readJson(SHARED_KEY, null);
    return raw ? EasyPassStore.clean(raw) : null;
  }

  /** The private note. Only the Easy Pass maker page calls this. */
  static loadPrivate() {
    try {
      return localStorage.getItem(PRIVATE_KEY) || "";
    } catch {
      return "";
    }
  }

  /** Delete the pass, the private note and every consent. */
  static remove() {
    try {
      localStorage.removeItem(SHARED_KEY);
      localStorage.removeItem(PRIVATE_KEY);
      localStorage.removeItem(CONSENT_KEY);
    } catch {
      // Nothing to remove.
    }
    EasyPassStore.announce("pass-deleted");
  }

  // ---- Consent, one record per website ----

  static consents() {
    const all = readJson(CONSENT_KEY, {});
    return all && typeof all === "object" ? all : {};
  }

  /** The consent record for one site, or null. */
  static consentFor(siteId) {
    const record = EasyPassStore.consents()[siteId];
    return record && typeof record.at === "string" ? record : null;
  }

  /** Remember that the traveller said yes to this site, with the fields it saw. */
  static grant(siteId, siteName, pass) {
    const all = EasyPassStore.consents();
    all[siteId] = { siteName, at: new Date().toISOString(), fields: EasyPassStore.describe(pass) };
    writeJson(CONSENT_KEY, all);
    EasyPassStore.announce("consent-changed", siteId);
    return all[siteId];
  }

  /** Stop sharing with one site. */
  static revoke(siteId) {
    const all = EasyPassStore.consents();
    delete all[siteId];
    writeJson(CONSENT_KEY, all);
    EasyPassStore.announce("consent-changed", siteId);
  }

  /**
   * The pass this site may use right now: only when the traveller has said yes to this
   * site and a pass exists. Sites call this before every agent action, so a "Stop
   * sharing" in any tab takes effect at once.
   */
  static passFor(siteId) {
    if (!EasyPassStore.consentFor(siteId)) return null;
    return EasyPassStore.load();
  }

  // ---- Live sync across tabs ----

  static announce(type, siteId = "") {
    try {
      getChannel()?.postMessage({ type, siteId, at: Date.now() });
    } catch {
      // Older browsers: the "storage" event below still reaches other tabs.
    }
  }

  /** Call back whenever the pass or a consent changes in any tab. Returns a stop function. */
  static subscribe(callback) {
    const ch = getChannel();
    const onMessage = (event) => callback(event.data || {});
    const onStorage = (event) => {
      if ([SHARED_KEY, CONSENT_KEY].includes(event.key) || event.key === null) callback({ type: "storage" });
    };
    ch?.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      ch?.removeEventListener("message", onMessage);
      window.removeEventListener("storage", onStorage);
    };
  }
}
