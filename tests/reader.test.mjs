import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { readTable } from "../docs/reader.js";

async function read(name, options = {}) {
  const file = new File([await readFile(new URL(`./files/${name}`, import.meta.url))], name);
  const rows = [];
  const info = await readTable(file, options, async () => { rows.length = 0; }, async (r) => { for (const row of r) rows.push(row); });
  return { ...info, cells: rows.map((r) => r.cells), lines: rows.map((r) => r.line), total: rows.length };
}

const fails = (name, code) => assert.rejects(read(name), (error) => error.code === code);

test("plain csv", async () => {
  const t = await read("simple.csv");
  assert.deepEqual(t.names, ["id", "city", "price"]);
  assert.deepEqual(t.cells, [["1", "Gdynia", "10"], ["2", "Sopot", "20"]]);
  assert.deepEqual(t.lines, [2, 3]);
  assert.deepEqual(t.ask, []);
});

test("empty files say so", async () => {
  await fails("empty.csv", "empty");
  await fails("only_spaces.csv", "empty");
  await fails("only_header.csv", "no-rows");
  await fails("excel_empty.xlsx", "empty");
  await fails("no_rows.parquet", "empty");
});

test("missing header is asked, first row is kept", async () => {
  const t = await read("no_header.csv");
  assert.equal(t.hasHeader, false);
  assert.ok(t.ask.includes("header"));
  assert.equal(t.total, 3);
  assert.equal(t.names[0], "column 1");
  assert.equal((await read("no_header.csv", { hasHeader: true })).total, 2);
});

test("title lines above the header", async () => {
  const t = await read("title_lines.csv");
  assert.deepEqual(t.names, ["id", "city", "price"]);
  assert.equal(t.headerLine, 4);
  assert.deepEqual(t.ask, ["headerLine"]);
  assert.equal(t.total, 2);
});

test("semicolon with decimal comma", async () => {
  const t = await read("semicolon.csv");
  assert.equal(t.delimiter, ";");
  assert.deepEqual(t.cells[0], ["Gdynia", "3,14"]);
  assert.equal((await read("tabs.tsv")).delimiter, "\t");
});

test("unclear delimiter is asked", async () => {
  assert.ok((await read("two_ways.csv")).ask.includes("delimiter"));
});

test("old polish and turkish encodings", async () => {
  const pl = await read("polish_1250.csv");
  assert.ok(pl.ask.includes("encoding"));
  assert.deepEqual(pl.cells, [["Gdańsk", "Łukasz"], ["Łódź", "Żaneta"]]);
  const tr = await read("turkish_1254.csv", { encoding: "windows-1254" });
  assert.deepEqual(tr.cells, [["İstanbul", "Işık"], ["Muğla", "Şule"]]);
  assert.ok((await read("turkish_1254.csv")).ask.includes("encoding"));
});

test("wrong letter at the very end of a long file", async () => {
  const t = await read("late_polish.csv.gz");
  assert.ok(t.ask.includes("encoding"));
  assert.equal(t.cells.at(-1)[1], "Gdańsk");
  assert.equal(t.total, 400001);
});

test("utf-8 and utf-16 marks", async () => {
  assert.equal((await read("utf8_bom.csv")).names[0], "id");
  assert.deepEqual((await read("utf16.csv")).cells, [["1", "Gdańsk"]]);
  assert.deepEqual((await read("utf16_no_bom.csv")).cells[1], ["2", "Sopot"]);
});

test("commas and new lines inside quotes", async () => {
  const t = await read("quotes.csv");
  assert.deepEqual(t.cells.map((c) => c[1]), ["one, two", "first line\nsecond line", 'he said "hi"']);
  assert.deepEqual(t.lines, [2, 3, 5]);
});

test("stray quotes do not swallow rows", async () => {
  assert.deepEqual((await read("inch_mark.csv")).cells[0], ["1", '5" pipe', "Gdynia"]);
  const t = await read("open_quote.csv");
  assert.equal(t.total, 3);
  assert.deepEqual(t.brokenQuotes, [2]);
  assert.deepEqual(t.lines, [2, 3, 4]);
});

