import argparse
import json
import os
from pathlib import Path

from . import Config, Lab
from .experiment import POLICIES, investigate, summarize
from .export import regression


def main():
    p = argparse.ArgumentParser(prog="forklab")
    sub = p.add_subparsers(dest="cmd", required=True)
    for kind in (
        "run",
        "rerun",
        "replay",
        "compare",
        "branch",
        "export",
        "investigate",
        "serve",
        "grade",
    ):
        a = sub.add_parser(kind)
        if kind == "serve":
            a.add_argument("--port", type=int, default=7310)
            a.add_argument("--container", action="store_true")
            continue
        if kind == "compare":
            a.add_argument("ids", nargs="+")
        elif kind == "run":
            a.add_argument("scenario", nargs="?", default="double-debit")
            a.add_argument("--instruction", default="")
            a.add_argument("--k", type=int, default=1)
        else:
            a.add_argument("id")
        if kind in ("run", "branch"):
            a.add_argument("--policy", choices=POLICIES, default="original")
        if kind == "branch":
            a.add_argument("checkpoint", type=int)
        if kind in ("run", "investigate"):
            a.add_argument("--trials", type=int, choices=range(1, 21), default=1)
        if kind == "investigate":
            a.add_argument(
                "--accept", nargs="*", default=[], choices=list(POLICIES)[1:]
            )
        if kind == "export":
            a.add_argument("--out", default="regression.zip")
        a.add_argument(
            "--claude", action="store_true", help="Authorize metered API requests"
        )
        a.add_argument("--budget", type=float, default=0.25)
    args = p.parse_args()
    url = os.getenv("FORK_DB", "sqlite:///fork.db")
    if args.cmd == "serve":
        import uvicorn

        from .api import create_app

        uvicorn.run(
            create_app(url),
            host="0.0.0.0" if args.container else "127.0.0.1",
            port=args.port,
        )
        return
    lab = Lab(url)
    client = None
    if args.claude:
        from .claude import Claude

        client = Claude(args.budget)
        lab.register_agent("claude", client)
    if (
        args.cmd in ("rerun", "branch", "investigate")
        and lab.replay(args.id)["config"]["agent"] == "claude"
        and not client
    ):
        p.error("Metered continuation requires --claude")

    def brief(r):
        return {k: r[k] for k in ("id", "checkpoints", "grade", "metrics")}

    match args.cmd:
        case "run":
            if args.k > args.trials:
                p.error("k exceeds trial count")
            cfg = Config(
                policy=args.policy,
                agent="claude" if client else "scripted",
                instruction=args.instruction,
                budget=args.budget,
            )
            runs = [lab.run(args.scenario, cfg) for _ in range(args.trials)]
            result = {
                "runs": list(map(brief, runs)),
                "summary": summarize(runs, args.k),
            }
        case "rerun":
            result = brief(lab.rerun(args.id))
        case "replay":
            result = lab.replay(args.id)
        case "branch":
            result = brief(lab.branch(args.id, args.checkpoint, args.policy))
        case "compare":
            result = lab.compare(*args.ids)
        case "investigate":
            result = investigate(
                lab, lab.replay(args.id), args.accept, args.trials, client
            )
        case "grade":
            if not client:
                p.error("Subjective grading requires --claude")
            result = client.grade(lab.replay(args.id))
        case "export":
            with Path(args.out).open("xb") as out:
                out.write(regression(lab.replay(args.id)))
            result = {"saved": args.out}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
