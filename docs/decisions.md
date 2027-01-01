# Decisions

What was chosen while building, and why. Newest at the end.

## Product

1. **The front page is the chart.** Donations through the lunar cycle hang from the top edge, as the bars of the logo do. Its numbers are computed from the sample by `scripts/front-data.mjs`.
2. **The sample is about visits, not donations.** A village that never donates would not exist in a table of donations. In a table of visits it has thousands of rows and 0 ml.
3. **Filters leave their own chart alone.** After a click on Brașov, the village chart still shows every village with Brașov in red, so the next click is possible. All the others filter.
4. **"where" belongs to one figure, a click belongs to the whole report.** The sentence shows the first and the strip at the top shows the second.
5. **Links carry columns and chart types, never filter values.** A filter such as "client is ..." is data.
6. **The full export holds only the columns its charts use.** The menu names them and gives the size before saving.
7. **The summarized export has no filters, and merges groups with fewer than 5 rows into Others.** If Others still has fewer than 5, the next smallest group joins it. Smallest and largest values come from single rows, and the menu says so.
8. **Red is for data.** The logo is red on the front page and on brand pieces, and ink in the working screen.

## Reading files

9. **When day and month can be swapped, the page asks.** The same for a column such as `1.234`, when nothing in the file tells thousands from decimals.
10. **Total rows are left out, and named with their line.** One click counts them again.
11. **A value that cannot be read never becomes zero.** It is left out, counted and listed with its line.
12. **Numbers are integers with a decimal scale.** Sums are exact. A column that does not fit, above 4 × 10^18 after scaling, becomes floating point.
13. **Excel numbers are read with 15 digits,** which is what Excel shows. `80.18000000000001` in the file is 80.18.
14. **A workbook opens on its first sheet with a table,** so that a cover page is not mistaken for the data. Every sheet is one click away.
15. **Parquet has its own reader.** The Blood package adds up and filters, but does not hand out rows. Lists and nested columns are left out by name. Brotli and LZ4 get a clear error.

## Engineering

16. **Every format becomes delimited text first,** so there is one path that types, counts and rejects.
17. **No chart library.** Each chart is a function that returns SVG, with one clock for the motion.
18. **The exported page carries the same engine** and a compact copy of the columns. Its security policy allows no request at all.
19. **DuckDB is the judge.** Random tables and questions are answered by both, in CSV and Parquet.
20. **The engine takes no imports.** The build fails if the WebAssembly module asks the host for anything.
21. **The time limit of the motion is tested with a clock turned by hand,** because a busy machine would otherwise be what is measured.

## Later

22. **Three example files sit next to the sample, one per format.** They are real files, fetched from the site only when asked for, and can be saved and dropped by hand. Each shows what its format brings: a cover page and a total row in Excel, decimal commas and an old encoding in CSV, two million rows in Parquet. `scripts/examples.mjs` invents them at build time, so the repository holds no data files, and the offline copy leaves them out because of their size.