test("rows with too many or too few cells are counted", async () => {
  const t = await read("uneven.csv");
  assert.equal(t.total, 5);
  assert.deepEqual(t.shortRows, [3]);
  assert.deepEqual(t.longRows, [4]);
  assert.deepEqual(t.cells[1], ["2", "Sopot", ""]);
});

test("same and missing column names", async () => {
  assert.deepEqual((await read("same_names.csv")).names, ["price", "price (2)", "column 3", "Price (3)"]);
});

test("line endings", async () => {
  for (const name of ["windows_lines.csv", "old_mac_lines.csv", "no_last_newline.csv"]) {
    assert.deepEqual((await read(name)).cells, [["1", "Gdynia"], ["2", "Sopot"]], name);
  }
});

test("empty line in a one column file is a missing value", async () => {
  assert.deepEqual((await read("one_column.csv")).cells, [["Gdynia"], [""], ["Sopot"]]);
});

test("years as column names", async () => {
  const t = await read("year_columns.csv");
  assert.deepEqual(t.names, ["country", "2020", "2021", "2022"]);
  assert.ok(t.ask.includes("header"));
});

test("values stay text", async () => {
  assert.deepEqual((await read("zeros.csv")).cells[0], ["00123", "12345678901234567890"]);
  assert.equal((await read("formula_text.csv")).cells[0][0], '=HYPERLINK("http://x")');
});

test("wrong or unsupported files explain themselves", async () => {
  await fails("web_page.csv", "markup");
  await fails("old_excel.xls", "old-office");
  await fails("base.sqlite", "sqlite");
  await fails("random.bin", "unknown");
  await fails("random_no_zero.csv", "unknown");
  await fails("no_data.zip", "zip");
  await fails("bomb.zip", "too-big");
  await fails("zip_bomb.xlsx", "too-big");
  await fails("far_cells.xlsx", "too-big");
  await fails("empty_object.json", "empty");
  await fails("too_wide.csv", "too-wide");
  for (const name of ["broken.csv.gz", "broken.json", "broken.parquet", "cut_off.xlsx"]) await fails(name, "broken");
  assert.equal((await read("photo.png")).type, "image");
});

test("zip files", async () => {
  assert.deepEqual((await read("files.zip")).cells, [["1"]]);
  const many = await read("many.zip");
  assert.equal(many.inside, "data/big.csv");
  assert.equal(many.total, 50);
  assert.ok(many.ask.includes("inside"));
  assert.deepEqual(many.files, ["data/big.csv", "data/small.csv", "readme.txt"]);
  assert.deepEqual((await read("many.zip", { inside: "data/small.csv" })).cells, [["1", "Hel"]]);
});

test("zip64 sizes and an object of objects", async () => {
  assert.equal((await read("zip64.zip")).total, 1);
  const { names, total } = await read("by_key.json");
  assert.deepEqual([names, total], [["key", "name", "size"], 6]);
});

test("json shapes", async () => {
  assert.deepEqual((await read("list.json")).cells, [["1", "Gdynia", ""], ["2", "", "5"]]);
  assert.equal((await read("inside.json")).path, "results");
  assert.deepEqual((await read("with_source.json")).about, [
    { name: "source", value: "City office (ODbL)" },
    { name: "year", value: "2025" },
  ]);
  const lines = await read("lines.jsonl");
  assert.equal(lines.total, 3);
  assert.deepEqual(lines.badLines, [3]);
  assert.equal((await read("nested.json")).nested, true);
  assert.deepEqual((await read("null.json")).cells, [["", "false", "0"]]);
  assert.deepEqual((await read("big_number.json")).cells, [["12345678901234567890"], ["0.1"]]);
  assert.deepEqual((await read("proto.json")).cells, [["x", "y", "1"]]);
});

