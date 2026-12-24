import { CsvReader, guessDelimiter, sampleRecords } from "./csv.js";
import { readSheets, parquetMetadataAsync, parquetReadObjects, compressors } from "./vendor/readers.js";

export const LIMITS = {
  fileBytes: 200 * 1024 * 1024,
  unzippedBytes: 600 * 1024 * 1024,
  jsonBytes: 60 * 1024 * 1024,
  excelBytes: 150 * 1024 * 1024,
  excelCells: 20_000_000,
  jsonRows: 2_000_000,
  columns: 2000,
};
const CHUNK = 4 * 1024 * 1024;
const EXCEL_TOO_BIG = "This Excel file gets too big when it is unpacked. Save the sheet as CSV and try again.";

export class FileProblem extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function detectType(file) {
  const bytes = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const starts = (...values) => values.every((v, i) => bytes[i] === v);
  if (!bytes.length) return "empty";
  if (starts(0x1f, 0x8b)) return "gzip";
  if (starts(0x50, 0x4b)) return "zip";
  if (starts(0x50, 0x41, 0x52, 0x31)) return "parquet";
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return "old-office";
  if (starts(0x53, 0x51, 0x4c, 0x69, 0x74, 0x65)) return "sqlite";
  if (starts(0x89, 0x50, 0x4e, 0x47) || starts(0xff, 0xd8, 0xff) || starts(0x47, 0x49, 0x46)) return "image";
  if (starts(0xff, 0xfe) || starts(0xfe, 0xff)) return "text";
  const zeros = bytes.filter((b) => b === 0).length;
  if (zeros > bytes.length * 0.3) return "text";
  if (zeros > 0) return "unknown";
  const control = bytes.filter((b) => b < 9 || (b > 13 && b < 32)).length;
  if (control > bytes.length * 0.05) return "unknown";
  const start = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "").trimStart();
  if (start === "") return bytes.length === file.size ? "empty" : "text";
  if (/^<(!doctype|html|table|\?xml)/i.test(start)) return "markup";
  if (start[0] === "{" || start[0] === "[") return "json";
  return "text";
}

async function unzipGzip(file) {
  const parts = [];
  let size = 0;
  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMITS.unzippedBytes) {
        await reader.cancel();
        throw new FileProblem("too-big", "This file gets too big when it is unpacked.");
      }
      parts.push(value);
    }
  } catch (error) {
    if (error instanceof FileProblem) throw error;
    throw new FileProblem("broken", "This .gz file is damaged and could not be unpacked.");
  }
  return new File(parts, file.name.replace(/\.gz$/i, ""));
}

function looksUtf16(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  let even = 0;
  let odd = 0;
  bytes.forEach((b, i) => {
    if (b === 0) i % 2 ? odd++ : even++;
  });
  if (odd > bytes.length * 0.3) return "utf-16le";
  if (even > bytes.length * 0.3) return "utf-16be";
  return null;
}

async function* textChunks(file, encoding, fatal = false) {
  const decoder = new TextDecoder(encoding, { fatal });
  for (let at = 0; at < file.size; at += CHUNK) {
    const bytes = await file.slice(at, at + CHUNK).arrayBuffer();
    yield decoder.decode(bytes, { stream: at + CHUNK < file.size });
  }
}

export async function guessEncoding(file) {
  const utf16 = looksUtf16(new Uint8Array(await file.slice(0, 4096).arrayBuffer()));
  if (utf16) return { encoding: utf16, sure: true };
  try {
    for await (const text of textChunks(file, "utf-8", true)) void text;
    return { encoding: "utf-8", sure: true };
  } catch {
    return { encoding: "windows-1250", sure: false };
  }
}

const isNumber = (text) => /^[-+]?\d+([.,]\d+)?$/.test(text.trim());
const isDate = (text) => /^\d{1,4}[-/.]\d{1,2}([-/.]\d{1,4})?([ T]\d.*)?$/.test(text.trim());
const isYear = (text) => /^(1[789]|20)\d\d$/.test(text.trim());

function headerLooksReal(cells) {
  const filled = cells.filter((c) => c.trim() !== "");
  const odd = filled.filter((c) => (isNumber(c) || isDate(c)) && !isYear(c));
  const first = filled.findIndex((c) => odd.includes(c));
  const dates = odd.filter((c) => /\d[-/.]\d/.test(c));
  if (odd.length >= 5 && dates.length === odd.length && new Set(dates).size === dates.length && first > 0 && filled.length - first === odd.length) {
    return { header: true, sure: new Set(filled).size === filled.length };
  }
  if (odd.length) return { header: false, sure: false };
  const years = filled.filter(isYear).length;
  if (years) return { header: years < filled.length, sure: false };
  return { header: true, sure: new Set(filled).size === filled.length };
}

