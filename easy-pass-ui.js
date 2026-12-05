// Easy Pass on a website: consent, the "What this site saw" receipt, Stop sharing,
// live sync with other tabs, the calm confirmation card, and browser-native voice.
// Shared by River Rail and Linden Pharmacy. No server, no upload: everything stays in
// this browser. Voice uses the browser's own Web Speech API.

import { EasyPassStore } from "./easy-pass-store.js";

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const $ = (selector) => document.querySelector(selector);

const SPEECH_LANG = { en: "en-GB", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT", nl: "nl-NL", pl: "pl-PL" };

export class EasyPassUI {
  static site = null; // { siteId, siteName, page, demoPass }

  /**
   * Connect a site's page to the traveller's Easy Pass.
   *
   * :param site: siteId (short, stable), siteName (shown to people), page (has
   *   setEasyPass and clearEasyPass) and demoPass (used when the browser has no pass).
   */
  static start(site) {
    EasyPassUI.site = site;
    $("#pass-load")?.addEventListener("click", () => EasyPassUI.askConsent());
    $("#consent-yes")?.addEventListener("click", () => EasyPassUI.accept());
    $("#consent-no")?.addEventListener("click", () => EasyPassUI.closeConsent());
    $("#pass-off")?.addEventListener("click", () => EasyPassUI.stopSharing());
    // Another tab changed the pass or a consent: apply it now, no reload.
    EasyPassStore.subscribe(() => EasyPassUI.sync());
    // Check again whenever the visitor comes back to this tab.
    window.addEventListener("focus", () => EasyPassUI.sync());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) EasyPassUI.sync(); });
    EasyPassUI.sync();
    EasyPassUI.startVoice();
  }

  /** The pass this site may use right now, or null. Agent actions call this first. */
  static currentPass() {
    return EasyPassUI.site ? EasyPassStore.passFor(EasyPassUI.site.siteId) : null;
  }

  /** Bring the page in line with the stored pass and consent. */
  static sync() {
    const { siteId, page } = EasyPassUI.site;
    const pass = EasyPassStore.passFor(siteId);
    EasyPassStore.setCurrency(pass?.currency);
    const shown = JSON.stringify(page.easyPass || null);
    if (pass && JSON.stringify(pass) !== shown) page.setEasyPass(pass);
    if (!pass && page.easyPass) page.clearEasyPass();
    EasyPassUI.renderReceipt();
  }

  static askConsent() {
    const { siteName, demoPass } = EasyPassUI.site;
    const saved = EasyPassStore.load();
    const pass = saved || EasyPassStore.clean(demoPass);
    $("#consent-title").textContent = `Let ${siteName} read your Easy Pass?`;
    $("#consent-who").textContent = saved
      ? `This is ${saved.name ? `${saved.name}'s` : "your"} Easy Pass from this browser. ${siteName} will see only:`
      : `You have no Easy Pass in this browser yet. We will use the demo pass (Ingrid, 78). ${siteName} will see only:`;
    const items = EasyPassStore.describe(pass);
    $("#consent-list").innerHTML = (items.length ? items : ["No needs chosen"]).map((t) => `<li>${esc(t)}</li>`).join("");
    $("#pass-consent").hidden = false;
    $("#pass-load").hidden = true;
    $("#consent-yes")?.focus();
  }

  static accept() {
    const { siteId, siteName, demoPass } = EasyPassUI.site;
    let pass = EasyPassStore.load();
    if (!pass) {
      // No pass yet: keep the demo pass as this browser's pass, so every site and tab
      // sees the same one.
      EasyPassStore.save(demoPass, "");
      pass = EasyPassStore.load();
    }
    EasyPassStore.grant(siteId, siteName, pass);
    EasyPassUI.closeConsent();
    EasyPassUI.sync();
  }

  static closeConsent() {
    $("#pass-consent").hidden = true;
    $("#pass-load").hidden = false;
  }

  /** Revoke this site's access and reset the page. Other tabs of this site follow. */
  static stopSharing() {
    EasyPassStore.revoke(EasyPassUI.site.siteId);
    EasyPassUI.sync();
  }

  /** The "What this site saw" receipt inside the Easy Pass banner. */
  static renderReceipt() {
    const box = $("#pass-receipt");
    if (!box) return;
    const record = EasyPassStore.consentFor(EasyPassUI.site.siteId);
    const pass = EasyPassStore.load();
    if (!record || !pass) {
      box.innerHTML = "";
      return;
    }
    const when = new Date(record.at);
    const time = Number.isNaN(when.getTime()) ? "" : when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    const fields = EasyPassStore.describe(pass);
    box.innerHTML = `
      <details class="receipt">
        <summary>What this site saw</summary>
        <p>You said yes on ${esc(time)}. ${esc(EasyPassUI.site.siteName)} can read only:</p>
        <ul>${fields.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
        <p class="receipt-private">Your private note was never shared. Not with this site, and not with any AI.</p>
      </details>`;
  }

  // ---- Calm confirm ----

  /**
   * A large, plain confirmation card. Resolves true only when the visitor presses the
   * confirm button.
   *
   * :param content: title, sentence, lines (label to value), warning (optional),
   *   confirm, decline and exact (optional technical text).
   */
  static calmConfirm(content) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "assistant-review calm";
      dialog.setAttribute("aria-labelledby", "calm-title");
      const lines = Object.entries(content.lines || {});
      dialog.innerHTML = `
        <h2 id="calm-title" tabindex="-1">${esc(content.title)}</h2>
        <p class="calm-sentence">${esc(content.sentence)}</p>
        ${lines.length ? `<dl>${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
        ${content.warning ? `<p class="calm-warning" role="alert">${esc(content.warning)}</p>` : ""}
        <div class="calm-buttons">
          <button type="button" class="calm-yes">${esc(content.confirm)}</button>
          <button type="button" class="assistant-decline calm-no">${esc(content.decline)}</button>
        </div>
        ${content.exact ? `<details><summary>Technical details</summary><pre>${esc(content.exact)}</pre></details>` : ""}`;
      dialog.querySelector(".calm-yes").addEventListener("click", () => dialog.close("confirm"));
      dialog.querySelector(".calm-no").addEventListener("click", () => dialog.close("decline"));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue === "confirm");
      });
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector("#calm-title").focus();
    });
  }

  /**
   * A gentle warning when a total is over the pass budget or looks unusual.
   *
   * :param totalEuros: The amount to pay.
   * :return: A sentence, or "".
   */
  static moneyWarning(totalEuros) {
    const pass = EasyPassUI.currentPass();
    if (pass && typeof pass.budgetEuros === "number" && totalEuros > pass.budgetEuros) {
      return `Please check: this costs ${EasyPassStore.money(totalEuros)}. That is more than your Easy Pass budget of ${EasyPassStore.money(pass.budgetEuros)}.`;
    }
    if (totalEuros >= 200) return `Please check: ${EasyPassStore.money(totalEuros)} is a large amount. Take your time.`;
    return "";
  }

  // ---- Invoice: save as PDF, send by email or WhatsApp ----
  // Free and private: the invoice is made in this browser. Email and WhatsApp open the
  // visitor's own app with the text filled in, and nothing is sent until they press Send.

  /**
   * Show invoice buttons under an order receipt, or remove them.
   *
   * :param invoice: site, code, name, lines (list of text), total, extra (optional), or null.
   */
  static invoiceTools(invoice) {
    const receipt = $("#receipt");
    if (!receipt) return;
    let box = $("#invoice-tools");
    if (!invoice) { box?.remove(); return; }
    if (!box) {
      box = document.createElement("div");
      box.id = "invoice-tools";
      box.className = "invoice-tools";
      receipt.after(box);
    }
    box.innerHTML = `
      <p class="invoice-label">Your invoice</p>
      <button type="button" data-invoice="pdf">📄 Save as PDF</button>
      <button type="button" data-invoice="gmail">✉️ Send with Gmail</button>
      <button type="button" data-invoice="whatsapp">💬 Send on WhatsApp</button>
      <button type="button" data-invoice="email">📧 Other email app</button>
      <button type="button" data-invoice="copy">📋 Copy invoice text</button>
      <p class="invoice-hint" id="invoice-hint" role="status">Made in your browser. Gmail, WhatsApp and email open your own account or app, and nothing is sent until you press Send there.</p>`;
    box.onclick = (e) => {
      const kind = e.target.closest("[data-invoice]")?.dataset.invoice;
      if (kind === "pdf") EasyPassUI.printInvoice(invoice);
      const subject = `${invoice.site} invoice ${invoice.code}`;
      if (kind === "gmail") window.open(`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(EasyPassUI.invoiceText(invoice))}`, "_blank", "noopener");
      if (kind === "copy") {
        const done = () => { $("#invoice-hint").textContent = "Copied. Paste it into any email or chat."; };
        navigator.clipboard?.writeText(EasyPassUI.invoiceText(invoice)).then(done, () => { $("#invoice-hint").textContent = "Your browser did not allow copying. Please use Save as PDF."; });
      }
      if (kind === "email") location.href = `mailto:?subject=${encodeURIComponent(`${invoice.site} invoice ${invoice.code}`)}&body=${encodeURIComponent(EasyPassUI.invoiceText(invoice))}`;
      if (kind === "whatsapp") window.open(`https://wa.me/?text=${encodeURIComponent(EasyPassUI.invoiceText(invoice))}`, "_blank", "noopener");
    };
  }

  static invoiceText(inv) {
    return [`${inv.site} · Invoice ${inv.code}`, `Date: ${new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`,
      `Name: ${inv.name}`, "", ...inv.lines.map((l) => `• ${l}`), "", `Total: ${inv.total}`, inv.extra || "",
      "Demo order for the Open Agentic Web Challenge. Nothing was charged."].filter((l) => l !== null).join("\n");
  }

  /** Open the browser's print window with a clean invoice. "Save as PDF" makes the file. */
  static printInvoice(inv) {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    frame.title = "Invoice";
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(inv.site)} invoice ${esc(inv.code)}</title>
      <style>body{font:15px/1.5 system-ui,sans-serif;color:#14213d;margin:40px}h1{font-size:26px;margin:0}
      .top{display:flex;justify-content:space-between;border-bottom:3px solid #14213d;padding-bottom:12px;margin-bottom:20px}
      table{width:100%;border-collapse:collapse;margin:16px 0}td{padding:8px 0;border-bottom:1px solid #ddd}
      .total{font-size:20px;font-weight:700;text-align:right}.small{color:#5c6b80;font-size:12px;margin-top:30px}</style></head><body>
      <div class="top"><div><h1>${esc(inv.site)}</h1><div>Invoice ${esc(inv.code)}</div></div>
      <div style="text-align:right">${esc(new Date().toLocaleString([], { dateStyle: "long", timeStyle: "short" }))}<br>For: ${esc(inv.name)}</div></div>
      <table>${inv.lines.map((l) => `<tr><td>${esc(l)}</td></tr>`).join("")}</table>
      <p class="total">Total: ${esc(inv.total)}</p>${inv.extra ? `<p>${esc(inv.extra)}</p>` : ""}
      <p class="small">Demo order for the Open Agentic Web Challenge. Nothing was charged. Made in your browser; no copy was sent anywhere.</p></body></html>`;
    frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); };
    document.body.append(frame);
  }

  // ---- Voice: talk mode, read to me, speak to ask ----
  // Everything uses the browser's own Web Speech API. This site uploads no audio.

  static talk = { on: false, recognition: null, misses: 0, lastAnswer: null, observer: null };

  static startVoice() {
    const bar = $("#voice-bar");
    if (!bar) return;
    const canSpeak = "speechSynthesis" in window;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    EasyPassUI.Recognition = Recognition;
    bar.innerHTML = `
      <div class="voice-main">
        <button type="button" id="voice-talk" class="voice-btn voice-talk" aria-pressed="false" aria-keyshortcuts="Alt+T"
          ${Recognition && canSpeak ? "" : "disabled"}>
          <span class="voice-dot" aria-hidden="true"></span><span class="voice-talk-label">Start talking</span>
        </button>
        <div class="voice-side">
          <button type="button" id="voice-read" class="voice-btn voice-small" ${canSpeak ? "" : "disabled"}>🔊 Read to me</button>
          <button type="button" id="voice-ask" class="voice-btn voice-small" ${Recognition ? "" : "disabled"}>🎤 Ask once</button>
          <label class="voice-pick-label" for="voice-pick">Voice</label>
          <select id="voice-pick" class="voice-pick" ${canSpeak ? "" : "disabled"}></select>
        </div>
      </div>
      <p id="voice-note" class="voice-note" role="status" aria-live="polite">${Recognition
        ? "Press Start talking, or Alt + T, and talk like on a phone call. I listen, answer out loud, then listen again. Say “stop” or press Escape to finish."
        : "Talking does not work in this browser. Please use Google Chrome or Microsoft Edge, or type instead."}</p>`;
    $("#voice-talk")?.addEventListener("click", () => EasyPassUI.toggleTalk());
    $("#voice-read")?.addEventListener("click", () => EasyPassUI.readLastAnswer());
    $("#voice-ask")?.addEventListener("click", () => EasyPassUI.listen());
    $("#voice-pick")?.addEventListener("change", (e) => {
      try { localStorage.setItem("easyPass.voice.v1", e.target.value); } catch {}
      EasyPassUI.say("Hello. This is the voice I will use.");
    });
    if (canSpeak) {
      EasyPassUI.fillVoices();
      speechSynthesis.addEventListener?.("voiceschanged", () => EasyPassUI.fillVoices());
    }
    // A keyboard shortcut, so a blind visitor does not need to find the button.
    document.addEventListener("keydown", (e) => {
      if (e.altKey && e.code === "KeyT") { e.preventDefault(); EasyPassUI.toggleTalk(); }
      else if (e.key === "Escape" && EasyPassUI.talk.on) EasyPassUI.stopTalk();
    });
  }

  static language() {
    const pass = EasyPassUI.currentPass();
    return SPEECH_LANG[pass?.language] || SPEECH_LANG.en;
  }

  // -- Choosing a voice --

  static voices() {
    const lang = EasyPassUI.language().slice(0, 2);
    return speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith(lang));
  }

  /** Fill the voice list. A soft, natural voice is chosen first unless the visitor picked one. */
  static fillVoices() {
    const pick = $("#voice-pick");
    if (!pick) return;
    const voices = EasyPassUI.voices();
    if (!voices.length) { pick.innerHTML = `<option value="">Browser voice</option>`; return; }
    const soft = /female|natural|online|libby|sonia|aria|jenny|emma|ava|samantha|serena|kate|hazel|susan|zira|karen|moira|tessa|martha|google uk english female|google us english/i;
    const rank = (v) => (/natural|online/i.test(v.name) ? 0 : 2) + (soft.test(v.name) ? 0 : 1);
    voices.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    let saved = "";
    try { saved = localStorage.getItem("easyPass.voice.v1") || ""; } catch {}
    const chosen = voices.some((v) => v.name === saved) ? saved : voices[0].name;
    pick.innerHTML = voices.map((v) => `<option value="${esc(v.name)}" ${v.name === chosen ? "selected" : ""}>${esc(v.name.replace(/^(Microsoft|Google)\s+/, "").replace(/\s*-\s*.*$/, ""))}</option>`).join("");
  }

  static chosenVoice() {
    const name = $("#voice-pick")?.value;
    return speechSynthesis.getVoices().find((v) => v.name === name) || null;
  }

  // -- Speaking --

  /**
   * Speak text with the chosen voice. Long text is split into sentences, because some
   * browsers stop a single long sentence after about 15 seconds.
   *
   * :return: A Promise that resolves when speaking ends or is stopped.
   */
  static say(text) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth || !text) return resolve();
      synth.cancel();
      const parts = String(text).replace(/\s+/g, " ").slice(0, 2500).match(/[^.!?]+[.!?]*/g) || [text];
      const voice = EasyPassUI.chosenVoice();
      const slow = EasyPassUI.currentPass()?.simpleWords;
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part.trim());
        u.lang = voice?.lang || EasyPassUI.language();
        if (voice) u.voice = voice;
        u.rate = slow ? 0.9 : 1;
        if (i === parts.length - 1) { u.onend = () => resolve(); u.onerror = () => resolve(); }
        synth.speak(u);
      });
    });
  }

  /** A short, soft tone. Rising means "I am listening", falling means "stopped". */
  static beep(up = true) {
    try {
      const ctx = EasyPassUI.audio || (EasyPassUI.audio = new AudioContext());
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(up ? 520 : 660, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(up ? 760 : 420, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.26);
    } catch {}
  }

  static lastAnswerBubble() {
    const chat = $('[data-ns-slot="chat"]');
    const bubbles = chat ? [...chat.querySelectorAll(".ns-msg.bot:not(.ns-consent):not(.ns-turn-status):not(.ns-linker)")] : [];
    return bubbles[bubbles.length - 1] || null;
  }

  /** Read the assistant's latest answer aloud. Press again to stop. */
  static readLastAnswer() {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const text = EasyPassUI.lastAnswerBubble()?.innerText || "There is no answer to read yet. Ask the assistant a question first.";
    EasyPassUI.say(text);
  }

  // -- Listening --

  static note(text) {
    const note = $("#voice-note");
    if (note) note.textContent = text;
  }

  static errorText(code) {
    return {
      "not-allowed": "Your browser blocked the microphone. Click the lock icon next to the web address, allow Microphone, then try again.",
      "service-not-allowed": "This browser does not allow speech typing here. Please use Google Chrome or Microsoft Edge, or type your question.",
      "no-speech": "I did not hear any words.",
      "audio-capture": "No microphone was found. Please plug in or turn on a microphone.",
      "network": "Your browser's speech service could not be reached. Please use Google Chrome or Microsoft Edge, or type your question.",
    }[code] || "I could not hear you. Please try again, or type your question.";
  }

  /**
   * Listen once.
   *
   * :return: A Promise with the words heard, or "" with an error code.
   */
  static hear() {
    return new Promise((resolve) => {
      const Recognition = EasyPassUI.Recognition;
      if (!Recognition) return resolve({ words: "", error: "service-not-allowed" });
      const recognition = new Recognition();
      EasyPassUI.talk.recognition = recognition;
      recognition.lang = EasyPassUI.language();
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      let words = "", error = "";
      recognition.onresult = (event) => { words = event.results?.[0]?.[0]?.transcript || ""; };
      recognition.onerror = (event) => { error = event.error || "unknown"; };
      recognition.onend = () => { EasyPassUI.talk.recognition = null; resolve({ words: words.trim(), error: words ? "" : (error || "no-speech") }); };
      try { recognition.start(); } catch { resolve({ words: "", error: "unknown" }); }
    });
  }

  /** Put words in the chat box and send them, like pressing Send. */
  static sendToChat(words) {
    const input = $("#ns-input");
    if (!input) return false;
    input.value = words;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    $("#ns-send")?.click();
    return true;
  }

  /** Speak to ask, one time. */
  static async listen() {
    if (EasyPassUI.talk.on) return;
    EasyPassUI.note("Listening… please speak now.");
    EasyPassUI.beep(true);
    const { words, error } = await EasyPassUI.hear();
    if (!words) {
      EasyPassUI.note(error === "no-speech" ? "I did not hear any words. Press Ask once and start talking right away." : EasyPassUI.errorText(error));
      return;
    }
    EasyPassUI.note(`You said: “${words}”. Sending…`);
    EasyPassUI.sendToChat(words);
  }

  // -- Talk mode: a hands-free conversation --

  static toggleTalk() {
    EasyPassUI.talk.on ? EasyPassUI.stopTalk() : EasyPassUI.startTalk();
  }

  static setTalkButton(on) {
    const btn = $("#voice-talk");
    if (!btn) return;
    btn.setAttribute("aria-pressed", String(on));
    btn.classList.toggle("on", on);
    btn.querySelector(".voice-talk-label").textContent = on ? "Stop talking" : "Start talking";
    document.body.classList.toggle("talking", on);
  }

  static async startTalk() {
    if (!EasyPassUI.Recognition || EasyPassUI.talk.on) return;
    const talk = EasyPassUI.talk;
    talk.on = true;
    talk.misses = 0;
    EasyPassUI.setTalkButton(true);
    await EasyPassUI.say("Talk mode is on. Speak after the beep. Say stop when you are done.");
    EasyPassUI.talkLoop();
  }

  static stopTalk(message = "Talk mode is off.") {
    const talk = EasyPassUI.talk;
    if (!talk.on) return;
    talk.on = false;
    try { talk.recognition?.abort(); } catch {}
    talk.observer?.disconnect();
    speechSynthesis.cancel();
    EasyPassUI.setTalkButton(false);
    EasyPassUI.beep(false);
    EasyPassUI.note(`${message} Press Start talking, or Alt + T, to talk again.`);
    EasyPassUI.say(message);
  }

  /** Listen, send, wait for the answer, read it aloud, then listen again. */
  static async talkLoop() {
    const talk = EasyPassUI.talk;
    while (talk.on) {
      // Wait while a confirmation card is open: the visitor answers it first.
      if (document.querySelector("dialog[open]")) { await new Promise((r) => setTimeout(r, 500)); continue; }
      EasyPassUI.note("Listening… please speak now.");
      EasyPassUI.beep(true);
      const { words, error } = await EasyPassUI.hear();
      if (!talk.on) return;
      if (!words) {
        if (error === "no-speech" || error === "aborted") {
          talk.misses += 1;
          if (talk.misses >= 3) { EasyPassUI.stopTalk("I did not hear anything, so I stopped listening."); return; }
          continue;
        }
        EasyPassUI.stopTalk(EasyPassUI.errorText(error));
        return;
      }
      talk.misses = 0;
      if (/^(stop|stop talking|stop listening|goodbye|bye|that's all|thank you,? that's all|end)[.!]?$/i.test(words)) {
        EasyPassUI.stopTalk("Okay. Talk mode is off.");
        return;
      }
      EasyPassUI.note(`You said: “${words}”. The assistant is thinking…`);
      const before = EasyPassUI.lastAnswerBubble();
      if (!EasyPassUI.sendToChat(words)) { EasyPassUI.stopTalk("The assistant is not ready yet."); return; }
      await EasyPassUI.say("One moment.");
      const answer = await EasyPassUI.waitForAnswer(before);
      if (!talk.on) return;
      EasyPassUI.note("Reading the answer…");
      await EasyPassUI.say(answer || "I have no answer to read. Please ask again.");
    }
  }

  /**
   * Wait until the chat turn ends, then return the newest answer text. While the
   * assistant asks to confirm something, the card's words are read out instead.
   */
  static waitForAnswer(before) {
    return new Promise((resolve) => {
      const bar = document.querySelector(".ns-inputbar");
      const started = Date.now();
      let seenBusy = false, readDialog = null;
      const timer = setInterval(() => {
        if (!EasyPassUI.talk.on) { clearInterval(timer); return resolve(""); }
        const busy = bar?.dataset.turnActive === "true";
        if (busy) seenBusy = true;
        const dialog = document.querySelector("dialog[open]");
        if (dialog && dialog !== readDialog) {
          readDialog = dialog;
          const parts = [...dialog.querySelectorAll("h2, .calm-sentence, dt, dd, .calm-warning")].map((n) => n.innerText).join(". ");
          EasyPassUI.say(`${parts}. Please press Tab to choose a button, then Enter.`);
        }
        const latest = EasyPassUI.lastAnswerBubble();
        const done = (seenBusy && !busy) || (!seenBusy && Date.now() - started > 4000 && latest !== before);
        if (done || Date.now() - started > 180000) {
          clearInterval(timer);
          resolve(latest && latest !== before ? latest.innerText : "");
        }
      }, 400);
    });
  }
}