test("a list inside every row can be opened", async () => {
  const closed = await read("inner_list.json");
  assert.deepEqual(closed.innerLists, ["rates"]);
  assert.equal(closed.total, 3);
  const open = await read("inner_list.json", { open: "rates" });
  assert.deepEqual(open.names, ["no", "day", "code", "mid", "rates.no"]);
  assert.deepEqual(open.cells, [
    ["1", "2024-01-02", "USD", "3.9", ""],
    ["1", "2024-01-02", "EUR", "4.3", "7"],
    ["2", "2024-01-03", "", "", ""],
    ["3", "2024-01-04", "USD", "4", ""],
  ]);
  assert.deepEqual(open.lines, [1, 1, 2, 3]);
  assert.equal((await read("inner_list.json", { open: "wrong" })).total, 3);
});

test("excel", async () => {
  const t = await read("one_sheet.xlsx");
  assert.deepEqual(t.cells, [["1", "2024-05-01", "2.5"], ["2", "2024-05-01", ""]]);
  const two = await read("two_sheets.xlsx");
  assert.ok(two.ask.includes("sheet"));
  assert.equal(two.sheet, "Data");
  assert.deepEqual((await read("two_sheets.xlsx", { sheet: "Data" })).cells, [["1", "Hel"]]);
  const title = await read("excel_title.xlsx");
  assert.deepEqual(title.names, ["id", "city", "price"]);
  assert.deepEqual(title.lines, [4, 5]);
  assert.equal((await read("excel_error.xlsx")).cells[0][1], "#REF!");
  assert.equal((await read("excel_as.csv")).type, "excel");
});

test("parquet", async () => {
  for (const name of ["snappy.parquet", "gzip.parquet", "zstd.parquet"]) {
    const t = await read(name);
    assert.deepEqual(t.cells[0], ["1", "9007199254740993", "2024-05-01", '{"city":"Hel"}'], name);
    assert.equal(t.cells[1][2], "");
  }
});

test("json saved column by column, and one very long object", async () => {
  const open = async (data) => {
    const rows = [];
    const info = await readTable(new File([JSON.stringify(data)], "a.json"), {}, async () => { rows.length = 0; }, async (r) => { for (const row of r) rows.push(row.cells); });
    return { names: info.names, rows };
  };
  const byNumber = (f) => Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, f(i)]));
  const pandas = await open({ city: byNumber((i) => `city ${i}`), price: byNumber((i) => i * 10) });
  assert.deepEqual(pandas.names, ["city", "price"]);
  assert.deepEqual(pandas.rows[2], ["city 2", "20"]);
  assert.equal(pandas.rows.length, 6);
  const lists = await open({ text: ["a", "b", "c", "d", "e"], label: [0, 1, 0, 1, 1] });
  assert.deepEqual(lists.rows[4], ["e", "1"]);
  const long = await open(Object.fromEntries(Array.from({ length: 2500 }, (_, i) => [`q${i}`, `answer ${i}`])));
  assert.deepEqual(long.names, ["key", "value"]);
  assert.equal(long.rows.length, 2500);
});

test("names spread over several lines", async () => {
  const open = async (text) => {
    const rows = [];
    const info = await readTable(new File([text], "a.csv"), {}, async () => { rows.length = 0; }, async (r) => { for (const row of r) rows.push(row.cells); });
    return { ...info, cells: rows };
  };
  const days = Array.from({ length: 30 }, (_, i) => `2025-01-${String(i + 1).padStart(2, "0")},${i + 0.5},${i * 2}`);
  const air = await open(["No,1,2", "Station,Gdynia,Sopot", "Pollutant,PM10,PM10", "Unit,ug/m3,ug/m3", ...days].join("\n"));
  assert.deepEqual(air.names, ["Station", "Gdynia", "Sopot"]);
  assert.equal(air.rows, 30);
  assert.equal(air.cells[0][0], "2025-01-01");
  const units = await open(["day,temperature,wind", "date,C,C", ...days].join("\n"));
  assert.deepEqual(units.names, ["day", "temperature", "wind"]);
  assert.equal(units.rows, 30);
  const normal = await open(["day,a,b", "2025-01-01,NA,NA", ...days].join("\n"));
  assert.equal(normal.rows, 31);
});
