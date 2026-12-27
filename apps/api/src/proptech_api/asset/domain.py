"""Land-title domain rules that need no database (FR-TTL-01, FR-TTL-06; DB design §5, §34).

LTD number: XXXXXX PP DDD VVVV — 6-digit record, 2-digit province, 3-digit district,
4-digit village. Stored canonical (15 digits), shown spaced. Whether PP/DDD/VVVV follow
the same numbering as the NGD reference codes is not confirmed, so a mismatch is a
*warning for review*, never a rejection.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal

LTD_DIGITS = 15


class InvalidLtd(ValueError):
    pass


def canonical_ltd(raw: str) -> str:
    """'000001 01 003 0037' / '000001-01-003-0037' → '000001010030037'. Anything else is invalid."""
    digits = re.sub(r"[\s\-./]", "", raw or "")
    if not re.fullmatch(r"[0-9]{15}", digits):
        raise InvalidLtd("a land title number has 15 digits: XXXXXX PP DDD VVVV")
    return digits


def display_ltd(canonical: str) -> str:
    return f"{canonical[:6]} {canonical[6:8]} {canonical[8:11]} {canonical[11:]}"


def ltd_parts(canonical: str) -> dict[str, str]:
    return {"record": canonical[:6], "province": canonical[6:8], "district": canonical[8:11], "village": canonical[11:]}


def _village_digits(code: str) -> str:
    """The deed's 4 village digits for a reference village code.

    NGD codes (WP-0146) are 6 digits, district then village ("104036"); only the village part is
    compared ("0036"). shortcut: assumes the deed's 4 digits are NGD's village number, not yet
    confirmed on a real deed; revisit when one is checked."""
    code = code.strip()
    return code[-3:].zfill(4) if len(code) >= 6 else code.zfill(4)[-4:]


def consistency_warnings(canonical: str, province_code: str | None, district_code: str | None,
                         village_code: str | None) -> list[str]:
    """Compare the number's segments with the chosen location's reference codes, where both exist."""
    parts, out = ltd_parts(canonical), []
    if province_code and parts["province"] != province_code.strip().zfill(2):
        out.append("LTD_PROVINCE_MISMATCH")
    if district_code and parts["district"] != district_code.strip().zfill(3)[-3:]:
        out.append("LTD_DISTRICT_MISMATCH")
    if village_code and parts["village"] != _village_digits(village_code):
        out.append("LTD_VILLAGE_MISMATCH")
    return out


def norm_text(value: str | None) -> str | None:
    """Comparison key only (never stored in place of the source): NFC, no spaces/punctuation, casefolded."""
    if not value:
        return None
    s = unicodedata.normalize("NFC", value).casefold()
    s = "".join(ch for ch in s if unicodedata.category(ch)[0] in "LMN")
    return s or None


@dataclass(frozen=True)
class Fingerprint:
    """The duplicate-detection key fields of one title (DB design §34)."""
    barcode: str | None
    cadastral_ref: str | None
    issue_number: str | None
    issue_date: object | None
    plot_no: str | None
    district_id: object
    village_id: object | None
    deed_area_sqm: Decimal | None
    holder_name: str | None


def _close(a: Decimal | None, b: Decimal | None, tolerance: Decimal) -> bool:
    if a is None or b is None or a <= 0 or b <= 0:
        return False
    return abs(a - b) <= tolerance * max(a, b)


def classify(new: Fingerprint, old: Fingerprint) -> tuple[str, list[str]] | None:
    """EXACT_MATCH / PROBABLE_DUPLICATE / POSSIBLE_DUPLICATE with the fields that matched, or None.

    Never merges: the result is a flag for a reviewer (FR-TTL-06).
    """
    same = lambda a, b: a is not None and b is not None and a == b  # noqa: E731
    bc_new, bc_old = norm_text(new.barcode), norm_text(old.barcode)
    if same(bc_new, bc_old):
        return "EXACT_MATCH", ["barcode"]
    if same(norm_text(new.issue_number), norm_text(old.issue_number)) and same(new.issue_date, old.issue_date) \
            and new.district_id == old.district_id:
        return "EXACT_MATCH", ["issue_number", "issue_date", "district"]
    same_place = new.district_id == old.district_id
    if same_place and same(norm_text(new.cadastral_ref), norm_text(old.cadastral_ref)):
        return "PROBABLE_DUPLICATE", ["cadastral_ref", "district"]
    village_or_district = (new.village_id == old.village_id) if new.village_id and old.village_id else same_place
    if village_or_district and same(norm_text(new.plot_no), norm_text(old.plot_no)) \
            and _close(new.deed_area_sqm, old.deed_area_sqm, Decimal("0.01")):
        return "PROBABLE_DUPLICATE", ["plot_no", "location", "deed_area"]
    if same_place and same(norm_text(new.holder_name), norm_text(old.holder_name)) \
            and _close(new.deed_area_sqm, old.deed_area_sqm, Decimal("0.02")):
        return "POSSIBLE_DUPLICATE", ["holder_name", "district", "deed_area"]
    return None
