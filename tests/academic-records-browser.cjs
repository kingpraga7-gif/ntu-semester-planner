// Uses local fixtures, never connects to an account or sends a real screenshot.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+path.sep))throw Error();const bytes=await fs.readFile(file);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/html');res.end(bytes)}catch{res.statusCode=404;res.end('Not found')}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
 browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 const context=await browser.newContext({serviceWorkers:'block',timezoneId:'Asia/Singapore',viewport:{width:1280,height:900}});
 await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await context.addInitScript(()=>{
  localStorage.setItem('ntu-planner-v1',JSON.stringify({semester:{name:'Sem 1',start:'2027-01-11',end:'2026-12-04'},items:[{id:'c',type:'class',title:'Financial Management',module:'AB1201',day:'Monday',startTime:'09:30',endTime:'11:30',reminder:0}],appMeta:{dataVersion:31,installation:'legacy'},academic:{profile:{intakeYear:'2026',studyYear:'1',totalRequiredAu:132,pathway:'single',programme:'Business and Computing',faculty:'NBS'},onboarding:{status:'complete',completed:true}}}));
  localStorage.setItem('ntu-planner-guided-tour-v1','tested');
  window.Tesseract={createWorker:async()=>({recognize:async()=>({data:{text:'AB1201 Financial Management 3 A\nSC1001 Computing 4 B+'}}),terminate:async()=>{}})};
 });
 const page=await context.newPage();await page.clock.setFixedTime(new Date('2026-12-28T12:00:00+08:00'));const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>window.getPlannerState?.().semester.end==='2027-04-16');
 await page.locator('[data-view="schedule"]').click();
 assert.match(await page.locator('#scheduleList').innerText(),/Financial Management/);
 await page.locator('[data-view="calendar"]').click();
 assert.match(await page.locator('#calendarGrid').innerText(),/AB1201/);
 await page.locator('[data-view="degree"]').click();
 await page.locator('#registeredModuleForm [name=module]').fill('SC1002');
 await page.locator('#registeredModuleForm [name=au]').fill('2');
 await page.locator('#registeredModuleForm button[type=submit]').click();
 assert.match(await page.locator('#registeredModuleRows').innerText(),/SC1002/);
 assert.match(await page.locator('#registeredAuTotal').innerText(),/2 AU/);
 await page.locator('#registeredAuPanel summary').click();
 await page.locator('#registeredAuTotalInput').fill('22');
 await page.locator('#registeredAuTotalForm button[type=submit]').click();
 assert.match(await page.locator('#degreeSummary').innerText(),/22 AU/);
 assert.match(await page.locator('#registeredAuStatus').innerText(),/20 AU not yet allocated/);
 await page.locator('#openResults').click();
 assert.equal(await page.locator('#resultsTerm').inputValue(),'2026-s1');
 await page.locator('#resultsPhotos').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('fake screenshot fixture')});
 await page.locator('#readResults').click();await page.waitForFunction(()=>document.querySelectorAll('.result-edit-row').length===2);
 await page.locator('#resultsForm button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('#resultsDialog').open);
 assert.match(await page.locator('#gpaSummary').innerText(),/4\.43/);
 assert.match(await page.locator('#completedTerms').innerText(),/Financial Management/);
 assert.equal(await page.evaluate(()=>window.getPlannerState().academic.completedTerms[0].au),7);
 await page.locator('#academicProfileForm [name=pathway]').selectOption('double');
 await page.locator('#academicProfileForm button[type=submit]').click();
 await page.locator('[data-edit-results]').click();
 await page.locator('.result-edit-row [name=degreeScope]').nth(0).selectOption('first');
 await page.locator('.result-edit-row [name=degreeScope]').nth(1).selectOption('second');
 await page.locator('#resultsForm button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('#resultsDialog').open);
 assert.match(await page.locator('#gpaSummary').innerText(),/Business · CGPA/i);
 assert.match(await page.locator('#gpaSummary').innerText(),/5\.00/);
 assert.match(await page.locator('#gpaSummary').innerText(),/4\.00/);
 assert.equal(await page.evaluate(()=>window.getPlannerState().academic.completedTerms[0].au),7);

 assert.deepEqual(errors,[]);console.log('Browser: recovered timetable renders in schedule and calendar; screenshot review and GPA save passed.');
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
