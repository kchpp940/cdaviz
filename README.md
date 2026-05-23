# cdaviz - Generic CSV (and data) D3.js-based Dashboard Visualizer

## About this project ##

This is a client-server D3.js-based dashboard solution for visualizing data from CSV files, and in the future other data sources (SQL RDBMS, etc.). It's based on work I did and which I feel is useful to share with the community.

For me, this came from a need to do something like supply an input CSV file (whose fields can vary) and then specify/select a few parameters, click and then see a visualization of the data. Something like Microsoft Excel's charting options but web-based (for easier use and sharing) and better performing in the visualization aspect with large datasets (Excel was real slow to process the data and render the charts (for files 10MB-200MB) - on both physical machine and a virtual machine, perhaps my hardware was not high end enough - but that's hard to come by).

What I found at the time was:

* a bunch of visualization library solutions that you had to incorporate yourself. Some built on top of D3.js, some as alternatives to D3.js. The ones built on top of D3, often had their own APIs and tweaks one had to deal with. I didn't notice any ready made solution. Many seemed like client side solutions, you had to deploy your own server component to match it if you needed one.

* Several online services that gave you options to upload CSV or call their API to visualize data. But they seemed to have restrictions, and/or were not good with speed performance in rendering large datasets (e.g. 10-300 MB CSV). These services had paid commercial options, but we always start off with free right? ;-)

* non-web based solution like Python data plotting options. But they weren't as pretty as D3, and I still had to write scripts to do the processing and chart generation, nothing nicely premade. And they're not web-based.

And so finding things a bit lacking and hard to work with, I built my own solution with server component to take in uploaded CSVs and offer a simple management interface for them (select, download back, delete). And client side visualization using native d3.js.

