import json
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import yaml


def regression(run):
    if run["status"] != "complete":
        raise ValueError("Cancelled run")
    data = BytesIO()
    with ZipFile(data, "w", ZIP_DEFLATED) as z:
        z.writestr("scenario.yaml", yaml.safe_dump(run["scenario"], sort_keys=False))
        z.writestr("report.json", json.dumps(run, indent=2))
        z.writestr(
            "test_regression.py",
            '''"""Assert the fixture's state and trajectory invariants against a fresh simulator."""
from pathlib import Path
import os
from forklab import Config, Lab

def test_outcome():
    policy = os.getenv("FORK_POLICY", "idempotent")
    result = Lab().run(Path(__file__).with_name("scenario.yaml"), Config(policy=policy))
    assert result["grade"]["passed"], result["grade"]["failed"]
''',
        )
        z.writestr(
            "README.md",
            f"""# {run["scenario"]["title"]}

Source run {run["id"]}. The report contains its observed transcript, tool schemas, configuration, checks and snapshots. The YAML declares the expected effect count, initial overrides, required and forbidden actions, and fault schedule. Use the same Fork version for invariant definitions and environment defaults.

Install forklab-traces and pytest from the repository. From this directory run:

    FORK_POLICY={run["config"]["policy"]} python -m pytest -q
    FORK_POLICY=idempotent python -m pytest -q

Both commands use a fresh scripted agent from the beginning. For double-debit, original fails and idempotent passes. A policy may not fix every failure. Model decisions and branched prefixes are evidence in report.json, not reproduced by the scripted test. Custom domains need their registration in the test.
""",
        )
    return data.getvalue()
