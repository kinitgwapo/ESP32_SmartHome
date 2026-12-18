"""Expose the same host checks to PlatformIO without a serial port or a flash."""
from pathlib import Path
import runpy
import subprocess

import click
from platformio.test.result import TestCase, TestStatus
from platformio.test.runners.base import TestRunnerBase

# Reuse the offline runner's exact compiler inputs, script list and working directory.
verification = runpy.run_path(str(Path(__file__).resolve().parents[1] / "verify.py"))


class CustomTestRunner(TestRunnerBase):
    def setup(self):
        if self.platform.is_embedded():
            raise RuntimeError("The host suite requires pio test -e native")
        build = Path(self.project_config.get("platformio", "build_dir")) / self.test_suite.env_name
        build.mkdir(parents=True, exist_ok=True)
        self.binaries = list(verification["c_suites"](build, analyze=False))

    def stage_building(self):
        if self.options.without_building:
            return
        for name, _, command in self.binaries:
            click.echo(f"Building C / {name}")
            verification["run"](*command)

    def stage_testing(self):
        if self.options.without_testing:
            return
        cases = [(f"C / {name}", [exe]) for name, exe, _ in self.binaries]
        cases.extend(verification["script_suites"]())
        for name, command in cases:
            result = subprocess.run(command, cwd=verification["ROOT"], capture_output=True,
                                    text=True, errors="replace", timeout=90)
            output = result.stdout + result.stderr
            if result.returncode or self.options.verbose:
                click.echo(output.rstrip())
            case = TestCase(name=name, stdout=output,
                            status=TestStatus.FAILED if result.returncode else TestStatus.PASSED,
                            message=f"exit {result.returncode}" if result.returncode else None)
            self.test_suite.add_case(case)
            click.echo(case.humanize())
