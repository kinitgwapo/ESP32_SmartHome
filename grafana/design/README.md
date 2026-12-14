# Approved gradient design

This design replaces the split native Stat bars with a single continuous room
surface, side-by-side temperature/humidity, Lucide icons and a compact data
freshness label. The door panel has its own amber/slate gradient and icon-led
status lines. Shared dashboard-scoped styles also tint the history, motion and
light panels. Inspected SQL queries remain in place; ECharts functions handle
chart styling, room legends, Singapore timestamps, gaps and empty ranges.

Requires the official **Business Text** plugin, ID
`marcusolsson-dynamictext-panel`, and **Business Charts**, ID
`volkovlabs-echarts-panel`, from the Grafana catalog. Verified installed
versions are Business Text 6.3.1 and Business Charts 7.3.0. Seven HTML/template
panels and four ECharts panels render the approved design. Install both plugins
before importing this export into another stack.

No HTML sanitization setting is disabled. No credentials are embedded in HTML,
CSS, dashboard JSON or plugin JavaScript. Icons are embedded SVG images from
Lucide's official repository. Data values come from the existing InfluxDB source;
missing or stale measurements stay empty. The door status remains explicitly
pending physical validation, and the existing alert remains paused.

`dashboard.css` is the shared source. `build_styled_dashboard.py` reads the
current exported dashboard and writes a separate styled proposal. Native
Grafana control bars, time selectors, panel editing and navigation are retained.

The prepared export's 11 SQL targets passed against the actual data source;
all Handlebars fields matched returned columns, embedded SVGs parsed, and the
panel scripts passed JavaScript syntax checks. Chart functions were executed
against actual returned data frames, including null gaps, time bounds, positive
and negative states, and empty-data cases. Table helpers were checked against
the existing Singapore timestamps. Rebuilding an already styled export produces
stable positions instead of shifting the layout again.

Published version 48 on December 14, 2026 (Singapore time). The saved panel
configuration matched the export by readback. Actual rendered screenshots at
1800px and 1100px widths were inspected, including all four light-table rows,
room freshness labels, icons and the door footer. The paused alert state was
shown from the actual rule API. Screenshots are stored locally outside Git at
`tmp/grafana-custom-desktop.png` and `tmp/grafana-custom-narrow.png`.

Before replacing the live dashboard, validate its 11 SQL targets, compare the
live version against the saved baseline, and preserve a rollback export. After
publication inspect the real Grafana render at desktop and narrower widths.
