// Linden Pharmacy's demo shelf. Every product and price is made up.
// homeDelivery: true when the product can be brought to the visitor's home.
// The shop itself has two steps at the door, so a pickup-only product does not suit
// a visitor who needs step-free access.

import { EasyPassStore } from "./easy-pass-store.js";

export const PRODUCTS = [
  { id: "LP01", name: "Eye drops for dry eyes", plain: "Drops that help dry, tired eyes.", detail: "Lubricating eye drops, 10 ml, preservative-free", price: 8, homeDelivery: true },
  { id: "LP02", name: "Blood pressure monitor", plain: "A small machine that checks your blood pressure at home.", detail: "Upper-arm digital monitor with large display, memory for 2 users", price: 45, homeDelivery: true },
  { id: "LP03", name: "Large-print weekly pill box", plain: "A box with big letters to keep pills for each day.", detail: "7-day organiser, morning and evening, large-print lids", price: 12, homeDelivery: true },
  { id: "LP04", name: "Vitamin D3 tablets", plain: "Small tablets with vitamin D for strong bones.", detail: "1000 IU, 90 tablets", price: 9, homeDelivery: true },
  { id: "LP05", name: "Reading glasses +2.0", plain: "Glasses that make small text easier to read.", detail: "Strength +2.0, try on in the shop, pickup only", price: 19, homeDelivery: false },
  { id: "LP06", name: "Folding walking stick", plain: "A light stick that helps you walk. It folds up small.", detail: "Adjustable aluminium cane, fitted in the shop, pickup only", price: 34, homeDelivery: false },
  { id: "LP07", name: "Massage chair cushion", plain: "A soft cushion that massages your back.", detail: "Shiatsu cushion with heat, mains powered", price: 89, homeDelivery: true },
];

export const MAX_ITEMS = 5;

// When home deliveries arrive. Made up for the demo.
export const DELIVERY = "Free home delivery in Berlin. Order before 6 pm and it arrives the next morning between 6:30 and 7:30 am. Orders after 6 pm arrive the morning after.";

export function euro(amount) {
  // Shows the visitor's own currency too when their Easy Pass asks for it.
  return EasyPassStore.money(amount);
}
