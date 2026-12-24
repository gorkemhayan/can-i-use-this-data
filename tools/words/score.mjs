import { readFile } from "node:fs/promises";
import { closest, loadWords } from "../../docs/words.js";

const model = await loadWords(async (path) => {
  const file = await readFile(new URL(`../../docs/${path}`, import.meta.url));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
});
const questions = JSON.parse(await readFile(process.argv[2], "utf8"));
const places = questions.map((q) => closest(model, q.ask, q.cols).findIndex((c) => c.name === q.want));
for (const top of [1, 3, 5]) {
  const right = places.filter((p) => p < top).length;
  console.log(`in the first ${top}: ${right} of ${questions.length} (${Math.round((right / questions.length) * 100)}%)`);
}