function severalHeads(records, first, fixed) {
  const body = records.slice(first + 10, first + 60);
  if (body.length < 8) return null;
  const value = (r, i) => (r.cells[i] ?? "").trim();
  const measured = (text) => isNumber(text) || isDate(text) || /^[<>~]?\s*[-+]?\d[\d\s.,]*(e[-+]?\d+)?%?$|^\d{4}[-/]\d{2,4}$/i.test(text);
  const columns = records[first].cells.map((_, i) => i).filter((i) => {
    const filled = body.map((r) => value(r, i)).filter(Boolean);
    return filled.length > 2 && filled.filter(measured).length >= filled.length * 0.9;
  });
  if (columns.length < 2) return null;
  const isHead = (r) => {
    const filled = columns.map((i) => value(r, i)).filter(Boolean);
    return filled.length >= columns.length * 0.6 && filled.every((c) => !measured(c) && !/^(n\/?a|nan|null|none|\W*)$/i.test(c));
  };
  let last = first;
  while (last < first + 9 && records[last + 1] && isHead(records[last + 1])) last++;
  if (last === first) return null;
  const different = (r) => new Set(r.cells.map((c) => c.trim()).filter(Boolean)).size;
  const heads = records.slice(first, last + 1).filter(isHead);
  const names = fixed ? records[first] : heads.reduce((a, b) => (different(b) > different(a) ? b : a));
  const cells = names.cells.map((c, i) => c.trim() || heads.map((r) => (r.cells[i] ?? "").trim()).find(Boolean) || "");
  const note = `The names of the columns take up more than one line. We used line ${names.line} and started the rows after line ${records[last].line}.`;
  return { names: { ...names, cells }, after: records[last].line, note };
}

