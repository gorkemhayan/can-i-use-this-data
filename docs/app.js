import { closest, loadWords } from "./words.js";
import { addRows, createTable, openDatabase, query } from "./engine.js";
import { make, needsForm, showAnswer } from "./answer.js";
import { documentChecks, pictureChecks } from "./checks/document.js";
import { guessLicence } from "./checks/licence.js";
import { prepare } from "./checks/profile.js";
import { runChecks } from "./checks/run.js";
import { FileProblem, readTable } from "./reader.js";

const byId = (id) => document.getElementById(id);
const status = byId("status");
const result = byId("result");
const number = new Intl.NumberFormat("en");
let database;
let current = 0;

const DELIMITERS = { ",": "commas", ";": "semicolons", "\t": "tabs", "|": "vertical lines" };
const ENCODINGS = {
  "windows-1250": "Central European (Polish, Czech)",
  "windows-1254": "Turkish",
  "windows-1252": "Western European",
  "windows-1251": "Cyrillic",
  "utf-8": "UTF-8",
};

const plural = (count, word) => `${number.format(count)} ${word}${count === 1 ? "" : "s"}`;

function listLines(lines, count) {
  const shown = lines.slice(0, 5).map((l) => number.format(l)).join(", ");
  return count > 5 ? `${shown} and ${number.format(count - 5)} more` : shown;
}

async function check(file, options = {}) {
  const turn = ++current;
  const old = () => turn !== current;
  result.hidden = true;
  status.textContent = `Reading ${file.name}`;
  try {
    const loading = (database ??= openDatabase().catch((error) => {
      database = undefined;
      throw error;
    }));
    let engine;
    let rows = 0;
    const info = await readTable(file, options, async (names) => {
      engine = await loading;
      if (old()) throw new FileProblem("old", "");
      await createTable(engine, names.length);
    }, async (part) => {
      if (old()) throw new FileProblem("old", "");
      await addRows(engine, part);
      rows += part.length;
      status.textContent = `Reading ${file.name}: ${plural(rows, "row")} so far`;
    });
    if (old()) return;
    if (info.type === "pdf") {
      const { readPdf } = await import("./pdf.js");
      const pdf = await readPdf(info.file);
      if (!old()) showPdf(file, options, info, pdf);
    } else if (info.type === "image") {
      showImage(file);
    } else {
      const ask = (sql) => {
        if (old()) throw new FileProblem("old", "");
        return query(engine, sql);
      };
      const first = await ask("SELECT * FROM data ORDER BY line, rowid LIMIT 5");
      status.textContent = `Looking at ${plural(info.names.length, "column")}`;
      const profile = await prepare(ask, info.names);
      const needs = { licence: aboutLicence(info) };
      const say = (part) => {
        status.textContent = `Checking ${part}`;
      };
      const answer = await runChecks(ask, profile, needs, say);
      if (!old()) showTable(file, options, info, first, { ask, profile, answer, needs, old });
    }
    if (!old()) status.textContent = "";
  } catch (error) {
    if (old()) return;
    status.textContent = error instanceof FileProblem
      ? error.message
      : "Something went wrong while reading this file. Your browser may have run out of memory. Close other tabs or try a smaller file.";
    if (!(error instanceof FileProblem)) console.error(error);
  }
}

const aboutLicence = (info) => (info.about ?? []).filter((a) => /licen|source|rights|attribution/i.test(a.name)).map((a) => guessLicence(a.value)).find(Boolean) ?? "";

function start(file) {
  const title = make("h2", file.name, { id: "result-title", tabIndex: -1 });
  result.replaceChildren(title);
  result.hidden = false;
}

function question(label, help, choices, value, onChange) {
  const box = make("label", "", { className: "question" });
  const words = make("div", label);
  words.append(make("span", help));
  const select = make("select");
  for (const [key, text] of choices) select.append(make("option", text, { value: key }));
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  box.append(words, select);
  return box;
}

