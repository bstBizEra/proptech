"""Deed OCR (WP-0051): Tesseract text → suggested fields, and the endpoint's safety rules.

The fixture is the real Tesseract 5.3.0 lao+eng output for a synthetic deed (invented names and
numbers), rendered with Noto Sans Lao. It keeps the OCR's own mistakes: an extra tone mark in
"ວັນທີ່ອອກ", ໍ+າ instead of ຳ, a garbled certification label, "ມ?" for "ມ²", "48-8" for "48-B".
"""

from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from proptech_api.evidence.scanner import ScannerUnavailable, Verdict
from proptech_api.ocr import router as ocr_router
from proptech_api.ocr.client import OcrUnavailable
from proptech_api.ocr.deed import extract

TESSERACT_TEXT = """ໃບຕາດິນ
ເລກທີໃບຕາດິນ: 0101 2345 6789 012
ເລກທີອອກ: 1234/ຫທດ
ອອກທີ່: ນະຄອນຫຼວງວຽງຈັນ ວັນທີ່ອອກ: 15/08/2019
ຜູ້ຖີໃບຕາດິນ: ທ້າວ ສົມໃຈ ພົມມະຈັນ
ຄູ່ສົມລົດ: ນາງ ບົວໄລ ພົມມະຈັນ
ວັນທີໄດ້ມາ: 02/03/2015
ເລກຕອນດິນ: 125 ເລກແຜ່ນ: 7 ແຜນທີ່ເລກທີ: 48-8
ເນື້ອທີ່ຕາມໃບຕາຕິນ: 1,250.50 ມ?
ເນື້ອທີ່ສໍາຫຼວດ: 1,248 ມໃ
ມາດຕາສ່ວນ 1 : 2000

ວັນທີຍັ່ງຢັນ: 20/08/2019
"""


def test_a_tesseract_read_deed_becomes_suggestions() -> None:
    r = extract(TESSERACT_TEXT)
    got = {k: (s.value, s.confidence) for k, s in r.fields.items()}
    assert got["ltd_number"] == ("010123456789012", "HIGH")
    assert got["issue_date"] == ("2019-08-15", "HIGH")          # label read with an extra tone mark
    assert got["acquired_on"] == ("2015-03-02", "HIGH")
    assert got["certification_date"] == ("2019-08-20", "LOW")   # garbled label: classified by its words
    assert got["deed_area_sqm"] == ("1250.5", "HIGH")           # unit unreadable, number kept
    assert got["survey_area_sqm"] == ("1248", "HIGH")           # ໍ+າ folded to ຳ
    assert got["issue_number"] == ("1234/ຫທດ", "HIGH")
    assert got["plot_no"] == ("125", "HIGH")
    assert got["sheet_no"] == ("7", "HIGH")
    assert got["map_scale_denominator"] == ("2000", "HIGH")
    assert got["issue_place_lo"] == ("ນະຄອນຫຼວງວຽງຈັນ", "HIGH")
    assert r.people == ["ທ້າວ ສົມໃຈ ພົມມະຈັນ", "ນາງ ບົວໄລ ພົມມະຈັນ"]


# WP-0147: the older Vientiane layout as Tesseract --psm 6 reads it (invented values), with its mistakes:
# "+" and "ະ" for ":", a garbled registration-book label, an unreadable area next to the scale whose
# "1/" was lost, noise after the holder's name, and the issue date stamped in English.
OLDER_LAYOUT_TEXT = """ສາທາລະນະລັດ ປະຊາທິປະໄຕ ປະຊາຊົນລາວ
ກະຊວງຊັບພະຍາກອນທໍາມະຊາດ ແລະ ສິ່ງແວດລ້ອມ ທີ່ຕັ້ງຕອນດິນ + 01. 004. 0012. g
ສິ່ງແວດລ້ອມນະຄອນຫລວງວຽງຈັນ ia ເມືອງ : ສີສັດຕະນາກ
ເລກທີ 777 ບ້ານ : ໂພນສີນວນ
ອອກຄັ້ງທີ : 1 ໜ່ວຍ : 12
ອອກໃຫ້ແກ່ : ນາງ ສົມສີ ທົດສອບ າກຍ ກ ກາປ
ປື້ມທະບຽນທີຕິນເຫຼ້ມທຶ : 5 ໃບທີ ະ 17 ແຜນທີ່ຕາດິນເລກທີ : B-100-200
ຕອນດິນເລກທີ : 210 ເນື້ອທີ່ດິນ ະ ອຫຼ ຕາແມັດ, ມາດຕາສ່ວນ : 500.
ອອກທີ່ :ນະຄອນຫຼວງວຽງຈັນ ວັນທີ,ເດືອນປີ : 12 MAR 2021
"""


