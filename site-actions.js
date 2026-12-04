// Registers River Rail's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { EasyPassUI } from "./easy-pass-ui.js";
import { App, MAX_TICKETS } from "./script.js";

/**
 * Describes the page's operations as actions the agents can call. Each one wraps a
 * method the page's own buttons use.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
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
    actions.register(SiteActions.buyAction());
  }

  static readStateAction() {
    return {
      name: "get_rail_state",
      description: "Read today's River Rail timetable (every train with departure time, journey hours, price and whether boarding is step-free), the visitor's basket with its version, the last purchase and the help desk contact. Call it before answering about trains or the basket, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static searchAction() {
    return {
      name: "search_trains",
      description: "Find today's trains by origin city, destination city, step-free boarding and highest price. Leave out any filter the visitor did not give. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          from: { type: "string", maxLength: 40, description: "Origin city: Berlin, Munich, Hamburg, Paris, Amsterdam, Vienna, Prague or Zurich." },
          to: { type: "string", maxLength: 40, description: "Destination city: Berlin, Munich, Hamburg, Paris, Amsterdam, Vienna, Prague or Zurich." },
          stepFreeOnly: { type: "boolean", description: "True when the visitor needs step-free boarding." },
          maxPriceEuros: { type: "integer", minimum: 0, maximum: 1000, description: "Highest price per ticket in euros that the visitor accepts." },
        },
      },
      execute: (args) => App.page.searchTrains(args),
    };
  }

  static addAction() {
    return {
      name: "add_to_basket",
      description: "Call it only when the visitor asks. Add tickets for one train, by id from website_get_rail_state or website_search_trains, to the visible basket. Returns the updated state with the new version, or ok false with a reason. Does not buy anything.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "quantity"],
        properties: {
          id: { type: "string", enum: App.page.trainIds(), description: "Train id." },
          quantity: { type: "integer", minimum: 1, maximum: MAX_TICKETS, description: "How many tickets to add." },
        },
      },
      execute: (args) => App.page.addToBasket(args.id, args.quantity),
    };
  }

  static removeAction() {
    return {
      name: "remove_from_basket",
      description: "Call it only when the visitor asks. Remove one train and all its tickets from the basket. Returns the updated state with the new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", enum: App.page.trainIds(), description: "Train id in the basket." },
        },
      },
      execute: (args) => App.page.removeFromBasket(args.id),
    };
  }

  static buyAction() {
    return {
      name: "buy_tickets",
      description: "Buy every ticket in the basket (demo: nothing is charged). First ask for the traveller's name. In the turn you call it, first call website_get_rail_state and wait for its result: this needs the basket's current version. The browser asks the visitor to confirm. Returns the receipt with a booking code, or ok false with a reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "expectedVersion"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80, description: "The traveller's name, as the visitor gave it." },
          expectedVersion: { type: "integer", minimum: 0, description: "The latest basket version in this turn, from website_get_rail_state or a basket change after it." },
        },
      },
      execute: (args) => App.page.buyTickets(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
