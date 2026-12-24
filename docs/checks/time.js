const DAY = 86400000;
const PLACEHOLDERS = ["1900-01-01", "1970-01-01", "1899-12-30", "1899-12-31", "1904-01-01", "9999-12-31"];
const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
const asDay = (value) => (value === null ? null : new Date(value).toISOString().slice(0, 10));

export function pickDate(profile, wanted) {
  const dates = profile.columns.filter((c) => c.type === "date");
  const chosen = dates.find((c) => c.name === wanted);
  if (chosen) return { column: chosen, options: dates, sure: true };
  const good = dates.filter((c) => c.eventLike && c.missing / c.rows < 0.5);
  const column = good[0] ?? dates[0];
  return { column, options: dates, sure: dates.length <= 1 };
}

const quarterOf = (day) => `${day.slice(0, 5)}${String(Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
const showDay = (day, grain) => (grain === "quarter" ? `${day.slice(0, 4)} Q${(Number(quarterOf(day).slice(5, 7)) + 2) / 3}` : grain === "year" ? day.slice(0, 4) : grain === "month" ? day.slice(0, 7) : day);

function grainOf(days, kind) {
  if (kind === "year") return "year";
  if (kind === "quarter") return "quarter";
  const months = new Set(days.map((d) => d.slice(5, 7)));
  const left = new Set([...months].map((m) => m % 3));
  if (days.length >= 6 && months.size >= 3 && left.size === 1 && (kind === "month" || new Set(days.map((d) => d.slice(0, 7))).size === days.length)) return "quarter";
  if (kind === "month") return "month";
  if (days.length < 3) return null;
  if (days.every((d) => d.slice(8) === days[0].slice(8))) return days.every((d) => d.slice(5) === days[0].slice(5)) ? "year" : "month";
  if (days.every((d, i) => i === days.length - 1 || new Date(Date.parse(d) + DAY).toISOString().slice(8, 10) === "01")) return "month";
  const steps = new Map();
  for (let i = 1; i < days.length; i++) {
    const step = Math.round((Date.parse(days[i]) - Date.parse(days[i - 1])) / DAY);
    steps.set(step, (steps.get(step) || 0) + 1);
  }
  const [[step, count]] = [...steps].sort((a, b) => b[1] - a[1]);
  if (count / (days.length - 1) < 0.6) return null;
  if (step === 1) {
    return closedDays(days).length ? "work day" : "day";
  }
  return step === 7 ? "week" : null;
}

function everyFew(days, grain) {
  if (grain !== "year" || days.length < 4) return null;
  const years = [...new Set(days.map((d) => Number(d.slice(0, 4))))];
  const jumps = years.slice(1).map((y, i) => y - years[i]);
  const step = Math.min(...jumps);
  if (step < 2 || jumps.some((j) => j % step) || jumps.filter((j) => j === step).length < jumps.length / 2) return null;
  const missing = [];
  for (let y = years[0]; y < years.at(-1); y += step) if (!years.includes(y)) missing.push(y);
  return { step, missing };
}

const WEEK = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

function closedDays(days) {
  if (days.length < 10) return [];
  const times = [0, 0, 0, 0, 0, 0, 0];
  for (const day of days) times[new Date(day).getUTCDay()]++;
  const rare = times.map((n, i) => (n / days.length < 0.02 ? i : -1)).filter((i) => i >= 0);
  if (rare.join() === "0,6") return rare;
  return days.length >= 50 && rare.length <= 2 ? rare : [];
}

function nextDay(day, grain, closed) {
  const date = new Date(day);
  if (grain === "year") date.setUTCFullYear(date.getUTCFullYear() + 1);
  else if (grain === "month" || grain === "quarter") date.setUTCMonth(date.getUTCMonth() + (grain === "month" ? 1 : 3));
  else {
    date.setUTCDate(date.getUTCDate() + (grain === "week" ? 7 : 1));
    if (grain === "work day") while (closed.includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

export function findGaps(allDays, grain) {
  const key = (d) => (grain === "quarter" ? quarterOf(d) : grain === "year" ? `${d.slice(0, 4)}-01-01` : grain === "month" ? `${d.slice(0, 7)}-01` : d);
  const days = [...new Set(allDays.map(key))].sort();
  const have = new Set(days);
  const gaps = [];
  const closed = grain === "work day" ? closedDays(days) : [];
  let expected = 0;
  let open = null;
  for (let day = days[0]; day <= days.at(-1); day = nextDay(day, grain, closed)) {
    expected++;
    if (have.has(day)) open = null;
    else if (open) {
      open.to = day;
      open.size++;
    } else gaps.push((open = { from: day, to: day, size: 1 }));
  }
  return { gaps, expected, closed, missing: gaps.reduce((sum, g) => sum + g.size, 0) };
}

function nameDate(name) {
  const iso = /^(\d{4})(?:[-/_](\d{1,2})(?:[-/_](\d{1,2}))?)?$/.exec(name.trim());
  if (iso && +iso[1] >= 1700 && +iso[1] <= 2100) return iso.slice(1).filter(Boolean).map((p) => p.padStart(2, "0")).join("-");
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(name.trim());
  if (us && +us[1] <= 12) return `${us[3].padStart(4, "20")}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  return null;
}

