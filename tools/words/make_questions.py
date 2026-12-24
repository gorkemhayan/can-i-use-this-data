import csv
import json
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

LANGUAGES = ["tr", "pl", "de", "es"]
OUR_OWN = re.compile(r"^(message_|activity_|create_|write_|website_message|x_|__|access_|rating_|display_name$|id$|my_activity)")
csv.field_size_limit(10**9)


def from_dictionaries(folder):
    found = {}
    for page in sorted(folder.glob("data/**/*.md")):
        meaning = {}
        for line in page.read_text(encoding="utf-8", errors="replace").split("\n"):
            cells = [c.strip().strip("`") for c in line.strip().strip("|").split("|")]
            if line.strip().startswith("|") and len(cells) >= 3 and not re.match(r":?-+", cells[0]):
                meaning.setdefault(cells[0], " ".join(cells[2:]).strip())
        for table in sorted(page.parent.glob("*.csv")):
            with open(table, encoding="utf-8-sig", errors="replace") as file:
                columns = next(csv.reader(file), [])
            if len(columns) < 5:
                continue
            for name in columns:
                ask = meaning.get(name, "")
                if 3 <= len(ask) <= 90:
                    found.setdefault((ask.lower(), name), {"ask": ask, "want": name, "cols": columns, "group": page.parent.name})
    return list(found.values())


def translations(path):
    for part in path.read_text(encoding="utf-8").split("\n\n"):
        fields = re.findall(r"field_description:(\w+)\.field_(\w+?)__(\w+)", part)
        said = {}
        for key in ("msgid", "msgstr"):
            match = re.search(rf'^{key} ((?:".*"\n?)+)', part + "\n", re.M)
            said[key] = "".join(re.findall(r'"(.*)"', match[1])) if match else ""
        if "#, fuzzy" not in part:
            for _, table, name in fields:
                yield table, name, said["msgid"], said["msgstr"]


def from_translations(folder, language, rng):
    tables = defaultdict(dict)
    owner = {}
    for path in sorted(folder.glob(f"*.{language}.po")):
        for table, name, english, text in translations(path):
            if not OUR_OWN.match(name):
                tables[table][name] = (english, text)
                owner.setdefault((table, name), path.name.split(".")[0])
    questions = []
    seen = set()
    for table, fields in sorted(tables.items()):
        if len(fields) < 8:
            continue
        times = Counter(text.lower() for _, text in fields.values())
        names = sorted(fields)
        rng.shuffle(names)
        taken = 0
        for name in names:
            english, text = fields[name]
            word = text.lower()
            if not text or word == english.lower() or times[word] > 1 or len(text) > 50 or word in seen or taken == 8:
                continue
            seen.add(word)
            taken += 1
            columns = rng.sample([n for n in names if n != name], min(24, len(names) - 1)) + [name]
            rng.shuffle(columns)
            questions.append({"ask": text, "want": name, "cols": columns, "group": owner[table, name]})
    return questions


def half(questions, rng):
    groups = sorted({q["group"] for q in questions})
    rng.shuffle(groups)
    first = set(groups[::2])
    return [q for q in questions if q["group"] in first], [q for q in questions if q["group"] not in first]


def main(dictionaries, translated, out):
    rng = random.Random(3)
    by_table = defaultdict(list)
    for question in from_dictionaries(Path(dictionaries)):
        by_table[tuple(question["cols"])].append(question)
    english = [q for group in by_table.values() for q in rng.sample(group, min(6, len(group)))]
    others = [q for language in LANGUAGES for q in from_translations(Path(translated), language, rng)]
    parts = [a + b for a, b in zip(half(english, rng), half(others, rng))]
    # only train.json may touch the weights, test.json is for the score
    for name, questions in zip(("train", "test"), parts):
        Path(out, f"{name}.json").write_text(json.dumps(questions, ensure_ascii=False), encoding="utf-8")
        print(name, len(questions))


if __name__ == "__main__":
    main(*sys.argv[1:4])
