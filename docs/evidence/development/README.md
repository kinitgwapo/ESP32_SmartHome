# Dashboard development screenshots

These browser captures record intermediate tests from the firmware and dashboard development. The [engineering decisions in the README](../../../README.md#engineering-decisions) explain the corresponding problems and retests. The [five-minute acceptance run](../2026-12-15/README.md) has its own screenshots, CSVs, and serial log.

<details>
<summary>Timeline controls and follow mode</summary>

![v59 motion controls](grafana-control-spacing-motion-v59.png)

![v60 continuous bands](grafana-steady-main-motion-v60.png)

![v66 history after follow/resume](follow66-main28.png)

</details>

<details>
<summary>Servo and MQTT status</summary>

![v61 servo target](grafana-servo-main-v61.png)

![v62 connected control](grafana-audit-main-v62.png)

![v63 door and alert panel](grafana-audit-main-v63.png)

</details>

<details>
<summary>Light readings and room recovery</summary>

![v64 history snapshot](grafana-audit-main-v64.png)

![v65 recovered room history](grafana-audit-main-v65.png)

![Room readings after recovery](four-browser-recoverycards.png)

![Four rooms after light calibration](four-browser-light-aftercards.png)

![Expanded light panel](grafana-audit-expanded-light.png)

![Narrow dashboard](grafana-audit-narrow.png)

</details>

<details>
<summary>Temperature simulation</summary>

![Simulation control ready](alarm-ui-main.png)

![Simulation request acknowledged](alarm-ui-main-sent.png)

</details>

The [earlier room capture](../earlier-four-room-run/01-room-cards.png), [first light check](../earlier-four-room-run/02-light-at-121212.png), and [second light check](../earlier-four-room-run/03-light-at-121428.png) are also shown in the [README evidence panel](../../../README.md#functional-verification). The [terminal captures](../platformio/README.md) document the PlatformIO checks.

The README design previews are available at [desktop width](../../assets/readme/desktop-preview.png) and [mobile width](../../assets/readme/mobile-preview.png).
