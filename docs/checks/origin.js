import { double } from "./profile.js";

const named = (words) => (name) => new RegExp(`(^|[^a-z])(${words})($|[^a-z])`, "i").test(name.replace(/([a-z])([A-Z])/g, "$1_$2"));
const isListed = named("price|cost|fee|cena|fiyat|size|capacity|scores?|ratings?|stars?|grade|rank|dose|counts?|qty|quantity|year|month|day|hour|code|zip|postal|lat|latitude|lon|long|longitude|number|age|floors?|rooms?|bedrooms?|beds?|baths?|bathrooms?");
const places = named("lat|latitude|lon|lng|long|longitude|year|month|day|hour|seq|rank|id");
const isPosition = (name) => /^index$/i.test(name) || (name.split(/[ _-]+/).length <= 3 && places(name));
const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

export async function originChecks(query, profile, needs, date) {
  const results = [source(needs)];
  if (profile.rows < 30) {
    const text = "There are too few rows for this check.";
    for (const id of ["few-values", "jump", "too-neat"]) results.push({ id, card: "origin", state: "unknown", text });
    return results;
  }
  const signs = (profile.signs ??= [await fewValues(query, profile), await jump(query, profile), await tooNeat(query, profile, date)]);
  const strong = signs.reduce((sum, s) => sum + s.strong, 0);
  const weak = signs.reduce((sum, s) => sum + s.weak, 0);
  const warn = strong >= 2 || (strong === 1 && signs[2].round);
  for (const sign of signs) {
    const seen = sign.strong + sign.weak > 0;
    results.push({
      id: sign.id, card: "origin", state: sign.unsure ? "unknown" : seen && warn ? "look" : "ok",
      text: sign.unsure ?? (seen ? `${sign.text}${warn ? "" : " On its own this means little."}` : sign.calm),
    });
  }
  return results;
}

