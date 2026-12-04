// The reads Linden Pharmacy shares with other agent sites (such as River Rail), through
// its action bridge. They return only what the public page shows: products, prices and
// delivery times. No basket, no order, nothing about any visitor, and never an Easy Pass.
import { PRODUCTS, euro, DELIVERY } from "../catalog.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.searchAction());
  }

  static describe(p) {
    return { id: p.id, name: p.name, plainDescription: p.plain, price: euro(p.price), priceEuros: p.price, homeDelivery: p.homeDelivery };
  }

  static readStateAction() {
    return {
      name: "get_pharmacy_state",
      description: "Read Linden Pharmacy's public shelf (products, plain descriptions, prices, home delivery) and its delivery times. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ products: PRODUCTS.map(BridgeActions.describe), delivery: DELIVERY, page: new URL("../index.html", import.meta.url).href }),
    };
  }

  static searchAction() {
    return {
      name: "search_products",
      description: "Find Linden Pharmacy products by words about the need, home delivery and highest price. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60 },
          homeDeliveryOnly: { type: "boolean" },
          maxPriceEuros: { type: "integer", minimum: 0, maximum: 1000 },
        },
      },
      execute: (args = {}) => {
        const words = String(args.query || "").toLowerCase().split(/[^a-z0-9+.]+/).filter((w) => w.length > 2);
        const found = PRODUCTS.filter((p) => {
          const text = `${p.name} ${p.plain} ${p.detail}`.toLowerCase();
          if (words.length && !words.some((w) => text.includes(w))) return false;
          if (args.homeDeliveryOnly && !p.homeDelivery) return false;
          if (typeof args.maxPriceEuros === "number" && p.price > args.maxPriceEuros) return false;
          return true;
        });
        return { ok: true, products: found.map(BridgeActions.describe), count: found.length, delivery: DELIVERY };
      },
    };
  }
}

export const registerActions = BridgeActions.registerActions;
