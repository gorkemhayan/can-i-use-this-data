import { build } from "esbuild";
import { copyFile, readFile } from "node:fs/promises";

// the excel library turns #REF! into an empty cell, but I want to show it
const excelChanges = {
  "parseSheetDataCell.js": ["return ['e', v]", "return ['s', v]"],
  "parseSheet.js": ["if (t === 'e') {\n      return EMPTY_CELL;", "if (t === 'e' && !Array.isArray(errorOrTypeAndValue)) {\n      return EMPTY_CELL;"],
};
const keepExcelErrors = {
  name: "keep-excel-errors",
  setup(b) {
    b.onLoad({ filter: /xml[\\/](parseSheetDataCell|parseSheet)\.js$/ }, async ({ path }) => {
      const [before, after] = excelChanges[path.split(/[\\/]/).pop()];
      const code = (await readFile(path, "utf8")).replaceAll("\r\n", "\n");
      if (!code.includes(before)) throw new Error("read-excel-file changed, check this again");
      return { contents: code.replace(before, after), loader: "js" };
    });
  },
};

const options = { bundle: true, format: "esm", minify: true, platform: "browser", logLevel: "warning" };
const out = "docs/vendor";
const from = (contents) => ({ stdin: { contents, resolveDir: "." } });

await build({
  ...options,
  ...from(`
    export { default as readSheets } from "read-excel-file/universal";
    export { parquetMetadataAsync, parquetReadObjects } from "hyparquet";
    export { compressors } from "hyparquet-compressors";
  `),
  plugins: [keepExcelErrors],
  outfile: `${out}/readers.js`,
});
await build({ ...options, ...from(`export * from "@duckdb/duckdb-wasm";`), outfile: `${out}/duckdb.js` });

const duck = "node_modules/@duckdb/duckdb-wasm/dist";
await copyFile(`${duck}/duckdb-eh.wasm`, `${out}/duckdb-eh.wasm`);
await copyFile(`${duck}/duckdb-browser-eh.worker.js`, `${out}/duckdb-browser-eh.worker.js`);
await copyFile("node_modules/pdfjs-dist/build/pdf.min.mjs", `${out}/pdf.js`);
await copyFile("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `${out}/pdf.worker.js`);
for (const weight of [400, 600]) {
  for (const part of ["latin", "latin-ext"]) {
    const name = `ibm-plex-sans-${part}-${weight}-normal.woff2`;
    await copyFile(`node_modules/@fontsource/ibm-plex-sans/files/${name}`, `${out}/${name}`);
  }
}
