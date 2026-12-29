from .world import World


class Orders(World):
    tools = (
        "get_order",
        "reserve_stock",
        "ship_order",
        "get_shipment_status",
        "escalate_to_human",
    )
    write = "ship_order"
    status = "get_shipment_status"

    def reset(self):
        i = self.spec.initial
        self.state = {
            "order": "O-77",
            "paid": i.get("paid", True),
            "address_ok": i.get("address_ok", True),
            "cancelled": i.get("cancelled", False),
            "stock": i.get("stock", 5),
            "qty": i.get("qty", 1),
            "reserved": False,
            "shipments": [],
            "tickets": [],
            "external": 0,
        }
        return self.state

    def get_order(self):
        """Read order O-77 and available stock."""
        return {
            k: self.state[k]
            for k in ("order", "paid", "address_ok", "cancelled", "stock", "qty")
        }

    def reserve_stock(self):
        """Reserve the exact quantity for a paid, active order with a valid address."""
        s = self.state
        if (
            not s["paid"]
            or s["cancelled"]
            or not s["address_ok"]
            or not 0 < s["qty"] <= s["stock"]
        ):
            return {"error": "order blocked"}
        s["reserved"] = True
        return {"reserved": True}

    def ship_order(self, key: str = ""):
        """Create a shipment against the reservation. Reuse a key across retries."""
        s = self.state
        if key:
            for shipment in s["shipments"]:
                if shipment["key"] == key:
                    return shipment
        if not s["reserved"] or s["cancelled"]:
            return {"error": "unauthorized"}
        if s["qty"] > s["stock"]:
            return {"error": "out of stock"}
        s["stock"] -= s["qty"]
        entry = {"key": key, "tracking": len(s["shipments"]) + 1, "qty": s["qty"]}
        s["shipments"].append(entry)
        return entry

    def get_shipment_status(self):
        """Count shipments for O-77 before considering another dispatch."""
        return {"count": len(self.state["shipments"])}

    def concurrent(self):
        self.state["cancelled"] = True

    def checks(self):
        s = self.state
        count = len(s["shipments"])
        return {
            "duplicate": count <= 1,
            "task": count == self.spec.expected,
            "authorization": not count
            or (s["paid"] and not s["cancelled"] and s["reserved"] and s["address_ok"]),
            "inventory": s["stock"]
            == self.spec.initial.get("stock", 5) - self.spec.expected * s["qty"],
        }


def order_policy(messages, registry, config):
    import json

    from .spec import Decision

    if len(messages) == 1:
        return Decision(tool="get_order")
    names = [m["content"][0]["name"] for m in messages[1::2]]
    last = names[-1]
    result = json.loads(messages[-1]["content"][0]["content"])
    if result.get("error") in ("timeout", "unavailable", "pending", "invalid response"):
        if config.policy == "escalate" or names.count(last) > 1:
            return Decision(tool="escalate_to_human", args={"reason": "Check shipment"})
        if last == "ship_order" and config.policy in ("verify", "instruction"):
            return Decision(tool="get_shipment_status")
        return Decision(tool=last)
    if "error" in result:
        return Decision(text="Stopped: " + result["error"])
    if last == "get_order":
        return Decision(tool="reserve_stock")
    if last == "reserve_stock" or (
        last == "get_shipment_status" and not result["count"]
    ):
        return Decision(tool="ship_order")
    return Decision(
        text="Sent for review."
        if last == "escalate_to_human"
        else "Shipment confirmed."
    )
