const RANGES = [
  [/(^|[^a-z])(age|wiek|ya[sş])($|[^a-z])/i, 0, 120, "age"],
  [/(^|[^a-z])(lat|latitude|szeroko[sś][cć])($|[^a-z])/i, -90, 90, "latitude"],
  [/(^|[^a-z])(lon|lng|long|longitude|d[lł]ugo[sś][cć])($|[^a-z])/i, -180, 180, "longitude"],
  [/(^|[^a-z0-9])(month|miesi[aą]c|ay)($|[^a-z0-9])/i, 1, 12, "month"],
  [/(^|[^a-z])(hour|godzina|saat)($|[^a-z])/i, 0, 24, "hour"],
  [/(^|[^a-z])(humidity|wilgotno[sś][cć]|nem)($|[^a-z])/i, 0, 100, "humidity"],
];
const NOT_NEGATIVE = /(^|[^a-z])(price|cena|fiyat|amount|quantity|qty|count|ilo[sś][cć]|adet|weight|height|width|length|distance|duration|population|size|area|sales|visitors|passengers|speed|salary|rooms|deaths|cases)($|[^a-z])/i;
const NOT_LEVEL = /diff|change|increase|decrease|expansion|conversion|growth|delta|balance|net|per_|rate|ratio|margin|z_?score|log|anomal|new|ellipsoid|altitude|elevation|code/i;
const PAIRS = [["start", "end"], ["from", "to"], ["begin", "end"], ["open", "close"], ["departure", "arrival"], ["min", "max"], ["birth", "death"], ["admission", "discharge"]];
const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
const spaced = (name) => name.replace(/([a-z])([A-Z])/g, "$1_$2");
const lines = (found) => (found.length ? ` Lines: ${found.map((f) => Number(f.line).toLocaleString("en")).join(", ")}.` : "");

export async function consistencyChecks(query, profile, whole = profile) {
  const asked = { ...profile, columns: profile.columns.filter((c) => !c.side) };
  return [await copies(query, { columns: whole.columns, rows: profile.rows }), await sameId(query, { columns: whole.columns }), await impossible(query, asked), await mixed(query, asked), await spelling(query, asked)];
}

async function copies(query, { columns, rows }) {
  const base = { id: "copies", card: "consistency" };
  const all = columns.map((c) => c.c).join(", ");
  const [{ extra }] = await query(`SELECT coalesce(sum(n - 1), 0)::DOUBLE AS extra FROM (SELECT count(*) AS n FROM t GROUP BY ${all})`);
  const words = columns.filter((c) => c.type === "text" || c.type === "date").slice(0, 10);
  const totals = words.length ? await query(`SELECT line::DOUBLE AS line FROM t WHERE ${words.map((c) => `regexp_full_match(lower(${c.c}), '(grand |sub ?)?totals?:?|sum:?|toplam:?|genel toplam:?|razem:?|suma:?|ogółem:?')`).join(" OR ")} ORDER BY line DESC LIMIT 6`) : [];
  const [{ last }] = await query("SELECT max(line)::DOUBLE AS last FROM t");
  const total = totals.length && totals.length < 6 && totals[0].line > last - 3 ? `Line ${totals.map((r) => r.line.toLocaleString("en")).join(", ")} looks like a total, so its numbers would be counted twice.` : "";
  if (!extra) return total ? { ...base, state: "look", text: total } : { ...base, state: "ok", text: "No row is an exact copy of another." };
  const share = extra / rows;
  const some = await query(`SELECT line FROM (SELECT line, row_number() OVER (PARTITION BY ${all} ORDER BY line) AS n FROM t) WHERE n > 1 ORDER BY line LIMIT 5`);
  const few = (columns.length <= 3 && columns.every((c) => c.long < 20)) || columns.every((c) => c.different <= 100) && columns.reduce((all, c) => all * c.different, 1) < rows * 20;
  const text = `${total && `${total} `}${plural(extra, "row")} ${extra === 1 ? "is an exact copy" : "are exact copies"} of another row (${share < 0.001 ? "under 0.1" : (share * 100).toFixed(1)}%).`;
  if (few && share > 0.05 && !columns.some((c) => c.isId)) return { ...base, state: share > 0.5 || total ? "look" : "ok", text: `${text} With so few columns or values this can be normal.${lines(some)}` };
  return { ...base, state: total || (share >= 0.005 && extra > 1) || share >= 0.02 ? "look" : columns.some((c) => c.isId) ? "note" : "ok", text: `${text}${columns.some((c) => c.isId) ? "" : " Without an ID column we can not tell if they are mistakes."}${lines(some)}` };
}

