import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "./engine.mjs";

const day = (i, from = "2024-01-01") => new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10);
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const table = (head, rows) => [head, ...rows].join("\n") + "\n";
const wave = (i) => (50 + 20 * Math.sin(i * 12.9898) + 9 * Math.sin(i * 78.233)).toFixed(2);

async function expect(content, id, state, words, needs) {
  const { by } = await check(content, needs);
  assert.equal(by[id].state, state, `${id}: ${by[id].text}`);
  if (words) assert.match(by[id].text, words);
}

test("period against what the person needs", async () => {
  const file = table("date,x", range(366, (i) => `${day(i)},${wave(i)}`));
  await expect(file, "period", "ok", /2024-01-01 to 2024-12-31/);
  await expect(file, "period", "ok", /covers it/, { from: "2024", to: "2024" });
  await expect(file, "period", "look", /67%/, { from: "2024-01", to: "2025-06" });
  await expect(file, "period", "stop", /nothing falls/, { from: "2026", to: "2026" });
});

test("day first or month first", async () => {
  const unclear = table("date,x", range(12, (i) => `0${(i % 9) + 1}/03/2024,${i}`));
  await expect(unclear, "period", "look", /not clear/);
  await expect(unclear, "period", "ok", /2024-03-01/, { dateOrder: "day" });
  await expect(table("date,x", range(28, (i) => `${i + 1}/03/2024,${i}`)), "period", "ok", /2024-03-01 to 2024-03-28/);
  await expect(table("date,x", range(28, (i) => `03/${i + 1}/2024,${i}`)), "period", "ok", /2024-03-01 to 2024-03-28/);
});

test("gaps in days, months, weeks and years", async () => {
  await expect(table("date,x", range(60, (i) => `${day(i)},1`).filter((_, i) => i < 20 || i > 24)), "gaps", "look", /5 days of 60.*2024-01-21 to 2024-01-25/);
  await expect(table("date,x", range(60, (i) => `${day(i)},1`)), "gaps", "ok");
  const months = range(24, (i) => `${2022 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")},1`);
  await expect(table("month,x", months), "gaps", "ok", /every month/);
  await expect(table("month,x", months.filter((_, i) => i !== 7)), "gaps", "look", /1 month of 24 has.*2022-08/);
  await expect(table("year,x", range(20, (i) => `${2000 + i},1`).filter((_, i) => i !== 4)), "gaps", "look", /2004/);
  await expect(table("week,date,x", range(30, (i) => `${i},${day(i * 7)},1`)), "gaps", "ok", /every week/);
  await expect(table("date,x", ["2024-01-01,1", "2024-02-17,1", "2024-02-20,1", "2024-08-09,1", "2024-11-30,1"]), "gaps", "unknown", /no steady rhythm/);
});

test("weekends and holidays are not gaps", async () => {
  const work = range(200, (i) => day(i, "2023-11-01")).filter((d) => ![0, 6].includes(new Date(d).getUTCDay()));
  const holidays = ["2023-12-25", "2023-12-26", "2024-01-01"];
  await expect(table("date,x", work.filter((d) => !holidays.includes(d)).map((d) => `${d},1`)), "gaps", "ok", /public holidays/);
  await expect(table("date,x", work.filter((d) => d < "2024-01-08" || d > "2024-01-26").map((d) => `${d},1`)), "gaps", "look");
});

test("last days of months count as monthly", async () => {
  await expect(table("date,x", ["2024-01-31", "2024-02-29", "2024-03-31", "2024-05-31", "2024-06-30"].map((d) => `${d},1`)), "gaps", "look", /1 month of 6 has.*2024-04/);
});

test("one group stops early", async () => {
  const rows = range(200, (i) => [`${day(i)},Hel,${i}`, ...(i < 120 ? [`${day(i)},Reda,${i}`] : [])]).flat();
  await expect(table("date,city,x", rows), "groups-end", "look", /"Reda" stops on 2024-04-29/);
  await expect(table("date,city,x", range(200, (i) => [`${day(i)},Hel,1`, `${day(i)},Reda,1`]).flat()), "groups-end", "ok");
});

