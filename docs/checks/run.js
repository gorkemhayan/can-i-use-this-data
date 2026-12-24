import { consistencyChecks } from "./consistency.js";
import { fitChecks } from "./fit.js";
import { licenceCheck } from "./licence.js";
import { missingChecks } from "./missing.js";
import { originChecks } from "./origin.js";
import { narrow, setDates } from "./profile.js";
import { pickDate, timeChecks } from "./time.js";

export const TOTAL = 20;
const ORDER = ["stop", "look", "unknown", "note", "ok"];

export async function runChecks(query, profile, needs = {}, onCard = () => {}) {
  const date = pickDate(profile, needs.dateColumn).column;
  if (date && needs.dateOrder && date.order === "unclear") setDates(date, needs.dateOrder);
  const part = await narrow(query, profile, needs, date);
  const time = await timeChecks(part?.usable ? part.usableQuery : query, profile, needs, part);
  onCard("missing cells");
  const near = part?.profile ? part : { query, profile };
  const missing = await missingChecks(near.query, near.profile, needs);
  onCard("consistency");
  const consistency = (near.profile.consistency ??= await consistencyChecks(near.query, near.profile, profile));
  onCard("where it came from");
  const origin = await originChecks(query, profile, needs, date);
  onCard("fit and licence");
  const fit = await fitChecks(query, profile, needs, part, date);
  const results = [...time.results, ...missing, ...consistency, ...origin, ...fit, licenceCheck(needs)];
  return { results, dates: time.picked, coverage: time.coverage, verdict: verdict(results, needs, profile.rows) };
}

export function verdict(results, needs = {}, rows = Infinity) {
  const count = (state) => results.filter((r) => r.state === state).length;
  const state = ORDER.find((s) => count(s)) ?? "unknown";
  const done = results.length - count("unknown");
  const open = count("unknown") ? ` ${count("unknown")} of ${results.length} checks could not give an answer.` : "";
  const purpose = needs.purpose;
  const blank = !purpose && !needs.from && !needs.to && !needs.lacks && !needs.columns?.length && !needs.group?.value;
  const text = {
    stop: "Do not use it for this.",
    look: count("look") === 1 ? "Check one thing first." : `Check ${count("look")} things first.`,
    unknown: rows < 20 || done * 3 < results.length ? "There is not enough here to say." : `We found no problem in the ${done} checks we could do.`,
    note: "We found no big problem.",
    ok: "We found no problem.",
  }[state];
  const little = text === "There is not enough here to say.";
  const clean = !["stop", "look"].includes(state) && !little;
  const origin = state !== "stop" && results.some((r) => r.id === "source" && r.state === "unknown") ? " We do not know where the data came from, and that matters most." : "";
  const serious = purpose === "decision" ? " Ask an expert too. Do not decide on health, law or money with this page alone." : "";
  const notes = count("note") ? ` ${count("note") === 1 ? "One small thing" : `${count("note")} small things`} to know below.` : "";
  return { state, done, text: blank && clean ? "We saw no problem in the file, but we can not say it fits until we know what you need it for." : text, more: `${notes}${open}${origin}${serious}`.trim() };
}