async function sameId(query, { columns }) {
  const base = { id: "same-id", card: "consistency" };
  const ids = columns.filter((c) => c.isId && c.unique >= 0.9 && c.missing < c.rows * 0.5);
  if (!ids.length) {
    const date = columns.find((c) => c.type === "date" && c.eventLike);
    const who = columns.find((c) => c.type === "text" && c.different > 1 && c.long < 60);
    if (!date || !who || date.long > 10 || date.rows / who.different < 8) return { ...base, state: "unknown", text: "We found no ID column, so we can not check for repeated IDs." };
    const all = columns.map((c) => c.c).join(", ");
    const pairs = await query(`SELECT count(*)::DOUBLE AS pairs, count(*) FILTER (n > 1)::DOUBLE AS twice FROM (SELECT count(*) AS n FROM (SELECT DISTINCT ${all} FROM t) WHERE ${date.value} IS NOT NULL AND ${who.value} IS NOT NULL GROUP BY ${date.c}, ${who.c})`);
    const { twice } = pairs[0];
    if (!twice) return { ...base, state: "ok", text: `Every "${who.name}" has one row per "${date.name}".` };
    if (twice / pairs[0].pairs > 0.02) return { ...base, state: "unknown", text: "We found no ID column, so we can not check for repeated IDs." };
    const some = await query(`SELECT min(line)::DOUBLE AS line FROM t WHERE ${date.value} IS NOT NULL AND ${who.value} IS NOT NULL GROUP BY ${date.c}, ${who.c} HAVING count(DISTINCT (${all})) > 1 ORDER BY 1 LIMIT 5`);
    return { ...base, state: "look", text: `${plural(twice, "time")} the same "${who.name}" and "${date.name}" ${twice === 1 ? "comes" : "come"} twice with different numbers.${lines(some)}` };
  }
  for (const id of ids.slice(0, 3)) {
    const all = columns.map((c) => c.c).join(", ");
    const [{ bad }] = await query(`SELECT count(*)::DOUBLE AS bad FROM (SELECT ${id.value} AS k FROM (SELECT DISTINCT ${all} FROM t) WHERE k IS NOT NULL GROUP BY 1 HAVING count(*) > 1)`);
    if (bad) {
      const some = await query(`SELECT line FROM t WHERE ${id.c} IN (SELECT k FROM (SELECT ${id.value} AS k FROM (SELECT DISTINCT ${all} FROM t) WHERE k IS NOT NULL GROUP BY 1 HAVING count(*) > 1 ORDER BY 1 LIMIT 2)) ORDER BY ${id.c}, line LIMIT 5`);
      return { ...base, state: bad / id.different < 0.003 ? "note" : "look", text: `${plural(bad, "value")} in "${id.name}" ${bad === 1 ? "appears" : "appear"} on rows with different information.${lines(some)}` };
    }
  }
  return { ...base, state: "ok", text: `Every "${ids[0].name}" stands for one thing only.` };
}