export async function timeChecks(query, profile, needs, part) {
  const picked = pickDate(profile, needs.dateColumn);
  const { column } = picked;
  const results = [];
  const add = (id, state, text, more = {}) => results.push({ id, card: "time", state, text, ...more });
  if (!column) {
    const wide = profile.names.map(nameDate).filter(Boolean).sort();
    if (wide.length >= 5) {
      const said = `The dates are in the column names: ${wide[0]} to ${wide.at(-1)}.`;
      const years = wide.map((d) => Number(d.slice(0, 4)));
      const from = Number((needs.from || String(years[0])).slice(0, 4));
      const to = Number((needs.to || String(years.at(-1))).slice(0, 4));
      const have = new Set(years.filter((y) => y >= from && y <= to)).size / Math.max(1, to - from + 1);
      if (have >= 0.97 || (!needs.from && !needs.to)) add("period", "ok", `${said} Turn them into one date column if you want the other date checks.`);
      else add("period", have < 0.5 ? "stop" : have < 0.9 ? "look" : "note", `You need ${needs.from || "the start"} to ${needs.to || "the end"}. ${said} That is ${Math.round(have * 100)}% of the years.`);
      for (const id of ["gaps", "groups-end", "odd-dates"]) add(id, "unknown", "The dates are in the column names, so this check could not run.");
      return { results, picked };
    }
    const why = "There is no date column in this file. Find out when the data was collected.";
    for (const id of ["period", "gaps", "groups-end", "odd-dates"]) add(id, "unknown", why);
    return { results, picked };
  }
  const today = needs.today ?? new Date().toISOString().slice(0, 10);
  const [info] = await query(`SELECT count(d)::DOUBLE AS known, count(*) FILTER (${column.value} IS NOT NULL AND d IS NULL)::DOUBLE AS broken,
    count(*) FILTER (d > DATE '${today}')::DOUBLE AS future, count(*) FILTER (d < DATE '1500-01-01')::DOUBLE AS ancient
    FROM (SELECT *, ${column.date} AS d FROM t)`);
  const marks = await query(`SELECT d::VARCHAR AS day, count(*)::DOUBLE AS times FROM (SELECT ${column.date} AS d FROM t)
    WHERE d::VARCHAR IN (${PLACEHOLDERS.map((p) => `'${p}'`).join(", ")}) GROUP BY 1`);
  const found = await query(`SELECT d::VARCHAR AS day, count(*)::DOUBLE AS times FROM (SELECT ${column.date} AS d FROM t) WHERE d IS NOT NULL GROUP BY 1 ORDER BY 1`);
  const later = found.filter((f) => f.day > PLACEHOLDERS[0]);
  const alone = (mark) => {
    const others = found.filter((f) => f.day !== mark.day && f.day <= today);
    return others.length > 0 && others.every((o) => Math.abs(Date.parse(o.day) - Date.parse(mark.day)) > 366 * DAY);
  };
  const fake = ["year", "month"].includes(column.dateKind) ? [] : marks.filter((m) => m.day === "9999-12-31" || (later.length && alone(m)));
  const fakeDays = new Set(fake.map((f) => f.day));
  const days = found.map((f) => f.day).filter((d) => !fakeDays.has(d) && (d >= "1500-01-01" || column.dateKind === "year"));
  const past = days.filter((d) => d <= today);
  const real = past.length && past.length >= days.length * 0.5 ? past : days;
  if (!real.length) {
    for (const id of ["period", "gaps", "groups-end", "odd-dates"]) add(id, "unknown", `The dates in "${column.name}" could not be read.`);
    return { results, picked };
  }
  const first = real[0];
  const last = real.at(-1);
  const grain = grainOf(real, column.dateKind);
  const span = `${showDay(first, grain)} to ${showDay(last, grain)}`;
  const coverage = { column: column.name, first, last, grain };

  const end = (value) => (value.length === 4 ? `${value}-12-31` : value.length === 7 ? new Date(Date.UTC(+value.slice(0, 4), +value.slice(5), 0)).toISOString().slice(0, 10) : value);
  const start = (value) => (value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value);
  const endOf = (d) => (grain === "year" ? end(d.slice(0, 4)) : grain === "month" ? end(d.slice(0, 7)) : grain === "quarter" ? end(`${d.slice(0, 5)}${String(Number(quarterOf(d).slice(5, 7)) + 2).padStart(2, "0")}`) : d);
  const lastReal = endOf(last);
  const unclear = column.order === "unclear" && !needs.dateOrder ? ` It is not clear if the dates are day first or month first. We read them as ${column.usedOrder} first, so check that.` : "";
  const wantFrom = needs.from ? start(needs.from) : first;
  const wantTo = needs.to ? end(needs.to) : last;
  const inPeriod = real.filter((d) => (["year", "quarter"].includes(grain) ? endOf(d) : d) >= wantFrom && d <= wantTo);
  const timeline = inPeriod.length ? inPeriod : real;
  const asking = Boolean(needs.from || needs.to);
  if (!needs.from && !needs.to) {
    add("period", unclear ? "look" : "ok", `The data covers ${span}.${unclear}`, { coverage });
  } else {
    const from = needs.from ? start(needs.from) : first;
    const to = needs.to ? end(needs.to) : lastReal;
    const wantedDays = Math.max(1, (Date.parse(to) - Date.parse(from)) / DAY + 1);
    const slow = inPeriod.length && ["year", "quarter", "month"].includes(grain);
    const spare = ((everyFew(real, grain)?.step ?? 1) - 1) * 365.25 * DAY;
    const near = slow ? Date.parse(grain === "quarter" ? quarterOf(inPeriod[0]) : inPeriod[0]) - spare : Date.parse(first);
    const far = slow ? Date.parse(endOf(inPeriod.at(-1))) + spare : Date.parse(lastReal);
    const inside = inPeriod.length ? Math.max(0, (Math.min(far, Date.parse(to)) - Math.max(near, Date.parse(from))) / DAY + 1) : 0;
    const share = inside / wantedDays;
    const who = part?.usable && (part.group || part.picked.length) ? ` ${part.group ? `For "${needs.group.value}" the` : "The"} data${part.picked.length ? ` in ${part.picked.slice(0, 3).map((c) => `"${c.name}"`).join(", ")}` : ""}` : " The data";
    const asked = `You need ${needs.from || "the start"} to ${needs.to || "the end"}.`;
    if (share === 0) add("period", "stop", `${asked}${who} ${first > from && lastReal < to || (first < from && lastReal > to) ? `goes from ${span}, but nothing` : `covers ${span}, so nothing`} falls in your period.`, { coverage });
    else if (share < 0.97) add("period", share < 0.5 ? "stop" : share < 0.9 ? "look" : "note", `${asked}${who} covers ${span}, which is ${Math.round(share * 100)}% of it.${unclear}`, { coverage });
    else add("period", unclear ? "look" : "ok", `${asked}${who} covers it (${span}).${unclear}`, { coverage });
  }

  if (!column.eventLike) add("gaps", "unknown", `"${column.name}" does not look like the date something was measured, so gaps mean nothing here.`);
  else if (!grain) add("gaps", "unknown", "The dates have no steady rhythm, so we can not tell which days should be there.");
  else {
    const { gaps, expected, missing, closed } = findGaps(timeline, grain);
    const biggest = [...gaps].sort((a, b) => b.size - a.size).slice(0, 3);
    const unit = grain === "work day" && closed.join() !== "0,6" ? "day" : grain;
    const list = biggest.map((g) => (g.size === 1 ? showDay(g.from, grain) : `${showDay(g.from, grain)} to ${showDay(g.to, grain)}`)).join(", ");
    const rhythm = grain === "work day" ? closed.join() === "0,6" ? "There is data for working days only, no weekends." : `There is no data on ${closed.map((i) => WEEK[i]).join(" and ")}, so that looks planned.` : `There is data for every ${grain}`;
    const step = everyFew(timeline, grain);
    const lastGap = gaps.at(-1);
    const sinceGap = lastGap ? (Date.parse(timeline.at(-1)) - Date.parse(lastGap.to)) / (Date.parse(timeline.at(-1)) - Date.parse(timeline[0])) : 1;
    if (step?.missing.length) add("gaps", "look", `There is data every ${step.step} years, but ${step.missing.slice(0, 5).join(", ")} ${step.missing.length === 1 ? "is" : "are"} missing.`);
    else if (step) add("gaps", "ok", `There is data for every ${step.step} years, with no gaps. The years between are not in the file.`);
    else if (missing > expected / 2 && asking && ["year", "quarter", "month"].includes(grain)) add("gaps", "look", `Only ${(expected - missing).toLocaleString("en")} of ${plural(expected, grain)} in your period have data. The longest empty time: ${list}.`);
    else if (missing > expected / 2) add("gaps", "unknown", `The dates have no steady rhythm: only ${(expected - missing).toLocaleString("en")} of ${plural(expected, grain)} have data. The longest empty time: ${list}.`);
    else if (!missing) add("gaps", "ok", grain === "work day" ? `${rhythm} No working day is missing.` : `${rhythm}, with no gaps.`);
    else if (grain === "work day" && gaps.every((g) => g.size <= 3) && missing / expected <= 0.06) {
      add("gaps", "ok", `${rhythm} ${plural(missing, "working day")} without data, which looks like public holidays: ${list}.`);
    } else if (sinceGap >= 0.85) {
      add("gaps", "note", `Early on, ${plural(missing, unit)} ${missing === 1 ? "has" : "have"} no data. From ${showDay(nextDay(lastGap.to, grain, closed), grain)} there are no gaps.`);
    } else if (missing / expected <= 0.02 && biggest[0].size / expected <= 0.01) {
      add("gaps", "note", `${plural(missing, unit)} of ${expected.toLocaleString("en")} ${missing === 1 ? "has" : "have"} no data: ${list}${gaps.length > 3 ? " and a few more" : ""}.`);
    } else if ((["day", "week"].includes(grain) && gaps.length >= 10 && (missing / expected > 0.2 || (!asking && biggest[0].size <= 4))) || (!asking && (timeline.length < 5 || missing / expected > 0.35 || (grain === "day" && timeline.length < 30)))) {
      add("gaps", "note", `${plural(missing, unit)} of ${expected.toLocaleString("en")} ${missing === 1 ? "has" : "have"} no data: ${list}. Normal if this is a list of events.`);
    } else {
      add("gaps", "look", `${plural(missing, unit)} of ${expected.toLocaleString("en")} ${missing === 1 ? "has" : "have"} no data. ${gaps.length > 3 ? "The longest gaps" : "Missing"}: ${list}.`);
    }
  }

  const hours = grain === "day" && column.eventLike && results.at(-1).state === "ok" && await hourGaps(part?.query ?? query, profile, column, timeline[0], timeline.at(-1));
  if (hours) results.splice(-1, 1, { id: "gaps", card: "time", ...hours });

  const steady = grain && findGaps(real, grain);
  if (column.eventLike && !(steady && steady.missing <= steady.expected / 2)) add("groups-end", "unknown", "The dates have no steady rhythm, so we can not tell if one group stops early.");
  else if (column.eventLike) results.push(await groupsEnd(query, profile, column, first, last));
  else add("groups-end", "unknown", `"${column.name}" does not look like the date something was measured, so we can not compare groups.`);

  const odd = [];
  if (info.broken) odd.push(`${plural(info.broken, "date")} could not be read`);
  for (const f of fake) odd.push(`${plural(f.times, "row")} ${f.times === 1 ? "has" : "have"} ${f.day}, which often means "no date"`);
  const forecast = info.future / info.known >= 0.05;
  if (info.future && !forecast && !fakeDays.has("9999-12-31")) odd.push(`${plural(info.future, "row")} ${info.future === 1 ? "is" : "are"} in the future (fine if this is a forecast)`);
  if (info.ancient && column.dateKind !== "year") odd.push(`${plural(info.ancient, "row")} ${info.ancient === 1 ? "is" : "are"} before the year 1500`);
  if (forecast && !odd.length) add("odd-dates", "note", `${plural(info.future, "row")} are later than today, so part of this file is a forecast, not a measurement.`);
  else add("odd-dates", !odd.length ? "ok" : !fake.length && !info.ancient && (info.broken + info.future) / (info.known + info.broken) < 0.002 ? "note" : "look", odd.length ? `${odd.join(". ")}.` : "No future, broken or placeholder dates.");
  return { results, picked, coverage };
}

