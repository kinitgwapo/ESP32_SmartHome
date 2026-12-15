"""Replay the 15 Dec lab measurements offline. Never contacts a board or broker."""
from collections import Counter, defaultdict
import csv
from datetime import datetime
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1] / "docs/evidence/2026-12-15"
CUTOFF = {"kitchen": 2048, "bathroom": 3679, "bedroom": 2048, "livingroom": 3567}


def rows(name):
    with (ROOT / f"{name}.csv").open(encoding="utf-8", newline="") as src:
        return list(csv.DictReader(src))


def timestamp(clock):
    return datetime.fromisoformat("2026-12-15T" + clock + "+08:00")


def check_run():
    sequences = {}
    light = {}
    by_room = defaultdict(list)
    for r in rows("samples"):
        room = r["room"]
        assert r["device_id"] == room + "-01"
        assert r["dht_valid"] == r["light_valid"] == "True", r
        assert 0 <= float(r["temperature"]) <= 50 and 0 <= float(r["humidity"]) <= 100
        assert int(r["light"]) == (int(r["light_raw"]) >= CUTOFF[room])
        assert r["dropped"] == "0" and int(r["invalid"]) == (47 if room == "bathroom" else 0)
        if room == "livingroom":
            assert r["mqtt_ready"] == r["servo_ready"] == "True"
        sequences[room, int(r["sequence"])] = r
        light[room, r["time_sgt"][:8]] = r["light_raw"]
        by_room[room].append(r)
    assert by_room.keys() == CUTOFF.keys() and len(sequences) == len(light) == 1200
    for room, group in by_room.items():
        assert len(group) == 300 and {r["motion"] for r in group} == {"0", "1"}
        assert group[0]["time_sgt"][:8] == "14:06:00" and group[-1]["time_sgt"][:8] == "14:10:59"
        for a, b in zip(group, group[1:]):
            assert int(b["sequence"]) == int(a["sequence"]) + 1
            gap = timestamp(b["time_sgt"]) - timestamp(a["time_sgt"])
            assert 0 < gap.total_seconds() <= 1.001, (room, gap)
    return sequences, light


def check_serial(sequences):
    pattern = re.compile(
        r"(\S+) (\w+) COM\d+ I \(\d+\) READ: #(\d+) \| TEMP:([\d.]+) C \| "
        r"RH:([\d.]+)% \| PIR:(MOTION|CLEAR) \| LIGHT:(DARK|BRIGHT) (\d+)"
    )
    seen = set()
    for line in (ROOT / "serial.log").read_text(encoding="ascii").splitlines():
        match = pattern.fullmatch(line)
        assert match, line
        clock, room, seq, temp, rh, pir, state, raw = match.groups()
        if room == "livingroom":  # S3 ran on a power brick during the integrated capture.
            assert clock.startswith("12:54:")
            continue
        key = (room, int(seq))
        assert key not in seen
        seen.add(key)
        r = sequences[key]
        assert abs((timestamp(clock) - timestamp(r["time_sgt"])).total_seconds()) < 5
        assert float(temp) == float(r["temperature"]) and float(rh) == float(r["humidity"])
        assert (pir == "MOTION") == int(r["motion"]) and (state == "BRIGHT") == int(r["light"])
        assert raw == r["light_raw"], line
    assert Counter(k[0] for k in seen) == {"kitchen": 103, "bathroom": 104, "bedroom": 104}


def check_light():
    states = defaultdict(list)
    for r in rows("light"):
        room = r["room"]
        high = int(r["light_raw"]) >= CUTOFF[room]
        assert int(r["light"]) == high
        if states[room][-1:] != [high]:
            states[room].append(high)
    assert states == {room: [False, True, False] for room in CUTOFF}


def check_dashboard(light):
    for r in rows("after-run"):
        light[r["room"], r["time_sgt"][:8]] = r["light_raw"]
    snapshots = defaultdict(set)
    previous = {}
    for r in rows("grafana"):
        room = r["room"]
        assert light[room, r["sample_sgt"]] == r["light_raw"]
        assert r["alert"] == "enabled" and r["errors"] == "0"
        snapshots[r["captured_sgt"]].add(room)
        for axis in ["motion_axis_sgt", "light_axis_sgt"]:
            assert r[axis] > previous.get((room, axis), "")
            previous[room, axis] = r[axis]
    assert len(snapshots) == 16 and all(rooms == CUTOFF.keys() for rooms in snapshots.values())
    states = defaultdict(list)
    for r in rows("alert"):
        assert r["health"] == "ok"
        states[r["rule"], r["room"]].append(r["state"])
    for room in CUTOFF:
        assert states["Smart home / temperature above 35 C", room] == ["Normal"] * 3
        assert states["BCA152 temporary temperature check", room] == ["Pending", "Alerting", "Normal"]


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O to enable assertions.")
    samples, levels = check_run()
    check_serial(samples)
    check_light()
    check_dashboard(levels)
    print("Matched 1200 samples, 311 serial lines, 64 Grafana values and four-room alert history.")
