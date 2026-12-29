"""A tiny second adapter and a custom environment with a single switch."""

from forklab import Config, Decision, Lab, Scenario, World


class Switch(World):
    tools = ("enable",)
    write = "enable"

    def reset(self):
        self.state = {"enabled": False, "tickets": []}
        return self.state

    def enable(self, key: str = ""):
        """Turn the switch on."""
        self.state["enabled"] = True
        return {"ok": True}

    def checks(self):
        return {"task": self.state["enabled"]}


def adapter(messages, registry, config):
    if len(messages) == 1:
        return Decision(tool="enable")
    return Decision(text="Switch enabled")


lab = Lab()
lab.register_environment("switch", Switch)
lab.register_agent("switch-agent", adapter)
spec = Scenario(
    id="enable", title="Enable a switch", request="Turn on the switch", domain="switch"
)
run = lab.run(spec, Config(agent="switch-agent"))
assert run["grade"]["passed"]
print(run["state"])
