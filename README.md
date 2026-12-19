# Service overview

A local operations page for the 30 days in `data/service-usage.json`.

![Pulseboard overview](docs/overview.png)

The workspace also supports a light theme. Use the mode button in the
workspace navigation to switch themes. The choice is saved in the browser.

![Pulseboard light theme](docs/overview-light.png)

The landing page opens with one entry button.

![Pulseboard landing page](docs/landing.png)

## Run

Use Node.js 18 or later. No installation or accounts are needed.

```sh
npm start
```

Open http://localhost:3000. Set the `PORT` environment variable to use another port.
Run the tests with `npm test`.

## What the page shows

Enter the workspace from the landing page. Overview, Trends, Services and
Data quality share service and period filters. The default covers the full
dataset. Choose a preset or enter a custom date range.

Overview shows up to three insights and a daily error-rate chart. Services
includes health badges, sortable columns, a service search and a daily CSV
export using the current service, date and search filters.

Health is **Act now** when the selected-period error rate exceeds 5%.
It is **Watch** when the latest seven-day rate rises more than 50% over
the preceding seven days, or when selected-period data is incomplete.
Otherwise it is **OK**. A zero or unknown prior rate cannot produce a
relative change.

Cost per 1,000 requests is total cost divided by total requests, multiplied
by 1,000. It is unknown if any selected daily cost is unknown or there are
no requests.

The landing page uses the CloudFront video specified in the design brief.
It needs network access to play. A local animated landscape in lavender,
mauve and copper appears when the video is unavailable. Inter, Bubbledot and Font Awesome are loaded
from the specified CDNs. Geist Pixel Circle is bundled as the display font
fallback, with its license in `public/fonts/OFL.txt`.

The landing metrics reflect the actual dataset. The workspace uses the same
black, white and gray palette. Reduced-motion preferences disable animations
and video playback.
The headline error rate is total errors divided by total requests. The worst
service is ranked by that same rate over the displayed period. Latency shows
the highest recorded daily p95, since daily percentiles cannot be combined
into a period-wide p95.

Changes compare the last seven calendar days with the preceding seven, ending
on the selected end date. The comparison can include dates before the selected
start date. The service and latency changes compare the
same service named in the headline. Error-rate changes use percentage points
(`pp`). The insight highlights the largest relative increase in service error
rate when the earlier rate is positive.

## Data handling

`clean.js` contains the cleaning rules. The API at `/api/usage` returns cleaned
rows, summaries, cleaning counts, warnings and held records. An optional
`?service=search` filters the rows and summary. Optional `start` and `end`
parameters accept ISO dates within the source period. The API also accepts
`from` and `to` for inclusive date filtering. Cleaning counts cover
the entire source file, while the view count reflects the filters.

- The identical payments row on Oct 12 is removed once.
- Service names are trimmed and lowercased. The Oct 19 `Payments-API` row
  conflicts with the existing payments row after normalization.
- As a judgment call, the conflicting Oct 19 record is held back. Its volume
  resembles gateway traffic, but its identity cannot be verified. The first
  payments record remains, and the page warns that web-gateway has no valid
  data that day. No usage is invented for the gap.
- Null p95 values on Oct 5 and Oct 15 stay unknown. The negative search cost
  on Oct 9 becomes unknown. Unknown values are excluded from calculations
  requiring that value, and the other fields remain usable.
- The Oct 25 ledger row appears out of order. Rows are sorted by date.
- The late-month rise in search errors and latency is retained as a signal.
  Dates are consistently ISO formatted, and request and error counts are
  numeric and nonnegative.

With more time, I would add a source-data reconciliation process so conflicting
records can be verified and restored with a documented correction.
