const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../academic-records.js');
const course=(module,au,grade,degreeScope)=>({module,title:module,au,grade,degreeScope});
const term1=[
 course('AB1201',3,'A','first'),
 course('SC1002',2,'B+','second'),
 course('CC0001',2,'A-','both'),
 course('CC0002',1,'S','both'),
 course('AB1202',3,'B','neither')
];
test('degree names are customisable and known business/computing combination is labelled automatically',()=>{
 assert.deepEqual(R.degreeNames({programme:'Business and Computing'}),['Business','Computing (Computer Science)']);
 assert.deepEqual(R.degreeNames({programme:'Unknown',firstDegreeName:'Engineering',secondDegreeName:'Economics'}),['Engineering','Economics']);
 assert.deepEqual(R.degreeNames({programme:'Unknown'}),['Degree 1','Degree 2']);
});
test('independent GPA uses weighted degree-specific credits; shared courses count only once in overall earned AU',()=>{
 const rows=R.validateRows(term1);
 assert.equal(R.degreeStats(rows,'first').gpa,(3*5+2*4.5)/5);
 assert.equal(R.degreeStats(rows,'second').gpa,(2*4+2*4.5)/4);
 assert.equal(R.degreeStats(rows,'first').gradedAu,5);
 assert.equal(R.degreeStats(rows,'second').gradedAu,4);
 assert.equal(R.stats(rows).au,11);
 assert.equal(R.stats(rows).gradedAu,10);
});
test('cumulative GPA weights courses across semesters and keeps degree-specific failed courses',()=>{
 const terms=[{termKey:'2026-s1',modules:term1},{termKey:'2026-s2',modules:[course('AB1203',4,'F','first'),course('SC1003',3,'A','second')]}];
 assert.equal(R.degreeCumulative(terms,'first').gpa,24/9);
 assert.equal(R.degreeCumulative(terms,'second').gpa,32/7);
});
test('legacy results remain intact but unassigned letter grades mark both calculations partial',()=>{
 const rows=R.validateRows([{module:'AB1201',au:3,grade:'A'},{module:'SC1002',au:2,grade:'S'}]);
 assert.equal(rows[0].grade,'A');assert.equal(R.stats(rows).au,5);
 assert.equal(R.degreeStats(rows,'first').gpa,null);assert.equal(R.degreeStats(rows,'second').unassigned,1);
 assert.equal(R.degreeCumulative([{modules:rows}],'first').partial,true);
});
test('official reported degree CGPA is separate from computed value and tied to latest result semester',()=>{
 const a={termKey:'2026-s1',label:'Y1S1',modules:term1,reported:{first:{cgpa:4.7},second:{cgpa:4.2}}};
 assert.equal(R.degreeCumulative([a],'first').reported,4.7);
 assert.equal(R.degreeCumulative([a],'first').gpa,4.8);
 assert.equal(R.degreeCumulative([a],'second').reported,4.2);
 const later={termKey:'2026-s2',modules:[course('AB1203',3,'A','first')]};
 assert.equal(R.degreeCumulative([a,later],'first').reported,null);
});
test('separate degree reports preserve both sets of courses and union shared allocation',()=>{
 const first=[{module:'AB1201',au:3,grade:'A'},{module:'CC0001',au:2,grade:'A-'}];
 const second=[{module:'SC1002',au:2,grade:'B+'},{module:'CC0001',au:2,grade:'A-'}];
 const a=R.mergeDegreeResults([],first,'first'),b=R.mergeDegreeResults(a.modules,second,'second');
 assert.deepEqual(b.conflicts,[]);assert.equal(b.modules.length,3);
 assert.equal(b.modules.find(m=>m.module==='CC0001').degreeScope,'both');
 assert.equal(R.stats(b.modules).au,7);
 assert.equal(R.degreeStats(b.modules,'first').gpa,4.8);
 assert.equal(R.degreeStats(b.modules,'second').gpa,4.25);
 const again=R.mergeDegreeResults(b.modules,second,'second');
 assert.deepEqual(again.modules,b.modules);
});
test('conflicting grade or AU imports retain existing values and flag the course',()=>{
 const first=[course('AB1201',3,'A','first')];
 const result=R.mergeDegreeResults(first,[{module:'AB1201',au:4,grade:'B+'}],'second');
 assert.deepEqual(result.conflicts,['AB1201']);assert.equal(result.modules[0].au,3);assert.equal(result.modules[0].degreeScope,'first');
});
test('unassigned imports cannot erase confirmed allocation or mark all courses shared',()=>{
 const first=[course('AB1201',3,'A','first')];
 let next=R.mergeDegreeResults(first,[{module:'AB1201',au:3,grade:'A'},{module:'SC1002',au:2,grade:'B+'}]);
 assert.equal(next.modules[0].degreeScope,'first');assert.equal(next.modules[1].degreeScope,'unassigned');
 assert.equal(R.validGpa(''),false);assert.equal(R.validGpa(0),true);assert.equal(R.validGpa(5.01),false);
});
