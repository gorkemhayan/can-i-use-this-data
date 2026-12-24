const MISSING_WORDS = [
  "na", "n/a", "n.a.", "nan", "null", "none", "nil", "nic", "-", "--", "---", "?", ".", "..", "unknown", "missing", "undefined",
  "not available", "no data", "nodata", "tbd", "(blank)", "blank", "brak", "brak danych", "yok", "bilinmiyor", "keine", "<na>", "\\n", "***",
  "#n/a", "#ref!", "#value!", "#div/0!", "#name?", "#num!", "#null!",
];
const SOFT_WORDS = ["none", "unknown", "?", "nic", "brak", "yok", "missing", "blank", "not available"];
const MARKER_NUMBERS = ["-1", "-9", "-99", "-999", "-9999", "-99999", "99", "999", "9999", "99999", "999999"];

// English, Polish (both forms) and Turkish month names, written without accents
const MONTHS = [
  "january|jan|styczen|stycznia|sty|ocak|oca",
  "february|feb|luty|lutego|lut|subat|sub",
  "march|mar|marzec|marca|mart",
  "april|apr|kwiecien|kwietnia|kwi|nisan|nis",
  "may|maj|maja|mayis",
  "june|jun|czerwiec|czerwca|cze|haziran|haz",
  "july|jul|lipiec|lipca|lip|temmuz|tem",
  "august|aug|sierpien|sierpnia|sie|agustos|agu",
  "september|sept|sep|wrzesien|wrzesnia|wrz|eylul|eyl",
  "october|oct|pazdziernik|pazdziernika|paz|ekim|eki",
  "november|nov|listopad|listopada|lis|kasim|kas",
  "december|dec|grudzien|grudnia|gru|aralik|ara",
];

export const PATTERNS = {
  number: "[-+\u2212]?\\d+(\\.\\d+)?([eE][-+]?\\d+)?|[-+\u2212]?\\.\\d+",
  comma: "[-+\u2212]?\\d+,\\d+",
  thousand: "[-+\u2212]?\\d{1,3}(,\\d{3})+(\\.\\d+)?",
  spaced: "[-+\u2212]?\\d{1,3}([ \u00a0\u202f]\\d{3})+([.,]\\d+)?",
  unit: "[-+\u2212]?[$€£₺%]?\\s?[-+\u2212]?\\d[\\d.,]*([ \u00a0\u202f]\\d{3})*([.,]\\d+)?\\s?(%|[$€£₺]|[a-zA-Zµ°²³/ł]{1,6})?",
  code: "0\\d+",
  iso: "\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}([ T].*)?",
  local: "\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{4}([ T,].*)?",
  short: "\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2}( .*)?",
  month: "(18|19|20)\\d{2}[-/](0[1-9]|1[0-2])",
  quarter: "(18|19|20)\\d{2}[-/ ]?[QqKk][1-4]|[QqKk][1-4][-/ ](18|19|20)\\d{2}",
  year: "1\\d{3}|20\\d{2}|2100",
  compact: "(19|20)\\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])",
  words: "(\\d{1,2}[- ])?[^\\s\\d.,;:/-]{3,14}[- .]+(\\d{1,2},? )?\\d{4}( ?r\\.?)?",
};
const AMOUNT = "[-+]?\\d[\\d.,]*([ \u00a0\u202f]\\d{3})*([.,]\\d+)?";
const DOTTED = "[-+]?\\d{1,3}(\\.\\d{3})+";
const DATE_KINDS = ["iso", "local", "short", "month", "quarter", "words"];
const DATE_NAME = /(^|[^a-z])yrs?($|[^a-z])|season|sezon|date|time|day|month|year|rok|data|dzie[nń]|miesi[aą]c|tarih|y[ıi]l|\bay\b|datum|jahr|fecha|period|quarter|kwarta|[cç]eyrek|_at$|timestamp/i;
const NOT_EVENT = /built|remod|founded|creat|updat|modif|load|insert|birth|dob|expir|delet|export|import/i;
const ID_NAME = /(^|[^a-z])(id|uuid|guid|key)($|[^a-z])|(^|[^a-z])(licen[cs]e|order|invoice|account|customer|ticket|serial|case|registration|student|patient|employee|member|product|item|card|file|ref|reference|row)[ _.-]?(nr|no|number)$|^(nr|no|number)$|^(index|idx)$/i;

