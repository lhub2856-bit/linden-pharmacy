# Linden Pharmacy × Easy Pass

**Live demo:** https://lhub2856-bit.github.io/linden-pharmacy/

The second website in the **Easy Pass** entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Main project: [lhub2856-bit/easy-pass](https://github.com/lhub2856-bit/easy-pass) (River Rail train site and the Easy Pass maker).

## What it is
Linden Pharmacy is a made-up neighbourhood pharmacy in Berlin with an AI assistant. It sells everyday health products (eye drops, a large-print pill box, a blood pressure monitor and more) with free next-morning home delivery.

It shows that **one Easy Pass works on many independent websites**:
- Make your pass once at the [Easy Pass maker](https://lhub2856-bit.github.io/easy-pass/my-pass.html): big text, high contrast, simple words, step-free access, budget, language, and a private note.
- On Linden Pharmacy, click **Load my Easy Pass**. The site asks for your permission and lists exactly what it will see. Your private note is never shared.
- After you say yes, the page adapts: bigger text, simple product descriptions, and products that need a shop visit (the shop has steps) or cost more than your budget move down and fade.
- A **"What this site saw"** receipt shows the fields shared and when. **Stop sharing** turns it off at once, in every open tab.

## The AI assistant
- Two agents: `pharmacy_assistant` (front) and `product_finder` (matches products to your needs).
- Site actions: `get_pharmacy_state`, `search_products`, `add_to_basket`, `remove_from_basket`, `place_order` (irreversible: a large, calm confirmation card asks you first, with a gentle warning when the total is over your budget).
- The assistant follows your pass: short, calm sentences and your chosen language.
- **Read to me** and **Speak to ask** use the browser's own speech features. No audio is uploaded by this site.
- It is not a doctor and never gives a diagnosis or a dose.

## Agents helping each other
River Rail's assistant can ask Linden Pharmacy's assistant, for example: "Dry-eye drops, home delivery in Berlin before 8:00 tomorrow?". The pharmacy answers with the product, price and delivery time, and the River Rail assistant passes it on in simple words.
- The `bridge/` folder shares only public facts (products, prices, delivery times) with other agent sites. No basket, no order, no Easy Pass and nothing personal is shared.
- Requests between sites never contain names, contact details or anything from the Easy Pass.

## How it follows the open agentic web spec
- `agent-manifest.json` and `linden_pharmacy.network.json` describe the agent network (Neuro SAN format).
- The browser runtime from the challenge's `agentify-website` skill runs the network in the visitor's browser. No server, no database.
- Visitors bring their own AI key. The key stays in the visitor's browser and is never in this repository.

## Try it
1. Open the live demo and click **Load my Easy Pass**, then **Yes, share**.
2. Under **Ask Linden Pharmacy**, open **AI model settings**, paste a free Groq key (`gsk_...`) and select **Save and start**.
3. Ask: "I have dry eyes. What can you bring to my home?"

Free AI keys have a per-minute limit, so an answer can take 20 to 60 seconds.

All products, prices and orders are made up. Nothing is charged, and nothing here is medical advice.

Runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), used under its license.
