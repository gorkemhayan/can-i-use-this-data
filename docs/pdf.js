import * as pdfjs from "./vendor/pdf.js";
import { FileProblem } from "./reader.js";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.js", import.meta.url).href;
const MAX_PAGES = 300;

export async function readPdf(file) {
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, enableXfa: false });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (error) {
    if (error.name === "PasswordException") {
      throw new FileProblem("locked", "This PDF has a password, so it can not be read here.");
    }
    throw new FileProblem("broken", "This PDF is damaged and could not be read.");
  }
  const pages = [];
  const count = Math.min(pdf.numPages, MAX_PAGES);
  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    const { items } = await page.getTextContent();
    pages.push(items.map((item) => item.str + (item.hasEOL ? "\n" : "")).join(""));
    page.cleanup();
  }
  const { info } = await pdf.getMetadata().catch(() => ({ info: {} }));
  const about = { title: String(info.Title ?? ""), author: String(info.Author ?? ""), created: String(info.CreationDate ?? "") };
  const result = { type: "pdf", about, pages: pdf.numPages, read: count, ...describe(pages) };
  await task.destroy();
  return result;
}

export function describe(pages) {
  const letters = (text) => (text.match(/\p{L}/gu) || []).length;
  const strange = (text) => (text.match(/[\uE000-\uF8FF\uFFFD\u0000-\u0008]/g) || []).length;
  const noText = [];
  const unreadable = [];
  pages.forEach((text, i) => {
    if (strange(text) > letters(text)) unreadable.push(i + 1);
    else if (letters(text) < 20) noText.push(i + 1);
  });
  return { text: pages, noText, unreadable };
}
