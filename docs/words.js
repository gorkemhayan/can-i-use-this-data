import { IDEAS, SHORT } from "./common.js";

const SIZE = 256;
const SMALL = new Set(`the a an of or in for and to is was by on with as at from if whether it this that be are
  ve veya bir bu ile icin olup olmadigi olarak gore mi mu i lub w z ze na do dla od po o jest czy to oraz przez przy
  der die das und oder fur von mit im des den ein eine el la los las de del y en por con para un una si le les et ou du au di e il`.split(/\s+/));
const MEAN = [0.04443, 0.1517, 0.1332, 0.1637, -0.2429, -0.4165, -0.3318, -1.377];
const SPREAD = [0.1186, 0.1767, 0.1455, 0.5844, 0.2514, 0.2876, 0.2346, 1.535];
const WEIGHT = [0.2309, 0.4801, 0.9827, 0.307, 0.109, 0.295, 0.6094, 0.1168];
const lines = (text) => text.trim().split("\n").map((l) => l.trim());
const short = new Map(lines(SHORT).map((l) => l.split("=")));
const ideas = lines(IDEAS).map((l) => l.split(" ").map((t) => t.split("+")));
let list;

const split = (text) => text.replace(/([a-z])([A-Z])|([A-Z])(?=[A-Z][a-z])/g, (all, a, b) => (a ? `${a} ${b}` : `${all} `)).match(/[^\p{P}\p{S}\s\d]+|\d+/gu) ?? [];
const plain = (word) => word.toLowerCase().replace(/[łı]/g, (c) => (c === "ł" ? "l" : "i")).normalize("NFD").replace(/\p{M}/gu, "");
const longer = (words) => words.flatMap((w) => (short.get(w.toLowerCase()) ?? w).split(" "));

export function loadWords(read) {
  list ??= Promise.all([read("words/words.json"), read("words/vectors.bin")]).then(([names, numbers]) => {
    const { words, scores } = JSON.parse(new TextDecoder().decode(names));
    const places = new Map(words.map((w, i) => [w, i]));
    const scales = new Float32Array(numbers.slice(0, words.length * 4));
    return { places, scores, scales, packed: new Uint8Array(numbers, words.length * 4) };
  }).catch((error) => {
    list = undefined;
    throw error;
  });
  return list;
}

function pieces({ places, scores }, word) {
  const letters = [..."▁" + word.normalize("NFKC").toLowerCase()];
  const best = [{ score: 0, back: 0, piece: -1 }];
  for (let end = 1; end <= letters.length; end++) {
    best[end] = { score: best[end - 1].score - 30, back: end - 1, piece: -1 };
    for (let start = Math.max(0, end - 24); start < end; start++) {
      const piece = places.get(letters.slice(start, end).join(""));
      if (piece === undefined) continue;
      const score = best[start].score + scores[piece];
      if (score > best[end].score) best[end] = { score, back: start, piece };
    }
  }
  const found = [];
  for (let at = letters.length; at > 0; at = best[at].back) if (best[at].piece >= 0) found.push(best[at].piece);
  return found;
}

function meaning(model, word) {
  const sum = new Float64Array(SIZE);
  for (const piece of pieces(model, word)) {
    for (let i = 0; i < SIZE; i++) {
      const byte = model.packed[piece * (SIZE / 2) + (i >> 1)];
      sum[i] += (((i & 1 ? byte >> 4 : byte & 15) - 7) / 7) * model.scales[piece];
    }
  }
  const length = Math.hypot(...sum) || 1;
  return sum.map((x) => x / length);
}

function threes(words) {
  const counts = new Map();
  const line = `  ${words.join(" ")} `;
  for (let i = 0; words.length && i < line.length - 2; i++) counts.set(line.slice(i, i + 3), (counts.get(line.slice(i, i + 3)) ?? 0) + 1);
  return counts;
}

function letters(a, b) {
  const total = (m) => [...m.values()].reduce((x, y) => x + y, 0);
  let same = 0;
  for (const [part, n] of a) same += Math.min(n, b.get(part) ?? 0);
  return same && same / Math.sqrt(total(a) * total(b));
}

function ideasIn(words) {
  const starts = (part) => {
    const soft = part.length > 4 && part.endsWith("k") ? `${part.slice(0, -1)}g` : part;
    return words.some((w) => w === part || (w.startsWith(part) && (part.length > 3 || (part.length === 3 && w.length <= 5))) || (soft !== part && w.startsWith(soft)));
  };
  const found = new Map();
  ideas.forEach((idea, i) => {
    const best = Math.max(0, ...idea.filter((parts) => parts.every(starts)).map((parts) => parts.length));
    if (best) found.set(i, best);
  });
  return found;
}

const close = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

export function facts(model, ask, columns) {
  const known = new Map();
  const vector = (word) => {
    if (!known.has(word)) known.set(word, meaning(model, word));
    return known.get(word);
  };
  const useful = (words) => {
    const kept = words.filter((w) => !SMALL.has(plain(w)));
    return kept.length ? kept : words;
  };
  const wanted = useful(split(ask));
  const wantedLetters = threes(wanted.map(plain));
  const wantedIdeas = ideasIn(split(ask).map(plain));
  const names = columns.map((name) => {
    const words = split(name);
    const full = useful(longer(words));
    return { words: full, letters: threes(words.map(plain)), ideas: ideasIn([...full, ...words].map(plain)) };
  });
  const rare = (has) => Math.log(1 + columns.length / names.filter(has).length);
  const rows = names.map((name) => {
    let shared = 0;
    for (const [i, size] of wantedIdeas) if (name.ideas.has(i)) shared += rare((n) => n.ideas.has(i)) * size;
    let best = 0, heavy = 0;
    const table = name.words.map((w) => wanted.map((a) => close(vector(a), vector(w))));
    name.words.forEach((word, i) => {
      const weight = rare((n) => n.words.includes(word));
      best += weight * Math.max(0, ...table[i]);
      heavy += weight;
    });
    const back = wanted.reduce((sum, _, k) => sum + Math.max(0, ...table.map((r) => r[k])), 0);
    return [letters(wantedLetters, name.letters), best / (heavy || 1), back / (wanted.length || 1), shared / Math.sqrt(name.ideas.size || 1)];
  });
  const top = [0, 1, 2, 3].map((k) => Math.max(...rows.map((r) => r[k])));
  return rows.map((r) => [...r, ...r.map((x, k) => x - top[k])]);
}

export function closest(model, ask, columns) {
  const score = facts(model, ask, columns).map((f) => f.reduce((sum, x, k) => sum + ((x - MEAN[k]) / SPREAD[k]) * WEIGHT[k], 0));
  const same = (name) => name.trim().toLowerCase() === ask.trim().toLowerCase();
  return columns.map((name, i) => ({ name, score: same(name) ? Infinity : score[i] })).sort((a, b) => b.score - a.score);
}
