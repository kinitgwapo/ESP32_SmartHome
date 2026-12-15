# Grafana servo control

The living-room S3 reports its commanded PWM target and MQTT subscription status
alongside each sensor sample. The dashboard combines a bounded InfluxDB query
with the shared Grafana Live subscription. No position sensor is installed:
**Locked target / Unlocked target describes the software target, not a measured
door or shaft position.**

## Use the control

1. Sign in to Grafana with the authorized Admin account and open Smart Home Monitoring.
2. Check that Door & alerts shows a fresh report and **MQTT ready**.
3. With the unloaded servo visible, click **Unlock for 5 seconds** once.
4. Observe the arm and the fresh target reports. The firmware returns to its
   resting target after the five-second hold; physical travel takes additional time.

The button disables for stale reports, a disconnected MQTT subscription, an
unlocked target, a pending request, or an eight-second click cooldown. Reports
expire after ten seconds. A failed or timed-out command is never retried
automatically. Check the reported state before trying again.

The private bench firmware currently uses 1000/2500 microsecond targets. The
2500-microsecond endpoint has not been physically measured or validated; earlier
observed movement/return evidence applies to 1000/1500 microseconds. See
[servo calibration](SERVO_CALIBRATION.md) before attaching a mechanism.

## Server-side connection

- Grafana data source: `bca152-servo-control`, Infinity with the backend parser.
- EMQX Deployment App ID and App Secret are saved in Grafana's data-source
  configuration; the secret uses its encrypted secure credential store.
- The allowed host is the deployment's HTTPS API on port 8443.
- The manual button calls Grafana's same-origin `/api/ds/query` route. Grafana
  supplies the EMQX credentials on the server. Dashboard JSON contains neither
  the App Secret nor a Grafana service-account token.
- The request publishes exactly `UNLOCK`, QoS 1, **retain false**, to the
  living-room command topic. Rendering, timers and SQL refreshes never publish.
- Human Viewer and Editor grants were removed from this dedicated data source.
  The button additionally checks the operator's data-source write permission.
  Existing Grafana-managed service-account grants remain; they were not changed.
- An EMQX publish response confirms broker acceptance, not physical movement.
  No-matching-subscriber responses are shown as failures.

The temperature alert remains paused. Unlock does not enable the alert or change
notification settings. Rotate/revoke temporary review credentials when review
ends; firmware transport credentials require a separate deployment plan.

## Verification checkpoint: December 15, 2026

- S3 native build and COM10 upload passed; flashed data hash verified.
- Wi-Fi initially could not find its saved AP. After the user enabled the network,
  InfluxDB accepted records and Grafana Live resumed without another upload.
- A 185-second observation received 179 distinct Live samples on one connection,
  with six skipped Live sequences and no restart or transport error observed.
  Maximum observed arrival spacing was 3368 ms; this is not end-to-end latency.
- InfluxDB retained all 185 consecutive samples, sequences 380 through 564,
  with no sequence gap. Its drop counter stayed at 290 from the earlier offline
  period. All those samples reported servo ready and MQTT ready.
- Fourteen SQL checks produced 1319 matching stored/Live comparisons, including
  repeated records across overlapping queries; no field mismatch was found.
- Both real ECharts history renderers passed 358 live-window checks during that
  observation. An isolated ten-minute simulation passed 600 samples and 120
  SQL replacements for both histories.
- A Grafana backend publish to an unused diagnostics topic reached a temporary
  MQTT subscriber with the exact payload and retain false. This test sent no
  actuator command. The actual Grafana button still needs a user-observed
  movement/return test at the current private pulse settings.
- DHT11 readings in this observation were invalid. Current temperature/humidity
  validation and the remaining bathroom/bedroom physical tests are outstanding.

The full four-node lab run, sensor-change tests, deliberate MQTT/Wi-Fi recovery,
and alert firing/recovery remain in [the lab checkpoint](LAB_CHECKPOINT.md).