test("future, broken and placeholder dates", async () => {
  const good = range(50, (i) => `${day(i)},1`);
  await expect(table("date,x", good), "odd-dates", "ok");
  await expect(table("date,x", [...good, "2031-01-01,1"]), "odd-dates", "look", /future/);
  await expect(table("date,x", [...good, "2024-02-31,1"]), "odd-dates", "look", /could not be read/);
  await expect(table("date,x", [...good, "1900-01-01,1", "1900-01-01,1"]), "odd-dates", "look", /no date/);
  await expect(table("date,x", range(3000, (i) => `${day(i, "1965-01-01")},1`)), "odd-dates", "ok");
});

test("no date column is said out loud", async () => {
  await expect("a,b\n1,2\n3,4\n", "period", "unknown", /no date column/);
});

test("empty cells", async () => {
  const rows = (empty) => table("id,price", range(100, (i) => `${i},${i < empty ? "" : wave(i)}`));
  await expect(rows(0), "blank", "ok", /No empty/);
  await expect(rows(4), "blank", "ok", /"price" 4%/);
  await expect(rows(40), "blank", "look", /"price" 40%/);
  await expect(rows(10), "blank", "look", /you need/, { columns: ["price"] });
  await expect(rows(40), "blank", "stop", /you need/, { columns: ["price"] });
});

test("hidden gaps", async () => {
  await expect(table("id,x", range(50, (i) => `${i},${i % 10 ? wave(i) : "N/A"}`)), "hidden", "look", /n\/a, 5 times/);
  await expect(table("id,temp", range(50, (i) => `${i},${i % 10 ? wave(i) : -999}`)), "hidden", "look", /-999/);
  await expect(table("id,temp", range(80, (i) => `${i},${-110 + i}`)), "hidden", "ok");
  await expect(table("id,change", range(80, (i) => `${i},${(i % 7) - 3}`)), "hidden", "ok");
  await expect(table("id,country", range(60, (i) => `${i},${["NA", "PL", "TR", "DE", "FR", "ES"][i % 6]}`)), "hidden", "ok", /real answer/);
  await expect(table("id,topping", range(60, (i) => `${i},${["None", "Cheese"][i % 2]}`)), "hidden", "ok", /real answer/);
});

test("gaps piled up in one place", async () => {
  await expect(table("city,x", range(300, (i) => `${["Hel", "Reda", "Puck"][i % 3]},${i % 3 === 1 ? "" : wave(i)}`)), "where", "look", /"Reda"/);
  await expect(table("city,x", range(300, (i) => `${["Hel", "Reda", "Puck"][i % 3]},${i % 7 === 1 ? "" : wave(i)}`)), "where", "ok");
});

test("copies", async () => {
  const rows = range(100, (i) => `${i},${wave(i)},a${i}`);
  await expect(table("id,x,y", rows), "copies", "ok");
  await expect(table("id,x,y", [...rows, rows[3], rows[4]]), "copies", "look", /2 rows are exact copies.*Lines: 102, 103/);
  await expect(table("color,size", range(100, (i) => `${["red", "blue"][i % 2]},${i % 3}`)), "copies", "look");
});

test("same id, different information", async () => {
  const rows = range(100, (i) => `${i},name${i}`);
  await expect(table("id,name", rows), "same-id", "ok");
  await expect(table("id,name", [...rows, "5,other"]), "same-id", "look", /1 value in "id"/);
  await expect(table("id,name", [...rows, rows[5]]), "same-id", "ok");
  await expect(table("id,day,x", range(100, (i) => `${i % 10},${day(Math.floor(i / 10))},${wave(i)}`)), "same-id", "unknown");
});

test("impossible values", async () => {
  await expect(table("id,age", range(50, (i) => `${i},${20 + (i % 40)}`)), "impossible", "ok");
  await expect(table("id,age", [...range(50, (i) => `${i},${20 + (i % 40)}`), "51,-3"]), "impossible", "look", /1 row in "age" can not be a real age. Lines: 52/);
  await expect(table("id,price", [...range(50, (i) => `${i},${i + 1}`), "51,-3"]), "impossible", "look", /below zero/);
  await expect(table("id,price_change", range(50, (i) => `${i},${i - 25}`)), "impossible", "unknown");
  await expect(table("start_date,end_date", [...range(40, (i) => `${day(i)},${day(i + 2)}`), "2024-03-05,2024-03-01"]), "impossible", "look", /end before they start/);
});

