import assert from "node:assert/strict";
import { test } from "node:test";
import { documentChecks, pictureChecks } from "../docs/checks/document.js";
import { guessLicence } from "../docs/checks/licence.js";

const open = (text, needs, more = {}) => {
  const { results, ...rest } = documentChecks({ text, pages: text.length, read: text.length, noText: [], unreadable: [], ...more }, needs);
  return { ...rest, results, by: Object.fromEntries(results.map((r) => [r.id, r])) };
};

test("dates in the text", () => {
  assert.match(open(["Situation report 21 January 2020, cases in 2019 and 2020"]).by.period.text, /21 January 2020 \(page 1\).*2020 \(2 times\), 2019/);
  assert.match(open(["Raport z 5 marca 2023 r."]).by.period.text, /5 marca 2023/);
  assert.equal(open(["Results for 2019"], { from: "2023", to: "2024" }).by.period.state, "look");
  assert.equal(open(["Results for 2023"], { from: "2023", to: "2024" }).by.period.state, "ok");
  assert.equal(open(["No date, only $2,015 and 2015%"]).by.period.state, "unknown");
});

test("drafts, old versions and made-up content", () => {
  assert.match(open(["Budget", "This report was superseded in May."]).by["doc-version"].text, /Page 2: “.*superseded/);
  assert.equal(open(["DRAFT for comments"]).by["doc-version"].state, "look");
  assert.equal(open(["E-Expired, M-Missing"]).by["doc-version"].state, "ok");
  assert.equal(open(["Lorem ipsum dolor"]).by["doc-made-up"].state, "look");
});

test("source, licence and people", () => {
  const { by } = open(["Source: Statistics Finland, 2006. All rights reserved."]);
  assert.match(by.source.text, /Statistics Finland/);
  assert.equal(by.source.state, "unknown");
  assert.match(by.licence.text, /All rights reserved/);
  assert.match(open(["Shared under CC BY 4.0"]).by.licence.text, /CC BY\./);
  assert.equal(open(["Father's name: X"]).by.personal.state, "look");
  assert.equal(open(["Write to press@who.int"]).by.personal.state, "ok");
});

test("a scan is never called fine", () => {
  const { by, verdict } = open([""], {}, { noText: [1] });
  assert.equal(by["doc-text"].state, "look");
  assert.equal(by.period.state, "unknown");
  assert.equal(verdict.state, "look");
  assert.equal(pictureChecks().verdict.state, "unknown");
});

test("licence names are not guessed from other words", () => {
  assert.equal(guessLicence("MIT researchers, Apache county, accby"), "");
  assert.equal(guessLicence("MIT"), "software");
  assert.equal(guessLicence("Creative Commons Attribution 4.0"), "cc-by");
  assert.equal(guessLicence("CC-BY-NC-4.0"), "cc-by-nc");
});
