"""The network source of a request, for per-source budgets (moved from contact in WP-0130 so sharing can use it)."""

from __future__ import annotations

import ipaddress
import os

from fastapi import Request


def _is_trusted(hop: str, proxies: list[str]) -> bool:
    for entry in proxies:
        if hop == entry:
            return True
        try:
            if ipaddress.ip_address(hop) in ipaddress.ip_network(entry, strict=False):
                return True
        except ValueError:
            continue
    return False


def client_source(request: Request) -> str:
    """The client's address (WP-0113 PT-01): the socket peer, unless the peer is a trusted proxy.

    X-Forwarded-For is read right to left only through proxies listed in TRUSTED_PROXIES (comma-separated
    addresses or CIDRs); the first hop that is not a trusted proxy is the client. With none configured the
    header is ignored, so a client cannot rotate its own header to dodge the per-source limit.
    """
    peer = request.client.host if request.client else "unknown"
    proxies = [p.strip() for p in os.environ.get("TRUSTED_PROXIES", "").split(",") if p.strip()]
    forwarded = request.headers.get("x-forwarded-for", "")
    hops = [h.strip() for h in forwarded.split(",") if h.strip()] + [peer]
    for hop in reversed(hops):
        if not _is_trusted(hop, proxies):
            return hop
    return hops[0]                          # every hop is a trusted proxy: the leftmost is the best we know
