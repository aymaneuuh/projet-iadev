const {chromium}=require(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createServer}=require('../server.cjs'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'projet25-browser-'));
 const server=createServer({journalDir:dir});
 let browser;
 try{
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
   browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
   const page=await browser.newPage({viewport:{width:1280,height:920}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   assert.equal(await page.locator('#orders tr').count(),10);
   assert.equal(await page.locator('#single-confirm').isEnabled(),true);
   await page.locator('#single-confirm').click();
   await page.waitForFunction(()=>document.querySelector('#single-approval').textContent.includes('Plan validé et journalisé'));
   await page.locator('#trigger').click();
   assert.equal(await page.locator('#single-confirm').isEnabled(),true);
   await page.locator('#single-confirm').click();
   await page.waitForFunction(()=>document.querySelector('#single-approval').textContent.includes('Plan validé et journalisé'));
   await page.locator('#tab-fleet').click();
   await page.locator('#fleet-max').selectOption('2');
   assert.equal(await page.locator('#fleet-confirm').isDisabled(),true);
   await page.locator('#fleet-max').selectOption('4');assert.equal(await page.locator('#fleet-confirm').isEnabled(),true);
   await page.locator('#fleet-confirm').click();
   await page.waitForFunction(()=>document.querySelector('#fleet-approval').textContent.includes('Plan validé et journalisé'));
   await page.locator('.journal summary').click();await page.locator('#journal-refresh').click();
   await page.waitForFunction(()=>document.querySelector('#journal-text').textContent.includes('fleet'));
   assert.equal(fs.readFileSync(path.join(dir,'journal.jsonl'),'utf8').trim().split('\n').length,3);
   await page.setViewportSize({width:390,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   console.log('Browser server E2E: 3 validations, refusal disabled, journal visible, mobile OK.');
 }finally{if(browser)await browser.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exit(1)});
