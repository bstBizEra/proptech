"""Land-title domain rules without a database (FR-TTL-01, FR-TTL-06; DB design §5, §34)."""

import uuid
from datetime import date
from decimal import Decimal

import pytest

from proptech_api.asset.domain import (
    Fingerprint, InvalidLtd, canonical_ltd, classify, consistency_warnings, display_ltd, ltd_parts, norm_text,
)

D1, D2 = uuid.uuid4(), uuid.uuid4()
V1, V2 = uuid.uuid4(), uuid.uuid4()


@pytest.mark.parametrize("raw", ["000001 01 003 0037", "000001010030037", " 000001-01-003-0037 ", "000001.01.003.0037"])
def test_ltd_numbers_canonicalize_to_15_digits(raw) -> None:
    assert canonical_ltd(raw) == "000001010030037"
    assert display_ltd("000001010030037") == "000001 01 003 0037"
    assert ltd_parts("000001010030037") == {"record": "000001", "province": "01", "district": "003", "village": "0037"}


@pytest.mark.parametrize("raw", ["", "00000101003003", "0000010100300371", "00000101003003A", "000001 01 003 ໓໗",
                                 "１２３４５６７８９０１２３４５"])
def test_anything_else_is_not_an_ltd_number(raw) -> None:
    with pytest.raises(InvalidLtd):
        canonical_ltd(raw)


def test_lao_digits_and_fullwidth_digits_are_refused_not_silently_converted() -> None:
    # Normalising another script's digits would change the source value (INV-LTD-08); the user re-types it.
    with pytest.raises(InvalidLtd):
        canonical_ltd("໐໐໐໐໐໑ ໐໑ ໐໐໓ ໐໐໓໗")


@pytest.mark.parametrize("codes,expected", [
    (("01", None, None), []),
    (("02", None, None), ["LTD_PROVINCE_MISMATCH"]),
    (("01", "003", "0037"), []),
    (("01", "004", None), ["LTD_DISTRICT_MISMATCH"]),
    (("1", "3", "37"), []),                      # reference codes without leading zeros
    ((None, None, None), []),                    # nothing to compare: no warning, no guess
    (("01", None, "0038"), ["LTD_VILLAGE_MISMATCH"]),
    (("01", "003", "003037"), []),               # WP-0146: NGD code = district 003 + village 037
    (("01", "003", "003038"), ["LTD_VILLAGE_MISMATCH"]),
    (("01", "003", "1203037"), []),              # 7-digit NGD code (province 12): village part only
])
def test_number_segments_are_compared_only_where_reference_codes_exist(codes, expected) -> None:
    assert consistency_warnings("000001010030037", *codes) == expected


def test_comparison_keys_ignore_spacing_case_and_punctuation_only() -> None:
    assert norm_text(" ນາງ  ນ້ອຍ ") == norm_text("ນາງນ້ອຍ")
    assert norm_text("VTE-01/23") == norm_text("vte 0123")
    assert norm_text("ນາງ ນ້ອຍ") != norm_text("ນາງ ນ້ອຍ ສີ")
    assert norm_text("  ") is None


def fp(**kw) -> Fingerprint:
    base = dict(barcode=None, cadastral_ref=None, issue_number=None, issue_date=None, plot_no=None,
                district_id=D1, village_id=V1, deed_area_sqm=Decimal("600"), holder_name="ນາງ ນ້ອຍ")
    return Fingerprint(**{**base, **kw})


# Golden duplicate fixtures (FR-TTL-06): (new, existing, expected class, matched fields)
GOLDEN = [
    ("same barcode, everything else different",
     fp(barcode="LA-123 456"), fp(barcode="la123456", district_id=D2, deed_area_sqm=Decimal("10")),
     "EXACT_MATCH", ["barcode"]),
    ("same issue number and date in the same district",
     fp(issue_number="0123/2015", issue_date=date(2015, 3, 1)), fp(issue_number="0123-2015", issue_date=date(2015, 3, 1)),
     "EXACT_MATCH", ["issue_number", "issue_date", "district"]),
    ("same issue number, different date",
     fp(issue_number="0123/2015", issue_date=date(2015, 3, 1), holder_name="A"),
     fp(issue_number="0123/2015", issue_date=date(2016, 3, 1), holder_name="B"), None, None),
    ("same cadastral reference in the same district",
     fp(cadastral_ref="VTE/03/112"), fp(cadastral_ref="vte 03 112", holder_name="other"),
     "PROBABLE_DUPLICATE", ["cadastral_ref", "district"]),
    ("same cadastral reference in another district",
     fp(cadastral_ref="VTE/03/112", holder_name="A"), fp(cadastral_ref="VTE/03/112", district_id=D2, holder_name="B"),
     None, None),
    ("same plot, same village, area within 1 %",
     fp(plot_no="45", deed_area_sqm=Decimal("600")), fp(plot_no="45", deed_area_sqm=Decimal("605"), holder_name="x"),
     "PROBABLE_DUPLICATE", ["plot_no", "location", "deed_area"]),
    ("same plot, same village, area 5 % apart",
     fp(plot_no="45", deed_area_sqm=Decimal("600"), holder_name="A"),
     fp(plot_no="45", deed_area_sqm=Decimal("630"), holder_name="B"), None, None),
    ("same plot in another village of the same district",
     fp(plot_no="45", holder_name="A"), fp(plot_no="45", village_id=V2, holder_name="B"), None, None),
    ("same holder name, same district, area within 2 %",
     fp(deed_area_sqm=Decimal("600")), fp(deed_area_sqm=Decimal("590"), village_id=V2),
     "POSSIBLE_DUPLICATE", ["holder_name", "district", "deed_area"]),
    ("same holder, area 10 % apart (a second plot of the same person)",
     fp(deed_area_sqm=Decimal("600")), fp(deed_area_sqm=Decimal("660")), None, None),
    ("nothing in common", fp(holder_name="A"), fp(holder_name="B", district_id=D2), None, None),
    ("missing values never match each other", fp(barcode=None, plot_no=None, holder_name=None),
     fp(barcode=None, plot_no=None, holder_name=None), None, None),
]


@pytest.mark.parametrize("case,new,old,expected,fields", GOLDEN, ids=[g[0] for g in GOLDEN])
def test_duplicate_classification_golden_fixtures(case, new, old, expected, fields) -> None:
    result = classify(new, old)
    assert (result[0] if result else None) == expected
    if fields:
        assert result[1] == fields


def test_the_strongest_class_wins() -> None:
    both = classify(fp(barcode="B1", cadastral_ref="C1"), fp(barcode="B1", cadastral_ref="C1"))
    assert both == ("EXACT_MATCH", ["barcode"])
