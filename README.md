# FireFamilyPlus Pro V3

A local, browser-based research prototype for RAWS weather, NFDRS, and fire-occurrence analysis.

## Run locally

On Windows, double-click `Start.bat`. On Linux or macOS, run:

```bash
python3 app/server.py
```

Then open <http://127.0.0.1:8777/>.

## Workflow

1. Select one or more stations from the map or 1,956-station catalog.
2. Select historical years, seasonal dates, and an NFDRS2016 fuel model.
3. Load the working set; public FEMS weather and NFDRS data are retrieved automatically.
4. Choose an analysis. Fire records load after confirming an association center and radius.

## Included

- Map and catalog station selection with weighted complete-day SIGs
- Climatology, breakpoints, daily/hourly reports, winds, and Event Locators
- NFDRS4 instantaneous SC/ERC/BI/IC calculator for fuel models V–Z
- PocketCard builder, Weibull Term analysis, projections, and exports
- FPA FOD fire associations, summaries, regression, and fire-business candidates
- JavaScript and Python regression tests

## Important limitation

V3 is not yet a certified, numerically exact replacement for desktop FireFamilyPlus. It uses FEMS-calculated time series and an independent browser implementation of many reports. See `README_FIRST.txt` and `TEST_RESULTS.txt` for the validation boundary.

This Git-ready edition omits the large legacy desktop source, installer, and PDF job-aid collection so the repository can be uploaded through GitHub's web interface.
