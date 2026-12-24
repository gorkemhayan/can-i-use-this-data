import { creditLine, LICENCES, ORIGINS, PURPOSES } from "./checks/licence.js";

const TITLES = {
  period: "Dates it covers", gaps: "Gaps in time", "groups-end": "Groups that stop early", "odd-dates": "Strange dates",
  blank: "Empty cells", hidden: "Hidden gaps", where: "Where the gaps are",
  copies: "Copied rows", "same-id": "Repeated IDs", impossible: "Impossible values", mixed: "Mixed formats", spelling: "Spelling",
  source: "Where it came from", "few-values": "Too few different values", jump: "Sudden change of level", "too-neat": "Too tidy to be true",
  "needed-column": "The columns you need", place: "The group you need", personal: "Personal data", licence: "Licence",
  "doc-text": "Readable pages", "doc-version": "Is it the final version", "doc-made-up": "Made-up content",
};
const WRONG = "https://github.com/yaren-atici/can-i-use-this-data/issues/new?title=Wrong%20result";
const STATES = { stop: "Stop", look: "Check", note: "Note", unknown: "No answer", ok: "Fine" };
const PLACES = [
  ["data.europa.eu", "https://data.europa.eu/data/datasets", "official data from EU countries"],
  ["dane.gov.pl", "https://dane.gov.pl/en", "official data from Poland"],
  ["Google Dataset Search", "https://datasetsearch.research.google.com", "looks through many sites at once"],
  ["Our World in Data", "https://ourworldindata.org", "world statistics with sources"],
];

export function make(tag, text = "", props = {}) {
  const element = Object.assign(document.createElement(tag), props);
  element.textContent = text;
  return element;
}

function row(result) {
  const line = make("li", "", { className: `finding ${result.state}` });
  const body = make("div");
  body.append(make("h4", TITLES[result.id]), make("p", result.text));
  line.append(make("span", STATES[result.state], { className: "state" }), body);
  return line;
}

function list(results) {
  const box = make("ul", "", { className: "findings" });
  box.append(...results.map(row));
  return box;
}

export function showAnswer(place, { results, verdict }, needs, fileName) {
  const by = (...states) => states.flatMap((s) => results.filter((r) => r.state === s));
  const problems = by("stop", "look", "note");
  const parts = [make("p", verdict.text, { className: "verdict" })];
  if (verdict.more) parts.push(make("p", verdict.more));
  if (!needs.purpose) {
    const more = make("p");
    more.append(make("a", "Say what you need it for", { href: "#needs" }), " and the answer will fit your case.");
    parts.push(more);
  }
  if (problems.length) parts.push(list(problems));
  for (const [state, title] of [["unknown", "could not give an answer"], ["ok", "found no problem"]]) {
    const some = by(state);
    if (!some.length) continue;
    const box = make("details");
    box.append(make("summary", `${some.length} ${some.length === 1 ? "check" : "checks"} ${title}`), list(some));
    parts.push(box);
  }
  const licence = LICENCES.find((l) => l.id === needs.licence);
  if (licence?.link) {
    const text = make("p");
    text.append(make("a", `Read what ${licence.name.replace(/ \(.*/, "")} allows`, { href: licence.link, rel: "noreferrer noopener", target: "_blank" }));
    parts.push(text);
  }
  const credit = creditLine(needs);
  if (credit) parts.push(make("h3", "Copy this under your work"), make("p", credit, { className: "credit" }));
  const misfit = problems.some((r) => ["period", "gaps", "needed-column", "place", "blank"].includes(r.id) && (r.state === "stop" || (r.state === "look" && needs.from)));
  const places = make("ul");
  for (const [name, href, why] of PLACES) {
    const line = make("li");
    line.append(make("a", name, { href, rel: "noreferrer noopener", target: "_blank" }), `: ${why}`);
    places.append(line);
  }
  if (misfit) {
    parts.push(make("h3", "Look for other data here"), places);
  } else {
    const box = make("details");
    box.append(make("summary", "Need more data?"), places);
    parts.push(box);
  }
  const save = make("button", "Save this as a text file", { type: "button", className: "plain" });
  save.addEventListener("click", () => saveReport(results, verdict, needs, fileName));
  parts.push(save, make("p", "The checks can miss things, and they can not prove that data is true.", { className: "soft" }));
  const wrong = make("p");
  wrong.append(make("a", "This result is wrong", { href: WRONG, rel: "noreferrer noopener", target: "_blank" }), ". Tell us on GitHub what we missed. Nothing from your file is sent.");
  parts.push(wrong);
  place.replaceChildren(...parts);
}