test("mixed formats", async () => {
  await expect(table("date,x", range(40, (i) => `${i % 4 ? day(i) : day(i).split("-").reverse().join("/")},1`)), "mixed", "look", /2 ways/);
  await expect(table("date,x", ["25/03/2024,1", "26/03/2024,1", "03/27/2024,1", "03/28/2024,1", "24/03/2024,1"]), "mixed", "look", /day first and month first/);
  await expect(table("id;x", range(40, (i) => `${i};${i % 4 ? `${i},25` : `${i}.25`}`)), "mixed", "look", /comma and a dot/);
  await expect(table("id,w", range(40, (i) => `${i},${i % 4 ? `${i} kg` : `${i} lb`}`)), "mixed", "look", /kg \(30\), lb \(10\)/);
  await expect(table("id,w", range(40, (i) => `${i},${i + 1} kg`)), "mixed", "ok");
  await expect(table("id,x", [...range(40, (i) => `${i},${wave(i)}`), "41,lots"]), "mixed", "look", /1 cell is text, on line 42/);
});

test("spelling", async () => {
  await expect(table("city,x", range(60, (i) => `${["Gdansk", "Gdańsk", "GDANSK ", "Sopot"][i % 4]},1`)), "spelling", "look", /1 value written in more than one way/);
  await expect(table("city,x", range(60, (i) => `${["Gdynia", "Gdańsk", "Sopot"][i % 3]},1`)), "spelling", "ok");
  await expect(table("grade,x", range(60, (i) => `${["A", "A+", "A-"][i % 3]},1`)), "spelling", "ok");
});

test("one odd sign is not enough, two are", async () => {
  const steps = range(18, (i) => 80 + i * i);
  const odd = (n) => table("id,glucose,weight_kg", range(n, (i) => `${i},${steps[(i * 7 + (i >> 5)) % 18]},${wave(i)}`));
  await expect(odd(5003), "few-values", "ok", /On its own/);
  await expect(odd(5000), "few-values", "look", /18 different values/);
  await expect(odd(5000), "too-neat", "look", /exactly 5,000 rows/);
  await expect(table("id,rating", range(5000, (i) => `${i},${(i % 9) * 10}`)), "few-values", "ok", /as many/);
});

test("level jumps in the middle", async () => {
  const rows = (up) => table("id,sugar,weight", range(4000, (i) => `${i},${(Number(wave(i)) + (i >= 2000 ? up : 0)).toFixed(2)},${wave(i + 9)}`));
  await expect(rows(30), "jump", "look", /50% of the way/);
  await expect(rows(0), "jump", "ok");
  const sorted = table("id,city,sugar", range(4000, (i) => `${i},${i < 2000 ? "Hel" : "Reda"},${(Number(wave(i)) + (i >= 2000 ? 30 : 0)).toFixed(2)}`));
  await expect(sorted, "jump", "ok");
});

test("small files do not get origin warnings", async () => {
  await expect(table("id,x", range(20, (i) => `${i},5`)), "too-neat", "unknown", /too few rows/);
});

test("what the person needs", async () => {
  const file = table("city,x", range(60, (i) => `${i % 12 ? "Gdańsk" : "Hel"},1`));
  await expect(file, "needed-column", "unknown");
  await expect(file, "needed-column", "ok", /"x"/, { columns: ["x"] });
  await expect(file, "needed-column", "stop", /price/, { lacks: "price" });
  await expect(file, "place", "ok", /55 rows/, { group: { column: "city", value: "gdansk" } });
  await expect(file, "place", "look", /Only 5 rows/, { group: { column: "city", value: "Hel" } });
  await expect(file, "place", "stop", /no row/, { group: { column: "city", value: "Warsaw' OR 1=1 --" } });
});

test("personal data", async () => {
  await expect(table("id,contact", range(20, (i) => `${i},user${i}@mail.com`)), "personal", "look", /e-mail/);
  await expect(table("first_name,x", range(20, (i) => `Anna${i},1`)), "personal", "note", /names/);
  await expect(table("first_name,x", range(20, (i) => `Anna${i},1`)), "personal", "look", /names/, { purpose: "publish" });
  await expect(table("city,x", range(20, (i) => `Hel${i},1`)), "personal", "ok");
});

