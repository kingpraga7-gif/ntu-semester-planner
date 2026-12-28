"""Capture official NTU public facility rows as a validated local JS dataset."""
import json, re, urllib.request
from datetime import datetime, timezone
from pathlib import Path
from lxml import html

URL = 'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'
def refresh():
    with urllib.request.urlopen(URL, timeout=30) as response:
        doc=html.fromstring(response.read())
    rows=[]
    for row in doc.xpath('//table/tr')[1:]:
        c=[' '.join(x.text_content().split()) for x in row.xpath('td')]
        if len(c)<4 or not all(c[:4]): continue
        area,facility,capacity,address=c[:4]
        if not re.search(r'[A-Za-z]',facility) or not re.search(r'[A-Za-z0-9]',address): continue
        rows.append(dict(area=area.title(),facility=facility,capacity=int(capacity) if capacity.isdecimal() else None,address=address))
    if len(rows)<200: raise ValueError('Official room directory appears incomplete')
    return dict(sourceUrl=URL,retrievedAt=datetime.now(timezone.utc).isoformat(),rooms=rows)
if __name__=='__main__':
    data=refresh()
    path=Path(__file__).resolve().parents[1]/'venue-official.js'
    path.write_text('window.NTU_OFFICIAL_VENUES='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
    print(len(data['rooms']),'official records')
