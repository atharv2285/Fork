"""Append complete runs atomically. Reads are detached JSON values."""

import json
from threading import RLock

from sqlalchemy import (
    Column,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    select,
)
from sqlalchemy.pool import StaticPool

meta = MetaData()
events = Table(
    "events",
    meta,
    Column("run", String(32), primary_key=True),
    Column("seq", Integer, primary_key=True),
    Column("kind", String(40), nullable=False),
    Column("payload", Text, nullable=False),
)


FOLLOW = {
    "start": {"user", "branch"},
    "user": {"checkpoint"},
    "branch": {"checkpoint"},
    "checkpoint": {"assistant", "cancelled", "evaluation"},
    "assistant": {"request", "evaluation"},
    "request": {"fault", "mutation", "result", "approval"},
    "fault": {"timeout", "mutation", "result", "approval"},
    "timeout": {"mutation", "result"},
    "mutation": {"approval", "result"},
    "approval": {"result"},
    "result": {"checkpoint"},
    "evaluation": {"complete"},
}


class Store:
    def __init__(self, url):
        opts = (
            {"poolclass": StaticPool, "connect_args": {"check_same_thread": False}}
            if url == "sqlite://"
            else {}
        )
        self.engine = create_engine(url, **opts)
        self.lock = RLock()
        meta.create_all(self.engine)

    def append(self, run, rows):
        if (
            not rows
            or rows[0]["kind"] != "start"
            or rows[-1]["kind"] not in ("complete", "cancelled")
        ):
            raise ValueError("Invalid envelope")
        with self.lock, self.engine.begin() as c:
            for seq, e in enumerate(rows):
                if e["seq"] != seq or (
                    seq and e["kind"] not in FOLLOW.get(rows[seq - 1]["kind"], set())
                ):
                    raise ValueError("Invalid transition")
                c.execute(
                    events.insert().values(
                        run=run,
                        seq=seq,
                        kind=e["kind"],
                        payload=json.dumps(e["data"], allow_nan=False),
                    )
                )

    def read(self, run):
        with self.lock, self.engine.connect() as c:
            rows = [
                {"seq": r.seq, "kind": r.kind, "data": json.loads(r.payload)}
                for r in c.execute(
                    select(events).where(events.c.run == run).order_by(events.c.seq)
                )
            ]
        if not rows:
            raise KeyError(run)
        return rows

    def history(self):
        with self.lock, self.engine.connect() as c:
            return sorted(
                [
                    json.loads(p)
                    for p in c.scalars(
                        select(events.c.payload).where(events.c.kind == "start")
                    )
                ],
                key=lambda x: x["created"],
                reverse=True,
            )