const monthName = (c) => `regexp_extract(strip_accents(replace(replace(lower(${c}), 'ł', 'l'), 'ı', 'i')), '[a-z]+')`;
const wordDate = (c) => `CASE WHEN regexp_full_match(${c}, ${text(PATTERNS.words)}) THEN ${monthName(c)} IN ${inList(MONTHS.join("|").split("|"))} ELSE false END`;

export const double = (value) => `'${value}'::DOUBLE`;
const text = (value) => `'${String(value).replaceAll("\0", "").replaceAll("'", "''")}'`;
export const inList = (values) => `(${values.map(text).join(", ")})`;
export { text as sqlText };

const UNITS = "%|[$€£₺]|km/h|kmh|mph|kph|m/s|km|cm|mm|nm|m|mi|ft|in|inch|yd|kg|g|mg|µg|ug|lb|lbs|oz|l|ml|cl|gal|h|hr|hrs|min|mins|s|sec|ms|day|days|yr|yrs|years|°|°c|°f|kw|mw|gw|kwh|mwh|gwh|hz|khz|mhz|ghz|hp|bhp|cc|pa|hpa|kpa|bar|mbar|psi|db|kb|mb|gb|tb|zł|pln|usd|eur|gbp|try|tl|chf|bn|mn|pts|pcs|szt|adet|kcal|cal|kj|ppm|ppb|m²|m2|m³|m3|km²|km2|ha|sqft";

export async function prepare(query, names) {
  const blank = text(" \t\n\r\u00a0\ufeff");
  const spaces = names.map((_, i) => `count(*) FILTER (c${i + 1} <> trim(c${i + 1}, ${blank}) AND trim(c${i + 1}, ${blank}) <> '') AS c${i + 1}`);
  const padded = {};
  for (let i = 0; i < spaces.length; i += 100) Object.assign(padded, (await query(`SELECT ${spaces.slice(i, i + 100).join(", ")} FROM data`))[0]);
  const cleaned = names.map((_, i) => `nullif(trim(c${i + 1}, ${blank}), '') AS c${i + 1}`);
  await query(`CREATE OR REPLACE TABLE t AS SELECT line, ${cleaned.join(", ")} FROM data`);
  await query("DROP TABLE data");
  return lookAt(query, names, names, Object.fromEntries(names.map((_, i) => [`c${i + 1}`, Number(padded[`c${i + 1}`])])));
}

async function lookAt(query, names, wanted, padded) {
  const [{ rows }] = await query("SELECT count(*)::DOUBLE AS rows FROM t");
  const columns = [];
  for (let i = 0; i < names.length; i++) {
    if (!wanted.includes(names[i])) continue;
    const column = await describe(query, `c${i + 1}`, names[i], rows, padded[`c${i + 1}`]);
    if (column.filled || wanted !== names || !/^column \d+$/.test(names[i])) columns.push(column);
  }
  return { names, rows, columns, padded };
}

const firstDay = (value) => (value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value);
const lastDay = (value) => (value.length === 4 ? `${value}-12-31` : value.length === 7 ? new Date(Date.UTC(+value.slice(0, 4), +value.slice(5), 0)).toISOString().slice(0, 10) : value);

export function samePlain(column, value) {
  const clean = (x) => `regexp_replace(strip_accents(replace(replace(lower(${x}), 'ł', 'l'), 'ı', 'i')), '[^\\p{L}\\p{N}+#&/%<>=?-]+', '', 'g')`;
  return `${column.plain} = ${clean(text(value))}`;
}

