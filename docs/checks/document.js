import { source } from "./origin.js";
import { guessLicence, licenceCheck } from "./licence.js";
import { verdict } from "./run.js";

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia|Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık";
const FULL_DATE = new RegExp(`(?<![\\p{L}\\d])(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\.?,?\\s+(?:19|20)\\d{2}|(?:${MONTHS})\\.?\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?(?:19|20)\\d{2}|(?:19|20)\\d{2}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}[./](?:19|20)\\d{2})(?!\\d)`, "giu");
const YEAR = /(?<![\d.,/$€£-])(19[5-9]\d|20[0-4]\d)(?![\d%]|[.,]\d)/g;
const OLD = /\b(superseded|out of date|outdated|withdrawn|no longer (?:valid|updated|current)|(?:has|have) expired|archived (?:copy|version|document))\b/i;
const DRAFT = /\b(draft|preliminary|provisional|not final|subject to (?:change|revision)|embargo(?:ed)?)\b/i;
const MADE_UP = /\b(lorem ipsum|dummy (?:data|text)|fictitious|fictional|sample (?:data|report|document)|simulated data|synthetic data|for illustration only|example only)\b/i;
const PERSONAL = [[/[\w.%+-]+@[\w-]+\.[a-z]{2,}/gi, 3, "e-mail addresses"], [/\b(?:father|mother|husband)['’]?s? name\b|\bdate of birth\b|\bpassport n(?:o|umber)\b|\bsocial security number\b|\bPESEL\b|\bhome address\b/gi, 1, "details about single people, like a birth date or a parent's name"]];
const RIGHTS = /(©|\(c\)\s*(?:19|20)\d{2}|copyright|all rights reserved|reproduc\w+ (?:is )?(?:authori[sz]ed|permitted|allowed)|may (?:not )?be (?:reproduced|copied|reprinted))/i;
const PUBLISHER = /(?:published by|source ?:|data source ?:|prepared by|issued by|compiled by|author(?:s)? ?:|źródło ?:|kaynak ?:)/i;

const clean = (text) => text.replace(/\s+/g, " ").trim();
const day = (date) => /^D:(\d{4})(\d{2})(\d{2})/.exec(date ?? "")?.slice(1, 4).join("-");

function around(pages, pattern) {
  for (let i = 0; i < pages.length; i++) {
    const text = clean(pages[i]);
    const at = text.search(pattern);
    if (at < 0) continue;
    const from = Math.max(text.lastIndexOf(". ", at) + 1, at - 60, 0);
    const words = text.slice(from, from + 170);
    return { page: i + 1, words: `${from > 0 && text[from - 1] !== "." ? "…" : ""}${words.trim()}${from + 170 < text.length ? "…" : ""}` };
  }
  return null;
}

export function documentChecks(pdf, needs = {}) {
  const results = [];
  const add = (id, card, state, text) => results.push({ id, card, state, text });
  const readable = pdf.read - pdf.noText.length - pdf.unreadable.length;
  const pages = pdf.text;
  const skipped = pdf.pages - readable;

  if (!readable) add("doc-text", "missing", "look", "No page has text we can read, so it is probably a scan. You have to read it yourself.");
  else if (skipped) add("doc-text", "missing", "look", `We could read ${readable} of ${pdf.pages} pages. The others are pictures, scans or past our limit, and nothing here is about them.`);
  else add("doc-text", "missing", "ok", `All ${pdf.pages === 1 ? "text on the one page" : `${pdf.pages} pages`} could be read.`);

  if (readable) {
    period(add, pages, needs);
    const old = around(pages, OLD);
    const draft = around(pages.slice(0, 3), DRAFT);
    if (old) add("doc-version", "time", "look", `It may be out of date. Page ${old.page}: “${old.words}”`);
    else if (draft) add("doc-version", "time", "look", `It may not be the final version. Page ${draft.page}: “${draft.words}”`);
    else add("doc-version", "time", "ok", "Nothing in the text says it is a draft or out of date. A newer version can still exist.");
    const fake = around(pages, MADE_UP);
    if (fake) add("doc-made-up", "origin", "look", `Some of it may be made up as an example. Page ${fake.page}: “${fake.words}”`);
    else add("doc-made-up", "origin", "ok", "The text does not call itself a sample or an example.");
    const people = PERSONAL.filter(([pattern, least]) => (pages.join(" ").match(pattern) ?? []).length >= least).map(([, , what]) => what);
    if (people.length) add("personal", "fit", "look", `The text seems to have ${people.join(" and ")}. Privacy rules like the GDPR can apply, even if the file is public.`);
    else add("personal", "fit", "ok", "We saw no e-mail lists, birth dates or ID numbers in the text.");
  } else {
    for (const id of ["period", "doc-version", "doc-made-up", "personal"]) add(id, "time", "unknown", "There is no text to look in.");
  }

  const who = around(pages, PUBLISHER);
  const author = clean(pdf.about?.author ?? "");
  const known = needs.source ?? {};
  const given = source(needs);
  const hints = [who && `Page ${who.page} says: “${who.words}”`, author && `The file names "${author.slice(0, 80)}" as author.`].filter(Boolean).join(" ");
  results.push({ ...given, text: known.who || !hints ? given.text : `${given.text} ${hints}` });

  const rights = around(pages, RIGHTS);
  const said = guessLicence(pages.join(" "), true);
  const licence = licenceCheck(needs);
  const note = said ? `The text mentions a licence, so check if it is this one: ${said}.` : rights ? `Page ${rights.page} says: “${rights.words}”` : "";
  results.push({ ...licence, text: note ? `${licence.text} ${note}` : licence.text });

  return { results, made: day(pdf.about?.created), verdict: verdict(results, needs) };
}

function period(add, pages, needs) {
  const dates = pages.slice(0, 2).flatMap((text, i) => [...clean(text).matchAll(FULL_DATE)].map((m) => ({ page: i + 1, date: m[0] })));
  const counts = new Map();
  for (const text of pages) for (const [year] of text.matchAll(YEAR)) counts.set(year, (counts.get(year) ?? 0) + 1);
  const years = [...counts].sort((a, b) => b[1] - a[1]);
  if (!dates.length && !years.length) return add("period", "time", "unknown", "We found no date in the text.");
  const firstDate = dates.length ? `The first date in the text is ${dates[0].date} (page ${dates[0].page}).` : "";
  const most = years.slice(0, 3).map(([y, n]) => `${y} (${n} ${n === 1 ? "time" : "times"})`).join(", ");
  const text = `${firstDate}${years.length ? ` The years it names most: ${most}.` : ""}`.trim();
  const from = Number((needs.from || needs.to || "").slice(0, 4));
  const to = Number((needs.to || needs.from || "").slice(0, 4));
  if (!from) return add("period", "time", "ok", text);
  const inside = years.filter(([y]) => +y >= from && +y <= to);
  if (!inside.length) return add("period", "time", "look", `The years you need are not named anywhere in the text. ${text}`);
  return add("period", "time", "ok", `The years you need are named in the text. That does not prove the numbers are from then. ${text}`);
}

export function pictureChecks(needs = {}) {
  const results = [source(needs), licenceCheck(needs)];
  return { results, verdict: verdict(results, needs) };
}
