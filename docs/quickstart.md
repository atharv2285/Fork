# Local development

Install Python 3.12, then from the repository root:

    python3 -m venv .venv
    source .venv/bin/activate
    python -m pip install -e ".[test]"
    (cd web && pnpm install --frozen-lockfile && pnpm build)
    forklab serve

The version pins used for local testing are in requirements.lock. For a pinned installation install those first and use pip install --no-deps -e . . The CLI works without Node. Build the static assets before serving or packaging the web UI.

    cd web
    pnpm install --frozen-lockfile
    pnpm build
    node dom.mjs

Alternatively, docker compose up --build exposes the service on loopback. Use a separate database for experiments by setting FORK_DB=sqlite:///experiments.db. For Postgres, install the postgres extra and set a SQLAlchemy postgresql+psycopg URL.

## Browser recording

With the local server running, open a second terminal in web and run:

    pnpm exec playwright install chromium
    pnpm e2e

Inspect docs/media/debugger.png, compare.png, mobile.png and walkthrough.webm. The recording includes the UI interactions. Review before publication. A test run writes new local traces, so use an empty scratch database.

## Troubleshooting

- Empty graph or stale styles? Rebuild the frontend, then refresh. Check /api/library returns the scenarios.
- Cannot bind? Use forklab serve --port 7340 or run the in-process DOM test. The browser suite assumes port 7310.
- Invalid checkpoint? Only events of kind checkpoint are resumable. Select the earlier baseline to introduce a key.
- No provider access? Scripted runs work offline once installed. Live runs require ANTHROPIC_API_KEY in the shell. Do not paste it into a scenario.
- If a test ZIP cannot import forklab, activate the same Python environment used for the installation.
- For a clean reset, start with a new database path. Keep existing databases for reproducibility.