export async function narrow(query, profile, needs, date) {
  const group = needs.group?.value && profile.columns.find((c) => c.name === needs.group.column);
  const picked = profile.columns.filter((c) => needs.columns?.includes(c.name));
  const period = date && (needs.from || needs.to);
  const key = JSON.stringify([needs.group, needs.from, needs.to, needs.columns, needs.dateColumn, needs.dateOrder]);
  if (!group && !picked.length && !period) return null;
  if (profile.narrowed?.key === key) return profile.narrowed;
  const member = group ? samePlain(group, needs.group.value) : "true";
  const filled = picked.map((c) => `${c.value} IS NOT NULL`).join(" AND ") || "true";
  await query(`CREATE OR REPLACE TABLE usable AS SELECT * FROM t WHERE ${member} AND ${filled}`);
  const inside = [member];
  if (period && needs.from) inside.push(`${date.date} >= DATE '${firstDay(needs.from)}'`);
  if (period && needs.to) inside.push(`${date.date} <= DATE '${lastDay(needs.to)}'`);
  await query(`CREATE OR REPLACE TABLE focus AS SELECT * FROM t WHERE ${inside.join(" AND ")}`);
  const on = (table) => (sql) => query(sql.replace(/\bFROM t\b/g, `FROM ${table}`));
  const [{ n }] = await query("SELECT count(*)::DOUBLE AS n FROM focus");
  const [{ m }] = await query("SELECT count(*)::DOUBLE AS m FROM usable");
  const [{ all }] = await query(`SELECT count(*)::DOUBLE AS all FROM t WHERE ${member}`);
  const main = profile.columns.find((c) => c.type === "text" && c.different > 1 && c.long < 60 && c.unique < 0.5);
  const wanted = picked.length ? profile.columns.filter((c) => picked.includes(c) || c === date || c === group || c === main || c.isGroup || c.isId).map((c) => c.name) : [...profile.names];
  const small = n ? await lookAt(on("focus"), profile.names, wanted, profile.padded) : null;
  for (const c of small?.columns ?? []) c.side = picked.length > 0 && ![...picked, date?.eventLike ? date : null, group, main].some((x) => x && x.name === c.name);
  profile.narrowed = { key, rows: n, usable: m, members: all, query: on("focus"), usableQuery: on("usable"), profile: small, group, picked };
  return profile.narrowed;
}

async function describe(query, c, name, rows, padded) {
  const counts = Object.entries(PATTERNS).map(([kind, p]) => `count(*) FILTER (${kind === "words" ? wordDate(c) : `regexp_full_match(${c}, ${text(p)})`})::DOUBLE AS ${kind}`);
  const distinct = rows > 1_000_000 ? `approx_count_distinct(${c})` : `count(DISTINCT ${c})`;
  const [found] = await query(`SELECT count(${c})::DOUBLE AS filled, ${distinct}::DOUBLE AS different, avg(length(${c})) AS long,
    count(*) FILTER (regexp_full_match(${c}, '[A-Za-z]{2}'))::DOUBLE AS letters, count(*) FILTER (${c} LIKE '% %')::DOUBLE AS spaces, count(*) FILTER (lower(${c}) IN ('true', 'false', 'yes', 'no', 'y', 'n', 't', 'f', '0', '1'))::DOUBLE AS switches, count(*) FILTER (regexp_full_match(${c}, '[A-Za-z]{1,5}([.^_-][A-Za-z_]*)?'))::DOUBLE AS capitals, ${counts.join(", ")} FROM t`);
  const words = await query(`SELECT lower(${c}) AS word, count(*)::DOUBLE AS times FROM t WHERE lower(${c}) IN ${inList(MISSING_WORDS)} GROUP BY 1`);
  const column = { c, name, rows, padded, ...found, blank: rows - found.filled, hidden: [], maybe: [] };
  const hiddenCount = words.reduce((sum, w) => sum + w.times, 0);
  const real = Math.max(1, found.filled - hiddenCount);
  const numeric = found.number + Math.max(found.thousand, found.comma) + found.spaced;
  const most = rows < 10 ? 0.6 : 0.8;
  const dates = DATE_KINDS.reduce((sum, k) => sum + found[k], 0);
  const named = DATE_NAME.test(name);
  if (!found.filled || found.filled === hiddenCount) column.type = "empty";
  else if (dates / real >= 0.8) column.type = "date";
  else if (named && found.compact / real >= 0.8) column.type = "date";
  else if (/(^|[^a-z])yrs?($|[^a-z])|year|season|sezon|rok|y[ıi]l|jahr/i.test(name) && found.year / real >= 0.9) column.type = "date";
  else if (found.code / real > 0.05) column.type = "code";
  else if (numeric / real >= most) column.type = "number";
  else if (found.unit / real >= 0.9 && found.unit > numeric) {
    column.type = "number";
    column.withUnit = true;
    const [{ odd }] = await query(`SELECT count(*)::DOUBLE AS odd FROM t WHERE regexp_full_match(${c}, ${text(PATTERNS.unit)})
      AND NOT regexp_full_match(lower(trim(regexp_extract(${c}, '[^0-9.,]*$'))), ${text(`(${UNITS})?`)})`);
    if (odd / real > 0.1) Object.assign(column, { type: "text", withUnit: false });
  } else column.type = "text";
  column.numeric = numeric;

  for (const { word, times } of words) {
    const countryCode = ["na", "nan"].includes(word) && column.type === "text" && found.different >= 5 && (found.letters / real > 0.5 || (found.capitals / real > 0.95 && found.different >= 50));
    const soft = SOFT_WORDS.includes(word) && column.type === "text";
    (countryCode || soft ? column.maybe : column.hidden).push({ word, times });
  }
  column.value = column.hidden.length ? `CASE WHEN lower(${c}) IN ${inList(column.hidden.map((h) => h.word))} THEN NULL ELSE ${c} END` : c;
  if (column.type === "date") await describeDates(query, column);
  if (column.type === "number") await describeNumbers(query, column);
  column.hiddenCount = column.hidden.reduce((sum, h) => sum + h.times, 0);
  column.missing = column.blank + column.hiddenCount;
  const kept = Math.max(1, rows - column.missing);
  column.unique = column.different / kept;
  column.isId = column.type !== "date" && !column.decimals && ID_NAME.test(name.replace(/([a-z])([A-Z])/g, "$1_$2")) && column.unique >= 0.5;
  column.isGroup = ["text", "code"].includes(column.type) && column.different >= 2 && column.different <= Math.min(200, rows / 5) && !column.isId;
  column.plain = `regexp_replace(strip_accents(replace(replace(lower(${c}), 'ł', 'l'), 'ı', 'i')), '[^\\p{L}\\p{N}+#&/%<>=?-]+', '', 'g')`;
  column.yesNo = found.switches / real > 0.95;
  column.codeLike = found.long <= 6 && found.different > 20 && found.spaces === 0;
  column.eventLike = column.type === "date" && !NOT_EVENT.test(name);
  return column;
}

