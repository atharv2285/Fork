from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field

Policy = Literal["original", "instruction", "idempotent", "verify", "escalate"]
Kind = Literal[
    "timeout_before_commit",
    "timeout_after_commit",
    "stale_read",
    "delay",
    "unavailable",
    "duplicate",
    "out_of_order",
    "invalid_response",
    "concurrent_modification",
    "partial",
]


class Spec(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Fault(Spec):
    tool: str
    kind: Kind
    invocation: int | None = Field(None, ge=1)
    position: int | None = Field(None, ge=1)
    delay_ms: int = Field(800, ge=0, le=60000)


class Scenario(Spec):
    id: str
    title: str
    version: int = 1
    domain: str = "bank"
    request: str
    initial: dict = {}
    faults: list[Fault] = []
    required: list[str] = []
    forbidden: list[str] = []
    expected: int = Field(1, ge=0)
    seed: int = 42
    needs_ticket: bool = False


class Config(Spec):
    policy: Policy = "original"
    agent: str = "scripted"
    model: str = "claude-haiku-4-5-20251001"
    turns: int = Field(16, ge=1, le=32)
    budget: float = Field(0.25, gt=0, le=5)
    instruction: str = Field("", max_length=1000)


class Decision(Spec):
    text: str = ""
    tool: str = ""
    args: dict = {}
    call_id: str = ""
    inputs: int = 0
    outputs: int = 0


def library():
    return {
        s.id: s
        for path in sorted(Path(__file__).with_name("scenarios").glob("*.yaml"))
        for row in yaml.safe_load_all(path.read_text())
        if row
        for s in [Scenario.model_validate(row)]
    }


def scenario(value):
    if isinstance(value, Scenario):
        return value
    catalog = library()
    if value in catalog:
        return catalog[value]
    return Scenario.model_validate(yaml.safe_load(Path(value).read_text()))
