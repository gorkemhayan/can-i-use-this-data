# Can I use this data?

It is easy to find a data file online, build something on it, and only then notice that half of the dates are missing. This page looks at the file first.

Drop a CSV, Excel, JSON, Parquet, PDF or zip file and say what you need it for. You get a plain answer with the reasons: use it, check something first, or do not use it for this.

Open it here: https://yaren-atici.github.io/can-i-use-this-data/

![The answer for the example file](images/answer.png)

## The file stays on your computer

There is no server. The browser reads the file, and nothing from it is sent anywhere. That is the main reason to use this page and not a chat tool: some files you are not allowed to upload.

## What it looks at

There are 20 checks for tables, in a few groups:

- **Time:** which dates the file really covers, missing days and hours, groups that stop early, strange dates
- **Missing values:** empty cells, and cells that look filled but mean "no value", like -999 or "n/a"
- **Consistency:** copied rows, repeated IDs, impossible values, mixed formats, two spellings of the same name
- **Origin:** who made it, and signs that numbers were typed in or made up
- **Fit:** if the columns, the period and the group you need are in the file, personal data, and where to look for the licence

If a check can not know something, it says so.

## Finding a column in your own words

You can write "air pollution" or "hava kirliliği" and the page suggests the column `pm10`. This part is machine learning. It uses word vectors from [potion-multilingual-128M](https://huggingface.co/minishlab/potion-multilingual-128M), cut from 512 MB to about 17 MB for nine languages so a browser can load it. A small ranking model on top decides the order. The code for both steps is in `tools/words`.

## How well it works

The tests use real files, and the files were not changed.

| Test | Result |
| --- | --- |
| Is the file fine, does it need a check, or should you not use it? 358 questions on 152 files from 44 public GitHub repositories, with all the questions on the page answered | 337 right (94%) |
| Files that should not be used for the question | 185 of 186 were stopped |
| Good files that got no false warning | 99 of 118 |
| Finding the right column, 4,846 questions the model did not see in training | 69% in first place, 90% in the first five |

The right answers came from a separate script with fixed rules, not from a person reading every file. Some mistakes that these files showed were fixed later, so expect a lower number on new files. The files are not in this repository because they belong to other people.

## What it can not do

- It can not prove that data is true. Finding made-up numbers is the weakest part.
- It does not know the topic. It will not tell you that a sensor is in the wrong city.
- Without your answers in the form it misses many problems, because it does not know what you need.
- The column search is best in English. In other languages it misses more, for example it did not connect "deaths" with the Italian column `deceduti`.
- For a PDF it only reads the text, not the numbers in tables and pictures.
- Files over 200 MB are too big for it.

## Security

- The page can only load its own files, and it has no accounts, cookies or keys.
- The database inside the page is locked, so it can not open an outside address.
- Text from a file is always shown as text and never as code.
- Zip and Excel files that get too big when unpacked are refused.
- The tests include broken files, a zip with a program in it and cells with code.

## Made with

JavaScript, [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm), [PDF.js](https://github.com/mozilla/pdf.js), [hyparquet](https://github.com/hyparam/hyparquet), [read-excel-file](https://gitlab.com/catamphetamine/read-excel-file) and the IBM Plex Sans font. The word list was picked with [wordfreq](https://github.com/rspeer/wordfreq). The ranking model learned from column names in [Odoo](https://github.com/odoo/odoo) translations and [TidyTuesday](https://github.com/rfordatascience/tidytuesday). The licences of everything the page loads are in `docs/vendor/LICENSES.txt`.

The code of this project is under the MIT licence.
