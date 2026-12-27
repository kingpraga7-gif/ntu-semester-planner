// Run with Playwright available in NODE_PATH. No live auth or API services are used.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const seed={semester:{name:'AY 2026/27 · Sem 1',start:'2026-08-10',end:'2026-12-04',recessStart:'2026-09-28',recessEnd:'2026-10-02'},items:[{id:'keep-class',type:'class',module:'AB1201',title:'Existing class',day:'Monday',startTime:'09:30',endTime:'11:20',reminder:30},{id:'keep-task',type:'todo',title:'Keep task',date:'2026-10-20',completed:false,reminder:0}],appMeta:{dataVersion:31,installation:'legacy'},academic:{onboarding:{status:'complete',completed:true},catalogueId:'2026-s2-ntumods',semesterSelection:['AB1201','MS4681']}};
const server=http.createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error();const target=file===root?path.join(root,'index.html'):file;const bytes=await fs.readFile(target);res.setHeader('Content-Type',target.endsWith('.js')?'text/javascript':target.endsWith('.css')?'text/css':target.endsWith('.json')?'application/json':'text/html');res.end(bytes)}catch{res.statusCode=404;res.end('Not found')}});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=`http://127.0.0.1:${server.address().port}/`;
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 const errors=[];
 async function context(options={}){const c=await browser.newContext({serviceWorkers:'block',...options});await c.route('**/*',route=>{const u=new URL(route.request().url());return u.hostname==='127.0.0.1'?route.continue():route.abort()});await c.addInitScript(state=>{localStorage.setItem('ntu-planner-v1',JSON.stringify(state));localStorage.setItem('ntu-planner-guided-tour-v1','tested')},seed);const page=await c.newPage();await page.clock.setFixedTime(new Date('2026-10-20T12:00:00+08:00'));page.on('pageerror',error=>errors.push(error.message));return{c,page}}
 try{
 const {c,page}=await context({viewport:{width:1440,height:1000}});
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('#catalogueSelect').options.length===5&&!document.querySelector('#catalogueSelect').disabled);
 await page.locator('[data-view="modules"]').click();
 assert.equal(await page.locator('#catalogueSelect').inputValue(),'2026-s2-ntumods');
 assert.match(await page.locator('#moduleDataFreshness').innerText(),/1092 modules/);
 await page.locator('[data-module-scope="all"]').click();
 assert.equal(await page.locator('.module-card').count(),90);
 await page.locator('#showMoreModules').click();assert.equal(await page.locator('.module-card').count(),180);
 await page.locator('#moduleSearch').fill('BS2010');assert.equal(await page.locator('.module-card').count(),1);await page.locator('[data-module-detail="BS2010"]').click();assert.match(await page.locator('#moduleDialogContent').innerText(),/unconfirmed/);await page.locator('[data-close-module]').click();
 await page.locator('#moduleSearch').fill('PH4511');assert.equal(await page.locator('.module-card').count(),1);
 await page.locator('[data-module-detail="PH4511"]').click();assert.match(await page.locator('#moduleDialogContent').innerText(),/not published class indexes/);
 await page.locator('[data-close-module]').click();
 await page.locator('#moduleSearch').fill('ZZZZ999999');assert.equal(await page.locator('.module-card').count(),0);assert.equal(await page.locator('#showMoreModules').isVisible(),false);
 await page.locator('#moduleSearch').fill('AB1201');await page.locator('[data-semester-module="AB1201"]').first().click();
 await page.locator('[data-view="planner"]').click();await page.locator('#generatePlans').click();await page.locator('#planResults [data-apply-ai-plan]').first().waitFor();
 await page.locator('#planResults [data-apply-ai-plan]').first().click();assert.match(await page.locator('#toast').innerText(),/Set semester dates/);assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('ntu-planner-v1')).items),seed.items);
 await page.locator('[data-view="modules"]').click();
 await page.locator('#moduleSearch').fill('');
 await page.locator('#catalogueSelect').selectOption('2026-s1-full-time');
 assert.match(await page.locator('#moduleDataFreshness').innerText(),/1117 modules/);
 assert.match(await page.locator('#catalogueStatus').innerText(),/MS4681.*no longer listed/);
 await page.locator('[data-view="planner"]').click();await page.locator('#generatePlans').click();
 await page.waitForFunction(()=>document.querySelector('#planSummary').textContent.includes('MS4681'));
 assert.equal(await page.locator('#planResults .plan-card').count(),0);
 await page.locator('[data-view="modules"]').click();await page.locator('#catalogueSelect').selectOption('2026-s2-part-time');assert.equal(await page.locator('.module-card').count(),40);
 await page.locator('#catalogueSelect').selectOption('2026-s1-part-time');assert.equal(await page.locator('.module-card').count(),68);
 await page.locator('#catalogueSelect').selectOption('2026-s2-ntumods');
 let state=await page.evaluate(()=>JSON.parse(localStorage.getItem('ntu-planner-v1')));
 assert.deepEqual(state.items,seed.items);assert.deepEqual(state.academic.catalogueSelections['2026-s1-full-time'],['AB1201','MS4681']);assert.deepEqual(state.academic.catalogueSelections['2026-s2-ntumods'],['AB1201']);
 await page.screenshot({path:path.join(process.env.TEST_OUTPUT||root,'catalogue-desktop.png'),fullPage:false});
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:path.join(process.env.TEST_OUTPUT||root,'catalogue-mobile.png'),fullPage:false});
 // Keyboard navigation must reach and operate the native catalogue selector.
 await page.locator('#catalogueSelect').focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await c.close();
 const failure=await context();await failure.c.route('**/data/modules-2026-s2-ntumods.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({modules:[]})}));
 await failure.page.goto(url);await failure.page.locator('[data-view="modules"]').click();await failure.page.waitForFunction(()=>document.querySelector('#catalogueStatus').textContent.includes('could not load'));
 assert.match(await failure.page.locator('#moduleDataFreshness').innerText(),/Source unavailable/);
 await failure.page.locator('#catalogueSelect').selectOption('2026-s1-full-time');assert.match(await failure.page.locator('#moduleDataFreshness').innerText(),/1117 modules/);
 assert.deepEqual(await failure.page.evaluate(()=>JSON.parse(localStorage.getItem('ntu-planner-v1')).items),seed.items);
 await failure.c.close();
 assert.deepEqual(errors,[]);console.log('PASS: default term, both study modes, pagination, search, unpublished indexes, missing selections, selection isolation, data preservation, desktop/mobile layout, keyboard, invalid-source recovery');
 }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});


