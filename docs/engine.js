import * as duckdb from "./vendor/duckdb.js";

const here = (path) => new URL(path, import.meta.url).href;

export async function openDatabase() {
  const worker = new Worker(here("./vendor/duckdb-browser-eh.worker.js"));
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(here("./vendor/duckdb-eh.wasm"));
  await db.open({ path: ":memory:" });
  const connection = await db.connect();
  await connection.query("SET autoinstall_known_extensions = false");
  await connection.query("SET autoload_known_extensions = false");
  await connection.query("SET allowed_paths = ['part.csv']");
  await connection.query("SET enable_external_access = false");
  await connection.query("SET lock_configuration = true");
  return { db, connection, close: () => worker.terminate() };
}

const quote = (text) => `"${text.replaceAll('"', '""')}"`;

export async function createTable({ connection }, count) {
  const columns = Array.from({ length: count }, (_, i) => `c${i + 1} VARCHAR`);
  await connection.query(`CREATE OR REPLACE TABLE data (line BIGINT, ${columns.join(", ")})`);
}

export async function addRows({ db, connection }, rows) {
  const text = rows.map((r) => `${r.line},${r.cells.map(quote).join(",")}`).join("\n") + "\n";
  await db.registerFileText("part.csv", text);
  await connection.query(
    `INSERT INTO data SELECT * FROM read_csv('part.csv', header=false, auto_detect=false, delim=',', quote='"', escape='"',
     new_line='\\n', max_line_size=20000000, columns=${columnTypes(rows[0].cells.length)})`,
  );
  await db.dropFile("part.csv");
}

function columnTypes(count) {
  const types = ["'line': 'BIGINT'"];
  for (let i = 1; i <= count; i++) types.push(`'c${i}': 'VARCHAR'`);
  return `{${types.join(", ")}}`;
}

export async function query({ connection }, sql) {
  const table = await connection.query(sql);
  return table.toArray().map((row) => row.toJSON());
}
