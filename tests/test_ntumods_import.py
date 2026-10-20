import copy
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from import_ntumods import build_catalogue

class NTUModsImportTests(unittest.TestCase):
    def setUp(self):
        self.listing={'modules':[{'code':'SC1001','title':'Computing'},{'code':'BS2010','title':'Bioimaging'}]}
        self.session={'type':'LEC','day':'Monday','start':'09:30','end':'10:20','venue':'LT1','weeks':'Wk1-13'}
        module={'code':'SC1001','title':'Old title','au':2,'prerequisites':'','notes':[],'indexes':[{'index':'10001','sessions':[self.session]}]}
        self.sources=[{'meta':{'academicYearStart':2026,'semester':'2','studyMode':mode},'modules':[copy.deepcopy(module)]} for mode in ['full-time','part-time']]
    def test_complete_list_and_deduped_mode_indexes(self):
        data=build_catalogue(self.listing,self.sources,2026,'2',2)
        self.assertEqual(len(data['modules']),2)
        matched=next(module for module in data['modules'] if module['code']=='SC1001')
        self.assertEqual(matched['title'],'Computing')
        self.assertEqual(len(matched['indexes']),1)
        self.assertEqual(len(matched['indexes'][0]['sessions']),1)
        self.assertEqual(matched['indexes'][0]['studyModes'],['full-time','part-time'])
    def test_unmatched_record_has_no_invented_au_or_schedule(self):
        data=build_catalogue(self.listing,self.sources,2026,'2',2)
        missing=next(module for module in data['modules'] if module['code']=='BS2010')
        self.assertIsNone(missing['au']);self.assertEqual(missing['indexes'],[])
        self.assertEqual(data['meta']['unmatchedTimetableCodes'],['BS2010'])
    def test_partial_duplicate_and_cross_term_data_rejected(self):
        with self.assertRaises(ValueError): build_catalogue(self.listing,self.sources,2026,'2',3)
        with self.assertRaises(ValueError): build_catalogue({'modules':[self.listing['modules'][0]]*2},self.sources,2026,'2',2)
        with self.assertRaises(ValueError): build_catalogue(self.listing,self.sources,2026,'1',2)
    def test_bulk_api_history_is_filtered_to_requested_term(self):
        rows=[dict(row,latestYear='2026',latestSemester='2') for row in self.listing['modules']]
        rows.append({'code':'ZZ1001','title':'Historic','latestYear':'2020','latestSemester':'1'})
        self.assertEqual(len(build_catalogue({'modules':rows},self.sources,2026,'2',2)['modules']),2)

if __name__=='__main__': unittest.main()
