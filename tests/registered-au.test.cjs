const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../academic-records.js');
const classes=[
 {type:'class',module:'AB1201',title:'Finance · Lecture'},
 {type:'class',module:'AB1201',title:'Finance · Tutorial'},
 {type:'class',module:'SC1002',title:'New course · Lab'},
 {type:'class',module:'SC1002',title:'New course · Tutorial'},
 {type:'class',module:'SC1003',title:'Another new course',au:2},
 {type:'todo',module:'SC9999',au:5}
];
const lookup=code=>code==='AB1201'?{au:18,title:'Finance'}:null;
test('deduplicates class sessions; missing AU is explicit and does not disappear',()=>{
 const summary=R.registrationSummary(classes,{},lookup);
 assert.equal(summary.modules.length,3);
 assert.equal(summary.total,20);
 assert.equal(summary.unknown,1);
 assert.equal(summary.modules.find(m=>m.module==='SC1002').au,null);
});
test('confirmed registration override supplies exact course AU and wins over catalogue',()=>{
 const summary=R.registrationSummary(classes,{modules:[{module:'sc 1002',au:2}]},lookup);
 assert.equal(summary.total,22);
 assert.equal(summary.unknown,0);
 assert.equal(summary.modules.find(m=>m.module==='SC1002').source,'confirmed');
 assert.equal(R.registrationSummary(classes,{modules:[{module:'AB1201',au:3}]},lookup).total,5);
});
test('confirmed 22 total can be recorded before unknown modules are resolved; discrepancy remains visible',()=>{
 const summary=R.registrationSummary(classes,{total:22},lookup);
 assert.equal(summary.total,22);
 assert.equal(summary.detailed,20);
 assert.equal(summary.unknown,1);
 assert.equal(summary.difference,2);
 assert.equal(R.registrationSummary(classes,{total:null},lookup).total,20);
});
test('manual registration without a timetable is counted once alongside scheduled classes',()=>{
 const summary=R.registrationSummary(classes,{modules:[{module:'SC1004',title:'Custom module',au:2},{module:'SC1002',au:2}]},lookup);
 assert.equal(summary.total,24);
 assert.equal(summary.modules.find(m=>m.module==='SC1004').scheduled,false);
});
test('conflicting imported credit values require review rather than choosing one',()=>{
 const list=[{type:'class',module:'SC1002',au:2},{type:'class',module:'SC1002',au:3}];
 const summary=R.registrationSummary(list,{},()=>({au:4}));
 assert.equal(summary.unknown,1);
 assert.equal(summary.modules[0].source,'conflict');
 assert.equal(R.registrationSummary(list,{modules:[{module:'SC1002',au:2}]}).total,2);
});
test('registration totals and manual credits are isolated per semester',()=>{
 const state={semester:R.termDates(2026,2),items:classes,academic:{registrations:{'2026-s2':{total:22,modules:[{module:'SC1002',au:2}]}}}};
 R.rollover(state,'2027-05-01');
 assert.equal(R.termKey(state.semester.start),'2027-s1');
 assert.equal(R.registrationSummary(state.items,state.academic.registrations[R.termKey(state.semester.start)]).total,0);
 assert.equal(state.academic.registrations['2026-s2'].total,22);
});
test('explicit zero valid, blank or missing stays unknown',()=>{
 assert.equal(R.validAu(0),true);assert.equal(R.validAu(''),false);assert.equal(R.validAu(null),false);
 assert.equal(R.registrationSummary([{type:'class',module:'SC1002',au:0}],{},()=>({au:2})).total,0);
});
test('six 3-AU courses plus two unlisted 2-AU courses reconcile 18 to 22',()=>{
 const known=Array.from({length:6},(_,i)=>({type:'class',module:'AB120'+i}));
 const rows=[...known,{type:'class',module:'SC1002'},{type:'class',module:'SC1006'},{type:'class',module:'SC1002'}];
 const catalog=code=>code.startsWith('AB')?{au:3}:null;
 assert.equal(R.registrationSummary(rows,{},catalog).total,18);
 assert.equal(R.registrationSummary(rows,{total:22},catalog).difference,4);
 const corrected=R.registrationSummary(rows,{modules:[{module:'SC1002',au:2},{module:'SC1006',au:2}]},catalog);
 assert.equal(corrected.total,22);assert.equal(corrected.unknown,0);assert.equal(corrected.modules.length,8);
});

test('private degree modules discover new codes without creating indexes or duplicating records',()=>{const result=R.personalModules({completedTerms:[{label:'Y1 S1',modules:[{module:'ST1002',title:'New course',au:2,grade:'A'}]}],registrations:{'2026-s2':{modules:[{module:'ST1002',title:'New course',au:2},{module:'SC1002',au:2}]}}},[{type:'class',module:'ST1002',title:'New course · LAB'}],'2026-s2');assert.equal(result.length,2);const m=result.find(m=>m.code==='ST1002');assert.equal(m.au,2);assert.equal(m.indexes.length,0);assert.equal(m.grade,undefined);assert.equal(m.terms.length,2);});
