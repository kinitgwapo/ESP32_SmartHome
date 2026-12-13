# Smart home dashboard

Native Grafana panels for four physical ESP32 room nodes. Import
`smart-home-dashboard.json` and select the existing InfluxDB SQL data source.
This export refers to data-source UID `ag6n7vyl2sbnka`; replace that UID when
importing into another Grafana stack. No API tokens are included.

## Behavior

- Four data-status cards show whether each room has a stored sample from the
  last 30 seconds. They do not prove that every sensor or actuator works.
- Live temperature, humidity and light cards hide readings older than 30
  seconds. Live cards intentionally ignore the historical time selector.
- History uses the selected range and adapts bucket size to limit the number
  of results. Temperature/humidity use averages; motion/light use the maximum
  observed state. Short events remain visible in aggregated motion buckets.
- Explicit null markers stop lines and state bars across missing time buckets
  and after the final observed bucket. Missing data is not reported as zero.
- Both `living_room` and `livingroom` are treated as the same logical room.
  New firmware continues to write `livingroom`.
- Light labels describe a photoresistor threshold, not a lamp's ON/OFF state.
- The default view is 24 hours, refresh is 5 seconds, and timestamps display
  in Singapore time. Historical panels remain usable when boards are idle.
- Native text, stat, time-series and state-timeline panels use grayscale.
  Room names and line styles distinguish series; custom fonts/plugins are
  not required. Grafana controls the application's font and overall theme.

## Alert

`high-temperature-alert.json` is a paused Grafana alert template: the maximum
temperature received within 30 seconds exceeds 35 C for one minute. This is
a classroom demonstration threshold, not a safety alarm specification.
Before provisioning, create a Grafana folder named `BCA152 Smart home` with
UID `bca152-smart-home`, or use an existing project folder's UID in the template.
It uses room labels and accepts both living-room tag spellings.

The alert stays paused until the team is ready to test it. Publishing this
template does not establish notification delivery. Do not change existing
contact points or send messages to other people without explicit instruction.

## Verification and remaining checks

The draft panel queries were executed through the real Grafana data source
over 5-minute, 24-hour and 7-day ranges. Live queries correctly returned no
recent data while boards were inactive. The prior movement query returned
2,010 rows; the adaptive version returns a bounded set of observed buckets.
See the local sanitized `tmp/grafana-draft-verification.json` report outside
the repository for exact results.

Before marking deployment complete:

1. Publish with an Editor service account, preserving the original dashboard
   UID and checking its current version to avoid overwriting a teammate's edit.
2. Read the saved dashboard back and inspect the actual rendered panels.
3. Run all four boards and confirm status cards, live values and history update.
4. Disconnect one board; its live values must clear within 30 seconds plus
   the dashboard refresh delay and network latency.
5. Exercise motion and light, and inspect short and long history ranges.
6. Enable the alert when ready; demonstrate its firing and recovery with
   controlled readings. No physical upload, alert firing, or visual browser
   validation is proven by query execution alone.

The original dashboard export is backed up locally at
`tmp/smart-home-dashboard-backup.json`, outside this Git repository.
