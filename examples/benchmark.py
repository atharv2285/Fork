"""One matched scripted run per scenario and policy. No network."""

from forklab import Config, Lab, library
from forklab.experiment import POLICIES

lab = Lab()
for policy in POLICIES:
    failed = []
    for spec in library().values():
        r = lab.run(spec, Config(policy=policy))
        if not r["grade"]["passed"]:
            failed.append(spec.id)
    print(policy, len(library()) - len(failed), "/", len(library()), failed)