async function hourGaps(query, profile, column, first, last) {
  const [{ minutes }] = await query(`SELECT count(DISTINCT regexp_extract(${column.c}, '[ T]\\d{1,2}:(\\d{2})', 1))::DOUBLE AS minutes FROM t`);
  if (minutes > 12) return null;
  const groups = profile.columns.filter((c) => c.isGroup && !c.yesNo && c.different <= 60).slice(0, 8);
  for (const group of [null, ...groups]) {
    const rows = await query(`SELECT mode(name) AS name, count(*)::DOUBLE AS days, sum(n)::DOUBLE AS hours, count(*) FILTER (n >= 20)::DOUBLE AS full, (min(n) = max(n) AND max(n) < 23) AS closed, (max(d) - min(d) + 1)::DOUBLE AS span FROM (
      SELECT ${group ? group.plain : "'all'"} AS k, ${group ? `mode(${group.value})` : "''"} AS name, ${column.date} AS d, count(DISTINCT regexp_extract(${column.c}, '[ T](\\d{1,2}):', 1)) AS n, count(*) AS lines FROM t
      WHERE regexp_matches(${column.c}, '[ T]\\d{1,2}:') AND ${column.date} > DATE '${first}' AND ${column.date} < DATE '${last}' GROUP BY 1, 3) GROUP BY k HAVING count(*) >= 5`);
    const sum = (key) => rows.reduce((total, r) => total + r[key], 0);
    if (!rows.length || rows.every((r) => r.closed) || sum("full") < sum("days") * 0.6 || (!group && groups.length)) continue;
    const expected = sum("span") * 24;
    const missing = expected - sum("hours");
    if (missing / expected < 0.0005) return { state: "ok", text: "There is data for every hour, with no gaps." };
    const worst = rows.map((r) => ({ name: r.name, missing: r.span * 24 - r.hours })).sort((a, b) => b.missing - a.missing)[0];
    const where = group && rows.length > 1 ? ` Most of them in "${worst.name}" (${worst.missing.toLocaleString("en")}).` : "";
    return { state: missing / expected > 0.05 ? "look" : "note", text: `Every day has data, but ${missing.toLocaleString("en")} of ${expected.toLocaleString("en")} hours are missing${group ? ` when we count each "${group.name}" apart` : ""}.${where}` };
  }
  return null;
}