def test_the_older_vientiane_layout_becomes_suggestions() -> None:
    r = extract(OLDER_LAYOUT_TEXT)
    got = {k: (s.value, s.confidence) for k, s in r.fields.items()}
    assert got["ltd_number"] == ("000777010040012", "LOW")      # number + location code, joined by us
    assert got["plot_no"] == ("210", "HIGH")
    assert got["registration_book_no"] == ("5", "HIGH")
    assert got["sheet_no"] == ("17", "HIGH")
    assert got["land_map_no"] == ("B-100-200", "HIGH")
    assert got["map_scale_denominator"] == ("500", "HIGH")
    assert got["issue_date"] == ("2021-03-12", "HIGH")
    assert got["issue_place_lo"] == ("ນະຄອນຫຼວງວຽງຈັນ", "HIGH")
    assert "deed_area_sqm" not in got                             # the scale's 500 is not taken as the area
    assert r.people == ["ນາງ ສົມສີ ທົດສອບ"]                    # trailing OCR noise words dropped


def test_stamp_noise_after_the_place_label_is_not_offered_as_a_place() -> None:
    assert "issue_place_lo" not in extract("ອອກທີ່ :ນະ ຈ +. 88 DEC 1").fields


def test_lao_digits_and_a_lone_number_are_low_confidence_guesses() -> None:
    r = extract("ໃບຢັ້ງຢືນ\n໐໑໐໑ ໒໓໔໕ ໖໗໘໙ ໐໑໒\nໃຫ້ໄວ້ ໑໕/໐໘/໒໐໑໙")
    assert (r.fields["ltd_number"].value, r.fields["ltd_number"].confidence) == ("010123456789012", "LOW")
    assert (r.fields["issue_date"].value, r.fields["issue_date"].confidence) == ("2019-08-15", "LOW")


def test_nothing_is_invented_from_unrelated_text() -> None:
    r = extract("Hello world\n12345\n31/02/2019 is not a date")
    assert r.fields == {} and r.people == []


# --- endpoint rules ----------------------------------------------------------------------------

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 64


class _Ocr:
    engine = "tesseract test"

    def __init__(self, text: str = TESSERACT_TEXT, down: bool = False) -> None:
        self.text, self.down, self.calls = text, down, 0

    def read(self, data: bytes, media_type: str) -> str:
        self.calls += 1
        if self.down:
            raise OcrUnavailable("down")
        assert media_type == "image/png"
        return self.text


class _Scanner:
    def __init__(self, status: str | None) -> None:
        self.status = status

    def scan(self, data: bytes) -> Verdict:
        if self.status is None:
            raise ScannerUnavailable("down")
        return Verdict(self.status, "clamd test", "Eicar" if self.status == "INFECTED" else None)


def _caller(status: str = "ACTIVE") -> SimpleNamespace:
    return SimpleNamespace(account=SimpleNamespace(id=uuid.uuid4(), status=status))


def _code(exc: pytest.ExceptionInfo[HTTPException]) -> tuple[int, str | None]:
    d = exc.value.detail
    return exc.value.status_code, (d.get("code") if isinstance(d, dict) else None)


def test_the_endpoint_returns_suggestions_and_keeps_nothing() -> None:
    ocr = _Ocr()
    r = ocr_router._read(PNG, _caller(), _Scanner("CLEAN"), ocr)
    assert r.fields["ltd_number"].value == "010123456789012" and r.engine == "tesseract test"
    assert ocr.calls == 1


def test_inactive_accounts_cannot_use_it() -> None:
    with pytest.raises(HTTPException) as e:
        ocr_router._read(PNG, _caller("PENDING_VERIFICATION"), None, _Ocr())
    assert e.value.status_code == 403


def test_only_pdf_jpeg_png_are_read() -> None:
    with pytest.raises(HTTPException) as e:
        ocr_router._read(b"GIF89a....", _caller(), None, _Ocr())
    assert _code(e) == (415, "UNSUPPORTED_TYPE")


def test_an_infected_file_never_reaches_the_ocr() -> None:
    ocr = _Ocr()
    with pytest.raises(HTTPException) as e:
        ocr_router._read(PNG, _caller(), _Scanner("INFECTED"), ocr)
    assert _code(e) == (422, "MALWARE_DETECTED") and ocr.calls == 0


def test_a_down_scanner_does_not_block_reading() -> None:
    assert ocr_router._read(PNG, _caller(), _Scanner(None), _Ocr()).people


@pytest.mark.parametrize("ocr", [None, _Ocr(down=True)])
def test_no_ocr_service_is_a_clear_503(ocr) -> None:  # noqa: ANN001
    with pytest.raises(HTTPException) as e:
        ocr_router._read(PNG, _caller(), None, ocr)
    assert _code(e) == (503, "OCR_UNAVAILABLE")


def test_each_account_has_an_hourly_budget() -> None:
    c = _caller()
    for _ in range(ocr_router.READS_PER_HOUR):
        ocr_router._read(PNG, c, None, _Ocr())
    with pytest.raises(HTTPException) as e:
        ocr_router._read(PNG, c, None, _Ocr())
    assert e.value.status_code == 429
