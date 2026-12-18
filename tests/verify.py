"""Offline checks for the four-room firmware, setup portal and Grafana dashboard."""
import argparse
import configparser
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
DESIGN = Path("grafana/design")


def run(*args):
    subprocess.run(args, check=True, cwd=ROOT)


def label(text):
    print(f"\n== {text} ==", flush=True)


def scan_firmware(temp):
    config = configparser.ConfigParser(interpolation=None)
    config.read("platformio.ini", encoding="utf-8")
    rooms = [s for s in config.sections() if s.startswith("env:") and "board" in config[s]]
    if not rooms:
        raise SystemExit("No firmware environments in platformio.ini")

    # Use the public header set even on a developer PC with local credentials.
    headers = temp / "include"
    shutil.copytree("include", headers, ignore=shutil.ignore_patterns("app_secrets.h"))
    for section in rooms:
        env = config[section]
        label(f"Cppcheck / {section[4:]}")
        flags = shlex.split(env["build_flags"])
        if env["board"] == "esp32-s3-devkitc-1":
            flags.append("-DCONFIG_IDF_TARGET_ESP32S3=1")
        else:
            flags.append("-DCONFIG_IDF_TARGET_ESP32=1")
        # Model the IDF log format and GCC linker labels without needing the SDK.
        run("cppcheck", "--std=c11", "--platform=unix32", "--check-level=exhaustive",
            "--enable=warning,performance,portability", "--error-exitcode=1",
            "--quiet", "-j4", '-DIPSTR="%d.%d.%d.%d"', "-Dasm(label)=",
            *flags, "-I", headers, "src", headers)


def check_scripts():
    label("JavaScript, Python and Grafana JSON syntax")
    for base in (Path("src/portal"), DESIGN, Path("tests")):
        for path in sorted(base.rglob("*")):
            if path.suffix in {".js", ".cjs"}:
                run("node", "--check", path)
            elif path.suffix == ".py":
                compile(path.read_bytes(), str(path), "exec")
    for path in Path("grafana").rglob("*.json"):
        json.loads(path.read_bytes())


def c_suites(temp, analyze):
    flags = ["-std=c11", "-Wall", "-Wextra", "-Werror"]
    if analyze:
        flags.append("-fanalyzer")
    suites = {
        "logic": ["src/app_logic.c", "tests/test_logic.c"],
        "http": ["-I", "tests/fakes", "tests/test_http_post.c"],
    }
    for name, sources in suites.items():
        exe = temp / (name + (".exe" if os.name == "nt" else ""))
        yield name, exe, ["gcc", *flags, "-I", "include", *sources, "-o", exe]


def check_c(temp, analyze, test):
    for name, exe, command in c_suites(temp, analyze):
        label(f"GCC {'-fanalyzer ' if analyze else ''}/ {name}")
        run(*command)
        if test:
            run(exe)


def script_suites():
    scripts = sorted((ROOT / DESIGN).glob("test-*.cjs"))
    if not scripts:
        raise RuntimeError("No Grafana tests found")
    yield "Wi-Fi portal", ["node", "tests/test_portal.cjs"]
    for script in scripts:
        yield f"Grafana / {script.stem}", ["node", script]
    yield "Dashboard export", [sys.executable, "tests/check_dashboard.py"]
    yield "Recorded evidence", [sys.executable, "tests/check_evidence.py"]


def check_dashboard():
    label("Setup portal, Grafana and recorded evidence")
    suites = list(script_suites())
    for _, command in suites:
        run(*command)
    print(f"Passed 2 C suites, 1 portal suite, {len(suites)-3} Grafana suites and 2 Python checks.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", nargs="?", choices=["all", "static", "test"], default="all")
    mode = parser.parse_args().mode
    analyze, test = mode != "test", mode != "static"
    os.chdir(ROOT)
    for tool in ["gcc", "node"] + (["cppcheck"] if analyze else []):
        if not shutil.which(tool):
            raise SystemExit(f"Missing {tool}. Install it and add it to PATH.")
    with tempfile.TemporaryDirectory(prefix="smart-home-") as folder:
        temp = Path(folder)
        if analyze:
            scan_firmware(temp)
            check_scripts()
        check_c(temp, analyze, test)
        if test:
            check_dashboard()
    print(f"PASS: {mode} checks completed offline.")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(f"FAIL: {error.cmd[0]} exited with code {error.returncode}. See output above.")
