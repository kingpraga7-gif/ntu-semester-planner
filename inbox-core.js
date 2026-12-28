(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.InboxCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const categories={career:'Internships & careers',personal:'Personal & professors',startup:'Entrepreneurship & startups',academic:'Academics & modules',programmes:'Programmes & workshops',exchange:'Exchange & overseas',funding:'Scholarships & funding',events:'Campus events & CCAs',official:'Official announcements',newsletter:'General newsletters',other:'Other / needs review'};
const interests=['career','startup','programmes','exchange','funding','events','academic'];
const sensitive=/\b(confidential|strictly private|password|verification code|one.time (?:password|code)|otp|medical|diagnos(?:is|ed)|counsell?ing|disciplinar[yi]|academic results|exam results|grade report|bank account|salary|payslip|personal data|NRIC|passport|do not (?:share|forward)|restricted|privileged)\b/i;
const text=(value,max=300)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const redact=value=>text(value,1200).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]').replace(/https?:\/\/\S+/gi,'[link]').replace(/\b[STFGM]\d{7}[A-Z]\b/gi,'[ID]').replace(/\b(?:\+65\s*)?[689]\d{3}[ -]?\d{4}\b/g,'[phone]').replace(/\b[Uu]\d{7}[A-Z]\b/gi,'[student ID]');
function schoolAccount(profile){return [profile?.mail,profile?.userPrincipalName].some(v=>typeof v==='string'&&/^[^@\s]+@e\.ntu\.edu\.sg$/i.test(v));}
function safeLink(value){try{const u=new URL(value);return u.protocol==='https:'&&['outlook.office.com','outlook.office365.com','outlook.cloud.microsoft','outlook.live.com'].includes(u.hostname)?u.href:'';}catch{return '';}}
function classify(message,account=''){
 const s=text(message.subject,250),p=text(message.bodyPreview,500),sender=text(message.from?.emailAddress?.address,200),name=text(message.from?.emailAddress?.name,150),hay=([s,p,sender,name].join(' ')).toLowerCase();
 const to=(message.toRecipients||[]).map(x=>String(x.emailAddress?.address||'').toLowerCase()),cc=(message.ccRecipients||[]).map(x=>String(x.emailAddress?.address||'').toLowerCase());
 const direct=!!account&&to.length===1&&to[0]===account.toLowerCase()&&cc.length===0;
 const bulk=/newsletter|no.reply|noreply|careerconnect|career connect|mailing list|student life|entrepreneurship office|broadcast/i.test(sender+' '+name);
 const privateMail=(direct&&!bulk)||sensitive.test(hay);
 let category='other';
 if(privateMail)category='personal';
 else if(/internship|career\s*connect|career education|job opening|recruitment|career fair|graduate programme|job opportunity|career talk/.test(hay))category='career';
 else if(/startup|start.up|founder|entrepreneur|incubat|accelerator|hackathon|innovation challenge/.test(hay))category='startup';
 else if(/scholarship|bursary|financial aid|grant|funding/.test(hay))category='funding';
 else if(/exchange|overseas|global immersion|study abroad/.test(hay))category='exchange';
 else if(/course registration|stars|ntulearn|lecture|tutorial|assignment|module|examination|class schedule/.test(hay))category='academic';
 else if(/workshop|seminar|programme|program\b|training|webinar/.test(hay))category='programmes';
 else if(/student club|cca\b|campus event|sports|festival|volunteer/.test(hay))category='events';
 else if(/official announcement|service disruption|university notice|campus closure|maintenance/.test(hay))category='official';
 else if(/newsletter|digest|unsubscribe/.test(hay))category='newsletter';
 return {category,privateMail,aiEligible:!privateMail&&category!=='personal'&&category!=='other'&&!sensitive.test(hay),direct,subject:s||'(No subject)',sender:name||sender||'Unknown sender',preview:p,received:String(message.receivedDateTime||''),id:String(message.id||''),isRead:message.isRead===true,link:safeLink(message.webLink)};
}
function dateValid(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
function validAnalysis(row,count){return !!row&&Number.isInteger(row.index)&&row.index>=0&&row.index<count&&Object.hasOwn(categories,row.category)&&['high','normal','low'].includes(row.priority)&&typeof row.summary==='string'&&row.summary.length<=550&&typeof row.relevance==='string'&&row.relevance.length<=350&&typeof row.action==='string'&&row.action.length<=250&&(row.date===null||dateValid(row.date))&&['deadline','event','none'].includes(row.dateKind)&&(row.date===null?row.dateKind==='none':row.dateKind!=='none')&&typeof row.evidence==='string'&&row.evidence.length<=200;}
function brief(rows,selected,today){const counts={unread:0,personal:0,matches:0,deadlines:0,today:0};for(const row of rows){if(!row.isRead)counts.unread++;if(row.received){const date=new Date(row.received);if(Number.isFinite(+date)){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);const part=k=>parts.find(p=>p.type===k).value;if(part('year')+'-'+part('month')+'-'+part('day')===today)counts.today++;}}if(row.category==='personal')counts.personal++;if(selected.includes(row.category))counts.matches++;if(row.analysis?.dateKind==='deadline'&&row.analysis.date>=today)counts.deadlines++;}return counts;}
function makeTask({title,date,type,sourceKey,startTime='',endTime=''},existing=[],id){if(!dateValid(date)||!text(title,180)||!['todo','event'].includes(type)||typeof sourceKey!=='string'||!sourceKey||existing.some(i=>i.inboxSource===sourceKey&&i.type===type))return null;const clock=/^([01]\d|2[0-3]):[0-5]\d$/;if(startTime&&!clock.test(startTime)||endTime&&!clock.test(endTime)||startTime&&endTime&&endTime<=startTime)return null;return {id,type,title:text(title,180),date,startTime:type==='event'?startTime:'',endTime:type==='event'?endTime:'',module:'Inbox',reminder:type==='todo'?1440:30,completed:false,inboxSource:sourceKey};}
return {categories,interests,text,redact,sensitive,schoolAccount,safeLink,classify,dateValid,validAnalysis,brief,makeTask};
});
