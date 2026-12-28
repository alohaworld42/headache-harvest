const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../dist');
const { outputText } = ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/lib/crypto.ts'),'utf8'), {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}});
const cryptoModule=import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const key='headtrack.v2';
const row=(id,notes)=>({id,date:'2099-01-03',startTime:'12:00',intensity:3,type:'other',aura:false,locations:[],qualities:[],symptoms:[],triggers:[],medications:[],relief:[],impact:'moderate',notes,createdAt:'2099-01-03T10:00:00Z',updatedAt:'2099-01-03T13:00:00Z'});
const a=row('fixture-a','Fixture A'),b=row('fixture-b','Fixture B'),c=row('fixture-c','Fixture C');
const file=(attacks,settings)=>JSON.stringify({app:'headtrack',version:2,exportedAt:'2099-01-04T00:00:00Z',attacks,settings});
const texts={de:{heading:'Einstellungen',bad:'Backup konnte nicht gelesen werden. Keine Daten geändert.',storage:'Backup konnte nicht gespeichert werden. Keine Daten geändert.',retry:'Import erneut versuchen',pass:'Passwort',restore:'Wiederherstellen',wrong:'Falsches Passwort',cancel:'Abbrechen',count:n=>`${n} Einträge übernommen`,entries:n=>new RegExp(`· ${n} Einträge ·`)},en:{heading:'Settings',bad:'The backup could not be read. No data was changed.',storage:'The backup could not be saved. No data was changed.',retry:'Retry import',pass:'Password',restore:'Restore',wrong:'Wrong password',cancel:'Cancel',count:n=>`${n} entries merged`,entries:n=>new RegExp(`· ${n} entries ·`)}};
const server=http.createServer((request,response)=>{
  const relative=new URL(request.url,'http://localhost').pathname;
  let target=path.resolve(root,'.'+relative);
  if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())target=path.join(root,'index.html');
  const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
  response.setHeader('content-type',types[path.extname(target)]||'application/octet-stream');response.end(fs.readFileSync(target));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});
  const {encryptBackup}=await cryptoModule;
  try {
    for (const [lang, viewport] of [['de',{width:390,height:844}],['en',{width:1280,height:840}]]) {
      const t=texts[lang],context=await browser.newContext({locale:lang==='de'?'de-DE':'en-US',viewport,serviceWorkers:'block'});
      const external=[];
      await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)r.continue();else{external.push(r.request().url());r.abort();}});
      const initial={version:2,attacks:[a],settings:{language:lang,theme:'system',customTriggers:[],customSymptoms:[],customMedications:[],trackCycle:false,reminderEnabled:false,reminderTime:'20:00',onboardingDone:true},updatedAt:'2099-01-04T00:00:00Z'};
      await context.addInitScript(({key,initial})=>{
        if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(initial));
        window.__fixtureQuota=false;
        const original=Storage.prototype.setItem;
        Storage.prototype.setItem=function(name,value){if(name===key&&window.__fixtureQuota)throw new DOMException('fixture quota','QuotaExceededError');return original.call(this,name,value);};
      },{key,initial});
      const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
      const readRaw=()=>page.evaluate(k=>localStorage.getItem(k),key);
      const count=async n=>page.getByText(t.entries(n)).waitFor();
      const select=async (text,name='fixture.json')=>page.locator('input[type=file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});
      const quota=enabled=>page.evaluate(value=>{window.__fixtureQuota=value;},enabled);
      const waitRows=async n=>{await page.waitForFunction(({key,n})=>JSON.parse(localStorage.getItem(key)).attacks.length===n,{key,n});await count(n);};
      const ids=async()=>JSON.parse(await readRaw()).attacks.map(x=>x.id).sort();
      await page.goto(origin+'/settings');await page.getByRole('heading',{name:t.heading,exact:true}).first().waitFor();await count(1);
      const raw1=await readRaw();
      // A malformed second row, or malformed settings, must not apply the valid first row.
      await select(file([b,null],{theme:'dark'}));await page.getByText(t.bad,{exact:true}).waitFor();assert.equal(await readRaw(),raw1);await count(1);
      await select(file([b],{trackCycle:'false'}));await page.getByText(t.bad,{exact:true}).first().waitFor();assert.equal(await readRaw(),raw1);await count(1);
      // Failed plaintext backup retains both old UI and raw storage, and provides a same-file retry.
      await quota(true);await select(file([a,b],{theme:'dark'}));await page.getByRole('button',{name:t.retry}).waitFor();
      assert.equal(await readRaw(),raw1);await count(1);assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('dark')),false);
      assert.equal(await page.getByText(t.count(1),{exact:true}).count(),0);
      await quota(false);await page.getByRole('button',{name:t.retry}).click();await waitRows(2);assert.deepEqual(await ids(),['fixture-a','fixture-b']);
      assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('dark')),true);await page.getByText(t.count(1),{exact:true}).waitFor();
      const beforeReplay=await readRaw();
      await quota(true);await select(file([a,b],{theme:'dark'}));await page.getByText(t.count(0),{exact:true}).waitFor();await count(2);assert.deepEqual(await ids(),['fixture-a','fixture-b']);assert.equal(await readRaw(),beforeReplay);await quota(false);
      const raw2=await readRaw();
      // Encrypted: wrong passphrase and quota refusal must keep the actual dialog and the raw data.
      const cipher=await encryptBackup(file([a,b,c],{theme:'light'}),'fixture-password-only');
      await select(cipher,'fixture.schmerzverlauf');const dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByLabel(t.pass,{exact:true}).fill('wrong-fixture-password');await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.getByRole('alert').filter({hasText:t.wrong}).waitFor();assert.equal(await readRaw(),raw2);
      await quota(true);await dialog.getByLabel(t.pass,{exact:true}).fill('fixture-password-only');await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.getByRole('alert').filter({hasText:t.storage}).waitFor();assert.equal(await readRaw(),raw2);await count(2);
      assert.equal(await dialog.getByLabel(t.pass,{exact:true}).inputValue(),'fixture-password-only');
      await quota(false);await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.waitFor({state:'hidden'});await waitRows(3);assert.deepEqual(await ids(),['fixture-a','fixture-b','fixture-c']);
      assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('dark')),false);
      // Reload confirms both disk and app state. Encrypted malformed input still rolls back atomically.
      await page.reload();await count(3);const raw3=await readRaw();
      await select(await encryptBackup(file([row('fixture-d','Fixture D'),null]),'fixture-password-only'),'broken.schmerzverlauf');
      await dialog.waitFor();await dialog.getByLabel(t.pass,{exact:true}).fill('fixture-password-only');await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.getByRole('alert').filter({hasText:t.bad}).waitFor();assert.equal(await readRaw(),raw3);await count(3);await dialog.getByRole('button',{name:t.cancel,exact:true}).click();await dialog.waitFor({state:'hidden'});
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      console.log(`PASS ${lang}/${viewport.width}: malformed rows/settings atomic; plaintext quota retry; same-ID replay; distinct IDs; encrypted wrong password/quota retry/malformed refusal; persisted reload; no external requests`);
      await context.close();
    }
  } finally {await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