test("where the file came from", async () => {
  const file = "a,b\n1,2\n3,4\n";
  await expect(file, "licence", "unknown", /file called LICENSE/, { origin: "github" });
  await expect(file, "licence", "note", /belongs to them/, { origin: "work" });
  await expect(file, "licence", "look", /belongs to them/, { origin: "work", purpose: "report" });
  await expect(file, "licence", "ok", /need no licence/, { origin: "mine" });
  await expect(file, "licence", "stop", /making money/, { origin: "official", licence: "cc-by-nc", purpose: "business" });
  await expect(file, "source", "ok", /You know/, { origin: "mine", source: { when: "2024", how: "by hand" } });
});

test("licence and purpose", async () => {
  const file = "a,b\n1,2\n";
  await expect(file, "licence", "unknown", /do not know if you are allowed/);
  await expect(file, "licence", "unknown", /own terms/, { licence: "own" });
  await expect(file, "licence", "stop", /making money/, { licence: "cc-by-nc", purpose: "business" });
  await expect(file, "licence", "ok", /name who made it/, { licence: "cc-by", purpose: "report" });
  await expect(file, "licence", "stop", /keeps all rights/, { licence: "none", purpose: "report" });
  await expect(file, "licence", "look", /not a changed copy/, { licence: "cc-by-nd", purpose: "publish" });
});

test("the main sentence takes the worst card and never hides unknowns", async () => {
  const file = table("id,date,x", range(60, (i) => `${i},${day(i)},${wave(i)}`));
  const plain = await check(file);
  assert.equal(plain.results.length, 20);
  assert.equal(plain.verdict.state, "unknown");
  assert.match(plain.verdict.text, /can not say it fits/);
  assert.match((await check(file, { purpose: "report" })).verdict.text, /checks we could do/);
  assert.match(plain.verdict.more, /could not give an answer/);
  const wrong = await check(file, { from: "2030", to: "2031" });
  assert.equal(wrong.verdict.state, "stop");
  assert.match((await check(file, { purpose: "decision" })).verdict.more, /expert/);
});

test("odd names and tiny tables do not break anything", async () => {
  const names = `"a""; DROP TABLE t; --","select","<b>","x'y"`;
  const { results } = await check(`${names}\n1,2,3,4\n5,6,7,8\n`);
  assert.equal(results.length, 20);
  assert.equal((await check("a\nx\n")).results.length, 20);
  assert.equal((await check(table("a,b", range(50, () => "N/A,")))).results.length, 20);
});

test("data every five years is not full of gaps", async () => {
  await expect(table("year,x", range(12, (i) => `${1952 + i * 5},1`)), "gaps", "ok", /every 5 years/);
  await expect(table("year,x", range(12, (i) => `${1960 + i * 5},1`)), "odd-dates", "ok");
});

test("closed on Saturdays", async () => {
  const open = range(300, (i) => day(i)).filter((d) => new Date(d).getUTCDay() !== 6);
  await expect(table("date,x", open.map((d) => `${d},1`)), "gaps", "ok", /Saturdays/);
});

test("birth dates are not a timeline", async () => {
  await expect(table("name,birth_date", range(60, (i) => `a${i},${day(i * 97, "1960-01-01")}`)), "gaps", "unknown");
});

test("dates in the column names", async () => {
  const days = range(20, (i) => `1/${i + 1}/20`);
  await expect(table(`city,${days.join(",")}`, range(5, (i) => `c${i},${days.map(() => i).join(",")}`)), "period", "ok", /2020-01-01 to 2020-01-20/);
});

test("zeros and highest values that hide something", async () => {
  await expect(table("id,pressure", range(300, (i) => `${i},${i % 30 ? 60 + (i % 41) : 0}`)), "hidden", "look", /zero may mean/);
  await expect(table("id,visits", range(300, (i) => `${i},${i % 40}`)), "hidden", "ok");
  await expect(table("id,house_value", range(1000, (i) => `${i},${i % 20 ? 100000 + i * 97 : 250001}`)), "hidden", "look", /same highest value/);
  await expect(table("id,score", range(1000, (i) => `${i},${i % 20 ? (i * 7) % 90 : 100}`)), "hidden", "ok");
});

test("postcodes are not units and tickers are not spelling mistakes", async () => {
  await expect(table("id,postcode", range(60, (i) => `${i},${i % 9}${["aa", "bb", "cd", "ef"][i % 4]}`)), "mixed", "ok");
  await expect(table("id,ticker", range(400, (n) => [n, n % 100]).map(([n, i]) => `${n},${["PUK", "PUK_", "NAN"][i] ?? String.fromCharCode(65 + (i % 26), 65 + (i % 7), 65 + (i % 5))}`)), "spelling", "ok");
});

