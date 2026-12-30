'use strict';
const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const CLOCK=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const compact=t=>String(t||'').replace(/\s/g,'').toUpperCase();
const key=r=>JSON.stringify([compact(r.module),compact(r.sessionType),r.day,r.startTime,r.endTime,compact(r.location),r.weekRulePrinted,[...r.weeks].sort((a,b)=>a-b)]);
function printedRange(text){
 const m=String(text||'').trim().match(/^(\d{1,2}:\d{2}|\d{3,4})\s*(?:[-–—]|to)\s*(\d{1,2}:\d{2}|\d{3,4})$/i);
 if(!m)return '';
 return m.slice(1).map(v=>{const d=v.replace(':','').padStart(4,'0');return d.slice(0,2)+':'+d.slice(2)}).join('-');
}
function guardTimetable(parsed,photoCount){
 const warnings=Array.isArray(parsed?.warnings)?parsed.warnings.filter(x=>typeof x==='string').slice(0,50):[];
 if(parsed?.isRegistrationTable!==true)return {isRegistrationTable:false,message:'No supported registration table was identified.',rowCount:0,classes:[],warnings};
 const count=Number.isInteger(parsed.rowCount)&&parsed.rowCount>=0?parsed.rowCount:null;
 const classes=[],exact=new Set(),sources=new Set();
 for(const [index,r] of (Array.isArray(parsed.classes)?parsed.classes:[]).entries()){
  const module=compact(r?.module);
  const valid=r&&/^[A-Z]{2,4}\d{4}[A-Z]?$/.test(module)&&typeof r.sessionType==='string'&&r.sessionType.trim()&&DAYS.includes(r.day)&&CLOCK.test(r.startTime)&&CLOCK.test(r.endTime)&&r.startTime<r.endTime&&Number.isInteger(r.sourcePhoto)&&r.sourcePhoto>=1&&r.sourcePhoto<=photoCount&&Number.isInteger(r.sourceRow)&&r.sourceRow>=1&&typeof r.sourceTime==='string'&&typeof r.sourceDay==='string'&&r.sourceDay.trim().toLowerCase().slice(0,3)===r.day.toLowerCase().slice(0,3)&&printedRange(r.sourceTime)===r.startTime+'-'+r.endTime&&Array.isArray(r.weeks)&&r.weeks.every(w=>Number.isInteger(w)&&w>=1&&w<=13)&&typeof r.weekRulePrinted==='boolean'&&(!r.weekRulePrinted?!r.weeks.length:!!r.weeks.length)&&['high','medium','low'].includes(r.confidence);
  if(!valid){warnings.push('Skipped candidate '+(index+1)+': incomplete or inconsistent printed row evidence. Add manually if visible.');continue;}
  const source=r.sourcePhoto+':'+r.sourceRow,k=key(r);
  if(exact.has(k)){warnings.push('Removed an overlapping duplicate: '+module+' '+r.day+' '+r.startTime+'.');continue;}
  if(sources.has(source)){warnings.push('Skipped repeated source row '+source+'; check this photo for missing or conflicting classes.');continue;}
  sources.add(source);exact.add(k);
  const au=typeof r.au==='number'&&Number.isFinite(r.au)&&r.au>=0&&r.au<=30?r.au:null;
  classes.push({...r,module,au,weeks:[...new Set(r.weeks)].sort((a,b)=>a-b)});
 }
 if(count===null||count!==classes.length)warnings.push('Visual count ('+(count??'unknown')+') differs from validated session rows ('+classes.length+'). Compare each row with the original; do not import until reconciled.');
 return {isRegistrationTable:true,message:typeof parsed.message==='string'?parsed.message:'',rowCount:count,classes,warnings};
}
module.exports={guardTimetable};
