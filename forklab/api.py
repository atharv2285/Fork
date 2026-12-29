"""Local-only UI. No uploaded tools, prompts, agent code or API keys."""

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import Lab, library
from .experiment import boundary, diagnose, investigate
from .export import regression
from .spec import Policy, Spec


class Branch(Spec):
    checkpoint: int
    policy: Policy


class Experiment(Spec):
    accepted: list[Policy] = Field(max_length=4)
    trials: int = Field(2, ge=1, le=5)


def create_app(url="sqlite:///fork.db"):
    lab = Lab(url)
    app = FastAPI(title="Fork local debugger", docs_url="/api/docs")
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )
    static = Path(__file__).with_name("static")
    specs = library()

    @app.middleware("http")
    async def same_origin(req: Request, call_next):
        if req.method == "POST" and (
            req.headers.get("x-fork") != "1"
            or req.headers.get("origin")
            not in (
                None,
                "http://" + req.headers["host"],
                "https://" + req.headers["host"],
            )
        ):
            return JSONResponse({"detail": "Local requests only"}, 403)
        result = await call_next(req)
        result.headers["X-Content-Type-Options"] = "nosniff"
        result.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
            if req.url.path != "/api/docs"
            else "frame-ancestors 'none'"
        )
        return result

    @app.exception_handler(ValueError)
    async def invalid(_, exc):
        return JSONResponse({"detail": str(exc)}, 422)

    @app.exception_handler(KeyError)
    async def missing(_, exc):
        return JSONResponse({"detail": "Unknown run or scenario"}, 404)

    def get(uid):
        run = lab.replay(uid)
        if run["config"]["agent"] != "scripted" or run["scenario"]["id"] not in specs:
            raise HTTPException(404)
        return run

    @app.get("/api/library")
    def catalog():
        return list(specs.values())

    @app.get("/api/history")
    def history():
        return [
            {
                k: r[k]
                for k in (
                    "id",
                    "parent",
                    "parent_checkpoint",
                    "scenario",
                    "created",
                    "config",
                )
            }
            for r in lab.store.history()
            if r["config"]["agent"] == "scripted" and r["scenario"]["id"] in specs
        ]

    @app.post("/api/run/{name}")
    def run(name: str):
        r = lab.run(specs[name])
        return r

    @app.get("/api/runs/{uid}")
    def replay(uid: str):
        return get(uid)

    @app.get("/api/runs/{uid}/stream")
    def stream(uid: str):
        rows = get(uid)["events"]
        return StreamingResponse(
            (f"id: {r['seq']}\ndata: {json.dumps(r)}\n\n" for r in rows),
            media_type="text/event-stream",
        )

    @app.post("/api/runs/{uid}/rerun")
    def rerun(uid: str):
        get(uid)
        return lab.rerun(uid)

    @app.post("/api/runs/{uid}/branch")
    def branch(uid: str, b: Branch):
        get(uid)
        return lab.branch(uid, b.checkpoint, b.policy)

    @app.get("/api/runs/{uid}/diagnose")
    def diagnosis(uid: str):
        r = get(uid)
        return diagnose(r) | {
            "early": boundary(r, "idempotent"),
            "retry": boundary(r, "verify"),
        }

    @app.post("/api/runs/{uid}/investigate")
    def experiments(uid: str, b: Experiment):
        return investigate(lab, get(uid), b.accepted, b.trials)

    @app.get("/api/compare/{ids}")
    def compare(ids: str):
        items = ids.split(",")
        if not 2 <= len(items) <= 21:
            raise ValueError("Select 2–21 runs")
        for uid in items:
            get(uid)
        return lab.compare(*items)

    @app.get("/api/runs/{uid}/export")
    def export(uid: str):
        return Response(
            regression(get(uid)),
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="fork-{uid[:8]}.zip"'
            },
        )

    @app.get("/api/runs/{uid}/report")
    def report(uid: str):
        return JSONResponse(
            get(uid),
            headers={
                "Content-Disposition": f'attachment; filename="trace-{uid[:8]}.json"'
            },
        )

    app.mount("/static", StaticFiles(directory=static))

    @app.get("/")
    def home():
        return FileResponse(static / "index.html")

    return app
