const C = "https://creativecommons.org";
export const LICENCES = [
  { id: "cc0", name: "CC0 or public domain", credit: "no", money: "yes", change: "yes", link: `${C}/publicdomain/zero/1.0/deed.en` },
  { id: "cc-by", name: "CC BY", credit: "yes", money: "yes", change: "yes", link: `${C}/licenses/by/4.0/legalcode.en` },
  { id: "cc-by-sa", name: "CC BY-SA", credit: "yes", money: "yes", change: "same", link: `${C}/licenses/by-sa/4.0/legalcode.en` },
  { id: "cc-by-nc", name: "CC BY-NC", credit: "yes", money: "no", change: "yes", link: `${C}/licenses/by-nc/4.0/legalcode.en` },
  { id: "cc-by-nc-sa", name: "CC BY-NC-SA", credit: "yes", money: "no", change: "same", link: `${C}/licenses/by-nc-sa/4.0/legalcode.en` },
  { id: "cc-by-nd", name: "CC BY-ND", credit: "yes", money: "yes", change: "no", link: `${C}/licenses/by-nd/4.0/legalcode.en` },
  { id: "cc-by-nc-nd", name: "CC BY-NC-ND", credit: "yes", money: "no", change: "no", link: `${C}/licenses/by-nc-nd/4.0/legalcode.en` },
  { id: "odbl", name: "ODbL (OpenStreetMap uses it)", credit: "yes", money: "yes", change: "same", link: "https://opendatacommons.org/licenses/odbl/summary/" },
  { id: "software", name: "MIT, BSD or Apache 2.0", credit: "yes", money: "yes", change: "yes", link: "https://choosealicense.com/licenses/" },
  { id: "own", name: "The site has its own terms" },
  { id: "none", name: "No licence is written anywhere", link: "https://choosealicense.com/no-permission/" },
  { id: "unknown", name: "I don't know" },
];

export const PURPOSES = {
  practice: { name: "Practise or learn", share: false, money: false },
  report: { name: "A report or article", share: true, money: false },
  model: { name: "Train a model", share: false, money: false },
  publish: { name: "Share the data or a changed copy", share: true, money: false, copy: true },
  business: { name: "Something that makes money", share: true, money: true },
  decision: { name: "A health, legal or money decision", share: false, money: false, serious: true },
};

export const ORIGINS = {
  official: { name: "An official or open data site", state: "unknown", text: "Official data is often free to use, but not always. Look for the words licence, reuse or terms of use on the page of the data." },
  kaggle: { name: "Kaggle or Hugging Face", state: "unknown", text: "The page of the data has a licence line. The person who uploaded it is not always the owner, so look at the original source too." },
  github: { name: "GitHub", state: "unknown", text: "Look for a file called LICENSE and read what the README says about the data. If there is nothing, the owner keeps the rights." },
  site: { name: "Another website", state: "unknown", text: "Look for the terms of use, often at the bottom of the page. If nothing is written, ask before you share the data." },
  work: { name: "My job, school or a client", state: "note", text: "The data belongs to them. Ask before you share it or put it online, also when you only show a part of it." },
  mine: { name: "I collected it myself", state: "ok", text: "You collected it, so you need no licence. If it is about people, tell them what you use it for." },
};

export function licenceCheck({ licence, purpose, origin }) {
  const base = { id: "licence", card: "licence" };
  const chosen = LICENCES.find((l) => l.id === licence);
  const use = PURPOSES[purpose];
  const from = ORIGINS[origin];
  if ((!chosen || chosen.id === "unknown") && from) return { ...base, state: origin === "work" && (use?.share || use?.money) ? "look" : from.state, text: from.text };
  if (!chosen || chosen.id === "unknown") return { ...base, state: "unknown", text: "We do not know if you are allowed to use it. Say where you got the file and we tell you where to look." };
  if (chosen.id === "own") return { ...base, state: "unknown", text: "The site has its own terms. Read them before you use the data, we can not read them for you." };
  if (chosen.id === "none") return { ...base, state: use?.share || use?.money ? "stop" : "look", text: "No licence does not mean free to use. By default the owner keeps all rights, so ask for permission before you share anything." };
  if (use?.money && chosen.money === "no") return { ...base, state: "stop", text: `${chosen.name} does not allow use that is mainly about making money.` };
  if (use?.copy && chosen.change === "no") return { ...base, state: "look", text: `${chosen.name} lets you share the file as it is, but not a changed copy.` };
  const rules = [];
  if (chosen.credit === "yes") rules.push(chosen.id === "software" ? "keep the licence text and the copyright line" : "name who made it, link the licence and say what you changed");
  if (chosen.change === "same") rules.push("give any changed copy you publish the same licence");
  if (chosen.change === "no") rules.push("do not publish a changed copy");
  if (chosen.money === "no") rules.push("do not use it to make money");
  const text = rules.length ? `You can use it under ${chosen.name}. When you share: ${rules.join("; ")}.` : `${chosen.name} lets you use it without asking or naming anyone. Naming the source is still good practice.`;
  return { ...base, state: "ok", text };
}

export function creditLine({ licence, source = {} }) {
  const chosen = LICENCES.find((l) => l.id === licence);
  if (!chosen?.credit) return "";
  return `Data: ${source.who || "[who made it]"}, ${source.url || "[link]"}, ${chosen.name.replace(/ \(.*/, "")}. Changes: [what you changed, or none].`;
}

export function guessLicence(text, full = false) {
  const found = [
    [/CC[ -]?BY[ -]?NC[ -]?ND/i, "cc-by-nc-nd"], [/CC[ -]?BY[ -]?NC[ -]?SA/i, "cc-by-nc-sa"], [/CC[ -]?BY[ -]?NC/i, "cc-by-nc"], [/CC[ -]?BY[ -]?ND/i, "cc-by-nd"],
    [/CC[ -]?BY[ -]?SA/i, "cc-by-sa"], [/\bCC[ -]?BY\b|Creative Commons Attribution/i, "cc-by"], [/\bCC[ -]?0\b|public domain/i, "cc0"], [/ODbL|Open Database Licen[cs]e/i, "odbl"], [/\bMIT Licen[cs]e|Apache Licen[cs]e|\bBSD Licen[cs]e|^(MIT|Apache-2\.0|BSD.{0,9})$/, "software"],
  ].find(([pattern]) => pattern.test(text));
  if (!found) return "";
  return full ? LICENCES.find((l) => l.id === found[1]).name : found[1];
}
