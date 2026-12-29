"""One isolated synthetic bank per stdio process."""

from mcp.server.fastmcp import FastMCP

from .spec import scenario
from .world import Bank


def server():
    bank = Bank(scenario("double-debit"))
    app = FastMCP("Fork synthetic bank")
    for name in bank.tools:
        app.add_tool(getattr(bank, name))
    return app


if __name__ == "__main__":
    server().run(transport="stdio")
