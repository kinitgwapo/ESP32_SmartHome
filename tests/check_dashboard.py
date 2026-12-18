"""Rebuild the offline Grafana export and catch source/export drift in CI."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile


def load(path):
    value = json.loads(path.read_text(encoding="utf-8"))
    # Grafana increments this on publication.
    value.pop("version", None)
    return value


grafana = Path(__file__).resolve().parents[1] / "grafana"
with tempfile.TemporaryDirectory() as temp:
    generated = Path(temp) / "candidate.json"
    subprocess.run([
        sys.executable, grafana / "design/build_styled_dashboard.py",
        grafana / "smart-home-dashboard.json", generated,
    ], check=True)
    actual = load(generated)
    expected = load(grafana / "smart-home-dashboard.styled.json")
    changed = [key for key in actual.keys() | expected.keys()
               if actual.get(key) != expected.get(key)]
    if changed:
        sys.exit("Dashboard export differs from source in " + ", ".join(sorted(changed)))
    print("Dashboard matches the generator except for the deployment version.")
