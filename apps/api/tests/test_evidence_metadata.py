"""Location metadata removal on upload (WP-0024; Mandate invariant 10).

Fixtures were written by an independent producer (Pillow 11.3.0): a phone-style JPEG with
orientation, camera make and a GPS fix in Vientiane plus XMP and IPTC blocks repeating it, and a
PNG with the same EXIF. The cleaned output was also re-read with Pillow during development
(decodes, identical pixels, orientation kept, no GPS); these tests pin the byte-level facts.
"""

import hashlib
import os
import struct
import zlib
from pathlib import Path

import pytest
from sqlalchemy import text

from proptech_api.evidence.metadata import remove_gps_ifd, strip_location
from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: F401  (pytest fixtures)
from tests.profiles_support import admin, client, conn, engine, idp, noy, other  # noqa: F401  (pytest fixtures)

FIX = Path(__file__).parent / "fixtures"
JPG = (FIX / "gps_photo.jpg").read_bytes()
PNG_GPS = (FIX / "gps_photo.png").read_bytes()
# GPS rationals as Pillow stores them (big-endian, reduced): 17° 58' 818/25" N, 102° 37' 1479/25" E, altitude 174 m.
GPS_VALUES = [struct.pack(">II", *v) for v in ((818, 25), (1479, 25), (174, 1), (102, 1))]
DB = pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="needs TEST_DATABASE_URL (PostgreSQL + PostGIS)")


def tiff(order: str, entries: list[tuple[int, int, int, bytes]], gps: list[tuple[int, int, int, bytes]] | None) -> bytes:
    """A small EXIF block: IFD0 (entries sorted by tag, optional GPS pointer), then the GPS IFD and its values."""
    head = (b"II" if order == "<" else b"MM") + struct.pack(order + "HI", 42, 8)
    ifd0 = sorted(entries + ([(0x8825, 4, 1, b"")] if gps is not None else []))
    ifd0_len = 2 + 12 * len(ifd0) + 4
    gps_at = 8 + ifd0_len
    gps_len = 2 + 12 * len(gps or []) + 4
    values, value_at = b"", gps_at + gps_len

    def entry(tag, typ, count, val):
        nonlocal values
        if tag == 0x8825:
            field = struct.pack(order + "I", gps_at)
        elif len(val) <= 4:
            field = val.ljust(4, b"\0")
        else:
            field = struct.pack(order + "I", value_at + len(values))
            values += val
        return struct.pack(order + "HHI", tag, typ, count) + field

    body0 = struct.pack(order + "H", len(ifd0)) + b"".join(entry(*e) for e in ifd0) + struct.pack(order + "I", 0)
    bodyg = (struct.pack(order + "H", len(gps)) + b"".join(entry(*e) for e in gps) + struct.pack(order + "I", 0)) if gps else b""
    return head + body0 + bodyg + values


def jpeg_with(app1_payload: bytes) -> bytes:
    seg = b"\xff\xe1" + struct.pack(">H", len(app1_payload) + 2) + app1_payload
    return b"\xff\xd8" + seg + b"\xff\xda\x00\x08pixels-follow\xff\xd9"


def scan_data(jpeg: bytes) -> bytes:
    return jpeg[jpeg.index(b"\xff\xda"):]


# --- JPEG ------------------------------------------------------------------------

def test_phone_photo_loses_every_location_but_keeps_orientation_and_pixels() -> None:
    clean, removed = strip_location(JPG, "image/jpeg")
    assert removed == ["EXIF_GPS", "IPTC", "XMP"]
    for v in GPS_VALUES:
        assert v in JPG and v not in clean                       # the coordinates themselves are gone, not just the pointer
    for ref in (struct.pack(">HHI", 1, 2, 2) + b"N\0", struct.pack(">HHI", 3, 2, 2) + b"E\0"):
        assert ref in JPG and ref not in clean                   # the GPS directory itself (inline N / E refs) is wiped
    assert b"GPSLatitude" not in clean and b"Vientiane" not in clean
    assert b"TestCam" in clean                                   # the rest of EXIF stays
    assert struct.pack(">HHIH", 0x0112, 3, 1, 6) in clean       # Orientation = 6: still displays upright
    assert scan_data(clean) == scan_data(JPG)                   # pixel data untouched


def test_cleaning_is_idempotent_and_leaves_clean_files_alone() -> None:
    once, _ = strip_location(JPG, "image/jpeg")
    assert strip_location(once, "image/jpeg") == (once, [])
    assert strip_location(PDF, "application/pdf") == (PDF, [])   # PDFs are not rewritten (recorded limitation)
    assert strip_location(PNG, "image/png") == (PNG, [])


