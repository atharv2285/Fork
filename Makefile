.PHONY: demo web test record
web:
	cd web && pnpm install --frozen-lockfile && pnpm build
demo: web
	uv run --no-project --with . python -m forklab.cli serve
test: web
	python -m pytest -q
	ruff check forklab tests examples
	cd web && node dom.mjs
record: web
	PYTHONPATH=. python examples/record.py
