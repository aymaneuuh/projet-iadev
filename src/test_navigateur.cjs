const {chromium}=require(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
   const page=await browser.newPage({viewport:{width:1280,height:920}});
   const failures=[];page.on('pageerror',error=>failures.push(error.message));
   await page.goto(pathToFileURL(path.join(__dirname,'..','Interface_Complete.html')).href);
   assert.equal(await page.locator('#courier option').count(),50);
   assert.equal(await page.locator('#orders tr').count(),10);
   const sequence=await page.locator('#sequence').innerText();
   await page.screenshot({path:path.join(__dirname,'..','results','verification_interface.png'),fullPage:true});
   await page.locator('#trigger').click();
   assert.equal(await page.locator('#orders tr').count(),11);
   assert.ok((await page.locator('#sequence').innerText()).includes('U'));
   await page.locator('#step').selectOption('8');
   assert.equal((await page.locator('#sequence').innerText()).split(' → ')[9],'U');
   await page.locator('#trigger').click();
   assert.equal(await page.locator('#sequence').innerText(),sequence);
   await page.locator('#mode').selectOption('priority');
   await page.locator('#courier').selectOption('49');
   assert.equal(await page.locator('#orders tr').count(),10);
   await page.locator('#tab-fleet').click();
   assert.equal(await page.locator('#fleet-orders tr').count(),10);
   assert.equal(await page.locator('#fleet-routes .route-card').count(),3);
   assert.match(await page.locator('#fleet-used').innerText(),/3 \/ 4/);
   assert.ok(await page.locator('#fleet-status').innerText().then(t=>t.includes('Plan réalisable')));
   await page.locator('#fleet-max').selectOption('2');
   assert.ok(await page.locator('#fleet-status').innerText().then(t=>t.includes('au minimum 3')));
   assert.equal(await page.locator('#fleet-routes .route-card').count(),0);
   await page.locator('#fleet-max').selectOption('5');
   await page.locator('#fleet-cap').selectOption('2');
   await page.locator('#fleet-window').selectOption('20');
   assert.equal(await page.locator('#fleet-routes .route-card').count(),5);
   await page.locator('#fleet-cap').selectOption('4');
   await page.locator('#fleet-max').selectOption('4');
   await page.locator('#fleet-window').selectOption('60');
   await page.screenshot({path:path.join(__dirname,'..','results','verification_flotte.png'),fullPage:true});
   await page.setViewportSize({width:390,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fleet horizontal overflow');
   await page.locator('#tab-single').click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
   assert.deepEqual(failures,[]);
   console.log('Browser test passed (desktop, mobile, all interactions)');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});