function questions(file, options, info) {
  const again = (change) => check(file, { ...options, ...change });
  const asked = new Set([...info.ask, ...Object.keys(options)]);
  const boxes = [];
  if (asked.has("inside") && info.files) {
    boxes.push(question("Which file?", `This zip has ${plural(info.files.length, "file")} we can read.`,
      info.files.map((f) => [f, f]), info.inside, (inside) => check(file, { inside })));
  }
  const kept = options.inside ? { inside: options.inside } : {};
  if (asked.has("sheet")) {
    boxes.push(question("Which sheet?", `This file has ${plural(info.sheets.length, "sheet")}.`,
      info.sheets.map((s) => [s, s]), info.sheet, (sheet) => check(file, { ...kept, sheet })));
  }
  if (asked.has("open")) {
    boxes.push(question("Open the list inside?", "Some cells hold their own small table. Opening it gives every item its own row.",
      [["", "No, keep it closed"], ...info.innerLists.map((n) => [n, `Open "${n}"`])], info.open, (open) => check(file, { ...kept, open })));
  }
  if (asked.has("encoding")) {
    boxes.push(question("Do the letters look right?", "The file does not say which alphabet it uses.",
      Object.entries(ENCODINGS), info.encoding, (encoding) => again({ encoding })));
  }
  if (asked.has("delimiter")) {
    boxes.push(question("What separates the columns?", "More than one answer fits this file.",
      Object.entries(DELIMITERS), info.delimiter, (delimiter) => check(file, { ...kept, encoding: options.encoding, delimiter })));
  }
  if (asked.has("headerLine") && info.preview.length) {
    boxes.push(question("Which line has the column names?", "There is text above the table.",
      info.preview.map((r) => [r.line, `Line ${r.line}: ${r.cells.join(", ").slice(0, 40)}`]), info.headerLine,
      (line) => again({ headerLine: Number(line), hasHeader: true })));
  }
  if (asked.has("header") || asked.has("hasHeader")) {
    boxes.push(question("Is the first line column names?", "It could also be the first row of data.",
      [["yes", "Yes, names"], ["no", "No, data"]], info.hasHeader ? "yes" : "no", (v) => again({ hasHeader: v === "yes" })));
  }
  return boxes;
}

function problems(info) {
  const list = [...(info.notes ?? [])];
  if (info.shortCount) list.push(`${plural(info.shortCount, "row")} had fewer cells than the header. The missing cells are treated as empty. Lines: ${listLines(info.shortRows, info.shortCount)}.`);
  if (info.longCount) list.push(`${plural(info.longCount, "row")} had more cells than the header. The extra cells were left out. Lines: ${listLines(info.longRows, info.longCount)}.`);
  if (info.brokenQuotes.length) list.push(`${plural(info.brokenQuotes.length, "quote mark")} opened but never closed. Lines: ${listLines(info.brokenQuotes, info.brokenQuotes.length)}.`);
  if (info.badLines?.length) list.push(`${plural(info.badLines.length, "line")} could not be read as JSON. Lines: ${listLines(info.badLines, info.badLines.length)}.`);
  if (info.nested) list.push("Some cells hold a smaller table or list inside. They are kept as text and not opened.");
  if (info.path) list.push(`The rows were found inside "${info.path}".`);
  return list;
}

function answerArea(file, options, needs, answer, again) {
  const place = make("div", "", { className: "answer" });
  showAnswer(place, answer, needs, file.name);
  const { form } = needsForm(options, async (next) => {
    const answer = await again(next);
    if (answer) showAnswer(place, answer, next, file.name);
  });
  result.append(place, form);
}

