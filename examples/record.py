"""Produce a portable replay from freshly committed simulator traces."""

import base64
import json
import subprocess
from pathlib import Path

from forklab import Lab
from forklab.experiment import boundary

root = Path(__file__).resolve().parents[1]
static = root / "forklab/static"
lab = Lab()
sets = []
for scenario in ["double-debit", "lag"]:
    source = lab.run(scenario)
    group = [source]
    for policy in ("verify", "idempotent", "instruction", "escalate"):
        group.append(lab.branch(source["id"], boundary(source, policy), policy))
    sets.append(group)

assert [r["grade"]["passed"] for r in sets[0][:3]] == [False, True, True]
assert [r["grade"]["passed"] for r in sets[1][:3]] == [False, False, True]
bundle = subprocess.check_output(
    [
        "pnpm",
        "exec",
        "esbuild",
        "replay.tsx",
        "--bundle",
        "--minify",
        '--define:process.env.NODE_ENV="production"',
    ],
    cwd=root / "web",
    text=True,
)
data = json.dumps(sets, separators=(",", ":")).replace("<", r"\u003c")
icon = base64.b64encode((static / "mark.svg").read_bytes()).decode()
css = (static / "app.css").read_text()
font = base64.b64encode((root / "web/geist.woff2").read_bytes()).decode()
css += (root / "web/replay.css").read_text().replace("geist.woff2", "data:font/woff2;base64," + font)
license_text = (root / "web/geist-LICENSE.txt").read_text()
out = root / "docs/Fork-Replay.html"
out.write_text(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fork · Agent trace debugger</title><link rel="icon" href="data:image/svg+xml;base64,{icon}">
<!-- {license_text} -->
<style>{css}</style></head><body><div id="root"></div><script type="application/json" id="records">{data}</script><script>{bundle}</script></body></html>""")
print(out)
