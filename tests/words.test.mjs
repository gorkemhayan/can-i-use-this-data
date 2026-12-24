import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { closest, loadWords } from "../docs/words.js";

const model = await loadWords(async (path) => new Uint8Array(await readFile(new URL(`../docs/${path}`, import.meta.url))).buffer);
const first = (ask, names, n = 3) => closest(model, ask, names).slice(0, n).map((c) => c.name);
const birds = ["species", "count", "observed_on", "latitude", "habitat", "price_eur", "city"];

test("finds the column when the words are the same", () => {
  assert.equal(first("price", birds)[0], "price_eur");
  assert.equal(first("Observed on", birds)[0], "observed_on");
});

test("finds the column in another language", () => {
  assert.equal(first("hava kirliliği", ["station", "hour", "pm10"])[0], "pm10");
  assert.equal(first("fiyat", birds)[0], "price_eur");
  assert.equal(first("miasto", birds)[0], "city");
  assert.ok(first("kuş türü", birds).includes("species"));
});

test("an exact name always wins", () => {
  assert.equal(first("COUNT", ["counter", "count of counts", "count"])[0], "count");
  assert.equal(first("価格", ["名前", "価格"])[0], "価格");
});

test("odd questions do not break it", () => {
  for (const ask of ["", " ", "???", "😀", "a".repeat(200), "İIıi", "123", "__proto__", "constructor"]) {
    for (const names of [["a"], birds, ["", "1", "😀", "__proto__", "x".repeat(500)]]) {
      const found = closest(model, ask, names);
      assert.equal(found.length, names.length);
      assert.ok(found.every((f) => !Number.isNaN(f.score)), ask);
    }
  }
});

test("short forms and everyday data words", () => {
  const names = ["attachment_id", "parent_id", "lat", "lon", "avg_temp", "qty", "invoice_no"];
  assert.equal(first("załączniki", names)[0], "attachment_id");
  assert.equal(first("enlem", names)[0], "lat");
  assert.equal(first("average temperature", names)[0], "avg_temp");
  assert.equal(first("numer faktury", names)[0], "invoice_no");
  assert.equal(first("miktar", names)[0], "qty");
});