async function groupsEnd(query, profile, column, first, last) {
  const base = { id: "groups-end", card: "time" };
  const groups = profile.columns.filter((c) => c.isGroup && !c.yesNo && c.different <= 60);
  const span = (Date.parse(last) - Date.parse(first)) / DAY;
  if (!groups.length || span < 20) return { ...base, state: "unknown", text: "There is no column like city or shop with enough dates to compare." };
  const [{ dates }] = await query(`SELECT count(DISTINCT ${column.date})::DOUBLE AS dates FROM t`);
  for (const group of groups.slice(0, 8)) {
    const rows = await query(`SELECT mode(name) AS name, min(d)::VARCHAR AS first, max(d)::VARCHAR AS last, count(*)::DOUBLE AS days, (max(d) - min(d))::DOUBLE / greatest(count(*) - 1, 1) AS usual, coalesce(max(d - before), 0)::DOUBLE AS quiet
      FROM (SELECT *, lag(d) OVER (PARTITION BY k ORDER BY d) AS before FROM (SELECT ${group.plain} AS k, ${column.date} AS d, mode(${group.value}) AS name FROM t
      WHERE ${group.value} IS NOT NULL GROUP BY 1, 2) WHERE d BETWEEN DATE '${first}' AND DATE '${last}') GROUP BY k`);
    const usual = span / Math.max(1, dates - 1);
    const big = rows.filter((r) => r.days >= 10 && r.usual <= usual * 2.5);
    if (big.length < 2 || big.length < rows.length * 0.5) continue;
    const toEnd = (r) => (Date.parse(last) - Date.parse(r.last)) / DAY;
    const fromStart = (r) => (Date.parse(r.first) - Date.parse(first)) / DAY;
    const limit = Math.max(span * 0.1, 7);
    const early = big.filter((r) => toEnd(r) > Math.max(limit, r.quiet * 2, r.usual * 8));
    if (early.length > 2 && early.length > big.length * 0.25) continue;
    const late = big.filter((r) => fromStart(r) > Math.max(limit, r.quiet * 2, r.usual * 8));
    if (early.length && early.length <= big.length / 2) {
      const shown = early.slice(0, 3).map((r) => `"${r.name}" stops on ${r.last}`).join(", ");
      return { ...base, state: "look", text: `In "${group.name}", ${shown}, while the file goes on to ${last}.` };
    }
    if (late.length && late.length <= big.length / 2) {
      const shown = late.slice(0, 3).map((r) => `"${r.name}" starts on ${r.first}`).join(", ");
      return { ...base, state: "note", text: `In "${group.name}", ${shown}, while the file starts on ${first}.` };
    }
  }
  return { ...base, state: "ok", text: `No group stops early (checked ${groups.slice(0, 8).map((g) => `"${g.name}"`).join(", ")}).` };
}