function saveReport(results, verdict, needs, fileName) {
  const lines = [`Can I use this data? ${fileName}`, `Checked on ${new Date().toISOString().slice(0, 10)}`, "", verdict.text, verdict.more, ""];
  if (needs.purpose) lines.push(`Used for: ${PURPOSES[needs.purpose].name}`);
  if (needs.origin) lines.push(`Got it from: ${ORIGINS[needs.origin].name}`);
  if (needs.from || needs.to) lines.push(`Period needed: ${needs.from || "start"} to ${needs.to || "end"}`);
  for (const state of Object.keys(STATES)) {
    for (const r of results.filter((x) => x.state === state)) lines.push("", `${STATES[state]}: ${TITLES[r.id]}`, r.text);
  }
  lines.push("", "This text can hold a few values from your file. Look through it before you share it.", "The checks can miss things, and they can not prove that data is true.");
  const link = make("a", "", { href: URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" })), download: `${fileName.replace(/\.[^.]*$/, "")} check.txt` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function field(label, input, help = "") {
  const box = make("label", "", { className: "field" });
  box.append(make("span", label), input);
  if (help) box.append(make("small", help));
  return box;
}

function select(options, value) {
  const box = make("select");
  for (const [key, text] of options) box.append(make("option", text, { value: key }));
  box.value = value ?? "";
  return box;
}

const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

export function needsForm({ dates = [], unclear = false, columns = [], groups = [], valuesOf, suggest, licence = "", kind = "table" }, onChange) {
  const form = make("form", "", { id: "needs", className: "needs", autocomplete: "off" });
  const text = (placeholder = "") => make("input", "", { type: "text", placeholder, maxLength: 200 });
  const purpose = select([["", "Choose one"], ...Object.entries(PURPOSES).map(([id, p]) => [id, p.name])]);
  const from = text("2023 or 2023-05-01");
  const to = text("2024 or 2024-12-31");
  const wrong = make("p", "", { className: "wrong", role: "alert" });
  const need = make("div", "", { className: "fields" });
  need.append(field("What is it for?", purpose));
  if (kind !== "picture") need.append(field("From", from), field("To", to));

  const dateColumn = select(dates.map((d) => [d, d]), dates[0]);
  const extra = make("div", "", { className: "fields" });
  if (dates.length > 1) extra.append(field("Which date matters?", dateColumn));
  const order = select([["", "Not sure"], ["day", "The day"], ["month", "The month"]]);
  if (unclear) need.append(field("In 03/04/2024, what comes first?", order));
  const group = select([["", "Nothing special"], ...groups.map((g) => [g, g])]);
  const value = make("select");
  const valueField = field("Which one?", value);
  valueField.hidden = true;
  if (groups.length) extra.append(field("Do you need one group?", group, "Like one city or one shop"), valueField);

  const checks = columns.slice(0, 300).map((name) => {
    const tick = make("input", "", { type: "checkbox", value: name });
    const label = make("label");
    label.append(tick, ` ${name}`);
    return { tick, label };
  });
  const lacks = text("price, age, address");
  const missing = new Set();
  const find = text("price, city, date of birth");
  const matches = make("div", "", { className: "matches" });
  matches.setAttribute("aria-live", "polite");
  let asked = "";
  const lookUp = async () => {
    const ask = find.value.trim();
    if (ask === asked) return;
    asked = ask;
    const dropped = missing.size > 0;
    missing.clear();
    matches.replaceChildren();
    if (dropped) form.dispatchEvent(new Event("change"));
    if (!ask) return;
    matches.append(make("p", "Looking for it. The first time this loads 17 MB.", { className: "soft" }));
    const phrases = [...new Set(ask.split(/[,;]/).map((p) => p.trim()).filter(Boolean))].slice(0, 5);
    const found = await suggest(phrases, checks.map((c) => c.tick.value)).catch(() => null);
    if (asked !== ask) return;
    if (!found) {
      asked = "";
      matches.replaceChildren(make("p", "The word list did not load. Pick the columns by hand under More questions."));
      return;
    }
    matches.replaceChildren(...found.map((names, i) => {
      const box = make("fieldset");
      const none = make("input", "", { type: "checkbox" });
      const ticks = names.map((name) => {
        const real = checks.find((c) => c.tick.value === name).tick;
        const tick = make("input", "", { type: "checkbox", checked: real.checked });
        tick.addEventListener("change", () => {
          real.checked = tick.checked;
          if (!tick.checked) return;
          none.checked = false;
          missing.delete(phrases[i]);
        });
        const label = make("label");
        label.append(tick, ` ${name}`);
        return { tick, real, label };
      });
      none.addEventListener("change", () => {
        if (!none.checked) return void missing.delete(phrases[i]);
        missing.add(phrases[i]);
        for (const { tick, real } of ticks) if (tick.checked) tick.checked = real.checked = false;
      });
      const last = make("label");
      last.append(none, " None of these");
      box.append(make("legend", `Which one is "${phrases[i]}"?`), ...ticks.map((t) => t.label), last);
      return box;
    }));
  };
  find.addEventListener("change", (event) => {
    event.stopPropagation();
    lookUp();
  });
  const chooser = make("details");
  if (columns.length) {
    const box = make("div", "", { className: "ticks" });
    box.append(...checks.map((c) => c.label));
    chooser.append(make("summary", "Which columns do you need?"), box, field("Is something you need not here?", lacks));
  }

  const who = text("Name of the office, company or person");
  const when = text("2023, or every day");
  const how = text("Sensors, survey, copied from a site");
  const url = text("https://");
  const licences = select([["", "Choose one"], ...LICENCES.map((l) => [l.id, l.name])], licence);
  const origin = select([["", "Choose one"], ...Object.entries(ORIGINS).map(([id, o]) => [id, o.name])]);
  const generated = make("input", "", { type: "checkbox" });
  const madeUp = make("label", "", { className: "tick" });
  madeUp.append(generated, " It was generated or made up");
  extra.append(field("Who made it?", who), field("When was it collected?", when), field("How?", how), field("Link", url),
    field("Licence", licences, licence ? "The file names this one. Check it on the page you got it from." : "If you found one on the page, choose it here."));
  need.append(field("Where did you get it?", origin));

  if (columns.length && suggest) need.append(field("What should be in the file?", find, "Write it in your own words, in any language, and press Enter. We look for the column."));

  const more = make("details", "", { className: "more" });
  more.append(make("summary", "More questions, for a better answer"), extra);
  if (columns.length) more.append(chooser);
  more.append(madeUp);
  form.append(make("h3", "What do you need?"), make("p", "You can skip all of this. Every answer makes the result fit you better.", { className: "soft" }), need, matches, wrong, more);

  const read = () => ({
    purpose: purpose.value, from: from.value.trim(), to: to.value.trim(), dateColumn: dateColumn.value || undefined, dateOrder: order.value || undefined,
    columns: checks.filter((c) => c.tick.checked).map((c) => c.tick.value), lacks: [...missing, lacks.value.trim()].filter(Boolean).join(", "),
    group: group.value && value.value ? { column: group.value, value: value.value } : undefined,
    source: { who: who.value.trim(), when: when.value.trim(), how: how.value.trim(), url: url.value.trim() }, licence: licences.value, origin: origin.value, synthetic: generated.checked,
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", async (event) => {
    if (event.target === group) {
      valueField.hidden = !group.value;
      const found = group.value ? await valuesOf(group.value) : [];
      value.replaceChildren(...found.map((v) => make("option", v, { value: v })));
    }
    const needs = read();
    const bad = [needs.from, needs.to].some((d) => d && (!DATE.test(d) || Number.isNaN(Date.parse(d)) || (d.length === 10 && new Date(d).toISOString().slice(0, 10) !== d)));
    const turned = !bad && needs.from && needs.to && needs.from > needs.to && !needs.from.startsWith(needs.to);
    wrong.textContent = bad ? "Write dates like 2023, 2023-05 or 2023-05-01." : turned ? "The start is after the end." : "";
    if (!bad && !turned) onChange(needs);
  });
  return { form, needs: read() };
}
