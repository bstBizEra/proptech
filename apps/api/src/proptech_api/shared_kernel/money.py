"""Money and measurement primitives (TF-001 §6.4).

Money and area are decimal, never binary floating-point. All monetary results
are quantized to 4 decimal places (NUMERIC(20,4) parity) with ROUND_HALF_UP.
The rounding policy is part of the frozen calculation contract: intermediate
arithmetic stays exact; quantization happens once per published figure. Golden
vectors in contracts/valuation/ pin this behavior — changing it is a
valuation-methodology change (TF-001 §18), not a refactor.
"""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP

MONEY_EXPONENT = Decimal("0.0001")
AREA_EXPONENT = Decimal("0.0001")

SUPPORTED_CURRENCIES = frozenset({"LAK", "USD", "THB"})


def quantize_money(value: Decimal) -> Decimal:
    return value.quantize(MONEY_EXPONENT, rounding=ROUND_HALF_UP)


def require_currency(code: str) -> str:
    if code not in SUPPORTED_CURRENCIES:
        raise ValueError(f"unsupported currency: {code!r}")
    return code


def require_positive(name: str, value: Decimal) -> Decimal:
    if not isinstance(value, Decimal):
        raise TypeError(f"{name} must be Decimal, got {type(value).__name__}")
    if value <= 0:
        raise ValueError(f"{name} must be > 0, got {value}")
    return value


def require_non_negative(name: str, value: Decimal) -> Decimal:
    if not isinstance(value, Decimal):
        raise TypeError(f"{name} must be Decimal, got {type(value).__name__}")
    if value < 0:
        raise ValueError(f"{name} must be >= 0, got {value}")
    return value
