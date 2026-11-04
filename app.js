"use strict";

const $ = id => document.getElementById(id);
const synth = window.speechSynthesis;
const reader = new Fission.Reader(synth);
let voices = [];
let chosenVoice = null;
let highlights = [];
let importNumber = 0;

const help = {
  concurrent: "La voix énonce les attributs puis le texte ; le braille affiche les mêmes attributs pendant cet énoncé.",
  oral: "La voix énonce les attributs puis le texte. La plage braille reste vide.",
  prosody: "La voix lit le texte en adaptant débit, hauteur et volume aux attributs. La plage braille reste vide.",
  braille: "La voix lit le texte ; le braille affiche uniquement les attributs, en même temps."
};

function showSegment(output, index) {
  for (const span of highlights) span.classList.remove("active");
  if (output) highlights[index]?.classList.add("active");
  const cells = output ? output.cells : Fission.braille(Fission.normal);
  $("braille").replaceChildren(...cells.map(cell => {
    const span = document.createElement("span");
    span.textContent = cell;
    return span;
  }));
  const attributes = output ? output.attributes : "Aucun attribut affiché.";
  $("braille").setAttribute("aria-label", attributes);
  $("attributes").textContent = attributes;
}

function update() {
  const available = Boolean(synth && window.SpeechSynthesisUtterance);
  $("play").disabled = !available || !reader.segments.length || reader.state === "playing";
  $("play").textContent = reader.state === "paused" ? "Reprendre" : "Lecture";
  $("pause").disabled = reader.state !== "playing";
  const states = { ready: "Prêt", playing: "Lecture", paused: "En pause", ended: "Lecture terminée", error: "Erreur vocale" };
  let status = `${states[reader.state]} — ${Math.min(reader.index + 1, reader.segments.length)} / ${reader.segments.length} segments`;
  if (!available) status = "Synthèse vocale indisponible. Ouvrez cette page dans Edge ou Chrome.";
  else if (!reader.segments.length) status = "Ce document ne contient aucun texte lisible.";
  else if (reader.error) status = `Erreur vocale (${reader.error}). Choisissez une voix disponible puis relancez la lecture.`;
  $("status").textContent = status;
}

function load(html, name) {
  reader.load(html);
  $("document-name").textContent = `Document : ${name}`;
  $("preview").replaceChildren();
  highlights = [];
  let block = null, paragraph;
  for (const segment of reader.segments) {
    if (block !== segment.block) {
      paragraph = document.createElement("p");
      $("preview").append(paragraph);
      block = segment.block;
    }
    const span = document.createElement("span");
    span.textContent = segment.text;
    for (const attr of ["bold", "italic", "underline"]) {
      if (segment.attrs[attr]) span.classList.add(attr);
    }
    if (segment.attrs.heading) span.classList.add("heading", `level-${segment.attrs.heading}`);
    paragraph.append(span);
    highlights.push(span);
  }
}

function updateVoices() {
  voices = synth ? synth.getVoices() : [];
  const french = voices.filter(voice => /^fr(?:-|_)/i.test(voice.lang));
  if (french.length) voices = french;
  $("voice").replaceChildren(...voices.map((voice, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = `${voice.name} (${voice.lang})`;
    return option;
  }));
  if (!voices.length) {
    const option = document.createElement("option");
    option.textContent = "Voix par défaut du navigateur";
    $("voice").append(option);
  }
  const choice = voices.findIndex(voice => voice.voiceURI === chosenVoice);
  const local = voices.findIndex(voice => voice.localService && voice.lang === "fr-FR");
  const fallback = local >= 0 ? local : Math.max(0, voices.findIndex(voice => voice.localService));
  $("voice").value = String(choice >= 0 ? choice : fallback);
  reader.voice = voices[Number($("voice").value)] || null;
}

reader.onChange = update;
reader.onSegment = showSegment;
$("play").addEventListener("click", () => reader.play());
$("pause").addEventListener("click", () => reader.pause());
$("restart").addEventListener("click", () => reader.reset());
$("mode").addEventListener("change", () => {
  reader.setMode($("mode").value);
  $("mode-help").textContent = help[reader.mode];
});
$("voice").addEventListener("change", () => {
  reader.voice = voices[Number($("voice").value)] || null;
  chosenVoice = reader.voice?.voiceURI || null;
  reader.reset();
});
$("example").addEventListener("click", () => {
  importNumber++;
  $("file").value = "";
  load($("toulouse").innerHTML, "Toulouse");
});
$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  if (!file) return;
  const request = ++importNumber;
  reader.reset();
  try {
    const html = await file.text();
    if (request === importNumber) load(html, file.name);
  } catch {
    if (request === importNumber) $("status").textContent = "Impossible de lire ce fichier.";
  }
  $("file").value = "";
});
window.addEventListener("pagehide", () => reader.reset());
if (synth) synth.addEventListener("voiceschanged", updateVoices);
updateVoices();
$("mode-help").textContent = help[reader.mode];
load($("toulouse").innerHTML, "Toulouse");
