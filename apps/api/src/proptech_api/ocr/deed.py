"""Lao land title deed: OCR text → suggested deed fields (WP-0051).

OCR never becomes data on its own (land-title-database-design §19: "OCR should never silently become
authoritative data"). This module only proposes values for the registration form; the person sees
each suggestion next to the field, accepts or corrects it, and the normal deed validation and review
apply afterwards. Nothing here is stored.

Values are anchored on the labels printed on the deed (the same Lao wording the form uses). A value
found next to its label is HIGH confidence; one found by shape alone (a lone 15-digit number, the only
date on the page) is LOW.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

LAO_DIGITS = str.maketrans("໐໑໒໓໔໕໖໗໘໙", "0123456789")
DATE = re.compile(r"(?<!\d)(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})(?!\d)")
NUMBER = r"(\d[\d,.\s]*\d|\d)"
AREA_UNITS = r"(?:ມ\s*²|ມ\s*2|ມ2|m\s*²|m\s*2|ຕາແມັດ|ຕາລາງແມັດ|sq\.?\s*m)"
MONTHS = {m: i for i, m in enumerate(("JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV",
                                     "DEC"), 1)}
NAMED_DATE = re.compile(r"(?<!\d)(\d{1,2})\s+(" + "|".join(MONTHS) + r")[A-Z]*\.?\s+(\d{4})(?!\d)", re.I)
# OCR reads the printed ":" after a label as "ະ" or "+"; neither can start a value.
LABEL_SEP = " :.-ະ+"
HONORIFIC = re.compile(r"(?:^|\s)(ທ້າວ|ນາງ|ທ່ານ)\s*([^\d\n:/,()]{2,60})")

# Printed labels (Lao) per field; the value follows the label on the same line.
LABELS: dict[str, tuple[str, ...]] = {
    "ltd_number": ("ເລກທີໃບຕາດິນ", "ໃບຕາດິນເລກທີ", "ໃບຕາດິນ ເລກທີ"),
    "issue_number": ("ເລກທີອອກ",),
    "issue_date": ("ວັນທີອອກ", "ອອກໃຫ້ວັນທີ", "ລົງວັນທີ", "ອອກວັນທີ", "ວັນທີ,ເດືອນປີ", "ວັນທີ, ເດືອນປີ"),
    "issue_place_lo": ("ອອກທີ່", "ອອກໃຫ້ທີ່"),
    "acquired_on": ("ວັນທີໄດ້ມາ", "ໄດ້ມາວັນທີ"),
    "term_end": ("ໝົດອາຍຸ", "ສິດໝົດອາຍຸ"),
    "certification_date": ("ວັນທີຢັ້ງຢືນ", "ຢັ້ງຢືນວັນທີ"),
    "plot_no": ("ເລກຕອນດິນ", "ຕອນດິນເລກທີ", "ຕອນເລກທີ"),
    "sheet_no": ("ເລກແຜ່ນ", "ແຜ່ນເລກທີ", "ແຜ່ນທີ", "ໃບທີ"),
    "land_map_no": ("ແຜນທີ່ເລກທີ", "ເລກແຜນທີ່", "ແຜນທີ່ຕາດິນເລກທີ"),
    "registration_book_no": ("ປຶ້ມທະບຽນ", "ປື້ມທະບຽນ", "ສະໝຸດທະບຽນ", "ປຶ້ມເລກທີ"),
    "map_scale": ("ມາດຕາສ່ວນ",),
    # WP-0147: the older Vientiane deed prints the location code and the title number apart.
    "location_code": ("ທີ່ຕັ້ງຕອນດິນ",),
    "deed_area_sqm": ("ເນື້ອທີ່ຕາມໃບຕາດິນ", "ເນື້ອທີ່ທັງໝົດ", "ເນື້ອທີ່"),
    "survey_area_sqm": ("ເນື້ອທີ່ສຳຫຼວດ", "ສຳຫຼວດຕົວຈິງ"),
}
DATE_FIELDS = ("issue_date", "acquired_on", "term_end", "certification_date")
# Words near a date when its printed label is unreadable (tone marks already folded away).
DATE_HINTS = (("certification_date", ("ຢືນ", "ຢັນ", "ຍັງ", "ຮັບຮອງ")), ("term_end", ("ອາຍຸ",)),
              ("acquired_on", ("ໄດມາ", "ໄດ້ມາ")), ("issue_date", ("ອອກ",)))
CODE_FIELDS = ("issue_number", "plot_no", "sheet_no", "land_map_no", "registration_book_no")


@dataclass
class Suggestion:
    value: str
    confidence: str  # "HIGH" next to its printed label, "LOW" found by shape alone


@dataclass
class DeedSuggestions:
    fields: dict[str, Suggestion] = field(default_factory=dict)
    people: list[str] = field(default_factory=list)  # names as printed, holder first


def normalise(text: str) -> str:
    """Collapse spaces, Lao digits to ASCII, and a stamped "09 DEC 2022" to "09/12/2022"."""
    text = NAMED_DATE.sub(lambda m: f"{m.group(1)}/{MONTHS[m.group(2).upper()[:3]]:02d}/{m.group(3)}", text.translate(LAO_DIGITS))
    return "\n".join(re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines())


def _iso(day: str, month: str, year: str) -> str | None:
    """A real calendar date (31/02 is refused) within deed years, as YYYY-MM-DD."""
    try:
        d = date(int(year), int(month), int(day))
    except ValueError:
        return None
    return d.isoformat() if 1950 <= d.year <= 2100 else None


TONE_MARKS = "່້໊໋"


def _fold(text: str) -> tuple[str, list[int]]:
    """Text for label matching: OCR adds or drops tone marks and splits ຳ into ໍ+າ. Returns the folded
    text and, for each folded character, its index in the original (so values come from the original)."""
    folded: list[str] = []
    index: list[int] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "ໍ" and i + 1 < len(text) and text[i + 1] == "າ":   # ໍ + າ → ຳ
            folded.append("ຳ"); index.append(i); i += 2
            continue
        if ch not in TONE_MARKS:
            folded.append(ch); index.append(i)
        i += 1
    return "".join(folded), index


def _after_label(lines: list[str], labels: tuple[str, ...]) -> list[str]:
    """The text after each occurrence of a label on its line (or the next line when the label ends it)."""
    out = []
    for i, line in enumerate(lines):
        folded, index = _fold(line)
        for label in labels:
            flabel = _fold(label)[0]
            at = folded.find(flabel)
            if at >= 0:
                end = at + len(flabel)
                start = index[end] if end < len(index) else len(line)
                rest = line[start:].lstrip(LABEL_SEP)
                if not rest and i + 1 < len(lines):
                    rest = lines[i + 1]
                out.append(rest)
    return out


def _ltd(text: str) -> str | None:
    for m in re.finditer(r"(?<!\d)(\d[\d \-./]{13,28}\d)(?!\d)", text):
        digits = re.sub(r"\D", "", m.group(1))
        if len(digits) == 15:
            return digits
    return None


def _area(text: str) -> str | None:
    text = text.split("ມາດຕາ")[0]  # the scale printed on the same line is not an area
    m = re.search(NUMBER + r"\s*" + AREA_UNITS, text) or re.search(NUMBER, text)
    if not m:
        return None
    raw = m.group(1).replace(" ", "")
    # "1,250.50" → 1250.50 ; "1.250" (thousands dot) is kept as printed only when it has 3 decimals
    raw = raw.replace(",", "")
    try:
        value = float(raw)
    except ValueError:
        return None
    return f"{value:g}" if value > 0 else None


# A Lao word cannot start with a following vowel or tone mark (ະ ັ າ ຳ ິ ... ່ ້); OCR noise often does.
_DEPENDENT = re.compile(r"[\u0eb0-\u0ebc\u0ec8-\u0ecd]")


def _noise(word: str) -> bool:
    return len(word) == 1 or bool(_DEPENDENT.match(word))


def _drop_noise(name: str) -> str:
    """Cut a printed name at the first OCR noise word ("ນາງ ສົມສີ ທົດສອບ າກຍ ກ" → "ນາງ ສົມສີ ທົດສອບ")."""
    words = name.split()
    cut = next((i for i, w in enumerate(words) if i > 0 and _noise(w)), len(words))
    return " ".join(words[:cut])


def extract(text: str) -> DeedSuggestions:
    t = normalise(text)
    lines = [line for line in t.splitlines() if line]
    out = DeedSuggestions()

    # Land title number: next to its label (HIGH), else the only 15-digit number on the page (LOW).
    for rest in _after_label(lines, LABELS["ltd_number"]):
        if v := _ltd(rest):
            out.fields["ltd_number"] = Suggestion(v, "HIGH")
            break
    else:
        if v := _ltd(t):
            out.fields["ltd_number"] = Suggestion(v, "LOW")

    # Older layout: "ທີ່ຕັ້ງຕອນດິນ: 01.003.0008" and, on its own line, "ເລກທີ: 539". Joining them into the
    # 15 digits is our reading of the format, not printed on the deed, so it is LOW.
    if "ltd_number" not in out.fields:
        code = next((m for rest in _after_label(lines, LABELS["location_code"])
                     if (m := re.match(r"(\d{2})\D{1,3}(\d{3})\D{1,3}(\d{4})(?!\d)", rest))), None)
        record = next((m for line in lines if (m := re.match(r"ເລກທີ\s*[:ະ+]?\s*(\d{1,6})(?!\d)", line))), None)
        if code and record:
            out.fields["ltd_number"] = Suggestion(record.group(1).zfill(6) + "".join(code.groups()), "LOW")

    # Dates by label; a single unlabeled date is offered as the issue date (LOW).
    for key in DATE_FIELDS:
        for rest in _after_label(lines, LABELS[key]):
            m = DATE.search(rest)
            if m and (iso := _iso(*m.groups())):
                out.fields[key] = Suggestion(iso, "HIGH")
                break
    # A date on a "ວັນທີ" line whose label OCR garbled: classify by the words around it.
    for line in lines:
        folded = _fold(line)[0]
        if "ວັນທີ" not in folded:
            continue
        for m in DATE.finditer(line):
            iso = _iso(*m.groups())
            before = _fold(line[:m.start()])[0]
            key = next((k for k, words in DATE_HINTS if any(w in before for w in words)), None)
            if iso and key and key not in out.fields and iso not in {s.value for s in out.fields.values()}:
                out.fields[key] = Suggestion(iso, "LOW")
    if not any(k in out.fields for k in DATE_FIELDS):
        dates = {iso for m in DATE.finditer(t) if (iso := _iso(*m.groups()))}
        if len(dates) == 1:
            out.fields["issue_date"] = Suggestion(dates.pop(), "LOW")

    # Areas: survey area first, so the generic "ເນື້ອທີ່" label does not take its number.
    for key in ("survey_area_sqm", "deed_area_sqm"):
        for rest in _after_label(lines, LABELS[key]):
            if key == "deed_area_sqm" and any(s in rest for s in ("ສຳຫຼວດ",)):
                continue
            if v := _area(rest):
                if key == "deed_area_sqm" and out.fields.get("survey_area_sqm", Suggestion("", "")).value == v:
                    continue
                out.fields[key] = Suggestion(v, "HIGH")
                break

    # Registry numbers: the first token after the label.
    for key in CODE_FIELDS:
        for rest in _after_label(lines, LABELS[key]):
            # The book's longer label ("ປື້ມທະບຽນທີ່ດິນເຫຼັ້ມທີ : 11") leaves Lao words before the separator;
            # only there, since "ແຜ່ນທີ" without tone marks also matches the start of "ແຜນທີ່ຕາດິນເລກທີ".
            skip = r"(?:[ກ-ໟ ]{1,24}[:ະ+]\s*)?" if key == "registration_book_no" else ""
            m = re.match(skip + r"([0-9A-Za-z][0-9A-Za-z/\-.ກ-ໟ]{0,30})", rest)
            if m:
                out.fields[key] = Suggestion(m.group(1).rstrip(".-/"), "HIGH")
                break

    # Map scale "1:2000" / "1 : 2 000" / "1/500", or the number after "ມາດຕາສ່ວນ" when OCR lost the "1/".
    m = re.search(r"(?<!\d)1\s*[:/]\s*(\d[\d\s,]{1,8}\d)", t) or next(
        (m for rest in _after_label(lines, LABELS["map_scale"]) if (m := re.match(r"(\d[\d,]{1,8}\d)", rest))), None)
    if m:
        out.fields["map_scale_denominator"] = Suggestion(re.sub(r"\D", "", m.group(1)), "HIGH")

    # Place of issue: the words after the label, up to a date or the line end.
    for rest in _after_label(lines, LABELS["issue_place_lo"]):
        place = re.split(r"ວັນທີ|ວັນທີ່|ລົງວັນ", DATE.split(rest)[0])[0].strip(" ,.:-")
        # A place name is Lao words only; stamp and signature noise ("ນະ ຈ +. 88") is not offered.
        if 2 <= len(place) <= 80 and re.fullmatch(r"[ກ-ໟ ]+", place) and not _noise(place):
            out.fields["issue_place_lo"] = Suggestion(place, "HIGH")
            break

    # People: names after Lao honorifics (ທ້າວ Mr, ນາງ Mrs/Ms, ທ່ານ), in the order printed.
    seen: set[str] = set()
    for m in HONORIFIC.finditer(t):
        name = f"{m.group(1)} {m.group(2).strip(' .,:')}".strip()
        name = re.split(r"\s{2,}|ເກີດ|ອາຍຸ|ສັນຊາດ|ຢູ່ບ້ານ|ບ້ານ", name)[0].strip()
        name = _drop_noise(name)
        if len(name.split()) >= 2 and name not in seen:
            seen.add(name)
            out.people.append(name)
        if len(out.people) >= 11:
            break
    return out
