# PlatformIO terminal evidence

Both PNGs show a live Windows PowerShell session connected to Windows ConPTY. The terminal received PlatformIO's output as each process ran. The captures show the commands, summaries, and exit codes.

| Capture | Command scope | Result |
| --- | --- | --- |
| [Unit testing](unit-testing.png) | `pio test -e native` | 16 checks passed |
| [Static code analysis](static-analysis.png) | `pio check --skip-packages --fail-on-defect high --fail-on-defect medium` | Four firmware environments passed. Zero high and medium findings, 68 low style findings |

The working directory was the ESP32 Smart Home repository. The test environment used PlatformIO Core 6.2.0. The [README](../../../README.md#unit-testing) contains the commands to repeat the checks.
