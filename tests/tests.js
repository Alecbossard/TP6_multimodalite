"use strict";

let passed = 0, failed = 0;
function assert(condition, message = "Assertion incorrecte") {
  if (!condition) throw new Error(message);
}
function test(name, run) {
  const li = document.createElement("li");
  try { run(); passed++; li.textContent = `OK — ${name}`; }
  catch (error) { failed++; li.textContent = `ÉCHEC — ${name} : ${error.message}`; }
  document.getElementById("results").append(li);
}
const parse = Fission.parseHTML;
const plain = { ...Fission.normal };
const styled = { heading: 2, bold: true, italic: true, underline: true, list: true };
const sample = { text: "Bonjour Toulouse.", attrs: styled };

function fakeReader() {
  const synth = {
    calls: [], paused: false,
    speak(utterance) { this.calls.push(utterance); },
    cancel() { this.cancelCount = (this.cancelCount || 0) + 1; },
    pause() { this.paused = true; },
    resume() { this.paused = false; }
  };
  const reader = new Fission.Reader(synth, text => ({ text }));
  reader.load("<h1>Titre</h1><p>Texte <b>important</b>.</p>");
  return { reader, synth };
}

test("Texte, accents et entités HTML conservés", () => {
  const segments = parse("<p>Été &amp; café &lt;ici&gt;.</p>");
  assert(segments.length === 1 && segments[0].text === "Été & café <ici>.");
});
test("Les six niveaux de titre sont reconnus", () => {
  for (let level = 1; level <= 6; level++) {
    assert(parse(`<h${level}>Titre</h${level}>`)[0].attrs.heading === level);
  }
});
test("Gras, italique et souligné imbriqués, puis retour au texte normal", () => {
  const segments = parse("<b>Gras <i>les <u>trois</u></i></b> normal");
  assert(segments[0].attrs.bold && !segments[0].attrs.italic);
  assert(segments[2].attrs.bold && segments[2].attrs.italic && segments[2].attrs.underline);
  assert(Fission.describe(segments.at(-1).attrs) === "texte normal");
});
test("Strong et em sont équivalents à b et i", () => {
  const attrs = parse("<strong><em>Texte</em></strong>")[0].attrs;
  assert(attrs.bold && attrs.italic);
});
test("Les styles CSS en ligne sont reconnus", () => {
  const attrs = parse('<span style="font-weight:700;font-style:italic;text-decoration:underline">Texte</span>')[0].attrs;
  assert(attrs.bold && attrs.italic && attrs.underline);
  assert(!parse('<b><span style="font-weight:normal">Texte</span></b>')[0].attrs.bold);
});
test("Les éléments de liste restent séparés", () => {
  const segments = parse("<ul><li>Un</li><li><u>Deux</u></li></ul>");
  assert(segments.length === 2 && segments.every(s => s.attrs.list));
  assert(segments[0].block !== segments[1].block && segments[1].attrs.underline);
});
test("Paragraphes et sauts de ligne séparent les segments", () => {
  const segments = parse("<p>Un<br>Deux</p><p>Trois</p>");
  assert(segments.length === 3 && new Set(segments.map(s => s.block)).size === 3);
});
test("Les balises inconnues conservent leur texte", () => {
  assert(parse("<custom>Bonjour</custom>")[0].text === "Bonjour");
});
test("Scripts, styles, métadonnées et contenus masqués ignorés", () => {
  const segments = parse('<html><head><title>Secret</title></head><body><script>erreur()</script><style>p{}</style><p hidden>Caché</p><p aria-hidden="true">Caché</p><p style="display:none">Caché</p><p style="visibility:hidden">Caché</p><p>Visible</p></body></html>');
  assert(segments.length === 1 && segments[0].text === "Visible");
});
test("Aucune perte de texte lors du découpage d’un long paragraphe", () => {
  const text = "Un paragraphe très long. ".repeat(120).trim();
  const segments = parse(`<p>${text}</p>`);
  assert(segments.every(s => s.text.length <= 220));
  assert(segments.map(s => s.text).join("") === text);
});
test("Mot sans espace très long", () => {
  const text = "a".repeat(700);
  assert(parse(text).map(s => s.text).join("") === text);
  assert(parse("a".repeat(220) + " suite").every(s => s.text.length <= 220));
});
test("Document vide ou sans texte lisible", () => {
  assert(parse("").length === 0 && parse(" <script>abc</script> ").length === 0);
});
test("Concurrent : attributs vocaux et braille, texte seulement vocal", () => {
  const output = Fission.plan(sample, "concurrent");
  assert(output.text === "titre de niveau 2, gras, italique, souligné, élément de liste : Bonjour Toulouse.");
  assert(output.cells.join("") === "⠞⠼⠃⠛⠊⠎⠇⠀⠀⠀");
  assert(output.rate === 1 && output.pitch === 1 && output.volume === 0.8);
});
test("Synergie orale : attributs vocaux, braille vide", () => {
  const output = Fission.plan(sample, "oral");
  assert(output.text.startsWith("titre de niveau 2, gras") && output.cells.every(c => c === "⠀"));
});
test("Synergie prosodique : texte seul, variations cumulées", () => {
  const base = Fission.plan({ text: "Normal", attrs: plain }, "prosody");
  const output = Fission.plan(sample, "prosody");
  assert(output.text === sample.text && output.rate < base.rate && output.pitch > base.pitch && output.volume > base.volume);
  assert(output.cells.every(c => c === "⠀"));
});
test("Le gras est plus lent et plus fort", () => {
  const output = Fission.plan({ text: "Fort", attrs: { ...plain, bold: true } }, "prosody");
  assert(output.rate === 0.8 && output.volume === 1);
});
test("Synergie braille : texte vocal seul, tous les attributs en braille", () => {
  const output = Fission.plan(sample, "braille");
  assert(output.text === sample.text && output.cells.join("") === "⠞⠼⠃⠛⠊⠎⠇⠀⠀⠀");
});
test("Le texte normal efface tous les indicateurs braille", () => {
  assert(Fission.braille(plain).length === 10 && Fission.braille(plain).every(c => c === "⠀"));
});
test("Lecture répétée : aucun énoncé en double", () => {
  const { reader, synth } = fakeReader();
  reader.play(); reader.play();
  assert(synth.calls.length === 1 && reader.state === "playing");
});
test("Un moteur au repos n’annule pas une autre synthèse", () => {
  const { reader, synth } = fakeReader();
  reader.reset();
  assert(!synth.cancelCount);
  reader.play(); reader.reset();
  assert(synth.cancelCount === 1);
});
test("Le braille est envoyé au démarrage réel de la voix", () => {
  const { reader, synth } = fakeReader();
  let output = null;
  reader.onSegment = value => { output = value; };
  reader.play();
  assert(output === null);
  synth.calls[0].onstart();
  assert(output.attributes === "titre de niveau 1");
});
test("Pause et reprise gardent le même énoncé", () => {
  const { reader, synth } = fakeReader();
  reader.play(); reader.pause();
  assert(reader.state === "paused" && synth.paused);
  reader.play();
  assert(reader.state === "playing" && !synth.paused && synth.calls.length === 1);
});
test("Fin de segment pendant une pause : attend la reprise", () => {
  const { reader, synth } = fakeReader();
  reader.play(); reader.pause(); synth.calls[0].onend();
  assert(reader.index === 1 && synth.calls.length === 1);
  reader.play();
  assert(synth.calls.length === 2);
});
test("Retour au début invalide les événements tardifs", () => {
  const { reader, synth } = fakeReader();
  reader.play(); const previous = synth.calls[0]; reader.reset();
  previous.onstart(); previous.onend(); previous.onerror({ error: "interrupted" });
  assert(reader.state === "ready" && reader.index === 0 && !reader.error);
});
test("Changer de mode pendant la lecture annule et revient au début", () => {
  const { reader, synth } = fakeReader();
  reader.play(); reader.setMode("braille"); synth.calls[0].onend();
  assert(reader.mode === "braille" && reader.index === 0 && reader.state === "ready");
  reader.play(); assert(synth.calls[1].text === "Titre");
});
test("Charger un document pendant la lecture annule l’ancien", () => {
  const { reader, synth } = fakeReader();
  reader.play(); reader.load("<p>Nouveau</p>"); synth.calls[0].onend();
  assert(reader.state === "ready" && reader.segments.length === 1 && reader.index === 0);
  reader.play(); assert(synth.calls[1].text === "texte normal : Nouveau");
});
test("Fin complète et nouvelle lecture depuis le début, dans les quatre modes", () => {
  for (const mode of ["concurrent", "oral", "prosody", "braille"]) {
    const { reader, synth } = fakeReader();
    reader.setMode(mode); reader.play();
    const count = reader.segments.length;
    for (let index = 0; index < count; index++) { synth.calls[index].onstart(); synth.calls[index].onend(); }
    assert(reader.state === "ended" && reader.index === count && synth.calls.length === count);
    reader.play(); assert(reader.index === 0 && synth.calls.length === count + 1);
  }
});
test("Erreur vocale signalée et nouvelle tentative possible", () => {
  const { reader, synth } = fakeReader();
  reader.play(); synth.calls[0].onerror({ error: "voice-unavailable" });
  assert(reader.state === "error" && reader.error === "voice-unavailable");
  reader.play(); assert(reader.state === "playing" && synth.calls.length === 2 && !reader.error);
});
test("Document vide et synthèse absente n’entraînent aucune lecture", () => {
  const { reader, synth } = fakeReader();
  reader.load(""); reader.play(); assert(synth.calls.length === 0);
  const unavailable = new Fission.Reader(null);
  unavailable.load("Texte"); unavailable.play(); assert(unavailable.state === "ready");
});
test("Un mode inexistant est refusé", () => {
  let rejected = false;
  try { Fission.plan(sample, "inconnu"); } catch { rejected = true; }
  assert(rejected);
});

document.getElementById("result").textContent = `${passed} réussis, ${failed} échec(s).`;
document.body.dataset.failed = String(failed);
