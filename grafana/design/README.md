# Approved gradient design

This design replaces the split native Stat bars with a single continuous room
surface, side-by-side temperature/humidity, Lucide icons and a compact data
freshness label. The door panel has its own amber/slate gradient and icon-led
status lines. Shared dashboard-scoped styles also tint the history, motion and
light panels. Native charts and their inspected queries remain in place.

Requires the official **Business Text** plugin, ID
`marcusolsson-dynamictext-panel`, from the Grafana catalog. It is free and
published by Grafana Labs. The current service account has Editor access but
does not have plugin installation permissions. Do not publish the prepared
dashboard until the plugin is installed: missing-plugin panels cannot render.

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
two panel scripts passed JavaScript syntax checks. Visual matching remains
pending plugin installation and real rendering.

Before replacing the live dashboard, validate its 11 SQL targets, compare the
live version against the saved baseline, and preserve a rollback export. After
publication inspect the real Grafana render at desktop and narrower widths.
