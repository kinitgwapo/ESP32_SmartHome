# One buzzer for four rooms

The living-room ESP32-S3 switches one active buzzer on GPIO5. The three
classic boards keep sending sensor readings. The servo stays on GPIO16.

## Wire with power disconnected

Disconnect USB and external power. Read the pin diagram for the exact
transistor package before identifying base, collector and emitter.

![Buzzer driver connected to the living-room S3](assets/buzzer-wiring.svg)

| From | To |
| --- | --- |
| S3 GPIO5 | 2 kΩ resistor, then base (B) |
| Emitter (E) | S3 GND and the 5 V supply negative |
| Collector (C) | Buzzer negative |
| Buzzer positive | Regulated +5 V |

GPIO5 supplies only the base current. With a 3.3 V output and an assumed
0.8 V base drop, 2 kΩ gives about 1.25 mA. We use 10 mA as a conservative
example load for that resistor. Check the buzzer's maximum current. For
larger loads, size the resistor and driver from their datasheets. An optional
10 kΩ between base and emitter keeps the transistor off during reset.

Check the active buzzer's internal driver and protection requirements.
For an unprotected inductive load, fit a flyback diode such as a 1N4007
across the buzzer with the stripe toward +5 V and the other end at C.
Keep 5 V away from GPIO5. See [Same Sky's buzzer circuits](https://www.sameskydevices.com/blog/buzzer-basics-technologies-tones-and-driving-circuits)
and the [example transistor specifications](https://www.onsemi.com/download/data-sheet/pdf/p2n2222a-d.pdf#page=2).

## Try a simulation

1. After checking the wiring and component ratings, power up the S3.
2. As an authorized admin open **Smart Home Monitoring → Door & alerts**.
3. Wait for **S3 ready**, choose a room and press **Simulate 36 °C** once.
4. Listen for three short beeps. Check the selected room's actual temperature
   on its card. It continues to show the sensor reading.

The button uses the [server-side command connection](GRAFANA_SERVO_CONTROL.md).
The test bypasses the temperature rule and its one-minute wait. No simulated
temperature is inserted into InfluxDB. The S3 reports its output activity in
`buzzer_event` and its MQTT subscription status in `buzzer_ready`. A serial
message confirms firmware activity. Only a listener can confirm the sound.

## Configure automatic notifications

For a new stack create a [Grafana MQTT contact point](https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/integrations/configure-mqtt/)
named **BCA152 temperature buzzer** before provisioning the
[temperature rule](../grafana/high-temperature-alert.json).

- Use the broker's TLS endpoint on port 8883 and credentials stored in Grafana.
  Prefer an account that can publish only to the alarm topic.
- Use the firmware's `APP_TOPIC_NAMESPACE` followed by `/alerts/temperature`.
  Choose text, QoS 1, retain off, and disable resolved messages.
- Keep the rule title and group by folder, alert name and room. Set the message
  template to the following single line.

```gotemplate
{{ range .Alerts.Firing }}{{ if eq (index .Labels "alertname") "Smart home / temperature above 35 C" }}HOT:{{ index .Labels "room" }}{{ end }}{{ end }}
```

Grafana evaluates the [rule](../grafana/README.md#alert) even with the
dashboard closed. On a sustained high reading, the S3 makes five longer
pulses. If a room has no recent temperature it cannot supply a fresh
over-temperature reading. A simulation can still work. This classroom
prototype is unsuitable for fire detection or life safety.

## Recorded check on 15 December 2026

![Main dashboard showing the Kitchen test acknowledged by the S3](evidence/buzzer-simulation.png)

At 15:11:17 SGT, the Kitchen simulation produced event 16 in InfluxDB.
COM10 reported the following lines 1.5 seconds apart.

```text
I (942560) BUZZER: DEMO 36 C | GPIO5 | event=16
I (944060) BUZZER: OFF after 3 pulses
```

Grafana reported success for a separate contact test with an unsupported
room label. That check exercised the notification transport without driving
the buzzer. A real over-temperature event through to audible output remains
a separate physical test.
