import struct
import datetime
import gzip
import io
import json
import zipfile
from pathlib import Path

import openpyxl
import pyarrow as pa
import pyarrow.parquet as pq
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen import canvas

HERE = Path(__file__).parent / "files"


def save(name, content):
    data = content if isinstance(content, bytes) else content.encode("utf-8")
    (HERE / name).write_bytes(data)


def excel(name, sheets):
    book = openpyxl.Workbook()
    book.remove(book.active)
    for title, rows in sheets.items():
        sheet = book.create_sheet(title)
        for row in rows:
            sheet.append(row)
    book.save(HERE / name)


def text_files():
    save("simple.csv", "id,city,price\n1,Gdynia,10\n2,Sopot,20\n")
    save("empty.csv", "")
    save("only_spaces.csv", "  \n\n \n")
    save("only_header.csv", "id,city,price\n")
    save("no_header.csv", "1,2024-01-01,10.5\n2,2024-01-02,11.5\n3,2024-01-03,12.5\n")
    save("title_lines.csv", "Sales report 2024\nmade by the office\n\nid,city,price\n1,Gdynia,10\n2,Sopot,20\n")
    save("semicolon.csv", "city;price\nGdynia;3,14\nSopot;2,50\nGdańsk;1,99\n")
    save("tabs.tsv", "id\tcity\n1\tGdynia\n2\tSopot\n")
    save("polish_1250.csv", "city,name\nGdańsk,Łukasz\nŁódź,Żaneta\n".encode("cp1250"))
    save("turkish_1254.csv", "city,name\nİstanbul,Işık\nMuğla,Şule\n".encode("cp1254"))
    save("utf8_bom.csv", b"\xef\xbb\xbfid,city\n1,Gdynia\n")
    save("utf16.csv", "id,city\n1,Gdańsk\n".encode("utf-16"))
    save("utf16_no_bom.csv", "id,city\n1,Gdynia\n2,Sopot\n".encode("utf-16-le"))
    save("quotes.csv", 'id,note,city\n1,"one, two",Gdynia\n2,"first line\nsecond line",Sopot\n3,"he said ""hi""",Hel\n')
    save("inch_mark.csv", 'id,size,city\n1,5" pipe,Gdynia\n2,6" pipe,Sopot\n')
    save("open_quote.csv", 'id,note\n1,"never closed\n2,fine\n3,fine\n')
    save("uneven.csv", "id,city,price\n1,Gdynia,10\n2,Sopot\n3,Hel,30,extra\n4,Reda,40,\n5,Rumia,50\n")
    save("same_names.csv", "price,price,,Price\n1,2,3,4\n")
    save("windows_lines.csv", "id,city\r\n1,Gdynia\r\n2,Sopot\r\n")
    save("old_mac_lines.csv", "id,city\r1,Gdynia\r2,Sopot\r")
    save("one_column.csv", "city\nGdynia\n\nSopot\n")
    save("year_columns.csv", "country,2020,2021,2022\nPoland,1,2,3\nTurkey,4,5,6\n")
    save("zeros.csv", "code,big\n00123,12345678901234567890\n00456,1\n")
    save("formula_text.csv", 'name,note\n"=HYPERLINK(""http://x"")",a\n')
    save("bad_names.csv", '"<img src=x onerror=alert(1)>","a""; DROP TABLE data; --"\n1,2\n')
    save("two_ways.csv", "a;b,c;d\n1;2,3;4\n5;6,7;8\n")
    save("web_page.csv", "<!DOCTYPE html><html><body>Please log in</body></html>")
    save("no_last_newline.csv", "id,city\n1,Gdynia\n2,Sopot")
    save("too_wide.csv", ",".join(f"c{i}" for i in range(2100)) + "\n" + ",".join("1" * 2100) + "\n")
    save("simple.csv.gz", gzip.compress(b"id,city\n1,Gdynia\n"))
    save("broken.csv.gz", gzip.compress(b"id,city\n1,Gdynia\n" * 500)[:40])
    late = "id,city\n" + "".join(f"{i},Gdynia\n" for i in range(400000)) + "9,Gda\u0144sk\n"
    save("late_polish.csv.gz", gzip.compress(late.encode("cp1250")))


def json_files():
    save("list.json", json.dumps([{"id": 1, "city": "Gdynia"}, {"id": 2, "price": 5}]))
    save("inside.json", json.dumps({"meta": {"page": 1}, "results": [{"id": 1}, {"id": 2}]}))
    save("with_source.json", json.dumps({"source": "City office (ODbL)", "year": 2025, "empty": "", "places": [{"id": 1}, {"id": 2}]}))
    save("inner_list.json", json.dumps({"records": [
        {"no": 1, "day": "2024-01-02", "rates": [{"code": "USD", "mid": 3.9}, {"code": "EUR", "mid": 4.3, "no": 7}]},
        {"no": 2, "day": "2024-01-03", "rates": []},
        {"no": 3, "day": "2024-01-04", "rates": [{"code": "USD", "mid": 4.0}]},
    ]}))
    save("lines.jsonl", '{"id": 1}\n{"id": 2}\nnot json\n{"id": 3}\n')
    save("nested.json", json.dumps([{"id": 1, "place": {"city": "Hel"}}]))
    save("big_number.json", '[{"id": 12345678901234567890}, {"id": 0.1}]')
    save("proto.json", '[{"__proto__": "x", "constructor": "y", "id": 1}]')
    save("broken.json", '{"id": 1, "city": ')
    save("empty_object.json", "[{}]")
    save("null.json", '[{"id": null, "ok": false, "n": 0}]')


