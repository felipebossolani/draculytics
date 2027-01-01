<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/header-dark.png">
  <img src="brand/header-light.png" alt="Draculytics">
</picture>

English · [Português](README.pt-BR.md) · [Español](README.es.md)

**Make a dashboard from a spreadsheet without uploading it.**

You have a file, a question and a meeting in ten minutes. Drop a CSV, Excel or Parquet file, and four charts are there before the first click. Click a bar and every chart filters at once.

### [Open Draculytics](https://felipebossolani.github.io/draculytics/)

[![Watch the 17 second video](media/draculytics.gif)](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

[Watch the 17 second video](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

## What it does

- **Reads ugly files.** Separators, encodings, decimal commas, currencies, percentages, titles above the header, total rows. When 01/02 can be two dates, it asks. Values it cannot read are counted and listed.
- **Asks by clicking.** *Sum of amount by month where city is Brașov.* Every underlined word is a choice.
- **Exports one HTML file** that opens offline and still filters, or a version with only summarized numbers.
- **Makes posters, prints as a report, and shares links** that hold the questions and never the data.
- **Lends you a file** if you have none: a castle's ledger in Excel, a night train in CSV, a garlic exchange in Parquet. All invented.

![The front page: a chart of donations hanging from the top edge](media/front-en.png)

![A report on one million visits, before any click](media/report-en.png)

![Every chart filtered by one village](media/filter-en.png)

## Privacy

The file never leaves your device. There is no server, account, cookie or analytics, and the page's security policy blocks requests to any other site. A [test](tests/web/privacy.test.mjs) fails if a request carries file data. After the first visit it works offline.

## Numbers

The engine is written in [Blood](https://blood-lang.org) and compiled to WebAssembly. Every build answers thousands of random questions and compares them with DuckDB. Sums of money are exact.

| Rows | Reading | Click to six new answers | Memory |
| ---: | ---: | ---: | ---: |
| 100,000 | 0.2 s | 4 ms | 19 MB |
| 1,000,000 | 1.4 s | 45 ms | 143 MB |
| 5,000,000 | 6.6 s | 213 ms | 713 MB |

Measured by the [build](https://github.com/felipebossolani/draculytics/actions) on GitHub's shared machines, engine only. In Chrome, with one million rows, a click redraws every chart in 46 ms (54 ms at worst).

Above 300 MB the page warns first. Parquet with nested lists, Brotli or LZ4 is not read, nor is .xls from before 2007.

## Build

You need Blood 0.0.29, clang 16 or later, wasm-ld and Node 22.

```sh
npm ci
npm run build
npm run examples
npm run build:web
npm run serve
```

Created by [Felipe Bossolani](https://x.com/felipebossolani) ([GitHub](https://github.com/felipebossolani)). [MIT License](LICENSE), [third-party work](THIRD-PARTY.md), [decisions](docs/decisions.md). An independent project, inspired by Metabase and not affiliated with it.

Established 1476. Under the same management.
