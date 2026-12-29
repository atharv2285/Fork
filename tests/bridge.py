"""Drive the real ASGI routes without binding a TCP socket."""

import json
import sys

from fastapi.testclient import TestClient

from forklab.api import create_app

with TestClient(create_app("sqlite://")) as client:
    for line in sys.stdin:
        msg = json.loads(line)
        res = client.request(
            msg["method"],
            msg["url"],
            headers={"X-Fork": "1", "Content-Type": "application/json"},
            content=msg.get("body"),
        )
        print(json.dumps({"status": res.status_code, "data": res.json()}), flush=True)
