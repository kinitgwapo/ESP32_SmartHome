# Control the living-room prototype servo

The S3 subscribes to a command topic on the group's EMQX broker. An MQTT client
publishes a command; the broker delivers it to the S3; the firmware changes its
PWM target and returns after five seconds. InfluxDB/Grafana monitoring remains
a separate data path. This is a lab mechanism, not a verified entrance lock.

## Connect your client

Open [MQTTX Web](https://mqttx.app/web-client) and create a new connection.
The browser uses secure WebSockets; the S3 uses native MQTT over TLS.
Both reach the same broker and topics.

| Setting | Value for this deployment |
| --- | --- |
| Name | Smart Home Control |
| Client ID | A unique value such as `bca152-manual-controller` |
| Protocol | `wss://` |
| Host | `f76822b7.ala.asia-southeast1.emqxsl.com` |
| Port | `8084` |
| Path | `/mqtt` |
| Username | `esp32-livingroom` for the initial lab test |
| Password | Your private EMQX MQTT password; do not put it in Git or screenshots |
| MQTT version | 3.1.1 |

Keep TLS enabled. Click Connect and check the connected indicator. EMQX login
credentials are distinct from deployment API keys; no deployment API key is
needed here. For a native desktop MQTT client, use `mqtts://` with port `8883`.
See [EMQX connection guide](https://docs.emqx.com/en/cloud/latest/deployments/port_guide_serverless.html)
and [MQTTX connection settings](https://mqttx.app/docs/get-started).

## Observe state, then send one command

Subscribe with QoS 1 to:

```text
bca152/283a51e93b711411/livingroom/door/state
```

An initial retained `LOCKED` or `UNLOCKED` message can be old. It is the last
reported PWM target, not measured physical position or proof the board is online.

When the powered servo is free from the door linkage and you can watch its arm,
publish exactly these settings once:

| Publish setting | Value |
| --- | --- |
| Topic | `bca152/283a51e93b711411/livingroom/door/set` |
| Payload format | Plain text |
| Payload | `UNLOCK` |
| QoS | `1` |
| Retain | **Off** |

Do not add quotes, spaces or a newline. The firmware rejects retained commands,
unsupported payloads, wrong topics and fragments. There is no manual `LOCK`
command in this implementation; return is automatic. Repeated UNLOCK commands
while already unlocked do not extend the original return deadline.

Watch for new UNLOCKED then LOCKED reports and the physical move/return. Message
arrival timing includes network delay. A broker publish acknowledgement alone
does not prove S3 receipt or motor movement. Record continued sensor sequence
advancement during the hold for the PDF's concurrency acceptance check.

Current hardware pins: SG90 orange to GPIO16, red to a separate suitable regulated
5 V supply, brown to supply ground and S3 ground. Keep common ground connected.
Mechanical resting/unlock targets still require calibration with the actual door.
For verified observations and remaining work, see [S3 checkpoint](S3_FLASH_CHECKPOINT.md).

Grafana now offers the same command through a server-side connection. See
[Grafana servo control](GRAFANA_SERVO_CONTROL.md). The button sends `UNLOCK`,
not the state text `UNLOCKED`, and does not require publishing from MQTTX.