export function source({ source: from = {}, synthetic, origin }) {
  const base = { id: "source", card: "origin" };
  if (synthetic) return { ...base, state: "look", text: "You said this data was generated. Use it to practise, not to say something about the real world." };
  const missing = [["who", "who collected it"], ["when", "when"], ["how", "how"]].filter(([key]) => !from[key] && !(key === "who" && origin === "mine")).map(([, word]) => word);
  if (!missing.length) return { ...base, state: "ok", text: "You know who collected the data, when and how." };
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}`;
  return { ...base, state: "unknown", text: `You did not say ${list}. If nobody can tell you, do not use this data for a decision.` };
}

async function fewValues(query, { columns, rows }) {
  const result = { id: "few-values", strong: 0, weak: 0, calm: "Measured columns have as many different values as you would expect." };
  if (rows < 1000) return { ...result, unsure: "There are too few rows to judge how many different values are normal." };
  const found = [];
  for (const c of columns.filter((x) => x.type === "number" && !x.isId && !isListed(x.name) && !isPosition(x.name))) {
    if (c.steps < 8 || c.steps > 40 || !(c.high > c.low)) continue;
    const [{ step }] = await query(`SELECT min(gap) AS step FROM (SELECT x - lag(x) OVER (ORDER BY x) AS gap FROM (SELECT DISTINCT ${c.number} AS x FROM t WHERE ${c.number} IS NOT NULL)) WHERE gap > 1e-9`);
    const [{ top }] = await query(`SELECT max(n)::DOUBLE AS top FROM (SELECT count(*) AS n FROM t WHERE ${c.number} IS NOT NULL GROUP BY ${c.number})`);
    const possible = (c.high - c.low) / step + 1;
    if (possible >= c.steps * 2 && possible >= 40 && top / rows < 0.4) found.push(`"${c.name}" has only ${c.steps} different values between ${c.low} and ${c.high} in ${plural(rows, "row")}`);
  }
  if (found.length) Object.assign(result, { strong: 1, text: `${found.slice(0, 3).join(". ")}. Real measurements usually vary more. It could also be a fixed list or rounded values.` });
  return result;
}

async function jump(query, { columns, rows }) {
  const result = { id: "jump", strong: 0, weak: 0, calm: "No column suddenly changes level partway through the file." };
  if (rows < 1000) return { ...result, unsure: "There are too few rows to look for a sudden change of level." };
  const id = columns.find((c) => c.isId && c.type === "number" && c.unique > 0.99);
  const orders = [{ sql: "line", name: "" }];
  if (id) orders.push({ sql: id.number, name: id.name });
  for (const c of columns.filter((x) => x.type === "number" && x !== id && !isPosition(x.name) && x.steps > 20 && x.spread > 0).slice(0, 15)) {
    for (const order of orders) {
      const blocks = await query(`SELECT b, median(x) AS mean FROM (SELECT ntile(20) OVER (ORDER BY ${order.sql}) AS b, least(greatest(${c.number}, ${double(c.mean - 4 * c.spread)}), ${double(c.mean + 4 * c.spread)}) AS x FROM t) WHERE x IS NOT NULL GROUP BY 1 ORDER BY 1`);
      if (blocks.length < 20) continue;
      const means = blocks.map((b) => b.mean);
      const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
      const noise = (list) => Math.max(...list) - Math.min(...list);
      let best = null;
      for (let cut = 4; cut <= 16; cut++) {
        const before = means.slice(0, cut);
        const after = means.slice(cut);
        const inner = before.slice(0, -1);
        const outer = after.slice(1);
        const size = Math.abs(average(after) - average(before));
        if (size < c.spread * 0.4 || noise(inner) > size * 0.5 || noise(outer) > size * 0.5) continue;
        if (!best || size > best.size) best = { size, cut, before, after };
      }
      if (best && !(await explained(query, columns, c, order.sql, best.cut / 20))) {
        const { cut, before, after } = best;
        const where = Math.round((cut / 20) * 100);
        return { ...result, strong: 2, text: `"${c.name}" changes level about ${where}% of the way through${order.name ? `, when sorted by "${order.name}"` : " the file"} (from around ${Number(average(before).toPrecision(3))} to ${Number(average(after).toPrecision(3))}). Two sources may have been joined, or the rows are sorted by something.` };
      }
    }
  }
  return result;
}

async function explained(query, columns, target, order, cut) {
  for (const c of columns) {
    if (c === target) continue;
    if (c.type === "date" || (c.type === "number" && !c.isId)) {
      const value = c.type === "date" ? `epoch(${c.date})` : c.number;
      const [{ r }] = await query(`SELECT corr(${value}, n) AS r FROM (SELECT *, row_number() OVER (ORDER BY ${order}) AS n FROM t)`);
      if (Math.abs(r) > 0.9) return true;
    } else if (c.different >= 2 && c.different <= 2000 && c.different < c.rows / 3) {
      const [{ overlap }] = await query(`SELECT count(*) FILTER (least(a, b) > 0)::DOUBLE / count(*) AS overlap FROM (SELECT count(*) FILTER (p <= ${cut}) AS a, count(*) FILTER (p > ${cut}) AS b
        FROM (SELECT ${c.c} AS v, percent_rank() OVER (ORDER BY ${order}) AS p FROM t) GROUP BY v)`);
      if (overlap <= 0.5) return true;
    }
  }
  return false;
}

async function tooNeat(query, { columns, rows }, date) {
  const result = { id: "too-neat", strong: 0, weak: 0, calm: "The file has the small irregularities real data usually has." };
  const found = [];
  const digits = String(rows);
  if (rows >= 5000 && /^[1-9]\d?0{3,}$|^[1-9]0{3}$|^[1-9]50{2}$/.test(digits)) {
    result.weak++;
    result.round = true;
    found.push(`It has exactly ${plural(rows, "row")}`);
  }
  const id = columns.find((c) => c.isId && c.type === "number" && c.unique > 0.99 && !c.missing);
  if (rows >= 1000 && id && id.low >= 0 && id.high < 1e8 && (id.high - id.low) > rows * 5) {
    result.weak++;
    found.push(`"${id.name}" goes up to ${id.high.toLocaleString("en")}, but there are only ${plural(rows, "row")}, so this is a part of something bigger`);
  }
  if (rows >= 1000 && columns.length >= 8 && columns.every((c) => !c.missing)) {
    result.weak++;
    found.push(`Not one cell is missing in ${columns.length} columns`);
  }
  if (rows >= 200) {
    const flat = [];
    for (const c of columns.filter((x) => x.type === "number" && !x.isId && x.steps > 40 && (x.decimals || x.unique < 0.95) && !isPosition(x.name)).slice(0, 20)) {
      const bins = await query(`SELECT least(9, floor((x - ${double(c.low)}) / ${double((c.high - c.low) / 10)}))::DOUBLE AS b, count(*)::DOUBLE AS n FROM (SELECT ${c.number} AS x FROM t) WHERE x IS NOT NULL AND abs(x) < 1e100 GROUP BY 1`);
      if (bins.length < 10) continue;
      const total = bins.reduce((sum, b) => sum + b.n, 0);
      const middle = bins.filter((b) => b.b > 0 && b.b < 9);
      const expected = middle.reduce((sum, b) => sum + b.n, 0) / 8;
      const chi = middle.reduce((sum, b) => sum + (b.n - expected) ** 2 / expected, 0);
      const farOff = Math.max(...bins.map((b) => Math.abs(b.n / (total / 10) - 1)));
      if (chi < 24 && farOff < 0.25) flat.push(c);
    }
    const sorted = [];
    for (const c of flat) {
      const [{ r }] = await query(`SELECT corr(${c.number}, line) AS r FROM t`);
      if (Math.abs(r) < 0.5 && !sorted.some((o) => o.mean === c.mean && o.spread === c.spread)) sorted.push(c);
    }
    const random = [];
    const group = columns.find((c) => c.isGroup || (c.type === "text" && c.different >= 2 && c.different <= rows / 5));
    for (const c of date ? sorted : []) {
      const [{ r, n }] = await query(`SELECT corr(x, before) AS r, count(before)::DOUBLE AS n FROM (SELECT ${c.number} AS x, lag(${c.number}) OVER (${group ? `PARTITION BY ${group.c}` : ""} ORDER BY ${date.date}, line) AS before FROM t)`);
      if (n >= 150 && Math.abs(r) < 0.12) random.push(c);
    }
    if (random.length) {
      result.strong += 2;
      found.push(`${random.slice(0, 3).map((c) => `"${c.name}"`).join(", ")} jumps around with every value equally often, like random numbers. Real numbers usually stay close to the day or year before`);
    } else if (sorted.length >= 2) {
      result.strong++;
      found.push(`${sorted.length} number columns (${sorted.slice(0, 3).map((c) => `"${c.name}"`).join(", ")}) have every value equally often, like random numbers from a computer`);
    }
    const even = [];
    for (const c of rows < 1000 ? [] : columns.filter((x) => x.isGroup && x.different >= 3 && x.different <= 20)) {
      const [{ low, high }] = await query(`SELECT min(n)::DOUBLE AS low, max(n)::DOUBLE AS high FROM (SELECT count(*) AS n FROM t WHERE ${c.c} IS NOT NULL GROUP BY ${c.c})`);
      if (!(low < high && high / low < 1.15 && low >= 50)) continue;
      const [{ dates }] = await query(`SELECT ${date ? `count(DISTINCT ${date.date})` : "0"}::DOUBLE AS dates FROM t`);
      if (dates > low * 0.85 && dates < high * 1.15) continue;
      let twin = false;
      for (const o of even) {
        const [{ both }] = await query(`SELECT count(DISTINCT ${o.c} || chr(31) || ${c.c})::DOUBLE AS both FROM t`);
        if (both <= Math.max(o.different, c.different)) twin = true;
      }
      if (!twin) even.push(c);
    }
    if (even.length >= 2) {
      result.strong++;
      found.push(`The groups in ${even.slice(0, 3).map((c) => `"${c.name}"`).join(", ")} are almost the same size`);
    }
  }
  if (found.length) result.text = `${found.join(". ")}. It may have been cleaned or balanced on purpose, or generated.`;
  return result;
}