def excel_files():
    day = datetime.datetime(2024, 5, 1)
    excel("one_sheet.xlsx", {"Sheet1": [["id", "day", "price"], [1, day, 2.5], [2, day, None]]})
    excel("two_sheets.xlsx", {"Notes": [["read me"]], "Data": [["id", "city"], [1, "Hel"]]})
    excel("excel_title.xlsx", {"Sheet1": [["Report 2024"], [], ["id", "city", "price"], [1, "Hel", 3], [2, "Reda", 4]]})
    excel("excel_error.xlsx", {"Sheet1": [["id", "sum"], [1, "#REF!"], [2, 5]]})
    excel("excel_empty.xlsx", {"Sheet1": []})
    (HERE / "excel_as.csv").write_bytes((HERE / "one_sheet.xlsx").read_bytes())
    save("old_excel.xls", bytes.fromhex("d0cf11e0a1b11ae1") + b"\0" * 600)
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w") as z:
        z.writestr("a.csv", "id\n1\n")
    save("files.zip", box.getvalue())
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("__MACOSX/._big.csv", "x" * 9000)
        z.writestr("readme.txt", "hello " * 500)
        z.writestr("data/small.csv", "id,city\n1,Hel\n")
        z.writestr("data/big.csv", "id,city\n" + "".join(f"{i},Reda\n" for i in range(50)))
    save("many.zip", box.getvalue())
    inner = box.getvalue()
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w") as z:
        z.writestr("picture.png", b"x")
    save("no_data.zip", box.getvalue())
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("bomb.csv", b"1,2\n" * 170_000_000)
    save("bomb.zip", box.getvalue())
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w") as z:
        z.writestr("a.csv", "id,city\n1,Hel\n")
    raw = box.getvalue()
    at = raw.index(b"PK\x01\x02")
    head = bytearray(raw[at:at + 46])
    extra = struct.pack("<HHQQ", 1, 16, 14, 14)
    head[20:28] = b"\xff" * 8
    head[30:32] = struct.pack("<H", len(extra))
    end = bytearray(raw[raw.index(b"PK\x05\x06"):])
    end[12:16] = struct.pack("<L", 46 + 5 + len(extra))
    save("zip64.zip", raw[:at] + bytes(head) + b"a.csv" + extra + bytes(end))
    save("by_key.json", json.dumps({f"k{i}": {"name": f"n{i}", "size": i} for i in range(6)}))
    box = io.BytesIO()
    with zipfile.ZipFile(box, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml", b" " * 200_000_000)
    save("zip_bomb.xlsx", box.getvalue())
    book = openpyxl.Workbook()
    book.active["XFD1"] = "far"
    book.active["A900000"] = "low"
    book.save(HERE / "far_cells.xlsx")
    save("cut_off.xlsx", (HERE / "one_sheet.xlsx").read_bytes()[:900])


def parquet_files():
    table = pa.table({
        "id": pa.array([1, 2], pa.int64()),
        "big": pa.array([9007199254740993, 2], pa.int64()),
        "day": pa.array([datetime.date(2024, 5, 1), None]),
        "place": pa.array([{"city": "Hel"}, {"city": "Reda"}]),
    })
    for kind in ["snappy", "gzip", "zstd"]:
        pq.write_table(table, HERE / f"{kind}.parquet", compression=kind)
    pq.write_table(table.slice(0, 0), HERE / "no_rows.parquet")
    save("broken.parquet", (HERE / "snappy.parquet").read_bytes()[:200])


def pdf_files():
    def make(pages):
        box = io.BytesIO()
        page = canvas.Canvas(box)
        for text in pages:
            if text:
                page.drawString(60, 700, text)
            page.showPage()
        page.save()
        return box.getvalue()

    words = "Valid from 1 January 2026. Tickets and discounts for students."
    save("text.pdf", make([words, words]))
    save("half_scan.pdf", make([words, "", ""]))
    save("scan.pdf", make(["", ""]))
    save("cut.pdf", make([words])[:300])
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(make([words]))))
    writer.encrypt("secret")
    box = io.BytesIO()
    writer.write(box)
    save("locked.pdf", box.getvalue())


def other_files():
    save("photo.png", bytes.fromhex("89504e470d0a1a0a") + b"\0" * 50)
    save("base.sqlite", b"SQLite format 3\0" + b"\0" * 100)
    save("random.bin", bytes(range(256)) * 20)
    save("random_no_zero.csv", bytes(range(1, 256)) * 20)


if __name__ == "__main__":
    HERE.mkdir(exist_ok=True)
    text_files()
    json_files()
    excel_files()
    parquet_files()
    pdf_files()
    other_files()