async function describeDates(query, column) {
  const { c } = column;
  const kinds = [...DATE_KINDS, "compact", "year"].filter((k) => column[k] > 0).sort((a, b) => column[b] - column[a]);
  column.dateKind = column.compact > column[kinds[0]] || kinds[0] === "compact" ? "compact" : kinds[0];
  const day = `regexp_extract(${c}, '^[^ T,]+')`;
  if (column.local || column.short) {
    const [parts] = await query(`SELECT count(*) FILTER (a > 12)::DOUBLE AS first, count(*) FILTER (b > 12)::DOUBLE AS second FROM (
      SELECT try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 1) AS INT) AS a,
             try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 2) AS INT) AS b
      FROM t WHERE regexp_full_match(${c}, ${text(`${PATTERNS.local}|${PATTERNS.short}`)}))`);
    column.dayFirst = parts.first;
    column.monthFirst = parts.second;
    const [month] = await query(`SELECT count(*) FILTER (a <> 1)::DOUBLE AS a, count(*) FILTER (b <> 1)::DOUBLE AS b, count(DISTINCT a)::DOUBLE AS as_, count(DISTINCT b)::DOUBLE AS bs FROM (
      SELECT try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 1) AS INT) AS a, try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 2) AS INT) AS b FROM t WHERE ${c} IS NOT NULL)`);
    if (!parts.first && !parts.second && month.a === 0 && month.bs >= 4) parts.first = 1;
    else if (!parts.first && !parts.second && month.b === 0 && month.as_ >= 4) parts.second = 1;
    const [{ dots, a, as_, unlike, b, bs }] = await query(`SELECT count(*) FILTER (${c} LIKE '%.%.%')::DOUBLE / count(*) AS dots, min(a) AS a, count(DISTINCT a)::DOUBLE AS as_, count(*) FILTER (a <> b)::DOUBLE AS unlike, min(b) AS b, count(DISTINCT b)::DOUBLE AS bs FROM (SELECT ${c},
      try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 1) AS INT) AS a, try_cast(split_part(regexp_replace(${day}, '[-/.]', '-', 'g'), '-', 2) AS INT) AS b FROM t WHERE ${c} IS NOT NULL)`);
    if (!parts.first && !parts.second) {
      if (dots > 0.9 || !unlike) parts.first = 1;
      else if (as_ === 1 && a !== 1 && bs > 1) column.likely = "month";
    }
    column.order = parts.first && parts.second ? "both" : parts.first ? "day" : parts.second ? "month" : "unclear";
  }
  setDates(column, column.order === "month" || column.likely === "month" ? "month" : "day");
}

