"""Import a cached NTUMods module list and join same-term public NTU schedules.

Accepts the documented /data/api/modules.json format or the cached code/title
list extracted from /mods. No requests or per-module crawling are performed.
"""
import argparse
import copy
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path


def build_catalogue(listing, official_catalogues, year, semester, expected_count):
    rows = listing.get('modules')
    if not isinstance(rows, list): raise ValueError('Expected a modules array')
    if rows and 'latestYear' in rows[0]:
        rows = [row for row in rows if str(row.get('latestYear'))==str(year) and str(row.get('latestSemester'))==str(semester)]
    if len(rows)!=expected_count or len(rows)<1: raise ValueError('Incomplete NTUMods list; record count does not match')
    codes=[row.get('code','') for row in rows]
    if len(set(codes))!=len(codes) or any(not re.fullmatch(r'[A-Z0-9]{2,12}',code) for code in codes):
        raise ValueError('Duplicate or invalid module codes')
    by_code={}
    for source in official_catalogues:
        meta=source['meta']
        if meta['academicYearStart']!=year or str(meta['semester'])!=str(semester): raise ValueError('Refusing to mix timetable semesters')
        for module in source['modules']: by_code.setdefault(module['code'],[]).append((meta['studyMode'],module))
    modules=[]
    unmatched=[]
    for row in sorted(rows,key=lambda item:item['code']):
        code=row['code']
        if not isinstance(row.get('title'),str) or not row['title'].strip(): raise ValueError('Missing module title')
        matches=by_code.get(code,[])
        module=copy.deepcopy(matches[0][1]) if matches else dict(code=code,au=None,prerequisites='',notes=[],indexes=[])
        module['title']=row['title'].strip()
        module['sourceUrl']=f'https://ntumods.com/mods/{code}'
        module['studyModes']=[mode for mode,_ in matches]
        module['metadataSource']='NTUMods public module browser'
        module['timetableSource']='NTU WISH' if matches else None
        if not matches:
            unmatched.append(code)
            module['notes']=['Listed by NTUMods, but no matching current NTU WISH schedule was found. AU and class indexes remain unconfirmed; check the source and STARS.']
        else:
            indexes={}
            for mode,match in matches:
                for index in match['indexes']:
                    target=indexes.setdefault(index['index'],dict(index=index['index'],studyModes=[],sessions=[]))
                    if mode not in target['studyModes']: target['studyModes'].append(mode)
                    for session in index['sessions']:
                        if session not in target['sessions']: target['sessions'].append(copy.deepcopy(session))
            module['indexes']=list(indexes.values())
        modules.append(module)
    meta=dict(academicYearStart=year,semester=str(semester),studyMode='all',
              source='NTUMods module list + NTU WISH timetable details',sourceUrl='https://ntumods.com/mods',
              retrievedAt=listing.get('retrievedAt') or datetime.now(timezone.utc).isoformat(),
              moduleCount=len(modules),warnings=[],notices=[],
              scope='Every code in the selected NTUMods semester listing; timetable matches include full-time and part-time indexes. Verify programme eligibility in STARS.',
              listingSha256=hashlib.sha256(json.dumps(listing,sort_keys=True).encode()).hexdigest(),
              unmatchedTimetableCodes=unmatched,
              sources=[dict(name='NTUMods',url='https://ntumods.com/mods'),dict(name='NTU WISH',url='https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main')])
    if unmatched: meta['notices'].append('Current NTU schedule not matched for '+', '.join(unmatched)+'; no class times or AU values invented')
    return dict(meta=meta,modules=modules)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--listing',type=Path,required=True)
    parser.add_argument('--academic-year',type=int,default=2026)
    parser.add_argument('--semester',choices=['1','2'],default='2')
    parser.add_argument('--expected-count',type=int,required=True,help='Count published by NTUMods for this term')
    parser.add_argument('--data',type=Path,default=Path(__file__).resolve().parents[1]/'data')
    args=parser.parse_args()
    listing=json.loads(args.listing.read_text(encoding='utf-8-sig'))
    sources=[json.loads((args.data/f'modules-{args.academic_year}-s{args.semester}{suffix}.json').read_text(encoding='utf-8')) for suffix in ['', '-part-time']]
    catalogue=build_catalogue(listing,sources,args.academic_year,args.semester,args.expected_count)
    manifest_path=args.data/'catalogues.json'
    manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
    identifier=f'{args.academic_year}-s{args.semester}-ntumods'
    filename=f'modules-{args.academic_year}-s{args.semester}-ntumods.json'
    entry=dict(id=identifier,label=f'AY {args.academic_year}/{str(args.academic_year+1)[-2:]} · Semester {args.semester} · NTUMods (all)',
               academicYearStart=args.academic_year,semester=args.semester,studyMode='all',path=f'data/{filename}',
               moduleCount=catalogue['meta']['moduleCount'],retrievedAt=catalogue['meta']['retrievedAt'])
    manifest['catalogues']=[entry]+[old for old in manifest['catalogues'] if old['id']!=identifier]
    manifest['defaultCatalogue']=identifier
    for target,data in [(args.data/filename,catalogue),(manifest_path,manifest)]:
        temporary=target.with_suffix('.json.tmp')
        temporary.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
        temporary.replace(target)
    print(json.dumps(dict(moduleCount=len(catalogue['modules']),indexCount=sum(len(module['indexes']) for module in catalogue['modules']),unmatched=catalogue['meta']['unmatchedTimetableCodes']),indent=2))


if __name__=='__main__': main()
