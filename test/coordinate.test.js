// Le coordinate per entrare: l'impronta nel codice è quella delle coordinate dell'Occhio
// dell'universo, in qualunque verso e da qualunque capo si disegnino.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carica() {
  const window = { SE: { h: () => ({}), s: () => ({}) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "app", "se-coordinate.js"), "utf8"), { window, DOMPoint: class {} });
  return window.SE.coordinate;
}

// Vertici: 0 alto-sinistra, 1 alto-destra, 2 destra, 3 basso-destra, 4 basso-sinistra, 5 sinistra
const tratto = (vertici) => vertici.slice(1).map((v, i) => [vertici[i], v]);
const GIUSTE = [
  [1, 5, 4],
  [3, 0, 1, 4],
  [4, 5, 0, 3, 2, 1],
];

test("le coordinate dell'Occhio dell'universo aprono, in qualunque verso", () => {
  const c = carica();
  const scrivi = (tratti) => tratti.map((t) => c.codice(tratto(t))).join("|");
  assert.equal(scrivi(GIUSTE), "1-5,4-5|0-1,0-3,1-4|0-3,0-5,1-2,2-3,4-5");
  assert.ok(c.giuste(scrivi(GIUSTE)));
  assert.ok(c.giuste(scrivi(GIUSTE.map((t) => [...t].reverse()))), "al contrario");
  assert.ok(c.giuste(scrivi([GIUSTE[0], [4, 1, 0, 3], GIUSTE[2]])), "la X partendo dall'altro capo");
});

test("altre coordinate no", () => {
  const c = carica();
  const scrivi = (tratti) => tratti.map((t) => c.codice(tratto(t))).join("|");
  assert.equal(c.giuste(scrivi([GIUSTE[0], GIUSTE[1], [0, 2, 4]])), false);
  assert.equal(c.giuste(scrivi([GIUSTE[1], GIUSTE[0], GIUSTE[2]])), false, "ordine degli esagoni scambiato");
  assert.equal(c.giuste(scrivi([GIUSTE[0], [...GIUSTE[1], 2], GIUSTE[2]])), false, "un lato in più");
  assert.equal(c.giuste(scrivi([[], [], []])), false);
  assert.equal(c.giuste("||"), false);
});

test("un lato ripetuto o percorso al contrario conta una volta", () => {
  const c = carica();
  assert.equal(c.codice([[1, 5], [5, 1], [5, 4]]), "1-5,4-5");
});

test("il prisma mostra le tre facce in giro, avanti e indietro", () => {
  const c = carica();
  assert.deepEqual([0, 1, 2, 3, 4].map(c.davanti), [0, 1, 2, 0, 1]);
  assert.deepEqual([-1, -2, -3].map(c.davanti), [2, 1, 0]);
  assert.equal(c.ombra(0), 0, "la faccia davanti è in piena luce");
  assert.ok(c.ombra(60) > 0.3 && c.ombra(60) < 0.5, "a metà giro le due facce sono in penombra");
  assert.equal(c.ombra(-60), c.ombra(60));
});