export function cleanNames(cells) {
  const used = new Set();
  return cells.map((cell, i) => {
    const base = String(cell ?? "").trim() || `column ${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}

function tableMaker(onRows) {
  const info = { rows: 0, longRows: [], shortRows: [], longCount: 0, shortCount: 0 };
  let columns = 0;
  return {
    info,
    start(width) {
      if (width > LIMITS.columns) throw new FileProblem("too-wide", `This file has ${width} columns. The limit is ${LIMITS.columns}.`);
      columns = width;
    },
    async add(records) {
      const good = [];
      for (const { line, cells } of records) {
        if (cells.length === 1 && cells[0].trim() === "" && columns > 1) continue;
        const row = cells.slice(0, columns);
        if (cells.length > columns && cells.slice(columns).some((c) => c.trim() !== "")) {
          info.longCount++;
          if (info.longRows.length < 20) info.longRows.push(line);
        }
        if (cells.length < columns) {
          info.shortCount++;
          if (info.shortRows.length < 20) info.shortRows.push(line);
          while (row.length < columns) row.push("");
        }
        good.push({ line, cells: row });
      }
      info.rows += good.length;
      if (good.length) await onRows(good);
    },
  };
}

async function readText(file, options, onStart, onRows) {
  const guessed = options.encoding ? { encoding: options.encoding, sure: true } : await guessEncoding(file);
  const chunks = textChunks(file, guessed.encoding);
  const first = (await chunks.next()).value ?? "";
  const cut = first.slice(0, 200000);
  const sample = file.size > CHUNK || cut.length < first.length ? cut.slice(0, cut.lastIndexOf("\n") + 1) || cut : cut;
  const delimiter = options.delimiter ? { delimiter: options.delimiter, sure: true } : guessDelimiter(sample);
  const records = sampleRecords(sample, delimiter.delimiter);
  if (!records.length) throw new FileProblem("empty", "There are no rows in this file.");
  const width = options.delimiter || !delimiter.columns
    ? Math.max(...records.slice(0, 200).map((r) => r.cells.length))
    : delimiter.columns;
  const headerIndex = options.headerLine
    ? records.findIndex((r) => r.line === options.headerLine)
    : Math.max(0, records.findIndex((r) => r.cells.length === width));
  const heads = options.hasHeader === false ? null : severalHeads(records, Math.max(0, headerIndex), options.headerLine);
  const headerRecord = heads?.names ?? records[Math.max(0, headerIndex)];
  const real = headerLooksReal(headerRecord.cells);
  const hasHeader = options.hasHeader ?? (heads ? true : real.header);
  const size = Math.max(headerRecord.cells.length, options.headerLine ? 0 : width);
  const cells = Array.from({ length: size }, (_, i) => (hasHeader ? headerRecord.cells[i] ?? "" : ""));
  const names = cleanNames(cells);
  const table = tableMaker(onRows);
  table.start(names.length);
  await onStart(names);

  const reader = new CsvReader(delimiter.delimiter);
  const startLine = heads?.after ?? (hasHeader ? headerRecord.line : headerRecord.line - 1);
  const keep = (found) => found.filter((r) => r.line > startLine);
  await table.add(keep(reader.push(first)));
  for await (const text of chunks) await table.add(keep(reader.push(text)));
  await table.add(keep(reader.push("", true)));

  const ask = [];
  if (!guessed.sure) ask.push("encoding");
  if (!delimiter.sure) ask.push("delimiter");
  if (options.hasHeader === undefined && !heads && !real.sure) ask.push("header");
  if (!options.headerLine && headerRecord.line > 1) ask.push("headerLine");
  return {
    type: "text", notes: heads ? [heads.note] : [], names, ask, encoding: guessed.encoding, delimiter: delimiter.delimiter, hasHeader,
    headerLine: headerRecord.line, preview: records.slice(0, 8), brokenQuotes: reader.brokenQuotes, ...table.info,
  };
}

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (isNaN(value)) return "";
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
  }
  if (value instanceof Uint8Array) return `[${value.length} bytes]`;
  if (typeof value === "object") return JSON.stringify(value, (_, v) => (typeof v === "bigint" ? String(v) : v));
  return String(value);
}

function zipEntries(bytes) {
  const view = new DataView(bytes.buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new FileProblem("broken", "This Excel or zip file is damaged.");
  const entries = [];
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new FileProblem("broken", "This Excel or zip file is damaged.");
    const length = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const entry = {
      name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length)),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      stored: view.getUint16(at + 10, true) === 0,
      locked: (view.getUint16(at + 8, true) & 1) === 1,
      start: view.getUint32(at + 42, true),
    };
    for (let x = at + 46 + length; x + 4 <= at + 46 + length + extra && x + 4 <= bytes.length; x += 4 + view.getUint16(x + 2, true)) {
      if (view.getUint16(x, true) !== 1) continue;
      let from = x + 4;
      for (const key of ["size", "packed", "start"]) {
        if (entry[key] !== 0xffffffff || from + 8 > bytes.length) continue;
        entry[key] = Number(view.getBigUint64(from, true));
        from += 8;
      }
    }
    entries.push(entry);
    at += 46 + length + extra + view.getUint16(at + 32, true);
  }
  return entries;
}

function columnNumber(letters) {
  let number = 0;
  for (const letter of letters) number = number * 26 + letter.charCodeAt(0) - 64;
  return number;
}

async function checkSheetSize(bytes, entry) {
  const view = new DataView(bytes.buffer);
  if (entry.start + 30 > bytes.length) throw new FileProblem("broken", "This Excel or zip file is damaged.");
  const from = entry.start + 30 + view.getUint16(entry.start + 26, true) + view.getUint16(entry.start + 28, true);
  let stream = new Blob([bytes.subarray(from, from + entry.packed)]).stream();
  if (!entry.stored) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
  let size = 0;
  let rows = 0;
  let columns = 0;
  let rest = "";
  try {
    for await (const text of stream.pipeThrough(new TextDecoderStream())) {
      size += text.length;
      const all = rest + text;
      for (const [, letters, row] of all.matchAll(/\sr=["']([A-Z]{0,3})(\d{1,7})["']/g)) {
        rows = Math.max(rows, Number(row));
        columns = Math.max(columns, columnNumber(letters));
      }
      if (size > LIMITS.excelBytes || rows * columns > LIMITS.excelCells) break;
      rest = all.slice(-40);
    }
  } catch {
    throw new FileProblem("broken", "This Excel file is damaged and could not be read.");
  }
  if (size > LIMITS.excelBytes || rows * columns > LIMITS.excelCells) throw new FileProblem("too-big", EXCEL_TOO_BIG);
}

async function unpack(bytes, entry) {
  const view = new DataView(bytes.buffer);
  if (entry.locked) throw new FileProblem("locked", "This zip has a password, so it can not be read here.");
  if (entry.size > LIMITS.unzippedBytes) throw new FileProblem("too-big", "The file inside this zip is too big to check here.");
  if (entry.start + 30 > bytes.length) throw new FileProblem("broken", "This Excel or zip file is damaged.");
  const from = entry.start + 30 + view.getUint16(entry.start + 26, true) + view.getUint16(entry.start + 28, true);
  let stream = new Blob([bytes.subarray(from, from + entry.packed)]).stream();
  if (!entry.stored) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
  const parts = [];
  let size = 0;
  try {
    for await (const part of stream) {
      size += part.length;
      if (size > LIMITS.unzippedBytes) break;
      parts.push(part);
    }
  } catch {
    throw new FileProblem("broken", "This zip file is damaged and could not be unpacked.");
  }
  if (size > LIMITS.unzippedBytes) throw new FileProblem("too-big", "The file inside this zip is too big to check here.");
  return new File(parts, entry.name.split("/").pop());
}

async function openZip(file, options) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = zipEntries(bytes);
  if (entries.some((e) => e.name === "xl/workbook.xml")) return { type: "excel" };
  if (entries.some((e) => e.name === "workbook.xml")) throw new FileProblem("excel", "This Excel file is built in an unusual way. Open it in Excel, save it again and try the new file.");
  const files = entries.filter((e) => e.size > 0 && !/(^|\/)(\.|__MACOSX)/.test(e.name) && /\.(csv|tsv|txt|tab|json|jsonl|ndjson|geojson|xlsx|parquet|pdf|gz)$/i.test(e.name));
  if (!files.length) throw new FileProblem("zip", "There is no CSV, Excel, JSON, Parquet or PDF file inside this zip.");
  const table = (e) => (/readme|licen|note|changelog|metadata|dictionary/i.test(e.name) || /\.(txt|pdf)$/i.test(e.name) ? 0 : 1);
  files.sort((a, b) => table(b) - table(a) || b.size - a.size);
  const chosen = files.find((e) => e.name === options.inside) ?? files[0];
  return { type: "zip", file: await unpack(bytes, chosen), inside: chosen.name, files: files.slice(0, 500).map((e) => e.name) };
}

async function readExcel(file, options, onStart, onRows) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = zipEntries(bytes);
  if (entries.reduce((sum, e) => sum + e.size, 0) > LIMITS.excelBytes) throw new FileProblem("too-big", EXCEL_TOO_BIG);
  for (const entry of entries) {
    if (entry.name.endsWith(".xml") && entry.name.startsWith("xl/worksheets/")) await checkSheetSize(bytes, entry);
  }
  let sheets;
  try {
    sheets = await readSheets(file, { worker: false, trim: false });
  } catch {
    throw new FileProblem("broken", "This Excel file could not be read. Open it in Excel, save it again and retry.");
  }
  const filled = sheets.filter((s) => s.data.some((row) => row.some((c) => cellText(c).trim() !== "")));
  if (!filled.length) throw new FileProblem("empty", "There are no rows in this file.");
  const sheet = filled.find((s) => s.sheet === options.sheet) ?? filled.reduce((a, b) => (b.data.length > a.data.length ? b : a));
  const records = sheet.data
    .map((row, i) => ({ line: i + 1, cells: row.map(cellText) }))
    .filter((r) => r.cells.some((c) => c.trim() !== ""));
  const width = Math.max(...records.slice(0, 200).map((r) => r.cells.filter((c) => c.trim() !== "").length));
  const guessed = records.find((r) => r.cells.filter((c) => c.trim() !== "").length >= width * 0.7);
  const start = records.find((r) => r.line === options.headerLine) ?? guessed;
  const heads = options.hasHeader === false ? null : severalHeads(records, records.indexOf(start), options.headerLine);
  const headerRecord = heads?.names ?? start;
  const real = headerLooksReal(headerRecord.cells);
  const hasHeader = options.hasHeader ?? (heads ? true : real.header);
  const names = cleanNames(headerRecord.cells.map((c) => (hasHeader ? c : "")));
  const table = tableMaker(onRows);
  table.start(names.length);
  await onStart(names);
  await table.add(records.filter((r) => r.line > (heads?.after ?? headerRecord.line - (hasHeader ? 0 : 1))));
  const ask = [];
  if (filled.length > 1 && !options.sheet) ask.push("sheet");
  if (options.hasHeader === undefined && !heads && !real.sure) ask.push("header");
  if (!options.headerLine && headerRecord.line > 1) ask.push("headerLine");
  const notes = entries.some((e) => e.name.startsWith("xl/model/")) ? ["This workbook keeps its main data in a Power Pivot model. We can only see the sheets, so this answer is about them."] : [];
  if (heads) notes.push(heads.note);
  return {
    type: "excel", notes, names, ask, sheet: sheet.sheet, sheets: filled.map((s) => s.sheet), hasHeader,
    headerLine: headerRecord.line, preview: records.slice(0, 8), brokenQuotes: [], ...table.info,
  };
}

function parseJson(text) {
  return JSON.parse(text, (key, value, context) =>
    typeof value === "number" && context?.source && !Number.isSafeInteger(value) ? context.source : value);
}

function findRecords(data) {
  if (Array.isArray(data)) return { list: data, path: "" };
  const lists = Object.entries(data).filter(([, v]) => Array.isArray(v) && v.length && typeof v[0] === "object");
  lists.sort((a, b) => b[1].length - a[1].length);
  if (lists.length) {
    const about = Object.entries(data)
      .filter(([, v]) => ["string", "number", "boolean"].includes(typeof v) && String(v).trim() !== "")
      .slice(0, 20)
      .map(([name, v]) => ({ name, value: String(v) }));
    return { list: lists[0][1], path: lists[0][0], about };
  }
  return { list: [data], path: "" };
}

const isListOfObjects = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => x !== null && typeof x === "object" && !Array.isArray(x));

function findInnerLists(rows) {
  const counts = new Map();
  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      if (isListOfObjects(value)) counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count >= rows.length / 2).map(([key]) => key);
}

function openInnerList(rows, key) {
  const result = [];
  const from = [];
  rows.forEach((row, i) => {
    const { [key]: inner, ...outer } = row;
    const items = isListOfObjects(inner) ? inner : [{}];
    if (result.length + items.length > LIMITS.jsonRows) throw new FileProblem("too-big", "This list has too many rows to open here.");
    for (const item of items) {
      const together = { ...outer };
      for (const [name, value] of Object.entries(item)) together[Object.hasOwn(outer, name) ? `${key}.${name}` : name] = value;
      result.push(together);
      from.push(i + 1);
    }
  });
  return { rows: result, from };
}

async function readJson(file, options, onStart, onRows) {
  if (file.size > LIMITS.jsonBytes) throw new FileProblem("too-big", "This JSON file is too big. Save it as CSV or JSON Lines and try again.");
  const text = (await file.text()).replace(/^\uFEFF/, "");
  let list;
  let path = "";
  let about = [];
  const badLines = [];
  try {
    ({ list, path, about = [] } = findRecords(parseJson(text)));
  } catch {
    list = [];
    text.split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      try {
        list.push(parseJson(line));
      } catch {
        badLines.push(i + 1);
      }
    });
    if (badLines.length > list.length) throw new FileProblem("broken", "This JSON file is not valid, so it could not be read.");
  }
  if (list.length === 1 && path === "") {
    const inner = Object.entries(list[0] ?? {});
    const isRow = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    const keys = Object.keys(inner[0]?.[1] ?? {});
    const numbered = keys.length >= 5 && keys.every((k) => /^\d+$/.test(k)) && !inner.every(([k]) => /^\d+$/.test(k));
    const sameSize = inner.length > 1 && inner[0][1]?.length >= 5 && inner.every(([, v]) => Array.isArray(v) && v.length === inner[0][1].length && v.every((x) => typeof x !== "object" || x === null));
    if (inner.every(([, v]) => isRow(v)) && numbered && inner.every(([, v]) => Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k))) || sameSize) {
      list = keys.map((k) => Object.fromEntries(inner.map(([name, v]) => [name, v[k]])));
    } else if (inner.length > LIMITS.columns && inner.every(([, v]) => typeof v !== "object" || v === null)) {
      list = inner.map(([key, value]) => ({ key, value }));
    } else if (inner.length >= 5 && inner.every(([, v]) => isRow(v)) && keys.length && inner.every(([, v]) => keys.some((k) => Object.hasOwn(v, k)))) {
      list = inner.map(([key, value]) => ({ key, ...value }));
    }
  }
  if (!list.length) throw new FileProblem("empty", "There are no rows in this file.");
  const names = [];
  const seen = new Set();
  let nested = false;
  let rows = list;
  let from;
  let innerLists = [];
  if (list.every(Array.isArray)) {
    const width = list.reduce((max, r) => Math.max(max, r.length), 0);
    for (let i = 0; i < width; i++) names.push(`column ${i + 1}`);
  } else {
    rows = list.map((r) => (r !== null && typeof r === "object" && !Array.isArray(r) ? r : { value: r }));
    innerLists = findInnerLists(rows);
    if (innerLists.includes(options.open)) ({ rows, from } = openInnerList(rows, options.open));
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          names.push(key);
        }
        if (row[key] !== null && typeof row[key] === "object") nested = true;
      }
    }
  }
  if (!names.length) throw new FileProblem("empty", "There are no rows in this file.");
  const table = tableMaker(onRows);
  table.start(names.length);
  await onStart(cleanNames(names));
  const toCells = (row) => (Array.isArray(row)
    ? names.map((_, i) => cellText(row[i]))
    : names.map((n) => (Object.hasOwn(row, n) ? cellText(row[n]) : "")));
  for (let at = 0; at < rows.length; at += 20000) {
    await table.add(rows.slice(at, at + 20000).map((row, i) => ({ line: from ? from[at + i] : at + i + 1, cells: toCells(row) })));
  }
  return { type: "json", names: cleanNames(names), ask: innerLists.length ? ["open"] : [], innerLists, open: from ? options.open : "", nested, path, about, badLines, brokenQuotes: [], preview: [], ...table.info };
}

async function readParquet(file, options, onStart, onRows) {
  const buffer = { byteLength: file.size, slice: (from, to) => file.slice(from, to).arrayBuffer() };
  let metadata;
  try {
    metadata = await parquetMetadataAsync(buffer);
  } catch {
    throw new FileProblem("broken", "This Parquet file is damaged or encrypted and could not be read.");
  }
  const names = [];
  for (let i = 1; i < metadata.schema.length;) {
    names.push(metadata.schema[i].name);
    let left = metadata.schema[i++].num_children || 0;
    while (left > 0) left += (metadata.schema[i++].num_children || 0) - 1;
  }
  const total = Number(metadata.num_rows);
  if (!total) throw new FileProblem("empty", "There are no rows in this file.");
  const table = tableMaker(onRows);
  table.start(names.length);
  await onStart(cleanNames(names));
  for (let at = 0; at < total; at += 20000) {
    const rows = await parquetReadObjects({ file: buffer, metadata, compressors, rowStart: at, rowEnd: Math.min(total, at + 20000) });
    await table.add(rows.map((row, i) => ({ line: at + i + 1, cells: names.map((n) => cellText(row[n])) })));
  }
  return { type: "parquet", names: cleanNames(names), ask: [], brokenQuotes: [], preview: [], ...table.info };
}

const REFUSALS = {
  empty: "There are no rows in this file.",
  "old-office": "This is an old .xls file or a password protected Excel file. Save it as a normal .xlsx or CSV and try again.",
  sqlite: "This is a database file. Export one table as CSV and try again.",
  markup: "This file is a web page or XML, not a table. The download link may have saved the page instead of the data.",
  unknown: "This file type can not be read here.",
};

export async function readTable(file, options, onStart, onRows) {
  if (file.size > LIMITS.fileBytes) throw new FileProblem("too-big", "This file is over 200 MB, which is more than a browser tab can check safely.");
  let type = await detectType(file);
  if (type === "gzip") {
    file = await unzipGzip(file);
    type = await detectType(file);
  }
  let zip;
  if (type === "zip") {
    zip = await openZip(file, options);
    if (zip.type === "zip") {
      file = zip.file;
      type = await detectType(file);
      if (type === "gzip") {
        file = await unzipGzip(file);
        type = await detectType(file);
      }
      if (type === "zip" && (await openZip(file, {})).type === "zip") throw new FileProblem("zip", "There is another zip inside this zip. Unpack it first.");
    }
  }
  const outside = zip?.type === "zip" ? { inside: zip.inside, files: zip.files } : {};
  if (REFUSALS[type]) throw new FileProblem(type, REFUSALS[type]);
  if (type === "pdf" || type === "image") return { type, file, ...outside };
  const read = { text: readText, zip: readExcel, json: readJson, parquet: readParquet }[type];
  if (!read) throw new FileProblem("unknown", REFUSALS.unknown);
  const info = await read(file, options, onStart, onRows);
  if (!info.rows) throw new FileProblem("no-rows", "This file has column names but no rows.");
  if (outside.files?.length > 1) info.ask = ["inside", ...info.ask];
  return { ...info, ...outside };
}