function showTable(file, options, info, first, { ask, profile, answer, needs, old }) {
  start(file);
  const inside = info.inside ? `, from "${info.inside}"` : "";
  const how = info.type === "text" ? `, separated by ${DELIMITERS[info.delimiter]}` : info.sheet ? `, from the sheet "${info.sheet}"` : "";
  result.append(make("p", `${plural(info.rows, "row")} and ${plural(info.names.length, "column")}${how}${inside}.`));
  const boxes = questions(file, options, info);
  if (boxes.length) result.append(make("h3", "Did we read it right?"), ...boxes);
  let latest = 0;
  let busy = Promise.resolve();
  answerArea(file, {
    dates: answer.dates.options.length ? [answer.dates.column, ...answer.dates.options.filter((d) => d !== answer.dates.column)].map((d) => d.name) : [],
    unclear: answer.dates.column?.order === "unclear", columns: info.names, groups: profile.columns.filter((c) => c.isGroup || (c.type === "text" && c.different >= 2 && c.different <= 1000 && c.unique < 0.5)).map((c) => c.name), licence: needs.licence,
    suggest: async (phrases, names) => {
      const model = await loadWords(async (path) => {
        const reply = await fetch(path);
        if (!reply.ok) throw new Error(`${path} did not load`);
        return reply.arrayBuffer();
      });
      return phrases.map((p) => closest(model, p, names).slice(0, 5).map((c) => c.name));
    },
    valuesOf: async (name) => {
      const { c } = profile.columns.find((x) => x.name === name);
      return (await ask(`SELECT ${c} AS v FROM t WHERE ${c} IS NOT NULL GROUP BY 1 ORDER BY 1 LIMIT 1000`)).map((r) => r.v);
    },
  }, needs, answer, (next) => {
    const mine = ++latest;
    busy = busy.then(async () => {
      if (mine !== latest || old()) return null;
      status.textContent = "Checking again";
      const answer = await runChecks(ask, profile, next);
      if (!old()) status.textContent = "";
      return mine === latest && !old() ? answer : null;
    }).catch((error) => {
      if (!old()) status.textContent = "Something went wrong in this check. Drop the file again.";
      if (!(error instanceof FileProblem)) console.error(error);
      return null;
    });
    return busy;
  });
  const found = problems(info);
  if (found.length) {
    const list = make("ul");
    list.append(...found.map((text) => make("li", text)));
    result.append(make("h3", "While reading"), list);
  }
  if (info.about?.length) {
    const list = make("ul");
    list.append(...info.about.map(({ name, value }) => make("li", `${name}: ${value.slice(0, 500)}`)));
    result.append(make("h3", "The file says about itself"), list);
  }
  const table = make("table");
  const head = make("tr");
  head.append(make("th", ["json", "parquet"].includes(info.type) ? "Row" : "Line", { scope: "col" }), ...info.names.map((n) => make("th", n, { scope: "col", title: n })));
  table.append(head);
  for (const row of first) {
    const line = make("tr");
    line.append(make("td", String(row.line)));
    info.names.forEach((_, i) => {
      const value = row[`c${i + 1}`];
      line.append(value ? make("td", value.slice(0, 200)) : make("td", "empty", { className: "empty" }));
    });
    table.append(line);
  }
  const frame = make("div", "", { className: "table", tabIndex: 0, role: "region" });
  frame.setAttribute("aria-label", "First rows");
  frame.append(table);
  result.append(make("h3", first.length === 1 ? "First row" : `First ${first.length} rows`), frame);
  byId("result-title").focus({ preventScroll: true });
}

function showPdf(file, options, info, pdf) {
  start(file);
  const readable = pdf.read - pdf.noText.length - pdf.unreadable.length;
  const inside = info.inside ? `, from "${info.inside}"` : "";
  result.append(make("p", `PDF with ${plural(pdf.pages, "page")}${inside}. We could read the text on ${number.format(readable)} of them.`));
  const boxes = questions(file, options, { ...info, ask: info.files?.length > 1 ? ["inside"] : [] });
  result.append(...boxes);
  const answer = documentChecks(pdf);
  answerArea(file, { kind: "document" }, {}, answer, async (next) => documentChecks(pdf, next));
  const list = make("ul");
  if (answer.made) list.append(make("li", `The file itself was saved on ${answer.made}. The numbers inside can be older.`));
  if (pdf.read < pdf.pages) list.append(make("li", `Only the first ${pdf.read} pages were read.`));
  if (pdf.noText.length) list.append(make("li", `Little or no text, probably a scan or a picture: page ${listLines(pdf.noText, pdf.noText.length)}.`));
  if (pdf.unreadable.length) list.append(make("li", `The letters come out as nonsense: page ${listLines(pdf.unreadable, pdf.unreadable.length)}.`));
  list.append(make("li", "Numbers in tables and pictures of a PDF are not checked. If the source has a CSV or Excel version, use that."));
  result.append(make("h3", "About this PDF"), list);
  if (!readable) result.append(make("p", "We can not say anything about the content of this file."));
  byId("result-title").focus({ preventScroll: true });
}

function showImage(file) {
  start(file);
  result.append(make("p", "This is a picture. We can not check what it shows, only help with where it came from and its licence."));
  answerArea(file, { kind: "picture" }, {}, pictureChecks(), async (next) => pictureChecks(next));
}

byId("file").addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) check(file);
  event.target.value = "";
});
byId("example").addEventListener("click", async () => {
  const answer = await fetch("example.csv");
  check(new File([await answer.blob()], "example.csv"));
});

const drop = byId("drop");
let depth = 0;
addEventListener("dragover", (event) => event.preventDefault());
addEventListener("dragenter", () => drop.classList.toggle("over", ++depth > 0));
addEventListener("dragleave", () => drop.classList.toggle("over", --depth > 0));
addEventListener("drop", (event) => {
  event.preventDefault();
  depth = 0;
  drop.classList.remove("over");
  const files = event.dataTransfer.files;
  if (files.length > 1) status.textContent = "One file at a time, please.";
  else if (files.length) check(files[0]);
});
