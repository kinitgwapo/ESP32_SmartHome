# Four-room acceptance run

**15 December 2026 · 14:06:00 to 14:11:00 SGT (UTC+8)**

Each of the four physical boards supplied 300 consecutive readings to the
`environment` measurement. The [database extract](samples.csv) includes the
start second and excludes the end second. It contains 1,200 samples. The
measurement times come from each board. Network delivery can take longer.

| Device | Sequence | Longest gap | Temperature °C | Humidity % | Motion-high samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| kitchen-01 | 7252–7551 | 1.001 s | 30.8–31.3 | 83–84 | 5 |
| bathroom-01 | 1031–1330 | 1.001 s | 30.5–30.7 | 69.6–71 | 19 |
| bedroom-01 | 785–1084 | 1.001 s | 30.9–31.3 | 68–69 | 7 |
| livingroom-01 | 9–308 | 1.000 s | 32.3–32.8 | 82–84 | 52 |

All 1,200 rows had valid climate and light data. The four drop counters
stayed at zero. Bathroom started and ended with 47 cumulative invalid reads
from earlier operation. The other three invalid counters were zero. Motion
counts include successive high samples from a single PIR activation.

## From serial output to the dashboard

- The [serial log](serial.log) includes 103 complete Kitchen lines, 104
  Bathroom lines and 104 Bedroom lines. One incomplete Kitchen line was
  excluded. All 311 agree with InfluxDB by room and sequence for temperature,
  humidity, motion, light state and raw ADC. The first column is laptop
  capture time. USB buffering can group multiple lines at one instant.
- The S3 ran from a power brick. Six S3 lines from a separate 12:54 USB
  check appear at the end of the log. They are excluded from the 311 matches.
  All 300 S3 cloud rows in the integrated run reported the servo initialized
  and MQTT subscription ready. Those fields cannot confirm physical movement.
- The [16 browser checks](grafana.csv) span 14:10:06–14:11:26. Both time
  axes advanced. Each of the 64 displayed light values matched its room and
  sample second in InfluxDB. The [additional rows](after-run.csv) cover the
  browser checks after 14:11:00. They are excluded from the five-minute totals.
  The oldest displayed second was five seconds behind the capture second.
- The [alert evaluations](alert.csv) show the test copy entering Pending,
  Alerting and Normal for each room. We lowered the test threshold to 30 °C
  and restored it to 35 °C. The enabled main rule stayed Normal throughout.
  [Rule setup and interpretation](../../../grafana/README.md#alert).

![Four live room cards, temperature, humidity and motion](rooms.png)

![Motion and light histories at 14:11:26 and the S3 target](history.png)

## Separate light test before the run

The [light extract](light.csv) records both threshold crossings on each board.
These values are ADC counts. A 4095 reading is the ceiling of the scale.

| Room | First above, SGT | Below → above | Last above → below | Cutoff |
| --- | --- | ---: | ---: | ---: |
| Living room | 14:00:22 | 3161 → 3668 | 4095 → 2739 | 3567 |
| Bathroom | 14:00:24 | 3131 → 4019 | 4095 → 3600 | 3679 |
| Bedroom | 14:00:27 | 749 → 2527 | 2558 → 887 | 2048 |
| Kitchen | 14:00:29 | 981 → 2506 | 2632 → 963 | 2048 |

## Recheck and limitations

Run `python tests/check_evidence.py` from the repository root with Python
3.11 or newer. It checks the captured files offline. To inspect the same
window while the records are retained, select HomeMonitoring in Grafana
Explore, use SQL table mode and run the following query.

```sql
SELECT time, room, device_id, sequence, temperature, humidity, motion,
       light_raw, light, dht_valid, light_valid, dropped, invalid
FROM environment
WHERE time >= TIMESTAMP '2026-12-15 06:06:00'
  AND time <  TIMESTAMP '2026-12-15 06:11:00'
ORDER BY time, room
```

The earlier S3 gap in the climate charts extends from 14:01:14 until
14:05:52, before this run. The S3 resumed after power was connected.
That gap cannot establish recovery without a restart. Humidity differences
between boards remain visible. No reference hygrometer or calibrated light
meter was used. See the [lab checklist](../../LAB_CHECKPOINT.md) for the
remaining physical tests and media.
