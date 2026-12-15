// node --test tools/
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const assets = path.join(__dirname, "../app/src/main/assets");
globalThis.window = globalThis;
require(path.join(assets, "catalog.js"));
const { createModel, percent } = require(path.join(assets, "model.js"));
const catalog = globalThis.CATALOG;

test("totals match the watch list", () => {
  const m = createModel(catalog);
  assert.equal(m.overall().total, 961 + 14);
  const totals = Object.fromEntries(m.groups.map(g => [g.id, m.stats(g.ids).total]));
  assert.deepEqual(totals, { ENT: 98, DIS: 65, SNW: 40, TOS: 80, TAS: 22, TNG: 178, DS9: 176, VOY: 172, LD: 50, PRO: 40, PIC: 30, SFA: 10, MOV: 14 });
});

test("every entry has a short synopsis", () => {
  const ids = createModel(catalog).order;
  assert.deepEqual(ids.filter(id => !catalog.synopses[id]), []);
  assert.deepEqual(ids.filter(id => catalog.synopses[id].length > 200), []);
});

test("percentages round down and never hide progress", () => {
  assert.equal(percent({ done: 0, total: 975 }, 1), "0%");
  assert.equal(percent({ done: 1, total: 975 }, 1), "0.1%");
  assert.equal(percent({ done: 1, total: 178 }), "<1%");
  assert.equal(percent({ done: 177, total: 178 }), "99%");
  assert.equal(percent({ done: 974, total: 975 }, 1), "99.8%");
  assert.equal(percent({ done: 975, total: 975 }, 1), "100%");
});

test("up next follows the timeline, not the season", () => {
  const m = createModel(catalog);
  assert.equal(m.next(), "ENT-1-1");
  m.set(m.order.slice(0, m.order.indexOf("VOY-3-1") + 1), true);
  assert.equal(m.next(), "VOY-3-7");
  m.set(m.order, true);
  assert.equal(m.next(), null);
  assert.equal(percent(m.overall(), 1), "100%");
});

test("progress survives a save and ignores unknown ids", () => {
  const m = createModel(catalog);
  m.set(["DS9-1-1", "MOV-1"], true);
  const again = createModel(catalog, JSON.parse(JSON.stringify([...m.serialize(), "OLD-9-9"])));
  assert.deepEqual(again.serialize().sort(), ["DS9-1-1", "MOV-1"]);
  assert.equal(again.overall().done, 3); // Emissary counts as two episodes
});

test("undoing a bulk change leaves earlier ticks alone", () => {
  const m = createModel(catalog);
  m.set(["TAS-1-1"], true);
  const changed = m.set(["TAS-1-1", "TAS-1-2"], true);
  assert.deepEqual(changed, ["TAS-1-2"]);
  m.set(changed, false);
  assert.ok(m.isWatched("TAS-1-1"));
});
