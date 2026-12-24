import { readFile, writeFile } from "node:fs/promises";
import { facts, loadWords } from "../../docs/words.js";

const docs = new URL("../../docs/", import.meta.url);
const questions = JSON.parse(await readFile(process.argv[2], "utf8"));
const model = await loadWords(async (path) => {
  const file = await readFile(new URL(path, docs));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
});

const examples = questions.map((q) => ({ rows: facts(model, q.ask, q.cols), right: q.cols.indexOf(q.want) }));
const all = examples.flatMap((e) => e.rows);
const SIZE = all[0].length;
const each = (f) => Array.from({ length: SIZE }, (_, k) => f(k));
const mean = each((k) => all.reduce((sum, r) => sum + r[k], 0) / all.length);
const spread = each((k) => Math.sqrt(all.reduce((sum, r) => sum + (r[k] - mean[k]) ** 2, 0) / all.length) + 1e-6);
for (const e of examples) e.rows = e.rows.map((r) => r.map((x, k) => (x - mean[k]) / spread[k]));

// softmax over the columns of one file, the right column should get the highest score
const STEPS = 500;
const weight = each(() => 0);
const speed = each(() => 0);
const size = each(() => 0);
for (let step = 1; step <= STEPS; step++) {
  const slope = weight.map((w) => 0.02 * w);
  for (const { rows, right } of examples) {
    const scores = rows.map((r) => r.reduce((sum, x, k) => sum + x * weight[k], 0));
    const top = Math.max(...scores);
    const chances = scores.map((s) => Math.exp(s - top));
    const total = chances.reduce((a, b) => a + b, 0);
    rows.forEach((r, i) => {
      const off = chances[i] / total - (i === right ? 1 : 0);
      for (let k = 0; k < SIZE; k++) slope[k] += (off * r[k]) / examples.length;
    });
  }
  for (let k = 0; k < SIZE; k++) {
    speed[k] = 0.9 * speed[k] + 0.1 * slope[k];
    size[k] = 0.99 * size[k] + 0.01 * slope[k] ** 2;
    weight[k] -= (0.15 * (1 - step / STEPS) * speed[k]) / (1 - 0.9 ** step) / (Math.sqrt(size[k] / (1 - 0.99 ** step)) + 1e-8);
  }
}

const file = new URL("words.js", docs);
let code = await readFile(file, "utf8");
for (const [name, values] of Object.entries({ MEAN: mean, SPREAD: spread, WEIGHT: weight })) {
  code = code.replace(new RegExp(`const ${name} = .*`), `const ${name} = [${values.map((v) => Number(v.toPrecision(4))).join(", ")}];`);
}
await writeFile(file, code);
console.log(`trained on ${examples.length} questions`);