export function setDates(column, order) {
  const { c } = column;
  const day = `regexp_replace(regexp_extract(${c}, '^[^ T,]+'), '[-/.]', '-', 'g')`;
  const [a, b] = order === "month" ? ["%m", "%d"] : ["%d", "%m"];
  const dayInWords = `coalesce(nullif(regexp_extract(${c}, '(^|\\D)(\\d{1,2})(\\D|$)', 2), ''), '1')`;
  const month = `CASE ${monthName(c)} ${MONTHS.map((names, i) => names.split("|").map((n) => `WHEN '${n}' THEN '${i + 1}'`).join(" ")).join(" ")} END`;
  const parts = [
    `WHEN regexp_full_match(${c}, '[12]e[+]?0?3') THEN make_date(try_cast(${c} AS DOUBLE)::INT, 1, 1)`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.iso)}) THEN try_strptime(${day}, '%Y-%m-%d')`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.local)}) THEN try_strptime(${day}, '${a}-${b}-%Y')`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.short)}) THEN CASE WHEN try_strptime(${day}, '${a}-${b}-%y') > DATE '${new Date().getFullYear() + 2}-01-01'
      THEN try_strptime(${day}, '${a}-${b}-%y') - INTERVAL 100 YEAR ELSE try_strptime(${day}, '${a}-${b}-%y') END`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.month)}) THEN try_strptime(${day} || '-01', '%Y-%m-%d')`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.quarter)}) THEN make_date(regexp_extract(${c}, '\\d{4}')::INT, regexp_extract(${c}, '[QqKk]([1-4])', 1)::INT * 3 - 2, 1)`,
    `WHEN regexp_full_match(${c}, ${text(PATTERNS.words)}) THEN coalesce(try_strptime(regexp_replace(replace(replace(${c}, ',', ''), '.', ''), '[- ]+', ' ', 'g'),
      ['%d %b %Y', '%d %B %Y', '%b %d %Y', '%B %d %Y', '%b %Y', '%B %Y']), try_strptime(regexp_extract(${c}, '\\d{4}') || '-' || ${month} || '-' || ${dayInWords}, '%Y-%m-%d'))`,
  ];
  if (column.dateKind === "compact") parts.push(`WHEN regexp_full_match(${c}, ${text(PATTERNS.compact)}) THEN try_strptime(${c}, '%Y%m%d')`);
  if (column.dateKind === "year") parts.push(`WHEN regexp_full_match(${c}, ${text(PATTERNS.year)}) THEN try_strptime(${c} || '-01-01', '%Y-%m-%d')`);
  column.date = `CAST(CASE ${parts.join(" ")} END AS DATE)`;
  column.usedOrder = order;
}

async function describeNumbers(query, column) {
  const signed = `replace(${column.c}, '\u2212', '-')`;
  const c = column.withUnit ? `regexp_extract(regexp_replace(${signed}, '^([-+]?)[$€£₺%]\\s?', '\\1'), ${text(AMOUNT)})` : signed;
  const solid = `regexp_replace(${c}, '[ \u00a0\u202f]', '', 'g')`;
  // "12,50" and "1.500,00" have a decimal comma, "1,500" and "1,500.00" do not
  const [{ comma, thousand, dotted }] = await query(`SELECT count(*) FILTER (regexp_full_match(x, ${text(`${PATTERNS.comma}|${DOTTED},\\d+`)}))::DOUBLE AS comma,
    count(*) FILTER (regexp_full_match(x, ${text(PATTERNS.thousand)}))::DOUBLE AS thousand, count(*) FILTER (regexp_full_match(x, ${text(`${DOTTED},\\d+`)}))::DOUBLE AS dotted FROM (SELECT ${solid} AS x FROM t)`);
  column.commaDecimal = comma > thousand;
  const plain = column.commaDecimal ? `replace(replace(${solid}, '.', ''), ',', '.')` : `replace(${solid}, ',', '')`;
  const asIs = `regexp_full_match(${c}, ${text(PATTERNS.number)})${dotted ? ` AND NOT regexp_full_match(${c}, ${text(DOTTED)})` : ""}`;
  const both = column.commaDecimal ? `CASE WHEN ${asIs} THEN ${c} ELSE ${plain} END` : plain;
  column.number = `try_cast(${both} AS DOUBLE)`;
  const markers = await query(`SELECT ${c} AS value, count(*)::DOUBLE AS times FROM t WHERE regexp_replace(${c}, '\\.0+$', '') IN ${inList(MARKER_NUMBERS)} GROUP BY 1`);
  for (const { value, times } of markers) {
    if (/(^|[^a-z])code($|[^a-z])/i.test(column.name) && Number(value) > 0) continue;
    if ((times < 3 && Math.abs(Number(value)) < 999) || times / column.filled > 0.9) continue;
    const n = Number(value);
    const [rest] = await query(`SELECT min(x) AS low, max(x) AS high, count(DISTINCT x)::DOUBLE AS different FROM (SELECT ${column.number} AS x FROM t) WHERE x <> ${double(n)} AND NOT isnan(x)
      AND cast(x AS VARCHAR) NOT IN ${inList(markers.map((m) => `${Number(m.value).toFixed(1)}`))}`);
    if (rest.low === null || rest.different < (n <= -99 ? 2 : 5)) continue;
    const range = rest.high - rest.low;
    const away = n < rest.low ? rest.low - n : n > rest.high ? n - rest.high : 0;
    const wrongSign = n < 0 && rest.low >= 0;
    if (away > range * 0.5 || (wrongSign && n <= -9) || (wrongSign && away > 0 && times >= 10)) column.hidden.push({ word: value.toLowerCase(), times });
  }
  if (column.hidden.length) {
    column.value = `CASE WHEN lower(${column.c}) IN ${inList(column.hidden.map((h) => h.word))} OR lower(${c}) IN ${inList(column.hidden.map((h) => h.word))} THEN NULL ELSE ${column.c} END`;
    column.number = `CASE WHEN ${column.value} IS NULL THEN NULL ELSE ${column.number} END`;
  }
  const [range] = await query(`SELECT min(x) AS low, max(x) AS high, avg(x) AS mean, stddev(x) AS spread, count(DISTINCT x)::DOUBLE AS steps,
    count(*) FILTER (x <> floor(x))::DOUBLE AS decimals FROM (SELECT ${column.number} AS x FROM t) WHERE x IS NOT NULL AND abs(x) < 1e100`);
  Object.assign(column, range);
  if (column.filled >= 5 && column.steps >= 4) {
    const high = await query(`SELECT abs(x) AS x, any_value(x) AS real, count(*)::DOUBLE AS n, min(line)::DOUBLE AS line FROM (SELECT line, ${column.number} AS x FROM t) WHERE x IS NOT NULL AND abs(x) < 1e100 GROUP BY 1 ORDER BY 1 DESC LIMIT 2`);
    const [{ middle }] = await query(`SELECT median(abs(x)) AS middle FROM (SELECT ${column.number} AS x FROM t) WHERE x IS NOT NULL`);
    if (high[0]?.n === 1 && high[1]?.x > 0 && high[0].x >= high[1].x * 8 && high[1].x <= middle * 5) column.odd = { value: high[0].real, next: high[1].real, line: high[0].line };
  }
  if (column.steps < 20) return;
  const [ends] = await query(`SELECT count(*) FILTER (x = 0)::DOUBLE AS zeros, min(x) FILTER (x > 0) AS next, median(x) FILTER (x > 0) AS middle,
    count(*) FILTER (x = ${double(column.high)})::DOUBLE AS top, count(*) FILTER (x < ${double(column.high)} AND x > ${double(column.high - (column.high - column.low) * 0.02)})::DOUBLE AS close,
    (SELECT max(n) FROM (SELECT count(*) AS n FROM t WHERE ${column.number} < ${double(column.high)} GROUP BY ${column.number}))::DOUBLE AS usual
    FROM (SELECT ${column.number} AS x FROM t)`);
  const natural = /pct|percent|rate|share|ratio|speed|gust|wind|rain|snow|precip|ship|discount|tip|tax|count|number/i.test(column.name);
  if (!natural && column.low === 0 && ends.zeros >= 3 && ends.zeros < column.filled * 0.5 && ends.next >= ends.middle * 0.3) {
    const [{ step }] = await query(`SELECT min(gap) AS step FROM (SELECT x - lag(x) OVER (ORDER BY x) AS gap FROM (SELECT DISTINCT ${column.number} AS x FROM t) WHERE x > 0) WHERE gap > 1e-9`);
    if (ends.next >= step * 10) column.zeros = { times: ends.zeros, next: ends.next };
  }
  if (![1, 5, 10, 100, 1000].includes(column.high) && ends.top >= 30 && ends.top / column.filled >= 0.01 && ends.top > ends.close * 3 && ends.top > ends.usual * 2 && column.steps >= 100 && column.mean < column.low + (column.high - column.low) * 0.6) column.capped = ends.top;
}
