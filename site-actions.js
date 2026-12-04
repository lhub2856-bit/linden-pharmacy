// Registers Linden Pharmacy's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { EasyPassUI } from "./easy-pass-ui.js";
import { App, MAX_ITEMS } from "./script.js";

class SiteActions {
  static registerActions(registry) {
    const actions_register = (definition) => registry.register(definition);
    // Check the Easy Pass consent again before every agent action, so "Stop sharing" in
    // any tab takes effect before the assistant reads or changes anything.
    const checked = (definition) => ({ ...definition, execute: (args, context) => { EasyPassUI.sync(); return definition.execute(args, context); } });
    const actions = { register: (definition) => actions_register(checked(definition)) };
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.addAction());
    actions.register(SiteActions.removeAction());
    actions.register(SiteActions.orderAction());
  }

  static readStateAction() {
    return {
      name: "get_pharmacy_state",
      description: "Read Linden Pharmacy's shelf (every product with plain description, price and whether it can be delivered home), the visitor's active Easy Pass, the basket with its version, the last order, the shop address and the help desk. Call it before answering about products or the basket, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static searchAction() {
    return {
      name: "search_products",
      description: "Find products by words about the need (such as dry eyes, pills, blood pressure, walking), home delivery and highest price. Leave out any filter the visitor did not give. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60, description: "Words about what the visitor needs, such as 'dry eyes'." },
          homeDeliveryOnly: { type: "boolean", description: "True when the visitor needs the product brought home, for example when they need step-free access." },
          maxPriceEuros: { type: "integer", minimum: 0, maximum: 1000, description: "Highest price in euros that the visitor accepts." },
        },
      },
      execute: (args) => App.page.searchProducts(args),
    };
  }

  static addAction() {
    return {
      name: "add_to_basket",
      description: "Call it only when the visitor asks. Add one product, by id from website_get_pharmacy_state or website_search_products, to the visible basket. Returns the updated state with the new version, or ok false with a reason. Does not order anything.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "quantity"],
        properties: {
          id: { type: "string", enum: App.page.productIds(), description: "Product id." },
          quantity: { type: "integer", minimum: 1, maximum: MAX_ITEMS, description: "How many to add." },
        },
      },
      execute: (args) => App.page.addToBasket(args.id, args.quantity),
    };
  }

  static removeAction() {
    return {
      name: "remove_from_basket",
      description: "Call it only when the visitor asks. Remove one product from the basket. Returns the updated state with the new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", enum: App.page.productIds(), description: "Product id in the basket." } },
      },
      execute: (args) => App.page.removeFromBasket(args.id),
    };
  }

  static orderAction() {
    return {
      name: "place_order",
      description: "Order everything in the basket (demo: nothing is charged). First ask for the customer's name. In the turn you call it, first call website_get_pharmacy_state and wait for its result: this needs the basket's current version. The browser asks the visitor to confirm. Returns the receipt with an order code, or ok false with a reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "expectedVersion"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80, description: "The customer's name, as the visitor gave it." },
          expectedVersion: { type: "integer", minimum: 0, description: "The latest basket version in this turn." },
        },
      },
      execute: (args) => App.page.placeOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
