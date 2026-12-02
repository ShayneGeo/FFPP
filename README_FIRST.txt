FireFamilyPlus Pro 3.0 — Git-ready standalone research prototype

QUICK START

Extract the complete ZIP and double-click Start.bat on Windows. The app opens
at http://127.0.0.1:8777/. On Linux/macOS, run: python3 app/server.py

Python 3.10+, curl, and internet access to USDA FEMS and FPA FOD are required.
The Windows launcher can obtain portable Python when permitted. Close its
server window to stop the app.

EASY WORKFLOW

1. Click Select stations on map, or search the 1,956-station catalog.
2. Choose reference years, season dates, and NFDRS2016 fuel model V-Z.
3. Click Load working set. Weather and NFDRS data are retrieved automatically.
4. Choose an analytical tool. For fire tools, first use Fires > Associations
   to confirm a center and radius; historical fire records then load directly.

V3 ADDS

- Interactive RAWS map selection and weighted, complete-day station SIGs.
- Data-quality reports and session user variables.
- Climatology, climatological breakpoints, season reports, daily/hourly views,
  winds, original-style multi-criterion Event Locator, and Hourly Event Locator.
- A browser port of the public-domain USFS NFDRS4 instantaneous SC/ERC/BI/IC
  equations for fuel models V, W, X, Y, and Z.
- FEMS forecast views, a printable PocketCard builder, Weibull Term analysis,
  graph/report defaults, local saved batches, and CSV/RERAP/FARSITE exports.
- Automatic FPA FOD associations, fire summaries, logistic fire analysis,
  fire-business candidates, and configurable large/multiple-fire definitions.

SCIENTIFIC BOUNDARY

V3 is materially closer to FireFamilyPlus, but it is not a certified exact
replacement. FEMS supplies the working-set NFDRS time series; V3 independently
implements reports and statistics. Its calculator ports the original
instantaneous index routine, but not the full stateful Nelson/GSI hourly model.
Fire associations use a circular FPA FOD buffer rather than the original
agency/region database, and the archive currently ends in 2024. Legacy Access
database maintenance, independent SOW/WetFlag and snow-flag editing, custom
initialization, and unattended desktop batch scheduling are not replicated.

Missing dates are never treated as zeros. Multi-station SIGs retain only dates
present for every selected station. Default fire thresholds are illustrative,
not agency recommendations. Review simulator units, time zones, elevations,
and missing-value rules before using exported weather files.

This Git-ready package intentionally omits the hundreds of files in the original
FireFamilyPlus installer, desktop source tree, and job-aid collection. It keeps
the NFDRS4 public-domain license and reference calculation source under
original/. The full archival distribution is maintained separately.

This is not an official USDA release and should not be the sole basis for
operational decisions. Complete replacement certification still requires
controlled shared-dataset comparisons against the installed desktop software
across every report and export edge case.
