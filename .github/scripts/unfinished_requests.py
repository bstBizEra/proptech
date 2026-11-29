"""Summarise the API request log (WP-0038): requests that started but never finished, and slow ones.

Usage: python unfinished_requests.py /tmp/api.log [slow_ms] [label]
The web BFF writes the same format to /tmp/web.log since WP-0043 (label "BFF")."""

import re
import sys

START = re.compile(r"req (\d+) start (\S+) (\S+)")
END = re.compile(r"req (\d+) end (\S+) (\S+) (\S+) (\d+)ms")


def summarise(lines, slow_ms=2000):
    started, unfinished_order, slow = {}, [], []
    for line in lines:
        if m := START.search(line):
            started[m.group(1)] = f"{m.group(2)} {m.group(3)}"
            unfinished_order.append(m.group(1))
        elif m := END.search(line):
            started.pop(m.group(1), None)
            if int(m.group(5)) >= slow_ms:
                slow.append(f"{m.group(5)}ms {m.group(2)} {m.group(3)} {m.group(4)} (req {m.group(1)})")
    unfinished = [f"req {rid} {started[rid]}" for rid in unfinished_order if rid in started]
    return unfinished, slow


if __name__ == "__main__":
    path = sys.argv[1]
    threshold = int(sys.argv[2]) if len(sys.argv) > 2 else 2000
    label = sys.argv[3] if len(sys.argv) > 3 else "API"
    with open(path, encoding="utf-8", errors="replace") as f:
        unfinished, slow = summarise(f)
    print(f"== {label} requests that never finished: {len(unfinished)}")
    print("\n".join(unfinished) or "(none)")
    print(f"== {label} requests slower than {threshold} ms: {len(slow)}")
    print("\n".join(slow) or "(none)")
