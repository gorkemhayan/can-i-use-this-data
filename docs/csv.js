const DELIMITERS = [",", ";", "\t", "|"];
const MAX_OPEN_LINES = 1000;

export function splitLine(line, delimiter) {
  if (!line.includes('"')) return { cells: line.split(delimiter), open: false };
  const cells = [];
  let i = 0;
  while (true) {
    if (line[i] === '"') {
      let text = "";
      let end = i + 1;
      while (true) {
        const quote = line.indexOf('"', end);
        if (quote === -1) return { cells: null, open: true };
        text += line.slice(end, quote);
        if (line[quote + 1] !== '"') {
          end = quote + 1;
          break;
        }
        text += '"';
        end = quote + 2;
      }
      const next = line.indexOf(delimiter, end);
      text += line.slice(end, next === -1 ? line.length : next);
      cells.push(text);
      if (next === -1) return { cells, open: false };
      i = next + 1;
    } else {
      const next = line.indexOf(delimiter, i);
      cells.push(line.slice(i, next === -1 ? line.length : next));
      if (next === -1) return { cells, open: false };
      i = next + 1;
    }
  }
}

export class CsvReader {
  constructor(delimiter) {
    this.delimiter = delimiter;
    this.rest = "";
    this.line = 0;
    this.open = [];
    this.brokenQuotes = [];
  }

  push(text, last = false) {
    let all = this.rest + text;
    this.rest = "";
    if (!last && all.endsWith("\r")) {
      this.rest = "\r";
      all = all.slice(0, -1);
    }
    if (all.includes("\r")) all = all.replace(/\r\n?/g, "\n");
    const lines = all.split("\n");
    const tail = lines.pop();
    if (last) {
      if (tail !== "") lines.push(tail);
    } else {
      this.rest = tail + this.rest;
    }
    const records = [];
    for (const line of lines) this.addLine(line, records);
    if (last && this.open.length) this.giveUpOnQuote(records);
    return records;
  }

  addLine(line, records) {
    this.line++;
    if (!this.open.length) {
      const { cells, open } = splitLine(line, this.delimiter);
      if (open) this.open.push(line);
      else records.push({ line: this.line, cells });
      return;
    }
    this.open.push(line);
    if (line.includes('"')) {
      const { cells, open } = splitLine(this.open.join("\n"), this.delimiter);
      if (!open) {
        records.push({ line: this.line - this.open.length + 1, cells });
        this.open = [];
        return;
      }
    }
    if (this.open.length > MAX_OPEN_LINES) this.giveUpOnQuote(records);
  }

  giveUpOnQuote(records) {
    const lines = this.open;
    const first = this.line - lines.length + 1;
    this.open = [];
    this.brokenQuotes.push(first);
    records.push({ line: first, cells: lines[0].split(this.delimiter) });
    this.line = first;
    for (const line of lines.slice(1)) this.addLine(line, records);
  }
}

function mostCommon(numbers) {
  const counts = new Map();
  for (const n of numbers) counts.set(n, (counts.get(n) || 0) + 1);
  let best = [0, 0];
  for (const [n, count] of counts) {
    if (count > best[1] || (count === best[1] && n > best[0])) best = [n, count];
  }
  return { value: best[0], share: numbers.length ? best[1] / numbers.length : 0 };
}

export function sampleRecords(text, delimiter) {
  const reader = new CsvReader(delimiter);
  const records = reader.push(text, true);
  return records.filter((r) => r.cells.some((c) => c.trim() !== ""));
}

export function guessDelimiter(text) {
  const options = [];
  for (const delimiter of DELIMITERS) {
    const records = sampleRecords(text, delimiter).slice(0, 200);
    const widths = records.map((r) => r.cells.length);
    const { value, share } = mostCommon(widths);
    if (value > 1) options.push({ delimiter, columns: value, share });
  }
  if (!options.length) return { delimiter: ",", columns: 1, sure: true };
  const firstLine = (option) => {
    const records = sampleRecords(text, option.delimiter);
    return records.length > 0 && records[0].cells.length === option.columns ? 1 : 0;
  };
  options.sort((a, b) => firstLine(b) - firstLine(a) || b.share - a.share || b.columns - a.columns);
  const [best, second] = options;
  const close = second && firstLine(second) === firstLine(best) && second.share >= best.share - 0.1;
  return { delimiter: best.delimiter, columns: best.columns, sure: best.share >= 0.5 && !close };
}