async function impossible(query, { columns }) {
  const base = { id: "impossible", card: "consistency" };
  const found = [];
  const units = [];
  const typos = columns.filter((c) => c.odd && !c.isId).slice(0, 3);
  let looked = 0;
  const test = async (column, sql, what) => {
    looked++;
    const [{ n }] = await query(`SELECT count(*)::DOUBLE AS n FROM t WHERE ${sql}`);
    if (!n) return;
    const some = await query(`SELECT line FROM t WHERE ${sql} ORDER BY line LIMIT 5`);
    found.push(`${plural(n, "row")} in "${column}" ${what}.${lines(some)}`);
  };
  for (const c of columns.filter((x) => x.type === "number")) {
    const name = spaced(c.name);
    const range = RANGES.find(([pattern, , , what]) => pattern.test(name) && !/(^|[^a-z])(per|by|avg|average|mean|rate|ratio|share|deaths|index|error|change)($|[^a-z])/i.test(name) && !(what === "month" && /day|date|dzie|g[uü]n/i.test(name)));
    if (range && !(range[3] === "longitude" && c.high > 180 && c.high <= 360 && c.low >= 0)) {
      const wrong = `${c.number} < ${range[1]} OR ${c.number} > ${range[2]}`;
      const [{ n }] = await query(`SELECT count(*)::DOUBLE AS n FROM t WHERE ${wrong}`);
      if (n > 1 && n / c.rows > 0.01 && range[3] === "age" && c.high > range[2] && name.split(/[ _]+/).length <= 2) units.push(`"${c.name}" goes up to ${c.high.toLocaleString("en")}, so it is probably in months, days or something else, not in years.`);
      if (n <= 1 || n / c.rows <= 0.01) await test(c.name, wrong, `can not be a real ${range[3]}`);
    } else if (NOT_NEGATIVE.test(name) && !NOT_LEVEL.test(name)) {
      const [{ n }] = await query(`SELECT count(*)::DOUBLE AS n FROM t WHERE ${c.number} < 0`);
      if (n / c.rows < 0.2) await test(c.name, `${c.number} < 0`, `${n === 1 ? "is" : "are"} below zero (fine if these are refunds or corrections)`);
    }
  }
  for (const [a, b] of PAIRS) {
    for (const first of columns) {
      const name = spaced(first.name).toLowerCase();
      if (!new RegExp(`(^|[^a-z])${a}($|[^a-z])`).test(name)) continue;
      const second = columns.find((c) => spaced(c.name).toLowerCase() === name.replace(a, b) && c.type === first.type);
      if (!second) continue;
      if (first.type === "date" && a !== "min") await test(`${first.name} / ${second.name}`, `${second.date} < ${first.date}`, "end before they start");
      if (first.type === "number" && ((a === "min" && /^min|min$/.test(name)) || (a === "birth" && /year|date/.test(name)))) await test(`${first.name} / ${second.name}`, `${second.number} < ${first.number}`, "have the smaller and larger value swapped");
    }
  }
  const lone = typos.length > 2 && typos.every((c) => c.odd.line === typos[0].odd.line);
  if (lone) found.push(`Line ${typos[0].odd.line.toLocaleString("en")} is far from all the others in several columns, like "${typos[0].name}". It may be a total or a broken row.`);
  else for (const c of typos) found.push(`${c.odd.value.toLocaleString("en")} in "${c.name}" on line ${c.odd.line.toLocaleString("en")} is far from every other value (the next one is ${c.odd.next.toLocaleString("en")}). It may be a typo, or a real extreme.`);
  if (found.length) return { ...base, state: "look", text: found.slice(0, 4).join(" ") };
  if (units.length) return { ...base, state: "note", text: units.slice(0, 3).join(" ") };
  if (!looked) return { ...base, state: "unknown", text: "No column has a name we know limits for, like age, price or month." };
  return { ...base, state: "ok", text: `No impossible values in the ${plural(looked, "column")} we know limits for.` };
}

