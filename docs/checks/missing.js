const percent = (part) => (part > 0 && part < 0.001 ? "under 0.1%" : part > 0.999 && part < 1 ? "over 99.9%" : `${Number((part * 100).toFixed(part < 0.1 ? 1 : 0))}%`);
const names = (columns, tell) => {
  const shown = columns.slice(0, 5).map(tell).join(", ");
  return columns.length > 5 ? `${shown} and ${columns.length - 5} more` : shown;
};

const USUAL = ["na", "n/a", "nan", "null", "none", "#n/a", "nil", "."];

function serious(column, rows, needed) {
  if (needed.size && !needed.has(column.name)) return false;
  if (column.hidden.some((h) => /\d/.test(h.word))) return true;
  const odd = column.hidden.some((h) => !USUAL.includes(h.word));
  const share = column.hiddenCount / rows;
  return needed.size ? share > 0.05 : share >= (odd ? 0.005 : 0.1) && column.type === "number";
}

export async function missingChecks(query, profile, needs) {
  const results = [];
  const add = (id, state, text) => results.push({ id, card: "missing", state, text });
  const { columns, rows } = profile;
  const needed = new Set(needs.columns ?? []);
  const share = (c) => c.missing / rows;

  const gone = columns.filter((c) => c.blank > 0 && !c.side).sort((a, b) => b.blank - a.blank);
  const badNeeded = columns.filter((c) => needed.has(c.name) && share(c) > 0.3);
  const weakNeeded = columns.filter((c) => needed.has(c.name) && share(c) > 0.02);
  const tell = (c) => `"${c.name}" ${percent(c.blank / rows)}`;
  if (badNeeded.length) add("blank", "stop", `A column you need is mostly empty or close to it: ${names(badNeeded, (c) => `"${c.name}" ${percent(share(c))}`)}.`);
  else if (weakNeeded.length) add("blank", weakNeeded.some((c) => share(c) >= 0.1) ? "look" : "note", `A column you need has gaps: ${names(weakNeeded, (c) => `"${c.name}" ${percent(share(c))}`)}.`);
  else if (!gone.length) add("blank", "ok", "No empty cells.");
  else {
    const heavy = gone.filter((c) => c.blank / rows > 0.2);
    if (heavy.length) add("blank", heavy.length >= columns.length / 2 ? "look" : "note", `Some columns are often empty: ${names(heavy, tell)}.${needed.size ? "" : " Fine if you do not need them."}`);
    else add("blank", "ok", `Only small gaps: ${names(gone, tell)}.`);
  }

  const hidden = columns.filter((c) => c.hidden.length && !c.side);
  const maybe = columns.filter((c) => c.maybe.length && !c.side);
  const words = (c, list) => `"${c.name}" (${list.slice(0, 3).map((h) => `${h.word}, ${h.times.toLocaleString("en")} time${h.times === 1 ? "" : "s"}`).join("; ")})`;
  const zeros = columns.filter((c) => c.zeros && !c.side);
  const capped = columns.filter((c) => c.capped && !c.side);
  const odd = [];
  if (zeros.length) odd.push(`A zero may mean "no value" in ${names(zeros, (c) => `"${c.name}" (${c.zeros.times.toLocaleString("en")} zeros, then nothing until ${c.zeros.next})`)}.`);
  if (capped.length) odd.push(`Many rows stop at the same highest value in ${names(capped, (c) => `"${c.name}" (${c.capped.toLocaleString("en")} rows at ${c.high})`)}. The real values may be higher.`);
  if (odd.length && !hidden.length) add("hidden", "look", odd.join(" "));
  else if (hidden.length) add("hidden", odd.length || hidden.some((c) => serious(c, rows, needed)) ? "look" : "note", `Some cells look filled but probably mean "no value": ${names(hidden, (c) => words(c, c.hidden))}. Turn them into empty cells before you count or average.${odd.map((o) => ` ${o}`).join("")}`);
  else if (maybe.length) add("hidden", "ok", `These words could be a real answer or mean "no value": ${names(maybe, (c) => words(c, c.maybe))}.`);
  else add("hidden", "ok", "No hidden gaps like N/A or -99.");

  results.push((profile.where ??= await where(query, profile, needs)));
  return results;
}

async function where(query, { columns, rows }, needs) {
  const base = { id: "where", card: "missing" };
  const holes = columns.filter((c) => c.missing / rows >= 0.02 && c.missing / rows <= 0.9 && c.missing >= 20 && !c.side).slice(0, 10);
  if (!holes.length) return { ...base, state: "ok", text: "There are too few gaps for them to pile up anywhere." };
  const splits = columns.filter((c) => c.isGroup && c.different <= 60).slice(0, 5).map((c) => ({ name: c.name, sql: c.value }));
  for (const c of columns.filter((d) => d.type === "date").slice(0, 2)) splits.push({ time: true, name: /year/i.test(c.name) ? c.name : `the year of ${c.name}`, sql: `year(${c.date})::VARCHAR` });
  if (!splits.length) return { ...base, state: "unknown", text: "There is no group or date column to see where the gaps are." };
  for (const hole of holes) {
    for (const split of splits) {
      if (split.sql === hole.value) continue;
      const groups = await query(`SELECT ${split.sql} AS name, count(*)::DOUBLE AS size, count(*) FILTER (${hole.value} IS NULL)::DOUBLE AS gone FROM t GROUP BY 1`);
      const total = groups.reduce((sum, g) => sum + g.gone, 0);
      const none = groups.findIndex((g) => g.name === null);
      if (none >= 0) groups.splice(none, 1);
      if (groups.length < 2) continue;
      const worst = groups.filter((g) => g.gone / g.size > 0.5 && g.size >= 20).sort((a, b) => b.gone - a.gone);
      const inWorst = worst.reduce((sum, g) => sum + g.gone, 0);
      const worstSize = worst.reduce((sum, g) => sum + g.size, 0);
      if (worst.length && worst.length < groups.length && total && inWorst / total >= 0.7 && worstSize / rows < 0.6) {
        const shown = worst.slice(0, 3).map((g) => `"${g.name}"`).join(", ");
        return { ...base, state: hole.missing / rows > 0.05 && (needs.columns?.length ? needs.columns.includes(hole.name) : columns.length <= 10 && hole.type === "number" && !split.time) ? "look" : "note", text: `The gaps in "${hole.name}" are not spread out. ${percent(inWorst / total)} of them are where ${split.name} is ${shown}. An average over the whole file would leave that part out.` };
      }
    }
  }
  return { ...base, state: "ok", text: "The gaps are spread out, not piled up in one group or year." };
}
