"""Refresh every published regular semester for one AY, in both study modes.

Only the public WISH form and schedule are accessed. All responses are validated
before files are staged; the manifest is replaced last, after all snapshots.
"""
import argparse
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from lxml import html
from scrape_public_wish import SOURCE_PAGE, fetch, parse_catalogue, validate_catalogue


def published_terms(raw, year):
    document = html.fromstring(raw)
    values = [option.get('value', '') for option in document.xpath('//select[@name="acadsem"]/option')]
    terms = [value for value in values if value in (f'{year};1', f'{year};2')]
    if not terms:
        raise ValueError(f'No regular semesters are published for AY {year}/{year+1}')
    return sorted(set(terms), reverse=True)


def refresh(year, output):
    with urllib.request.urlopen(SOURCE_PAGE, timeout=30) as response:
        form = response.read()
    terms = published_terms(form, year)
    staged = []
    entries = []
    for term in terms:
        semester = term.split(';')[1]
        for mode in ('full-time', 'part-time'):
            raw = fetch(term, mode)
            catalogue = parse_catalogue(raw, term, mode)
            validate_catalogue(catalogue, 10 if mode == 'part-time' else 100)
            suffix = '-part-time' if mode == 'part-time' else ''
            filename = f'modules-{year}-s{semester}{suffix}.json'
            staged.append((filename, catalogue))
            entries.append(dict(id=f'{year}-s{semester}-{mode}',
                                label=f'AY {year}/{str(year+1)[-2:]} · Semester {semester} · {mode.title()}',
                                academicYearStart=year, semester=semester, studyMode=mode,
                                path=f'data/{filename}', moduleCount=len(catalogue['modules']),
                                retrievedAt=catalogue['meta']['retrievedAt']))
    existing = output / 'catalogues.json'
    if existing.exists():
        previous = json.loads(existing.read_text(encoding='utf-8'))
        refreshed = {entry['id'] for entry in entries}
        entries.extend(entry for entry in previous.get('catalogues',[]) if entry.get('id') not in refreshed)
    manifest = dict(checkedAt=datetime.now(timezone.utc).isoformat(), sourceUrl=SOURCE_PAGE,
                    defaultCatalogue=entries[0]['id'], catalogues=entries)
    output.mkdir(parents=True, exist_ok=True)
    for filename, catalogue in staged:
        temp = output / (filename + '.tmp')
        temp.write_text(json.dumps(catalogue, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        temp.replace(output / filename)
    temp = output / 'catalogues.json.tmp'
    temp.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    temp.replace(output / 'catalogues.json')
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--academic-year', type=int, required=True)
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'data')
    args = parser.parse_args()
    print(json.dumps(refresh(args.academic_year, args.output), indent=2))