async function mixed(query, { columns, rows }) {
  const base = { id: "mixed", card: "consistency" };
  const found = [];
  const second = [];
  const enough = (n) => n >= 3 || n / rows >= 0.01;
  for (const c of columns) {
    if (c.type === "date") {
      const kinds = [["2024-05-01", c.iso], ["01/05/2024", c.local], ["01/05/24", c.short], ["2024-05", c.month], ["1 May 2024", c.words]].filter(([, n]) => enough(n));
      if (kinds.length > 1) found.push(`"${c.name}" writes dates in ${kinds.length} ways: ${kinds.map(([like, n]) => `like ${like} (${n.toLocaleString("en")})`).join(", ")}`);
      else if (c.order === "both") found.push(`"${c.name}" mixes day first and month first dates (${c.dayFirst.toLocaleString("en")} and ${c.monthFirst.toLocaleString("en")} for sure)`);
    } else if (c.type === "number") {
      if (c.commaDecimal && enough(c.comma)) {
        const [{ dots }] = await query(`SELECT count(*)::DOUBLE AS dots FROM t WHERE regexp_full_match(${c.c}, '[-+]?\\d+\\.\\d+')`);
        if (enough(dots)) found.push(`"${c.name}" uses both a comma and a dot for decimals`);
      }
      const strange = c.filled - c.hiddenCount - (c.withUnit ? c.unit : c.numeric);
      const [{ labels }] = strange > 0 ? await query(`SELECT count(*) FILTER (regexp_full_match(${c.c}, '\\d+[A-Za-z]{1,2}'))::DOUBLE AS labels FROM t WHERE ${c.value} IS NOT NULL AND ${c.number} IS NULL`) : [{ labels: 0 }];
      if (strange > 0 && labels < strange) {
        const some = await query(`SELECT line, ${c.value} AS v FROM t WHERE ${c.value} IS NOT NULL AND ${c.number} IS NULL ORDER BY line LIMIT 3`);
        if (some.length && some.every((r) => Number(r.line) === 2)) second.push(c);
        if (some.length) found.push(`"${c.name}" ${strange / c.filled > 0.02 ? "mixes numbers and text:" : "is a number column, but"} ${plural(strange, "cell")} ${strange === 1 ? "is" : "are"} text, ${strange > 3 ? "for example on" : "on"} line ${some.map((s) => Number(s.line).toLocaleString("en")).join(", ")}`);
      }
      if (c.withUnit) {
        const units = await query(`SELECT lower(regexp_extract(${c.c}, '(%|[$€£₺]|[a-zA-Zµ°²³/ł]+)', 1)) AS unit, count(*)::DOUBLE AS n FROM t WHERE ${c.value} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`);
        const real = units.filter((u) => enough(u.n));
        if (real.length > 1) found.push(`"${c.name}" mixes units: ${real.slice(0, 4).map((u) => `${u.unit || "none"} (${u.n.toLocaleString("en")})`).join(", ")}`);
      }
    }
  }
  if (second.length >= 3 && second.length >= columns.length * 0.2) found.unshift("Line 2 looks like a second header row. Delete it, or number columns will be read as text");
  return found.length
    ? { ...base, state: "look", text: `${found.slice(0, 4).join(". ")}.` }
    : { ...base, state: "ok", text: "Dates, decimals and units are written the same way in each column." };
}

async function spelling(query, { columns, rows }) {
  const base = { id: "spelling", card: "consistency" };
  const texts = columns.filter((c) => c.type === "text" && !c.isId && c.long <= 40 && c.different >= 2 && c.different <= Math.min(5000, rows < 30 ? rows : rows * 0.5));
  if (!texts.length) return { ...base, state: "unknown", text: "There is no text column with repeating values to compare." };
  const found = [];
  let serious = false;
  for (const c of texts.slice(0, 20)) {
    const same = await query(`SELECT k, count(*)::DOUBLE AS ways, sum(n)::DOUBLE AS n, (sum(n) - max(n))::DOUBLE AS fewer, string_agg('"' || v || '"', ', ' ORDER BY n DESC) AS shown FROM
      (SELECT ${c.codeLike ? `lower(${c.c})` : c.plain} AS k, ${c.c} AS v, count(*) AS n FROM t WHERE ${c.value} IS NOT NULL GROUP BY 1, 2) WHERE k <> '' GROUP BY 1 HAVING count(*) > 1 ORDER BY n DESC LIMIT 200`);
    if (same.reduce((sum, s) => sum + s.fewer, 0) / rows >= 0.01) serious = true;
    if (same.length) found.push(`"${c.name}" has ${plural(same.length, "value")} written in more than one way, like ${same[0].shown.slice(0, 120)}`);
    else if (c.padded >= 3) found.push(`"${c.name}" has ${plural(c.padded, "cell")} with extra spaces around the text`);
  }
  return found.length
    ? { ...base, state: serious ? "look" : "note", text: `${found.slice(0, 3).join(". ")}. Counting by this column would split them.` }
    : { ...base, state: "ok", text: "The same thing is always written the same way." };
}
