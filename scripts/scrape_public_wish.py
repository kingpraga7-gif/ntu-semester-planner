"""Import the public NTU WISH class schedule without using student credentials.

This importer performs one public search request, validates the table pairs, and writes a
compact JSON catalogue for the local planner. It deliberately does not automate STARS,
Degree Audit, vacancies, or any authenticated NTU page.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from lxml import html


WISH_URL = "https://wish.wis.ntu.edu.sg/webexe/owa/AUS_SCHEDULE.main_display1"
SOURCE_PAGE = "https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main"
DAY_MAP = {"MON": "Monday", "TUE": "Tuesday", "WED": "Wednesday", "THU": "Thursday", "FRI": "Friday", "SAT": "Saturday", "SUN": "Sunday"}


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def cell_text(cell) -> str:
    return clean(" ".join(cell.xpath(".//text()")))


def fetch(acadsem: str, study_mode: str = "full-time") -> bytes:
    body = urllib.parse.urlencode(
        {
            "acadsem": acadsem,
            "r_course_yr": "",
            "r_subj_code": "",
            "r_search_type": "P" if study_mode == "part-time" else "F",
            "boption": "Search",
            "staff_access": "false",
        }
    ).encode()
    request = urllib.request.Request(
        WISH_URL,
        data=body,
        headers={"User-Agent": "NTUPlannerPilot/0.1 (public schedule importer; contact project administrator)"},
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        if response.status != 200:
            raise RuntimeError(f"WISH returned HTTP {response.status}")
        return response.read()


def parse_time(value: str) -> tuple[str, str]:
    match = re.fullmatch(r"(\d{4})\s*-\s*(\d{4})", clean(value))
    if not match:
        return "", ""
    convert = lambda raw: f"{raw[:2]}:{raw[2:]}"
    return convert(match.group(1)), convert(match.group(2))


def parse_catalogue(raw: bytes, acadsem: str, study_mode: str = "full-time") -> dict:
    document = html.fromstring(raw)
    year, semester = acadsem.split(";", 1)
    heading = clean(' '.join(document.xpath('//text()')))[:500]
    if not re.search(rf"Class Schedule\s+{re.escape(year)}\s+Semester\s+{re.escape(semester)}\b", heading, re.I):
        raise ValueError(f"Source did not return the requested semester {acadsem}")
    tables = document.xpath("//table")
    modules = []
    warnings = []
    if len(tables) % 2:
        warnings.append(f"Expected module/session table pairs but found {len(tables)} tables")

    for offset in range(0, len(tables) - 1, 2):
        info, schedule = tables[offset], tables[offset + 1]
        info_rows = info.xpath("./tr")
        first_cells = info_rows[0].xpath("./td") if info_rows else []
        if len(first_cells) < 3:
            warnings.append(f"Skipped malformed information table {offset}")
            continue
        code, title, au_text = (cell_text(cell) for cell in first_cells[:3])
        if not re.fullmatch(r"[A-Z0-9]{5,10}", code):
            warnings.append(f"Skipped unexpected course code {code!r}")
            continue
        au_match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*AU", au_text, re.I)
        notes = []
        prerequisites = ""
        previous_label = ""
        for row in info_rows[1:]:
            values = [cell_text(cell) for cell in row.xpath("./td")]
            if not values:
                continue
            label = values[0].rstrip(":").lower()
            detail = clean(" ".join(values[1:]))
            if label.startswith("prerequisite"):
                prerequisites = clean(f"{prerequisites} {detail}")
                previous_label = "prerequisite"
            elif not label and previous_label == "prerequisite" and detail:
                prerequisites = clean(f"{prerequisites} {detail}")
            elif detail:
                notes.append(detail)
                previous_label = label or previous_label

        indexes = {}
        current_index = ""
        schedule_rows = schedule.xpath("./tr")
        header = [cell_text(cell).upper() for cell in schedule_rows[0].xpath("./th|./td")] if schedule_rows else []
        if header[:7] != ["INDEX", "TYPE", "GROUP", "DAY", "TIME", "VENUE", "REMARK"]:
            warnings.append(f"Unexpected schedule header for {code}")
        for row in schedule_rows[1:]:
            values = [cell_text(cell) for cell in row.xpath("./td")]
            if len(values) < 7:
                continue
            if values[0]:
                current_index = values[0]
            if not current_index:
                continue
            start, end = parse_time(values[4])
            session = {
                "type": values[1],
                "group": values[2],
                "day": DAY_MAP.get(values[3].upper(), values[3].title()),
                "start": start,
                "end": end,
                "venue": values[5],
                "weeks": values[6],
            }
            indexes.setdefault(current_index, {"index": current_index, "sessions": []})["sessions"].append(session)

        modules.append(
            {
                "code": code,
                "title": title.rstrip("*~ "),
                "au": float(au_match.group(1)) if au_match else None,
                "prerequisites": prerequisites,
                "notes": notes,
                "indexes": list(indexes.values()),
            }
        )

    unique = {module["code"]: module for module in modules}
    if len(unique) != len(modules):
        warnings.append(f"Deduplicated {len(modules) - len(unique)} repeated module records")
    return {
        "meta": {
            "academicYearStart": int(year),
            "semester": semester,
            "studyMode": study_mode,
            "source": "NTU WISH public class schedule",
            "sourceUrl": SOURCE_PAGE,
            "retrievedAt": datetime.now(timezone.utc).isoformat(),
            "sourceSha256": hashlib.sha256(raw).hexdigest(),
            "scope": "Public course/index schedule only; eligibility and vacancies not included",
            "moduleCount": len(unique),
            "warnings": warnings[:100],
            "notices": [f"{module['code']}: no class indexes published" for module in unique.values() if not module['indexes']],
        },
        "modules": sorted(unique.values(), key=lambda item: item["code"]),
    }


def validate_catalogue(catalogue: dict, minimum: int = 100) -> None:
    modules = catalogue.get("modules", [])
    if len(modules) < minimum:
        raise ValueError(f"Only {len(modules)} modules found; refusing to replace the catalogue")
    if catalogue["meta"].get("warnings"):
        raise ValueError("Source structure warnings require review before replacement")
    if len({module["code"] for module in modules}) != len(modules):
        raise ValueError("Duplicate module codes")
    for module in modules:
        if not module["title"] or (module["au"] is not None and module["au"] < 0):
            raise ValueError(f"Incomplete module: {module['code']}")
        for index in module["indexes"]:
            if not index["index"] or not index["sessions"]:
                raise ValueError(f"Incomplete index for {module['code']}")
            for session in index["sessions"]:
                start, end = session["start"], session["end"]
                if bool(start) != bool(end):
                    raise ValueError(f"Incomplete session timing for {module['code']}")
                if start and (not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", start)
                              or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", end)
                              or end <= start):
                    raise ValueError(f"Invalid session timing for {module['code']}: {start}-{end}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--acadsem", help="Raw WISH value such as 2026;1; overrides the friendly year/semester options")
    parser.add_argument("--academic-year", type=int, default=2026, help="Starting year of the academic year")
    parser.add_argument("--semester", default="1", choices=("1", "2", "3"), help="NTU semester number")
    parser.add_argument("--study-mode", choices=("full-time", "part-time"), default="full-time")
    parser.add_argument("--output", type=Path, help="Defaults to a filename matching the requested term and study mode")
    args = parser.parse_args()
    acadsem = args.acadsem or f"{args.academic_year};{args.semester}"
    catalogue = parse_catalogue(fetch(acadsem, args.study_mode), acadsem, args.study_mode)
    validate_catalogue(catalogue, 10 if args.study_mode == "part-time" else 100)
    year, semester = acadsem.split(";", 1)
    suffix = "-part-time" if args.study_mode == "part-time" else ""
    output = args.output or Path(__file__).resolve().parents[1] / "data" / f"modules-{year}-s{semester}{suffix}.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temporary.replace(output)
    print(json.dumps(catalogue["meta"], indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
