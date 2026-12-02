# FireFamilyPlus Pro V3-GIT

Standalone GitHub Pages edition of the supplied V3 research prototype. Open the app at https://shaynegeo.github.io/FFPP/ after publishing this package.

## Publish

1. Extract the ZIP. Upload its contents directly into the root of the FFPP repository (not into a containing folder). Replace existing files when prompted; keep the existing Git repository and history. The root `index.html` is essential. Include `.nojekyll` if possible (GitHub web upload may hide dotfiles; the root index still works without it).
2. Commit to `main`. In Settings > Pages, select Deploy from a branch, `main`, `/(root)`. Do not select `/docs`.
3. After Pages reports a successful deployment, open https://shaynegeo.github.io/FFPP/ and hard-refresh (Ctrl+F5).

No Python, Start.bat, server.py, or local installation is required for this web edition. The station catalog is bundled, and the V3 analytical tools execute in the browser. Select stations, reference years, seasonal dates and fuel model, then load the working set. Fire associations require an area selection.

## Live data and CORS

This edition requests the same public FEMS daily and hourly endpoints and USDA FPA FOD ArcGIS endpoint used by V3. Requests are chunked and limited to four concurrent transfers; FEMS chunks are cached for the browser session (up to 24 hours historical, 30 minutes recent). Only selected years are requested for the initial daily working set. Empty source responses are not interpreted as zero values; malformed data and incomplete fire pages stop the operation. The station catalog works without those APIs.

Live CORS, upstream response schemas, and interactive operation could not be verified in the packaging environment. If a live request fails because cross-origin access is blocked, GitHub Pages cannot fix that. See `proxy/README.md` for the optional administrator-configured HTTPS relay. The relay is not deployed by this ZIP. Normal analysts need no extra settings once the administrator configures it. Do not use an anonymous third-party CORS proxy.

## Scientific boundary

The original V3 interface, statistics, NFDRS instantaneous calculator, PocketCard, event locator, reports, projections, fire business analysis, weighted SIG and export code are retained. The data transport is newly ported to JavaScript; the original Python disk cache and its hourly fallback request logic are not included. This is not a certified or numerically exact desktop FireFamilyPlus replacement. It uses FEMS-calculated historical NFDRS, plus V3's independent analytical implementations. See TEST_RESULTS.txt for this edition's verification.