@pytest.mark.parametrize("order", ["<", ">"])
def test_both_byte_orders(order) -> None:
    lat = struct.pack(order + "IIIIII", 17, 1, 58, 1, 3272, 100)
    block = tiff(order, [(0x0112, 3, 1, struct.pack(order + "H", 6)), (0x9999, 2, 8, b"keep-me\0")],
                 [(1, 2, 2, b"N\0"), (2, 5, 3, lat)])
    out, changed = remove_gps_ifd(block)
    assert changed and len(out) == len(block) and lat not in out and b"keep-me" in out
    assert struct.pack(order + "HHI", 1, 2, 2) + b"N\0" not in out          # inline values in the GPS directory too
    n = struct.unpack_from(order + "H", out, 8)[0]
    tags = [struct.unpack_from(order + "H", out, 10 + 12 * i)[0] for i in range(n)]
    assert tags == [0x0112, 0x9999]                              # pointer removed, order kept
    assert remove_gps_ifd(out) == (out, False)


def test_unparseable_exif_is_dropped_whole() -> None:
    bad = bytearray(tiff("<", [(0x010F, 2, 8, b"TestCam\0")], [(2, 5, 3, b"\x11" * 24)]))
    struct.pack_into("<I", bad, 8 + 2 + 12 * 1 + 8, 0x7FFF_FFF0)   # GPS pointer far outside the block
    clean, removed = strip_location(jpeg_with(b"Exif\0\0" + bytes(bad)), "image/jpeg")
    assert removed == ["EXIF_UNPARSEABLE"] and b"Exif" not in clean and b"\x11" * 24 not in clean
    assert scan_data(clean) == b"\xff\xda\x00\x08pixels-follow\xff\xd9"


def test_unknown_value_type_in_gps_is_dropped_whole() -> None:
    clean, removed = strip_location(jpeg_with(b"Exif\0\0" + tiff("<", [], [(2, 99, 3, b"\x22" * 24)])), "image/jpeg")
    assert removed == ["EXIF_UNPARSEABLE"] and b"\x22" * 24 not in clean


def test_not_a_tiff_header_is_dropped_whole() -> None:
    assert strip_location(jpeg_with(b"Exif\0\0XX*\0garbage"), "image/jpeg")[1] == ["EXIF_UNPARSEABLE"]


# --- PNG -------------------------------------------------------------------------

def test_png_exif_chunk_loses_gps_with_a_valid_crc() -> None:
    clean, removed = strip_location(PNG_GPS, "image/png")
    assert removed == ["EXIF_GPS"] and len(clean) == len(PNG_GPS)
    for v in GPS_VALUES:
        assert v not in clean
    at = clean.index(b"eXIf") - 4
    length = struct.unpack(">I", clean[at: at + 4])[0]
    body = clean[at + 8: at + 8 + length]
    assert struct.unpack(">I", clean[at + 8 + length: at + 12 + length])[0] == zlib.crc32(b"eXIf" + body) & 0xFFFFFFFF
    assert b"TestCam" in body


def test_png_xmp_text_chunk_is_removed() -> None:
    xmp = b"XML:com.adobe.xmp\x00\x00\x00\x00\x00<x:xmpmeta exif:GPSLatitude='17,58N'/>"
    chunk = struct.pack(">I", len(xmp)) + b"iTXt" + xmp + struct.pack(">I", zlib.crc32(b"iTXt" + xmp) & 0xFFFFFFFF)
    iend = PNG_GPS[PNG_GPS.index(b"IEND") - 4:]
    data = PNG_GPS[: PNG_GPS.index(b"IEND") - 4] + chunk + iend
    clean, removed = strip_location(data, "image/png")
    assert removed == ["EXIF_GPS", "XMP"] and b"GPSLatitude" not in clean and clean.endswith(iend)


# --- on the upload path ----------------------------------------------------------

@DB
def test_upload_stores_and_hashes_only_the_cleaned_image_and_audits_what_went(noy, store, scanner, conn) -> None:
    noy.onboard()
    org = noy.create_org().json()["id"]
    r = upload(noy, "PARTY", org, "OTHER", data=JPG, filename="IMG_0042.jpg")
    assert r.status_code == 201, r.text
    doc = r.json()
    clean, _ = strip_location(JPG, "image/jpeg")
    key = conn.execute(text("SELECT object_key FROM evidence.document WHERE id = :i"), {"i": doc["id"]}).scalar()
    assert store.objects[key] == clean and doc["size_bytes"] == len(clean)
    assert doc["sha256"] == hashlib.sha256(clean).hexdigest()   # the digest binds the stored evidence
    after = conn.execute(text("""SELECT after FROM audit.audit_event WHERE action = 'DOCUMENT_UPLOADED'
                                 AND resource_id = :i"""), {"i": doc["id"]}).scalar()
    assert after["metadata_removed"] == ["EXIF_GPS", "IPTC", "XMP"]