test("a second header row is named", async () => {
  await expect(table("a,b,c,d", ["answer,answer,answer,answer", ...range(14, (i) => `${i},${i},${i},${i}`)]), "mixed", "look", /Line 2 looks like a second header/);
  const long = await check(table("a,b,c,d", ["answer,answer,answer,answer", ...range(40, (i) => `${i},${i},${i},${i}`)]));
  assert.equal(long.info.rows, 40);
  assert.match(long.info.notes[0], /more than one line/);
});

test("too little to go on is not called fine", async () => {
  const { verdict } = await check("a,b\n1,2\n");
  assert.equal(verdict.text, "There is not enough here to say.");
  assert.match(verdict.more, /where the data came from/);
});

test("only the asked group, period and column are judged", async () => {
  const rows = range(40, (i) => ["Poland", "Turkey", "Spain"].map((c) => `${c},${1980 + i},${c === "Turkey" && i < 25 ? "" : wave(i)},${i % 2 ? "" : 1}`)).flat();
  const file = table("country,year,gdp,other", rows);
  const ask = (value, more) => ({ from: "1990", to: "2015", columns: ["gdp"], group: { column: "country", value }, ...more });
  await expect(file, "period", "ok", /For "Poland" the data in "gdp" covers it/, ask("Poland"));
  await expect(file, "blank", "ok", null, ask("Poland"));
  await expect(file, "place", "ok", /26 rows/, ask("Poland"));
  await expect(file, "period", "stop", /2005 to 2019, which is 42%/, ask("Turkey"));
  await expect(file, "place", "stop", /no row/, ask("Hel"));
  await expect(file, "place", "stop", /no row in your period/, ask("Poland", { from: "2022", to: "2024" }));
});

test("a thin group with many rows a day still warns", async () => {
  await expect(table("city,date,x", range(300, (i) => `${i < 8 ? "Hel" : "Reda"},2024-01-0${(i % 3) + 1},1`)), "place", "look", /Only 8 rows/, { group: { column: "city", value: "Hel" } });
});

test("random numbers over time are noticed", async () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const file = (value) => table("country,year,score", range(10, (c) => range(50, (i) => `c${c},${1970 + i},${value(i).toFixed(2)}`)).flat());
  await expect(file(() => 10 + 90 * random()), "too-neat", "look", /like random numbers/);
  let level = 50;
  await expect(file((i) => (level = i ? level + random() * 4 - 2 : 20 + 60 * random())), "too-neat", "ok");
});

test("two digit years go to the past", async () => {
  await expect(table("date,x", range(60, (i) => `7/${(i % 28) + 1}/${62 + (i % 30)},1`)), "period", "ok", /^The data covers 1962/, { dateOrder: "month" });
});

test("small things do not shout", async () => {
  const { verdict, by } = await check(table("id,date,a,b,c,note", range(200, (i) => `${i},${day(i)},${wave(i)},${wave(i + 5)},${wave(i + 9)},${i % 4 ? "" : "seen"}`)));
  assert.equal(by.blank.state, "note");
  assert.match(verdict.text, /no problem/);
  assert.match(verdict.more, /One small thing/);
});

test("what thousands of real files taught us", async () => {
  await expect(table("year,x", [2000, 2003, 2009, 2012, 2015].map((y) => `${y},1`)), "gaps", "look", /every 3 years, but 2006 is missing/);
  await expect(table("id,age", range(100, (i) => `${i},${i * 5}`)), "impossible", "note", /months, days/);
  await expect(table("country,birth_rate,death_rate", range(60, (i) => `c${i},${20 + (i % 9)},${i % 12}`)), "impossible", "unknown");
  await expect(table("team,seed", range(68, (i) => `t${i},${i % 9 ? i % 16 : `${i % 16}a`}`)), "mixed", "ok");
  await expect(table("date,x", range(60, (i) => `${String((i % 12) + 1).padStart(2, "0")}/01/${2015 + Math.floor(i / 12)},1`)), "period", "ok", /2015-01 to 2019-12/);
  await expect(table("id,x", range(50, (i) => `${i},${i % 2 ? `${i}.123456` : `${i},5`}`).map((r) => r.replace(/^(\d+),(\d+),5$/, '$1,"$2,512345"'))), "mixed", "look", /comma and a dot/);
  await expect(table("wage index,year,city", range(300, (i) => `${wave(i)},${1960 + (i % 50)},c${i % 6}`)), "same-id", "unknown");
});

