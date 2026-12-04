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
      return `Please check: this costs €${totalEuros}. That is more than your Easy Pass budget of €${pass.budgetEuros}.`;
    }
    if (totalEuros >= 200) return `Please check: €${totalEuros} is a large amount. Take your time.`;
    return "";
  }

  // ---- Voice: read to me, speak to ask ----

  static startVoice() {
    const bar = $("#voice-bar");
    if (!bar) return;
    const canSpeak = "speechSynthesis" in window;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    bar.innerHTML = `
      <button type="button" id="voice-read" class="voice-btn" ${canSpeak ? "" : "disabled"}>🔊 Read to me</button>
      <button type="button" id="voice-ask" class="voice-btn" ${Recognition ? "" : "disabled"}>🎤 Speak to ask</button>
      <span id="voice-note" class="voice-note" role="status">${Recognition ? "Your voice is turned into text by your own browser." : "Voice asking does not work in this browser. Please type instead."}</span>`;
    $("#voice-read")?.addEventListener("click", () => EasyPassUI.readLastAnswer());
    $("#voice-ask")?.addEventListener("click", () => EasyPassUI.listen(Recognition));
  }

  static language() {
    const pass = EasyPassUI.currentPass();
    return SPEECH_LANG[pass?.language] || SPEECH_LANG.en;
  }

  /** Read the assistant's latest answer aloud with the browser's own voice. */
  static readLastAnswer() {
    const synth = window.speechSynthesis;
    if (synth.speaking) {
      synth.cancel();
      return;
    }
    const chat = $('[data-ns-slot="chat"]');
    const bubbles = chat ? [...chat.querySelectorAll(".ns-msg.bot:not(.ns-consent):not(.ns-turn-status):not(.ns-linker)")] : [];
    let text = bubbles.length ? bubbles[bubbles.length - 1].innerText : "";
    if (!text) text = "There is no answer to read yet. Ask the assistant a question first.";
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 1500));
    utterance.lang = EasyPassUI.language();
    utterance.rate = EasyPassUI.currentPass()?.simpleWords ? 0.85 : 1;
    synth.speak(utterance);
  }

  /** Listen once, put the words in the chat box and send them. */
  static listen(Recognition) {
    if (!Recognition) return;
    const note = $("#voice-note");
    const recognition = new Recognition();
    recognition.lang = EasyPassUI.language();
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    note.textContent = "Listening… please speak now.";
    recognition.onresult = (event) => {
      const words = event.results?.[0]?.[0]?.transcript || "";
      const input = $("#ns-input");
      if (!words || !input) return;
      input.value = words;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      note.textContent = `You said: "${words}". Sending…`;
      $("#ns-send")?.click();
    };
    recognition.onerror = () => { note.textContent = "I could not hear you. Please try again, or type your question."; };
    recognition.onend = () => { if (note.textContent.startsWith("Listening")) note.textContent = "Stopped listening."; };
    recognition.start();
  }
}
