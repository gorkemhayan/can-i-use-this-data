const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
const PERSON_NAME = /(^|[^a-z])(first_?name|last_?name|surname|full_?name|imi[eę]|nazwisko|soyad[ıi]?|ad_?soyad|passenger_?name|patient_?name|customer_?name)($|[^a-z])/i;
const PERSON_NUMBER = /(^|[^a-z0-9])(phone|mobile_?(phone|number|no)|tel|telefon|gsm|pesel|ssn|passport|iban|tckn|tc_?kimlik|e_?mail|address|adres)($|[^a-z])/i;

export async function fitChecks(query, profile, needs, part, date) {
  const results = [];
  const add = (id, state, text) => results.push({ id, card: "fit", state, text });
  const wanted = needs.columns;
  if (needs.lacks) add("needed-column", "stop", `You said something you need is not in this file: ${needs.lacks}. Look for another file.`);
  else if (wanted?.length && part && part.members && !part.usable) add("needed-column", "stop", `${wanted.map((n) => `"${n}"`).join(", ")} ${wanted.length === 1 ? "is" : "are"} empty${needs.group?.value ? ` for "${needs.group.value}"` : ""}.`);
  else if (wanted?.length) add("needed-column", "ok", `The columns you need are here: ${wanted.map((n) => `"${n}"`).join(", ")}.`);
  else add("needed-column", "unknown", "Pick the columns you need, so we can look at them closely.");

  if (needs.group?.column && needs.group.value) {
    const n = part?.rows ?? 0;
    const when = needs.from || needs.to ? " in your period" : "";
    const [{ days }] = date && n ? await part.query(`SELECT count(DISTINCT ${date.date})::DOUBLE AS days FROM t`) : [{ days: 0 }];
    if (!part?.members) add("place", "stop", `There is no row where "${needs.group.column}" is "${needs.group.value}".`);
    else if (!n) add("place", "stop", `"${needs.group.value}" has no row${when}.`);
    else if (n < 30 && n > days * 1.5) add("place", "look", `Only ${plural(n, "row")} where "${needs.group.column}" is "${needs.group.value}"${when}. That is too few for a solid average.`);
    else add("place", "ok", `${plural(n, "row")} where "${needs.group.column}" is "${needs.group.value}"${when}.`);
  } else add("place", "unknown", "You did not say which place or group you need.");

  const people = (profile.personal ??= await personal(query, profile));
  results.push(people.state === "note" && ["publish", "business"].includes(needs.purpose) ? { ...people, state: "look" } : people);
  return results;
}

async function personal(query, profile) {
  const base = { id: "personal", card: "fit" };
  const aboutPeople = profile.columns.some((c) => /^(age|sex|gender|birth|birthday|dob|date_?of_?birth|wiek|p[lł]e[cć]|cinsiyet|ya[sş])$/i.test(c.name));
  const found = [];
  for (const c of profile.columns) {
    if (!["text", "code", "number"].includes(c.type)) continue;
    const [{ mails, cards }] = await query(`SELECT count(*) FILTER (regexp_matches(${c.c}, '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\\.[A-Za-z]{2,}'))::DOUBLE AS mails,
      count(*) FILTER (regexp_full_match(${c.c}, '[A-Z]{2}\\d{2}( ?[A-Z0-9]{4}){3,7}( ?[A-Z0-9]{1,4})?'))::DOUBLE AS cards FROM t`);
    const name = c.name.replace(/([a-z])([A-Z])/g, "$1_$2");
    if (mails >= 3 || (mails && mails / c.rows > 0.1)) found.push(`"${c.name}" has e-mail addresses`);
    else if (cards >= 3) found.push(`"${c.name}" looks like bank account numbers`);
    else if (PERSON_NUMBER.test(name) && c.filled > c.rows * 0.05 && c.different > 5 && !/ip_?|mac_?|web|url|count/i.test(name)) found.push(`"${c.name}" may hold contact or ID details`);
    else if ((PERSON_NAME.test(name) || (/^(name|names|ad|isim|imi[eę]|nazwisko)$/i.test(name) && aboutPeople)) && c.different > 5) found.push(`"${c.name}" has people's names`);
  }
  if (found.length) return { ...base, state: found.every((f) => f.endsWith("people's names") || f.includes("may hold")) ? "note" : "look", text: `This file may have personal data: ${found.slice(0, 4).join(", ")}. Privacy rules like the GDPR can apply, even if the file is public.` };
  return { ...base, state: "ok", text: "We saw no e-mail addresses, phone numbers or people's names in the columns." };
}