test("small files people really make", async () => {
  const money = "tarih;kategori;tutar\n01.11.2026;Yemek;45,50\n02.11.2026;yemek;30,00\n03.11.2026;Ulaşım;12,75\n05.11.2026;Yemek;-\n06.11.2026;Kira;9,00\n";
  await expect(money, "period", "ok", /2026-11-01 to 2026-11-06/);
  await expect(money, "spelling", "look", /Yemek/);
  await expect("month,sales\n2026-01,100\n2026-02,120\n2026-03,90\n2026-04,130\nTotal,440\n", "copies", "look", /Line 6 looks like a total/);
  await expect("day,temp\nMon,3\nTue,4\nWed,-1\nThu,2\nFri,80\nSat,1\n", "impossible", "look", /80 in "temp" on line 6/);
  await expect("when,x\n12/1/2026,1\n12/2/2026,2\n12/3/2026,3\n", "period", "look", /2026-12-01 to 2026-12-03.*month first, so check/);
  const { profile } = await check("city,people\nGdańsk,486 022\nGdynia,243 918\nSopot,32 276\n");
  assert.deepEqual([profile.columns[1].type, profile.columns[1].high], ["number", 486022]);
});

test("one country has one number per year", async () => {
  const rows = ["Poland", "Turkey", "Spain"].flatMap((c) => range(30, (i) => `${c},${1990 + i},${wave(i + c.length)}`));
  await expect(table("country,year,x", rows), "same-id", "ok", /one row per "year"/);
  await expect(table("country,year,x", [...rows, "Poland,2001,99"]), "same-id", "look", /the same "country" and "year" comes twice/);
  await expect(table("country,year,x", [...rows, rows[4], rows[9]]), "copies", "look", /2 rows are exact copies/);
});

test("small flaws are notes, big ones are warnings", async () => {
  const rows = (n) => table("id,city,price", range(400, (i) => `${i},c${i % 9},${i < n ? "NA" : wave(i)}`));
  await expect(rows(3), "hidden", "note", null, { columns: ["price"] });
  await expect(rows(60), "hidden", "look", null, { columns: ["price"] });
  await expect(rows(300), "blank", "stop", /"price" 75%/, { columns: ["price"] });
  await expect(table("id,city,x", range(400, (i) => `${i},${i ? ["Hel", "Reda"][i % 2] : "HEL"},1`)), "spelling", "note");
  await expect(table("year,x", range(40, (i) => `${1980 + i === 2000 ? "2e3" : 1980 + i},${i}`)), "gaps", "ok");
  await expect(table("date,x", range(350, (i) => `${day(i)},1`)), "period", "note", /96%/, { from: "2024", to: "2024" });
});

test("data on both sides of the period is not data in the period", async () => {
  await expect(table("year,x", ["1890,1", "1891,2", "1892,3", "1893,3", "2026,4"]), "period", "stop", /nothing falls/, { from: "1918", to: "2025" });
  await expect(table("year,x", range(8, (i) => `${1950 + i * 10},1`)), "period", "ok", null, { from: "1995", to: "2019" });
});

test("quarters, and years kept in the column names", async () => {
  const quarters = range(40, (i) => `${2015 + Math.floor(i / 4)}Q${(i % 4) + 1},${i * 3}`);
  await expect(table("quarter,n", quarters), "period", "ok", /2015 Q1 to 2024 Q4/);
  await expect(table("quarter,n", quarters), "gaps", "ok", /every quarter/);
  await expect(table("quarter,n", quarters), "period", "ok", null, { from: "2016", to: "2024" });
  await expect(table("quarter,n", quarters), "period", "stop", null, { from: "2000", to: "2016" });
  await expect(table("quarter,n", quarters.filter((_, i) => i < 10 || i > 16)), "gaps", "look", /2017 Q3 to 2019 Q1/);
  await expect(table("day,n", range(40, (i) => `${2015 + Math.floor(i / 4)}-${["03-31", "06-30", "09-30", "12-31"][i % 4]},${i}`)), "gaps", "ok", /every quarter/);
  const wide = table(`country,${range(30, (i) => 1990 + i).join(",")}`, range(30, (i) => `c${i},${range(30, (k) => k * i).join(",")}`));
  await expect(wide, "period", "ok", null, { from: "2000", to: "2010" });
  await expect(wide, "period", "stop", /in the column names/, { from: "1950", to: "1995" });
});

