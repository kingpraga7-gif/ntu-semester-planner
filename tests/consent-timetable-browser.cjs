const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+path.sep))throw Error();const bytes=await fs.readFile(file);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/html');res.end(bytes)}catch{res.statusCode=404;res.end('Not found')}});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});
 for(const width of [360,390,768,1280]){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:width>=768?900:640}});
 await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 const page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('#onboardingDialog').showModal()});
 for(const selector of ['#onboardingDialog','#consentDialog']){
 await page.evaluate(selector=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector(selector).showModal()},selector);
 if(selector==='#onboardingDialog'){assert.equal(await page.locator('.onboarding-google-gate > .google-mark').innerText(),'G');await page.locator('.onboarding-privacy-summary summary').click();}
 const state=await page.locator(selector).evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+2,rows:[...el.querySelectorAll('.check-line')].filter(l=>l.getClientRects().length).map(l=>{const i=l.querySelector('input').getBoundingClientRect(),t=l.querySelector('span').getBoundingClientRect();return {inputWidth:i.width,spanWidth:t.width,overlap:i.right>t.left,spanHeight:t.height,rowHeight:l.getBoundingClientRect().height}})}));
 assert(!state.overflow,selector+' overflow '+width);
 assert(state.rows.length>=2);for(const row of state.rows){assert(row.inputWidth>=16&&row.inputWidth<=22);assert(!row.overlap);assert(row.spanWidth>=150);assert(row.rowHeight>=row.spanHeight);}
 if(width===390)await page.screenshot({path:'/tmp/ntu-consent-'+selector.slice(1)+'.png'});
 }
 await page.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('#photoImportButton').click()});
 assert.match(await page.locator('.photo-upload-guide').innerText(),/5 included scans per Singapore calendar month, no daily cap/);
 assert.doesNotMatch(await page.locator('.photo-upload-guide').innerText(),/2 scans each day/);
 await page.evaluate(()=>{renderExtracted()});
 assert.equal(await page.locator('.ocr-class-row').count(),0);
 await page.locator('#replaceClasses').click();assert.match(await page.locator('#toast').innerText(),/Confirm you checked/);
 await page.locator('#addExtractedClass').click();assert.equal(await page.locator('.ocr-class-row').count(),1);
 await page.locator('#confirmExtracted').check();await page.locator('.ocr-class-row input[name=module]').fill('SC1002');assert.equal(await page.locator('#confirmExtracted').isChecked(),false);
 await context.close();console.log('Consent layout, allowance and review verified at '+width+'px');
 }
 }finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
