"""Location metadata removal for uploaded images (WP-0024; Mandate invariant 10, data minimization).

A phone photo of a deed or a plot usually carries where and when it was taken (EXIF GPS), and
editing tools add XMP or IPTC blocks that can repeat it. A deed photo is evidence of the deed,
not of where its holder stood, so every image is cleaned on the server before it is hashed,
scanned and stored — whatever client sent it. Clients may clean first; that is not the control.

What is removed:
- JPEG: the GPS directory inside EXIF (its pointer is taken out of IFD0 and every byte of the
  directory and its values is zeroed; the rest of EXIF, including orientation, is kept so photos
  still display upright); whole XMP segments (APP1) and IPTC / Photoshop segments (APP13).
- PNG: the GPS directory inside an eXIf chunk (same treatment, CRC recomputed); XMP iTXt chunks.

Fail closed: EXIF that cannot be parsed safely is dropped whole (the photo may then display
rotated; it never leaks a location). The pixel data is never touched. PDFs are not rewritten:
scanned deeds are images inside the PDF and PDF metadata is out of scope (recorded limitation).
"""

from __future__ import annotations

import struct
import zlib

GPS_POINTER = 0x8825
_TYPE_SIZES = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4}
_EXIF = b"Exif\x00\x00"
_XMP = (b"http://ns.adobe.com/xap/1.0/\x00", b"http://ns.adobe.com/xmp/extension/\x00")


class _Unsafe(Exception):
    """The structure is not what it claims to be; the caller drops it instead of guessing."""


def strip_location(data: bytes, media_type: str) -> tuple[bytes, list[str]]:
    """Return the cleaned bytes and what was removed (stable codes for the audit trail)."""
    if media_type == "image/jpeg":
        return _jpeg(data)
    if media_type == "image/png":
        return _png(data)
    return data, []


def remove_gps_ifd(tiff: bytes) -> tuple[bytes, bool]:
    """Take the GPS directory out of a TIFF/EXIF block. Same length out; raises _Unsafe on malformed input."""
    if len(tiff) < 8:
        raise _Unsafe("short TIFF header")
    order = {b"II": "<", b"MM": ">"}.get(tiff[:2])
    if order is None or struct.unpack(order + "H", tiff[2:4])[0] != 42:
        raise _Unsafe("not a TIFF header")
    buf = bytearray(tiff)

    def u16(at: int) -> int:
        if at < 0 or at + 2 > len(buf):
            raise _Unsafe("offset out of range")
        return struct.unpack_from(order + "H", buf, at)[0]

    def u32(at: int) -> int:
        if at < 0 or at + 4 > len(buf):
            raise _Unsafe("offset out of range")
        return struct.unpack_from(order + "I", buf, at)[0]

    ifd0 = u32(4)
    n = u16(ifd0)
    end = ifd0 + 2 + 12 * n + 4                       # entries + next-IFD offset
    if end > len(buf):
        raise _Unsafe("IFD0 runs past the block")
    entries = [bytes(buf[ifd0 + 2 + 12 * i: ifd0 + 14 + 12 * i]) for i in range(n)]
    gps = [i for i, e in enumerate(entries) if struct.unpack(order + "H", e[:2])[0] == GPS_POINTER]
    if not gps:
        return bytes(buf), False
    if len(gps) > 1:
        raise _Unsafe("more than one GPS pointer")
    gps_at = struct.unpack(order + "I", entries[gps[0]][8:12])[0]

    # Zero the GPS directory and every value it points to.
    m = u16(gps_at)
    gps_end = gps_at + 2 + 12 * m + 4
    if gps_end > len(buf):
        raise _Unsafe("GPS IFD runs past the block")
    for i in range(m):
        e = gps_at + 2 + 12 * i
        typ, count = u16(e + 2), u32(e + 4)
        if typ not in _TYPE_SIZES:
            raise _Unsafe("unknown TIFF type")
        size = _TYPE_SIZES[typ] * count
        if size > 4:
            at = u32(e + 8)
            if at + size > len(buf):
                raise _Unsafe("GPS value out of range")
            buf[at: at + size] = bytes(size)
    buf[gps_at: gps_end] = bytes(gps_end - gps_at)

    # Rebuild IFD0 without the pointer: same footprint, entries stay sorted, 12 zero bytes at the end.
    kept = b"".join(e for i, e in enumerate(entries) if i != gps[0])
    next_ifd = bytes(buf[ifd0 + 2 + 12 * n: end])
    buf[ifd0:end] = struct.pack(order + "H", n - 1) + kept + next_ifd + bytes(12)
    return bytes(buf), True


def _jpeg(data: bytes) -> tuple[bytes, list[str]]:
    out, removed, i = bytearray(data[:2]), [], 2     # SOI
    while i + 4 <= len(data):
        if data[i] != 0xFF:
            break                                     # not a marker where one belongs: leave the rest untouched
        marker = data[i + 1]
        if marker == 0xDA or 0xD0 <= marker <= 0xD9:  # start of scan / standalone: pixel data follows
            break
        length = struct.unpack(">H", data[i + 2: i + 4])[0]
        seg_end = i + 2 + length
        if length < 2 or seg_end > len(data):
            break
        payload = data[i + 4: seg_end]
        if marker == 0xE1 and payload.startswith(_EXIF):
            try:
                tiff, changed = remove_gps_ifd(payload[len(_EXIF):])
                if changed:
                    removed.append("EXIF_GPS")
                out += data[i: i + 4] + _EXIF + tiff
            except _Unsafe:
                removed.append("EXIF_UNPARSEABLE")    # dropped whole: fail closed
        elif marker == 0xE1 and payload.startswith(_XMP):
            removed.append("XMP")
        elif marker == 0xED:
            removed.append("IPTC")
        else:
            out += data[i: seg_end]
        i = seg_end
    out += data[i:]
    return bytes(out), sorted(set(removed))


def _png(data: bytes) -> tuple[bytes, list[str]]:
    out, removed, i = bytearray(data[:8]), [], 8      # signature
    while i + 12 <= len(data):
        length = struct.unpack(">I", data[i: i + 4])[0]
        ctype = data[i + 4: i + 8]
        chunk_end = i + 12 + length
        if chunk_end > len(data):
            break
        body = data[i + 8: i + 8 + length]
        if ctype == b"eXIf":
            try:
                tiff, changed = remove_gps_ifd(body)
                if changed:
                    removed.append("EXIF_GPS")
                out += data[i: i + 8] + tiff + struct.pack(">I", zlib.crc32(ctype + tiff) & 0xFFFFFFFF)
            except _Unsafe:
                removed.append("EXIF_UNPARSEABLE")
        elif ctype == b"iTXt" and body.startswith(b"XML:com.adobe.xmp\x00"):
            removed.append("XMP")
        else:
            out += data[i: chunk_end]
        i = chunk_end
        if ctype == b"IEND":
            break
    out += data[i:]
    return bytes(out), sorted(set(removed))
