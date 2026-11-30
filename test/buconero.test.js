// I tempi del passaggio nel buco nero: si apre, ci si entra e lo schermo è tutto nero prima che
// diventi bianco.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carica() {
  const window = { SE: { h: () => ({}) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "app", "se-buconero.js"), "utf8"), { window, performance: { now: () => 0 } });
  return window.SE.buconero;
}

test("il buco si apre in un secondo, poi la telecamera ci entra", () => {
  const { momento } = carica();
  assert.equal(momento(0).ap, 0);
  assert.equal(momento(1).ap, 1);
  assert.equal(momento(0.5).zoom, 1, "prima del tuffo la telecamera è ferma");
  assert.ok(momento(1.5).zoom > 1 && momento(1.5).zoom < momento(2).zoom, "poi si avvicina sempre più in fretta");
  assert.equal(momento(2.4).zoom, 14);
});

test("prima del bianco lo schermo è tutto nero", () => {
  const { momento } = carica();
  assert.equal(momento(2.0).buio, 0);
  assert.equal(momento(2.45).buio, 1);
  // L'ombra del buco (0,07 altezze dello schermo a zoom 1) copre anche l'angolo più lontano
  // dall'esagono di mezzo su un telefono stretto e alto (circa 0,7 altezze)
  assert.ok(0.07 * momento(2.4).zoom > 0.75);
});
