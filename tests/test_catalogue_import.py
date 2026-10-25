import copy
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import scrape_public_wish as scraper
import refresh_public_catalogues as refresh

FIXTURE = b'''<html><h2>Class Schedule 2026 Semester 2</h2><table><tr><td>SC1003</td><td>COMPUTATIONAL THINKING</td><td>3.0 AU</td></tr>
<tr><td>Prerequisite:</td><td>SC1001 OR</td></tr><tr><td></td><td>SC1002</td></tr></table>
<table><tr><th>INDEX</th><th>TYPE</th><th>GROUP</th><th>DAY</th><th>TIME</th><th>VENUE</th><th>REMARK</th></tr>
<tr><td>10001</td><td>LEC/STUDIO</td><td>LE1</td><td>MON</td><td>0930-1120</td><td>LT1</td><td>Wk2-6,8-12</td></tr>
<tr><td></td><td>TUT</td><td>T1</td><td>WED</td><td>1430-1520</td><td>TR+1</td><td>Wk1-13</td></tr></table></html>'''


class CatalogueTests(unittest.TestCase):
    def test_continuation_rows_and_exact_published_values(self):
        data = scraper.parse_catalogue(FIXTURE, '2026;2', 'part-time')
        scraper.validate_catalogue(data, 1)
        module = data['modules'][0]
        self.assertEqual(module['prerequisites'], 'SC1001 OR SC1002')
        self.assertEqual(module['au'], 3)
        self.assertEqual(len(module['indexes']), 1)
        self.assertEqual(module['indexes'][0]['sessions'][1]['start'], '14:30')
        self.assertEqual(module['indexes'][0]['sessions'][0]['weeks'], 'Wk2-6,8-12')
        self.assertEqual(data['meta']['studyMode'], 'part-time')
        self.assertEqual(len(data['meta']['sourceSha256']), 64)

    def test_empty_indexes_are_preserved_with_notice(self):
        raw = FIXTURE[:FIXTURE.index(b'<tr><td>10001')] + b'</table></html>'
        data = scraper.parse_catalogue(raw, '2026;2')
        scraper.validate_catalogue(data, 1)
        self.assertEqual(data['modules'][0]['indexes'], [])
        self.assertIn('SC1003: no class indexes published', data['meta']['notices'])

    def test_wrong_semester_response_is_rejected(self):
        with self.assertRaises(ValueError): scraper.parse_catalogue(FIXTURE, '2026;1')

    def test_bad_source_and_invalid_times_fail_validation(self):
        for raw in (b'<html>Maintenance</html>', FIXTURE.replace(b'INDEX', b'BROKEN'), FIXTURE.replace(b'0930-1120', b'2930-3120')):
            with self.subTest(raw=raw[:40]), self.assertRaises(ValueError):
                scraper.validate_catalogue(scraper.parse_catalogue(raw, '2026;2'), 1)

    def test_discovery_uses_published_terms_only(self):
        form = b'<select name="acadsem"><option value="2026;1">Current</option><option value="2025;2">Old</option></select>'
        self.assertEqual(refresh.published_terms(form, 2026), ['2026;1'])
        with self.assertRaises(ValueError):
            refresh.published_terms(form, 2027)

    def test_failed_refresh_keeps_existing_files(self):
        form = b'<select name="acadsem"><option value="2026;2">Next</option></select>'
        class Response:
            def __enter__(self): return self
            def __exit__(self, *_): pass
            def read(self): return form
        good = scraper.parse_catalogue(FIXTURE, '2026;2')
        good['modules'] *= 100
        # Failure in the second study mode must happen before *any* writes.
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            target = output / 'catalogues.json'
            target.write_text('original')
            with patch.object(refresh.urllib.request, 'urlopen', return_value=Response()), patch.object(refresh, 'fetch', side_effect=[FIXTURE, RuntimeError('Source down')]), patch.object(refresh, 'validate_catalogue'):
                with self.assertRaises(RuntimeError): refresh.refresh(2026, output)
            self.assertEqual(target.read_text(), 'original')
            self.assertEqual(list(output.iterdir()), [target])

    def test_all_committed_snapshots_match_manifest(self):
        manifest = json.loads((ROOT/'data/catalogues.json').read_text(encoding='utf-8'))
        self.assertIn(manifest['defaultCatalogue'], [entry['id'] for entry in manifest['catalogues']])
        for entry in manifest['catalogues']:
            data = json.loads((ROOT/entry['path']).read_text(encoding='utf-8'))
            scraper.validate_catalogue(data, 10 if entry['studyMode']=='part-time' else 100)
            self.assertEqual(len(data['modules']), entry['moduleCount'])
            self.assertEqual(data['meta']['studyMode'], entry['studyMode'])
            self.assertEqual(data['meta']['semester'], entry['semester'])
            self.assertEqual(data['meta']['academicYearStart'], entry['academicYearStart'])


if __name__ == '__main__': unittest.main()