test("missing hours are found inside days that look full", async () => {
  const hour = (i) => `${day(Math.floor(i / 24))} ${String(i % 24).padStart(2, "0")}:00`;
  const all = range(24 * 40, (i) => ["Oliwa", "Orłowo"].map((s) => `${s},${hour(i)},${wave(i)}`)).flat();
  await expect(table("station,hour,pm10", all), "gaps", "ok", /every hour/);
  await expect(table("station,hour,pm10", all.filter((r, i) => !(r.startsWith("Oliwa") && i % 61 === 0))), "gaps", "note", /hours are missing .*"Oliwa"/);
  await expect(table("station,hour,pm10", all.filter((r, i) => i % 7)), "gaps", "look", /hours are missing/);
  await expect(table("hour,pm10", range(24 * 40, (i) => `${hour(i)},${wave(i)}`).filter((_, i) => i % 50)), "gaps", "note", /hours are missing\./);
  const orders = range(24 * 40, (i) => `${hour(i).slice(0, -2)}${String((i * 7) % 60).padStart(2, "0")},${wave(i)}`).filter((_, i) => i % 9);
  await expect(table("ordered_at,total", orders), "gaps", "ok", /every day/);
});

test("numbers written the Polish and Turkish way", async () => {
  const read = async (cells) => {
    const { profile } = await check(table("day;reading", cells.map((v, i) => `${day(i)};${v}`)), {}, "test.csv", { delimiter: ";" });
    const { type, low, high } = profile.columns[1];
    return [type, low, high];
  };
  const cells = (make) => range(40, (i) => make(500 + i));
  assert.deepEqual(await read(cells((n) => `${n},50 zł`)), ["number", 500.5, 539.5]);
  assert.deepEqual(await read(cells((n) => `1.${n},50`)), ["number", 1500.5, 1539.5]);
  assert.deepEqual(await read(cells((n) => `1 ${n},50`)), ["number", 1500.5, 1539.5]);
  assert.deepEqual(await read(cells((n) => (n % 2 ? `1.${n},50 TL` : `1.${n} TL`))), ["number", 1500, 1539.5]);
  assert.deepEqual(await read(cells((n) => `%${n},5`)), ["number", 500.5, 539.5]);
  assert.deepEqual(await read(cells((n) => `-₺${n},50`)), ["number", -539.5, -500.5]);
  assert.deepEqual(await read(cells((n) => `\u2212${n}.5`)), ["number", -539.5, -500.5]);
  assert.deepEqual(await read(cells((n) => `$1,${n}`)), ["number", 1500, 1539]);
  assert.deepEqual(await read(cells((n) => `1,${n}.50`)), ["number", 1500.5, 1539.5]);
  const humidity = (odd) => table("day;humidity", range(120, (i) => `${day(i)};${i === 50 ? odd : `${40 + (i % 40)} %`}`));
  await expect(humidity("55,5 %"), "impossible", "ok");
  await expect(humidity("155,5 %"), "impossible", "look", /can not be a real humidity/);
});

test("month names in Polish and Turkish", async () => {
  const names = {
    pl: ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"],
    short: ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"],
    tr: ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"],
    capitals: ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"],
    en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"],
  };
  const file = (words, end = "") => table("date,x", range(366, (i) => `${Number(day(i).slice(8))} ${words[Number(day(i).slice(5, 7)) - 1]} 2024${end},${wave(i)}`));
  for (const words of [...Object.values(names), names.tr.map((n) => n.normalize("NFD"))]) {
    await expect(file(words), "period", "ok", /2024-01-01 to 2024-12-31/);
    await expect(file(words), "gaps", "ok", /every day/);
  }
  await expect(file(names.pl, " r."), "period", "ok", /2024-01-01 to 2024-12-31/);
  await expect(table("ay,x", range(36, (i) => `${names.tr[i % 12]} ${2021 + Math.floor(i / 12)},${i}`)), "gaps", "ok", /every month/);
  const { profile } = await check(table("model,x", range(40, (i) => `Astra ${1990 + i},${i}`)));
  assert.equal(profile.columns[0].type, "text");
});
