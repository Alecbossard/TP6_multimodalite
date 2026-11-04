"use strict";

const Fission = (() => {
  const normal = { heading: 0, bold: false, italic: false, underline: false, list: false };
  const modes = ["concurrent", "oral", "prosody", "braille"];

  function parseHTML(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const segments = [];
    let block = 0;

    function visit(node, inherited) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.replace(/\s+/g, " ");
        const previous = segments[segments.length - 1];
        if (previous && previous.block === block &&
            Object.keys(normal).every(key => previous.attrs[key] === inherited[key])) {
          previous.text += text;
        } else if (text.trim()) {
          segments.push({ text, attrs: { ...inherited }, block });
        } else if (previous && previous.block === block) {
          previous.text += text;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName.toLowerCase();
      if (["script", "style", "template", "noscript", "iframe", "object", "head"].includes(tag) ||
          node.hidden || node.getAttribute("aria-hidden") === "true" ||
          node.style.display === "none" || node.style.visibility === "hidden") return;

      const attrs = { ...inherited };
      if (/^h[1-6]$/.test(tag)) attrs.heading = Number(tag[1]);
      if (["b", "strong"].includes(tag)) attrs.bold = true;
      if (["i", "em"].includes(tag)) attrs.italic = true;
      if (tag === "u") attrs.underline = true;
      if (tag === "li") attrs.list = true;
      const weight = node.style.fontWeight;
      if (weight) attrs.bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
      if (node.style.fontStyle) attrs.italic = /italic|oblique/.test(node.style.fontStyle);
      if (node.style.textDecorationLine.includes("underline") ||
          node.style.textDecoration.includes("underline")) attrs.underline = true;

      const boundary = /^(h[1-6]|p|div|section|article|header|footer|ul|ol|li|blockquote|pre|br|hr|tr|td|th)$/.test(tag);
      if (boundary) block++;
      for (const child of node.childNodes) visit(child, attrs);
      if (boundary) block++;
    }

    visit(doc.body, normal);
    // Des énoncés courts évitent les coupures des moteurs de synthèse sur les longs textes.
    return segments.filter(segment => segment.text.trim()).flatMap(segment => {
      const parts = [];
      let text = segment.text.replace(/\s+/g, " ");
      while (text.length > 220) {
        let cut = text.lastIndexOf(" ", 219);
        if (cut < 1) cut = 220;
        else cut++;
        parts.push({ ...segment, text: text.slice(0, cut) });
        text = text.slice(cut);
      }
      if (text.trim()) parts.push({ ...segment, text });
      return parts;
    });
  }

  function describe(attrs) {
    const labels = [];
    if (attrs.heading) labels.push(`titre de niveau ${attrs.heading}`);
    if (attrs.bold) labels.push("gras");
    if (attrs.italic) labels.push("italique");
    if (attrs.underline) labels.push("souligné");
    if (attrs.list) labels.push("élément de liste");
    return labels.join(", ") || "texte normal";
  }

  function braille(attrs) {
    const cells = Array(10).fill("⠀");
    if (attrs.heading) {
      cells[0] = "⠞";
      cells[1] = "⠼";
      cells[2] = ["", "⠁", "⠃", "⠉", "⠙", "⠑", "⠋"][attrs.heading];
    }
    if (attrs.bold) cells[3] = "⠛";
    if (attrs.italic) cells[4] = "⠊";
    if (attrs.underline) cells[5] = "⠎";
    if (attrs.list) cells[6] = "⠇";
    return cells;
  }

  function plan(segment, mode) {
    if (!modes.includes(mode)) throw new Error("Mode inconnu");
    const attrs = segment.attrs;
    let rate = 1, pitch = 1, volume = 0.8;
    if (mode === "prosody") {
      if (attrs.heading) { rate *= 0.85; pitch += (7 - attrs.heading) * 0.04; }
      if (attrs.bold) { rate *= 0.8; volume = 1; }
      if (attrs.italic) pitch += 0.15;
      if (attrs.underline) rate *= 0.9;
      if (attrs.list) rate *= 0.95;
    }
    const showBraille = mode === "concurrent" || mode === "braille";
    const text = segment.text.trim();
    return {
      text: mode === "concurrent" || mode === "oral" ? `${describe(attrs)} : ${text}` : text,
      rate, pitch, volume,
      cells: braille(showBraille ? attrs : normal),
      attributes: showBraille ? describe(attrs) : "Aucun attribut affiché."
    };
  }

  class Reader {
    constructor(synth, makeUtterance = text => new SpeechSynthesisUtterance(text)) {
      this.synth = synth;
      this.makeUtterance = makeUtterance;
      this.segments = [];
      this.index = 0;
      this.mode = "concurrent";
      this.state = "ready";
      this.epoch = 0;
      this.voice = null;
      this.utterance = null;
      this.error = "";
      this.onChange = () => {};
      this.onSegment = () => {};
    }

    reset() {
      const active = this.utterance || this.state === "paused";
      this.epoch++;
      this.utterance = null;
      if (active) {
        this.synth?.cancel();
        this.synth?.resume();
      }
      this.index = 0;
      this.state = "ready";
      this.error = "";
      this.onSegment(null);
      this.onChange();
    }

    load(html) {
      this.reset();
      this.segments = parseHTML(html);
      this.onChange();
    }

    setMode(mode) {
      if (!modes.includes(mode)) throw new Error("Mode inconnu");
      this.mode = mode;
      this.reset();
    }

    play() {
      if (!this.synth || !this.segments.length || this.state === "playing") return;
      if (this.state === "ended") this.index = 0;
      this.state = "playing";
      this.error = "";
      this.synth.resume();
      this.onChange();
      if (!this.utterance) this.speak();
    }

    pause() {
      if (this.state !== "playing") return;
      this.state = "paused";
      this.synth.pause();
      this.onChange();
    }

    speak() {
      if (this.state !== "playing") return;
      if (this.index >= this.segments.length) {
        this.state = "ended";
        this.onSegment(null);
        this.onChange();
        return;
      }
      const output = plan(this.segments[this.index], this.mode);
      const utterance = this.makeUtterance(output.text);
      this.utterance = utterance;
      const epoch = this.epoch;
      utterance.lang = "fr-FR";
      if (this.voice) utterance.voice = this.voice;
      utterance.rate = output.rate;
      utterance.pitch = output.pitch;
      utterance.volume = output.volume;
      utterance.onstart = () => {
        if (epoch === this.epoch) this.onSegment(output, this.index);
      };
      utterance.onend = () => {
        if (epoch !== this.epoch) return;
        this.utterance = null;
        this.index++;
        this.onChange();
        this.speak();
      };
      utterance.onerror = event => {
        if (epoch !== this.epoch) return;
        this.epoch++;
        this.utterance = null;
        this.state = "error";
        this.error = event.error || "synthèse indisponible";
        this.synth.cancel();
        this.onSegment(null);
        this.onChange();
      };
      this.synth.speak(utterance);
    }
  }

  return { parseHTML, describe, braille, plan, Reader, normal };
})();
