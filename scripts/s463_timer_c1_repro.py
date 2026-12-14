"""Bounded live regression for a durable timer's C1 write on Watane rc.10 or later.

Run with the released watane-dev on PATH and the sibling providers checked out.
"""

import json
import time
import urllib.request

from preview import serve, stop


def call(port, host, name, args):
    request = urllib.request.Request(
        f"http://localhost:{port}/call",
        json.dumps({"fn": name, "args": args}).encode(),
        headers={"Host": f"{host}.localhost:{port}",
                 "Origin": f"http://{host}.localhost:{port}",
                 "Content-Type": "application/json"},
    )
    return json.load(urllib.request.urlopen(request, timeout=10))["value"]


def main():
    preview = serve()
    try:
        port = next(page["url"].split(":")[-1].split("/")[0]
                    for page in preview["result"]["pages"]
                    if page["local"] == "deliberation")
        space = f"s463-timer-c1-{time.time_ns()}"
        first = {"space": space, "subject": None,
                 "question": f"First {space}?", "positions": ["Yes", "No"]}
        assert call(port, "deliberation", "api.open", first) == {"err": "not_granted"}
        grants = call(port, "attitudes", "owner.access", {"space": space})["ok"]
        grant = next(row for row in grants if row["identity"] == "local/deliberation")
        assert call(port, "attitudes", "owner.approve", {
            "space": space, "identity": grant["identity"],
            "reads": grant["declared-reads"], "writes": grant["declared-writes"]}) == {"ok": None}
        assert "ok" in call(port, "deliberation", "api.open", first)
        second = {"space": space, "subject": None,
                  "question": f"Second {space}?", "positions": []}
        assert "ok" in call(port, "deliberation", "api.open", second)
        print("S463 timer C1 writes: passed")
    finally:
        stop()


if __name__ == "__main__":
    main()
