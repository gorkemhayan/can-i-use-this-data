import { createRequire } from "node:module";
import { readTable } from "../docs/reader.js";
import { prepare } from "../docs/checks/profile.js";
import { runChecks } from "../docs/checks/run.js";

const require = createRequire(import.meta.url);
const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs");
const dist = require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs").replace("duckdb-node-blocking.cjs", "");
const bundle = { mainModule: `${dist}duckdb-eh.wasm`, mainWorker: `${dist}duckdb-node-eh.worker.cjs` };

let database;
export async function open() {
  if (database) return database;
  const db = await duckdb.createDuckDB({ mvp: bundle, eh: bundle }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const connection = db.connect();
  database = { db, connection, query: async (sql) => connection.query(sql).toArray().map((row) => row.toJSON()) };
  return database;
}

const quote = (text) => `"${text.replaceAll('"', '""')}"`;

export async function load(file, options = {}) {
  const { db, connection, query } = await open();
  const info = await readTable(file, options, async (names) => {
    connection.query(`CREATE OR REPLACE TABLE data (line BIGINT, ${names.map((_, i) => `c${i + 1} VARCHAR`).join(", ")})`);
  }, async (rows) => {
    db.registerFileText("part.csv", rows.map((r) => `${r.line},${r.cells.map(quote).join(",")}`).join("\n") + "\n");
    const types = ["'line': 'BIGINT'", ...rows[0].cells.map((_, i) => `'c${i + 1}': 'VARCHAR'`)];
    connection.query(`INSERT INTO data SELECT * FROM read_csv('part.csv', header=false, auto_detect=false, delim=',', quote='"', escape='"', new_line='\\n', max_line_size=20000000, columns={${types.join(", ")}})`);
    db.dropFile("part.csv");
  });
  if (!info.names) return { info };
  return { info, query, profile: await prepare(query, info.names) };
}

export async function check(content, needs = {}, name = "test.csv", options = {}) {
  const { info, query, profile } = await load(new File([content], name), options);
  if (!profile) return { info };
  const answer = await runChecks(query, profile, { today: "2026-12-24", ...needs });
  return { ...answer, info, profile, by: Object.fromEntries(answer.results.map((r) => [r.id, r])) };
}