At the moment, what is offered is a rough slightly simplified dashboard (simplified from code I've used for work). Much could be improved like:

* better UI - I'm not a UI/UX person, so my UIs are comparatively 1990s basic.
* better file management, user account management, and authentication/security for those - for enterprise and shared user usage
* performance enhancements to better deal with really large datasets, maybe caching, as it still takes a while to load
* saving visualized output so not need to rerender, when sharing the result with others, etc. e.g. export to SVG, PNG, PDF
* visualization of data from other sources or formats (generically though, e.g. JSON, SQL/RDBMS, REST APIs, various noSQL DBs, space/tab-delimited (TSV) data, getting CSV/TSV/JSON data from URLs rather than uploads (or files local to the server) )
* add (generic) support for other visualizations/plots/charts (x/y line/scatter plots, more histograms, pie charts, etc.) besides what we currently offer (timeseries, histogram, table views)
* improve existing visualization options (timeseries, histogram, table views) - giving them more options for visualization/rendering in terms of labeling, chart sizing, colors, fonts, line/bar sizing, etc.

But it's at least a proof of concept and starting solution to work with. What I envision is a pluggable visual dashboard framework, where we have generic visualization modules and you can add which ones you need and visualize against your own dataset (ideally/generically in CSV but could be in other formats).

## Requirements and Installation ##

1. Clone this repo
2. Run `npm install` from the cloned local repo to install Node dependencies (Express, Multer, yargs, etc.)
3. Read the README file under `dashboard/lib` — there are 3rd-party client-side JS files that are not bundled with the repo and must be placed there (D3, jQuery, etc.)
4. Run `npm start` (or any of the scripts below) to start the server, then point your browser at http://localhost:8080 to get started.

## Scripts reference (everyday commands) ##

All checks live as small standalone Node scripts under `scripts/`, and the sample-file inventory is kept in `.samples-manifest.json`. `package.json` only holds short aliases — no inline logic. This keeps the scripts readable, testable, and easy to extend.

| Command | Backed by | What it does |
| --- | --- | --- |
| `npm start` | `node cdaviz.js -v -a 0.0.0.0 -p 8080` | Alias of `npm run dev`. |
| `npm run dev` | `node cdaviz.js -v -a 0.0.0.0 -p 8080` | Development mode with verbose output. |
| `npm run server` | `node cdaviz.js -a 0.0.0.0 -p 8080` | Plain server start (no `-v`), suitable for background / CI. |
| `npm run check:format` | `scripts/check-format.js` | Scans `.js`, `.htm`, `.html`, `.md` under `cdaviz.js`, `dashboard/` and the two README files. Reports files missing a trailing newline and lines indented with hard tabs. |
| `npm run check:syntax` | `scripts/check-syntax.js` | Runs `node --check` on every `.js` under `cdaviz.js` and `dashboard/`. Exits non-zero on any syntax error. |
| `npm run check:samples` | `scripts/check-samples.js` | Reads `.samples-manifest.json`, verifies each listed CSV exists in `public/uploads/`, is non-empty, and shows up in `fs.readdir` (i.e. would be returned by `GET /api/csv`). |
| `npm run check:smoke` | `scripts/check-smoke.js` | Starts the server on a throwaway port (18080), waits for it to accept connections, then hits `GET /api/csv`, `GET /dashboard/index.htm` and `GET /dashboard/csv_dashboard.htm` expecting HTTP 200 with the expected content type. Kills the server on exit. This confirms that the run entrypoint and the page routes actually work together — not just that the code parses. |
| `npm run check` | `check:format && check:syntax && check:samples && check:smoke` | Runs all four checks in sequence — the standard pre-commit / CI gate. |
| `npm test` | `npm run check` | Alias so CI / `npm test` get the same behaviour. |

Extra server arguments (`node cdaviz.js -h`):

* `-p, --port`   — server port (default `8080`)
* `-a, --address` — bind address (default `localhost`; use `0.0.0.0` to allow remote access)
* `-v, --verbose` — verbose/debugging output
* `-h, --help`   — show usage

### Typical local workflow

```bash
# 1. install deps
npm install

# 2. (once) make sure the bundled client-side libs are present
#    see dashboard/lib/README.md

# 3. verify the project baseline
npm run check

# 4. start the server
npm start
#   -> http://localhost:8080
```

## Local run, upload and page access ##

Once the server is up (`npm start`):

1. Open http://localhost:8080/ — you will be redirected to the dashboard at `/dashboard/`.
2. The main page lists every CSV currently stored in `public/uploads/`. You can:
   * **Upload** a new CSV via the form on the page (POSTs to `/api/csv`).
   * **Select** an uploaded CSV from the list to visualize it.
   * **Download** or **delete** the file from the same list.
3. After choosing a file, pick one of the views (Timeseries / Histogram / Table), fill in the required fields (time column, value column, time format, binning, etc.) and hit the render button.
4. Data is served through the API:
   * `GET  /api/csv`             — list of available CSVs
   * `POST /api/csv`             — upload a new CSV (form field `csvfile`)
   * `GET  /api/csv/:filename`   — raw CSV content
   * `DELETE /api/csv/:filename` — remove the file from `public/uploads/`

## Sample files for demo ##

The repo ships with a few sample data files in `public/uploads/`. The authoritative list lives in `.samples-manifest.json`; `npm run check:samples` reads that file and confirms every entry is present, non-empty, and discoverable by the list API.

* `bl.ocks.org-mbostock-3883245.csv` — time format `%d-%b-%y`; histogram bins min 100, max 600, bin width 10
* `bl.ocks.org-mbostock-3884955.csv` — time format `%Y%m%d`; histogram bins min 50, max 90, bin width 10
* `somewhat-big-dataset.csv` — time format: milliseconds, or ISO8601 `%Y-%m-%dT%H:%M:%S.%LZ`; histogram bins min 0, max 10, bin width 10
* `trend-data.csv` — a very small trend example for quick smoke tests

For the histogram view, set the min/max/bin values appropriately — otherwise the chart may be empty or clipped.

To add a new bundled sample: drop the CSV into `public/uploads/`, append its filename to `.samples-manifest.json`, and run `npm run check:samples` to confirm everything is wired up.

## Common failures and how to recover ##

Here are the situations that trip up new contributors most often, and the exact commands to run.

### `npm start` fails with `MODULE_NOT_FOUND`

The dependencies have not been installed. Run:

```bash
npm install
npm start
```

### `npm start` logs show `EADDRINUSE :::8080`

Port 8080 is already taken. Either stop the process holding the port, or start cdaviz on a different one:

```bash
npm run server -- -p 8081
# or, if you want verbose output too:
node cdaviz.js -v -a 0.0.0.0 -p 8081
```

Then open http://localhost:8081/.

### Browser shows a blank page or the dashboard UI is missing controls

The client-side libraries (D3, jQuery, etc.) were not copied into `dashboard/lib/`. See `dashboard/lib/README.md` for the list of files and where to obtain them. Then refresh.

### Uploaded CSV is not listed / render returns empty data

* Confirm the file actually landed in `public/uploads/` — `ls -la public/uploads/`.
* Run `npm run check:samples` — this reads `.samples-manifest.json` and reports every bundled sample file and its size; a `MISSING` line means the file was removed or never copied; a `NOT-LISTED` line means the filename in the manifest does not match what `fs.readdir` sees (so the list API won't return it either).
* Very large files (>100–200 MB) may exceed Node's `readFileSync` buffer; the server catches this and returns an empty body. For very large datasets, consider streaming (see the commented-out `createReadStream` path in `cdaviz.js`) or pre-split the CSV.

### `npm run check:syntax` fails

A `.js` file has a parse error. The script prints the offending path and the `node --check` stderr. Fix the file, then rerun:

```bash
npm run check:syntax
```

### `npm run check:format` reports `missing trailing newline` or `tab character in indentation`

`scripts/check-format.js` enforces two things on every `.js` / `.htm` / `.html` / `.md` file it scans:

* Every source file must end with a trailing newline (most editors have an "insert final newline" setting).
* No line may use a hard tab `\t` for indentation — spaces only.

The vendor minified files (`jstat.min.js`, `regression.min.js`, `jstat.js`) are excluded from the scan, so they won't show up. If you see a report, re-save the file with a trailing newline and/or convert the offending tabs to spaces, then rerun:

```bash
npm run check:format
```

### Dashboard renders but a chart is empty / clipped

* For timeseries: make sure the time format string matches the column (see the list of sample files above). Wrong format → all `NaN` dates → empty plot.
* For histogram: ensure `min` / `max` / `bin width` actually cover the range of the value column. If in doubt, pick a table view first to eyeball the numeric range.

### Remote / LAN access does not work

The default `-a localhost` binds only to loopback. Use:

```bash
npm run dev
```

which binds to `0.0.0.0`, and then visit `http://<your-machine-ip>:8080/`. You may also need to open port 8080 in your firewall.

### `npm run check:smoke` fails

The smoke test spins up the real server on port 18080 and hits it. A failure means one of:

* Port 18080 is already held by another process — free it up, or edit `scripts/check-smoke.js` to pick a different `PORT`.
* The server crashes on startup — look at `[server-stderr]` lines in the output, which mirror what you'd see in `npm start`.
* One of the three endpoints returns non-200 or the wrong body — the script prints the status and body length, which usually points straight at the problem (e.g. a missing HTML file, a broken API route).

---

The dashboard should be roughly intuitive and self explanatory to use. Or just use trial and error. Someone can write up a tutorial for it later on.
