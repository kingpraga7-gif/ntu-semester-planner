(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AcademicRecords=api})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const points=Object.freeze({'A+':5,A:5,'A-':4.5,'B+':4,B:3.5,'B-':3,C:2,'C+':2.5,D:1,'D+':1.5,F:0});
  const grades=[...Object.keys(points),'S','U','P','PASS','FAIL','EX','IP','LOA','NR','W'];
  const iso=d=>d.toISOString().slice(0,10);
  const add=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d)};
  const today=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day};
  const termYear=start=>{const [year,month]=String(start).split('-').map(Number);return month>=7?year:year-1};
  const semesterNumber=start=>Number(String(start).slice(5,7))>=7?1:2;
  const termKey=start=>termYear(start)+'-s'+semesterNumber(start);
  const termLabel=(start,intake)=>{const year=termYear(start),studyYear=intake?Math.max(1,year-Number(intake)+1):null;return (studyYear?'Year '+studyYear+' · ':'')+'AY '+year+'/'+String(year+1).slice(-2)+' · Sem '+semesterNumber(start)};
  const monday=(year,month,day)=>{const s=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');return add(s,(8-new Date(s+'T00:00:00Z').getUTCDay())%7)};
  function termDates(year,sem,intake){
    const key=year+'-s'+sem;
    const known={'2026-s1':['2026-08-10','2026-11-13','2026-09-28','2026-10-02'],'2026-s2':['2027-01-11','2027-04-16','2027-03-01','2027-03-05']};
    const start=sem===1?monday(year,8,7):monday(year+1,1,8),recess=add(start,49);
    const [s,e,r1,r2]=known[key]||[start,add(start,95),recess,add(recess,4)];
    return {name:termLabel(s,intake),start:s,end:e,recessStart:r1,recessEnd:r2,provisional:!known[key]};
  }
  function forStart(start,intake){
    const term=termDates(termYear(start),semesterNumber(start),intake);
    if(term.start===start)return term;
    const delta=Math.round((Date.parse(start)-Date.parse(term.start))/86400000);
    return {...term,start,end:add(term.end,delta),recessStart:add(term.recessStart,delta),recessEnd:add(term.recessEnd,delta),provisional:true};
  }
  function changeTerm(state,next,{keepClasses=false}={}){
    state.academic??={};
    const previous=state.semester,changed=termKey(previous.start)!==termKey(next.start);
    if(changed&&!keepClasses){
      const classes=state.items.filter(i=>i.type==='class');
      if(classes.length){state.academic.timetableHistory??=[];state.academic.timetableHistory.push({semester:{...previous},classes});}
      state.items=state.items.filter(i=>i.type!=='class');
    }
    if(changed||keepClasses){
      const key=termKey(next.start),old=state.academic.catalogueId||'';
      if(key.startsWith('2026-'))state.academic.catalogueId=key+'-'+(old.endsWith('part-time')?'part-time':'full-time');
      else delete state.academic.catalogueId;
    }
    state.semester=next;
    const p=state.academic.profile;if(p?.intakeYear)p.studyYear=String(Math.max(1,termYear(next.start)-Number(p.intakeYear)+1));
  }
  function rollover(state,date=today()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(state.semester?.start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(state.semester?.end||'')||!Number.isFinite(Date.parse(state.semester.start))||!Number.isFinite(Date.parse(state.semester.end)))return false;
    const intake=state.academic?.profile?.intakeYear;
    // Repair previously imported terms whose Week 1 was updated but their end stayed behind.
    if(state.semester.end<state.semester.start){changeTerm(state,forStart(state.semester.start,intake),{keepClasses:true});return true;}
    let changed=false;
    while(date>state.semester.end){
      const start=state.semester.start,year=termYear(start),sem=semesterNumber(start);
      changeTerm(state,termDates(year+(sem===2?1:0),sem===1?2:1,intake));changed=true;
    }
    return changed;
  }
  const hasPoints=g=>Object.hasOwn(points,g);
  const passed=g=>(hasPoints(g)&&points[g]>0)||['S','P','PASS'].includes(g);
  const moduleCode=value=>String(value||'').trim().replace(/\s/g,'').toUpperCase();
  const validAu=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=30;
  // Per-semester registration records are independent of the changing catalogue.
  // A module is counted once even when it has lecture, tutorial and lab sessions.
  function registrationSummary(classes,record={},lookup=()=>null){
    const rows=new Map();
    for(const item of classes||[]){
      if(item.type!=='class')continue;
      const code=moduleCode(item.module);if(!code)continue;
      if(!rows.has(code))rows.set(code,{module:code,title:String(item.title||code).split(' · ')[0],scheduled:true,imported:new Set()});
      if(validAu(item.au))rows.get(code).imported.add(Number(item.au));
    }
    for(const entry of record.modules||[]){
      const code=moduleCode(entry.module);if(!code)continue;
      const row=rows.get(code)||{module:code,title:'',scheduled:false,imported:new Set()};
      if(entry.title)row.title=entry.title;
      if(validAu(entry.au))row.manual=Number(entry.au);
      rows.set(code,row);
    }
    const modules=[...rows.values()].map(row=>{
      const catalog=lookup(row.module),catalogAu=validAu(catalog?.au)?Number(catalog.au):null;
      const conflict=row.imported.size>1;
      const au=row.manual??(row.imported.size===1?[...row.imported][0]:conflict?null:catalogAu);
      const source=row.manual!=null?'confirmed':row.imported.size===1?'registration':conflict?'conflict':catalogAu!=null?'catalogue':'unknown';
      return {module:row.module,title:row.title||catalog?.title||row.module,scheduled:row.scheduled,au,source};
    }).sort((a,b)=>a.module.localeCompare(b.module));
    const detailed=modules.reduce((sum,module)=>sum+(module.au??0),0),unknown=modules.filter(m=>m.au===null).length;
    const declared=record.total!==null&&record.total!==undefined&&record.total!==''&&Number.isFinite(Number(record.total))&&Number(record.total)>=0&&Number(record.total)<=60?Number(record.total):null;
    return {modules,detailed,unknown,declared,total:declared??detailed,difference:declared===null?null:declared-detailed};
  }
  function normalizeRow(row){
    return {module:String(row.module||'').trim().replace(/\s/g,'').toUpperCase(),title:String(row.title||'').trim(),au:Number(row.au),grade:String(row.grade||'').trim().toUpperCase()};
  }
  function validateRows(rows){
    const seen=new Set();
    if(!rows.length)throw Error('Add at least one module.');
    return rows.map(raw=>{const row=normalizeRow(raw);
      if(!/^[A-Z]{2,5}\d{3,5}[A-Z]?$/.test(row.module)||raw.au===''||raw.au==null||!Number.isFinite(row.au)||row.au<0||row.au>30||!grades.includes(row.grade))throw Error('Check every module code, AU and grade.');
      if(seen.has(row.module))throw Error('Duplicate module '+row.module+' in this semester.');seen.add(row.module);return row;});
  }
  function stats(rows=[]){let au=0,gradedAu=0,weighted=0;for(const row of rows){const r=normalizeRow(row);if(passed(r.grade))au+=r.au;if(hasPoints(r.grade)){gradedAu+=r.au;weighted+=points[r.grade]*r.au;}}return {au,gradedAu,weighted,gpa:gradedAu?weighted/gradedAu:null};}
  function cumulative(terms){let gradedAu=0,weighted=0;for(const term of terms){const s=stats(term.modules||[]);gradedAu+=s.gradedAu;weighted+=s.weighted;}return {gradedAu,gpa:gradedAu?weighted/gradedAu:null,partial:terms.some(t=>!t.modules?.length)};}
  function parseReport(text){
    const rows=new Map();
    for(const line of String(text).split(/\r?\n/)){
      const match=line.match(/\b([A-Z]{2,5}\s?\d{3,5}[A-Z]?)\b\s*(.*?)\s+(\d{1,2}(?:\.\d+)?)\s+(A[+-]?|B[+-]?|C\+?|D\+?|F|S|U|PASS|FAIL|P|EX|IP|LOA|NR|W)(?=\s|$)/i);
      if(match){const row=normalizeRow({module:match[1],title:match[2],au:match[3],grade:match[4]});rows.set(row.module,row);}
    }
    return [...rows.values()];
  }
  return {points,grades,today,termKey,termLabel,termDates,forStart,changeTerm,rollover,validateRows,stats,cumulative,parseReport,moduleCode,validAu,registrationSummary};
});
