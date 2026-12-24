import functools
import http.server
import io
import threading
import zipfile
from pathlib import Path

import pytest
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).parent.parent
FILES = ROOT / "tests" / "files"


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def address():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT / "docs"))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/"
    server.shutdown()


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        yield browser
        browser.close()


@pytest.fixture
def page(browser, address):
    page = browser.new_page()
    page.outside, page.problems = [], []
    page.on("request", lambda r: page.outside.append(r.url) if not r.url.startswith((address, "blob:", "data:")) else None)
    page.on("pageerror", lambda e: page.problems.append(str(e)))
    page.on("console", lambda m: page.problems.append(m.text) if m.type == "error" else None)
    page.on("dialog", lambda d: (page.problems.append("dialog"), d.dismiss()))
    page.goto(address)
    yield page
    assert page.outside == []
    assert page.problems == []
    page.close()


def drop(page, name):
    page.set_input_files("#file", FILES / name)


def result(page):
    page.wait_for_selector("#result:not([hidden])")
    return page.inner_text("#result")


def message(page, text):
    expect(page.locator("#status")).to_contain_text(text)


def test_example_button(page):
    page.click("#example")
    assert "1,288 rows and 5 columns, separated by commas" in result(page)


@pytest.mark.parametrize("name, words", [
    ("simple.csv", "2 rows and 3 columns"),
    ("simple.csv.gz", "1 row and 2 columns"),
    ("one_sheet.xlsx", "2 rows and 3 columns"),
    ("list.json", "2 rows and 3 columns"),
    ("with_source.json", "source: City office (ODbL)"),
    ("zstd.parquet", "2 rows and 4 columns"),
    ("text.pdf", "PDF with 2 pages. We could read the text on 2 of them."),
    ("half_scan.pdf", "probably a scan or a picture: page 2, 3"),
    ("scan.pdf", "We can not say anything about the content"),
    ("photo.png", "This is a picture"),
])
def test_every_kind_of_file(page, name, words):
    drop(page, name)
    assert words in result(page)


@pytest.mark.parametrize("name, words", [
    ("empty.csv", "no rows"),
    ("only_header.csv", "column names but no rows"),
    ("old_excel.xls", "old .xls"),
    ("web_page.csv", "web page"),
    ("zip_bomb.xlsx", "too big"),
    ("locked.pdf", "has a password"),
    ("cut.pdf", "damaged"),
])
def test_refused_files_say_why(page, name, words):
    drop(page, name)
    message(page, words)
    assert page.is_hidden("#result")


def test_code_in_column_names_is_only_text(page):
    drop(page, "bad_names.csv")
    text = result(page)
    assert "<img src=x onerror=alert(1)>" in text
    assert "DROP TABLE data" in text
    assert page.locator("#result img").count() == 0
    drop(page, "simple.csv")
    expect(page.locator("#result")).to_contain_text("simple.csv")


def test_changing_an_answer_reads_again(page):
    drop(page, "polish_1250.csv")
    assert "Łukasz" in result(page)
    page.select_option("select", "windows-1252")
    expect(page.locator("#result")).to_be_visible()
    expect(page.locator("#result")).not_to_contain_text("Łukasz")
    page.select_option("select", "windows-1250")
    expect(page.locator("#result")).to_contain_text("Łukasz")


def test_opening_an_inner_list(page):
    drop(page, "inner_list.json")
    assert "3 rows and 3 columns" in result(page)
    page.select_option("select", "rates")
    expect(page.locator("#result")).to_contain_text("4 rows and 5 columns")
    page.select_option("select", "")
    expect(page.locator("#result")).to_contain_text("3 rows and 3 columns")


def test_answer_follows_what_the_person_needs(page):
    page.click("#example")
    result(page)
    expect(page.locator(".verdict")).to_contain_text("Check")
    page.fill("input[placeholder^='2023 or']", "2030")
    page.keyboard.press("Tab")
    expect(page.locator(".verdict")).to_have_text("Do not use it for this.")
    page.fill("input[placeholder^='2023 or']", "march")
    page.keyboard.press("Tab")
    expect(page.locator(".wrong")).to_contain_text("Write dates like")
    page.fill("input[placeholder^='2023 or']", "")
    page.keyboard.press("Tab")
    page.get_by_label("Where did you get it?").select_option("github")
    page.click("text=could not give an answer")
    expect(page.locator(".answer")).to_contain_text("Look for a file called LICENSE")
    page.click("text=More questions")
    page.get_by_label("Licence").select_option("cc-by")
    expect(page.locator(".credit")).to_contain_text("CC BY")
    page.select_option("label:has-text('one group') select", "shop")
    expect(page.locator("label:has-text('Which one') option").first).to_be_attached()
    assert page.get_attribute("text=This result is wrong", "href").endswith("/issues/new?title=Wrong%20result")
    with page.expect_download() as saved:
        page.click("text=Save this as a text file")
    assert "Hidden gaps" in Path(saved.value.path()).read_text()


def test_choosing_a_file_inside_a_zip(page):
    drop(page, "many.zip")
    assert "50 rows and 2 columns" in result(page)
    page.select_option("select >> nth=0", "data/small.csv")
    expect(page.locator("#result")).to_contain_text("1 row and 2 columns")


