"""Run with python examples/mcp_client.py from an installed checkout."""

import asyncio
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():
    server = StdioServerParameters(
        command=sys.executable, args=["-m", "forklab.mcp_server"]
    )
    async with (
        stdio_client(server) as (reader, writer),
        ClientSession(reader, writer) as session,
    ):
        await session.initialize()
        names = {t.name for t in (await session.list_tools()).tools}
        assert "execute_payment" in names
        result = await session.call_tool("get_invoice", {"invoice": "INV-1042"})
        assert not result.isError
        print(result.content)


if __name__ == "__main__":
    asyncio.run(main())