def test_second_file_wins(page):
    drop(page, "late_polish.csv.gz")
    drop(page, "simple.csv")
    expect(page.locator("#result")).to_contain_text("simple.csv")
    page.wait_for_timeout(1500)
    assert "2 rows and 3 columns" in page.inner_text("#result")
    assert page.inner_text("#status") == ""


def test_phone_does_not_scroll_sideways(page):
    page.set_viewport_size({"width": 360, "height": 740})
    for name in ["bad_names.csv", "two_ways.csv", "title_lines.csv", "year_columns.csv"]:
        drop(page, name)
        expect(page.locator("#result")).to_contain_text(name)
        assert page.evaluate("document.documentElement.scrollWidth") <= 360


def test_finding_a_column_in_your_own_words(page):
    page.click("#example")
    result(page)
    find = page.get_by_label("What should be in the file?")
    names = page.locator(".ticks input").evaluate_all("all => all.map((x) => x.value)")
    find.fill(f"{names[-1]}, <b>salary</b>")
    find.press("Enter")
    groups = page.locator(".matches fieldset")
    expect(groups).to_have_count(2)
    groups.nth(0).get_by_label(names[-1], exact=True).check()
    page.locator("#needs summary", has_text="More questions").click()
    page.locator("#needs summary", has_text="Which columns").click()
    expect(page.locator(f'.ticks input[value="{names[-1]}"]')).to_be_checked()
    groups.nth(1).get_by_label("None of these").check()
    expect(page.locator(".verdict")).to_have_text("Do not use it for this.")
    expect(page.locator(".answer")).to_contain_text("not in this file: <b>salary</b>")
    find.fill("")
    find.press("Enter")
    expect(groups).to_have_count(0)
    expect(page.locator(".verdict")).not_to_have_text("Do not use it for this.")


def test_word_list_that_does_not_load(page):
    page.route("**/words/*", lambda r: r.abort())
    page.click("#example")
    result(page)
    page.get_by_label("What should be in the file?").fill("price")
    page.keyboard.press("Enter")
    expect(page.locator(".matches")).to_contain_text("Pick the columns by hand")
    page.problems.clear()


def test_other_places_only_when_the_data_does_not_fit(page):
    page.set_input_files("#file", files=[{"name": "air.csv", "mimeType": "text/csv", "buffer": "\n".join(
        ["hour,pm10"] + [f"2025-{d // 28 + 1:02}-{d % 28 + 1:02} {h:02}:00,{(d * 7 + h * 3) % 41 + h / 10}" for d in range(28) for h in range(24) if (d * 24 + h) % 97]
    ).encode()}])
    result(page)
    places = page.get_by_text("Look for other data here")
    page.get_by_label("From").fill("2025-01")
    page.get_by_label("To", exact=True).fill("2025-01-28")
    page.get_by_label("What is it for?").select_option("practice")
    expect(page.locator(".answer")).to_contain_text("hours are missing")
    expect(places).to_have_count(0)
    expect(page.get_by_role("link", name="dane.gov.pl")).to_be_hidden()
    page.click("text=Need more data?")
    expect(page.get_by_role("link", name="dane.gov.pl")).to_be_visible()
    page.get_by_label("From").fill("2020")
    page.keyboard.press("Tab")
    expect(page.locator(".verdict")).to_have_text("Do not use it for this.")
    expect(places).to_have_count(1)
    expect(page.get_by_text("Need more data?")).to_have_count(0)


def test_a_zip_with_a_program_inside(page):
    page.on("download", lambda d: page.problems.append("download"))
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w") as z:
        z.writestr("setup.exe", b"MZ" + bytes(500))
        z.writestr("run.bat", "echo hi")
        z.writestr("page.html", "<script>alert(1)</script>")
        z.writestr("prices.csv", "name,price\n<img src=x onerror=alert(1)>,1\n'); DROP TABLE t; --,2\nbread,3\n")
    page.set_input_files("#file", {"name": "data.zip", "mimeType": "application/zip", "buffer": box.getvalue()})
    text = result(page)
    assert "3 rows and 2 columns" in text and "<img src=x onerror=alert(1)>" in text
    assert "setup.exe" not in text and "run.bat" not in text
    assert page.locator("#result img, #result script").count() == 0


def test_database_can_not_go_outside(page, address):
    said = page.evaluate("""async (address) => {
      const { openDatabase, query } = await import("/engine.js");
      const engine = await openDatabase();
      const said = [];
      for (const sql of [`SELECT * FROM read_csv('${address}example.csv')`, `COPY (SELECT 1) TO '${address}x.csv'`, "SET enable_external_access = true"]) {
        said.push(await query(engine, sql).then(() => "worked", (error) => error.message));
      }
      engine.close();
      return said;
    }""", address)
    assert "disabled" in said[0] and "disabled" in said[1] and "locked" in said[2]


def test_privacy_page(page):
    page.click("text=Privacy and terms")
    expect(page.locator("h1")).to_have_text("Privacy and terms")
    page.click("text=Back to the check")
    expect(page.locator("h1")).to_have_text("Can I use this data?")
