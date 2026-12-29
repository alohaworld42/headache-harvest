/* Actual Chromium with a deliberately fake Android message port and only synthetic local records.
   No real app, WebView, SAF provider, patient data, account or network is accessed. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(process.argv[2] || '');
const repo = path.resolve(__dirname, '../../..');
const { outputText } = ts.transpileModule(fs.readFileSync(path.join(repo,'src/lib/crypto.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}});
const cryptoModule=import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const origin='https://appassets.androidplatform.net';
const key='headtrack.v2';
const CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'none'";
const row=(id,notes)=>({id,date:'2099-01-03',startTime:'12:00',intensity:3,type:'other',aura:false,locations:[],qualities:[],symptoms:[],triggers:[],medications:[],relief:[],impact:'moderate',notes,createdAt:'2099-01-03T10:00:00Z',updatedAt:'2099-01-03T13:00:00Z'});
const a=row('fixture-a','Harmless fixture A'),b=row('fixture-b','Harmless fixture B'),c=row('fixture-c','Harmless fixture C');
const file=attacks=>JSON.stringify({app:'headtrack',version:2,exportedAt:'2099-01-04T00:00:00Z',attacks});
const texts={de:{heading:'Einstellungen',export:'Exportieren',import:'Importieren',csv:'CSV-Export',create:'Backup erstellen',encrypted:'Verschlüsseltes Backup',pass:'Passwort',repeat:'Passwort wiederholen',restore:'Wiederherstellen',wrong:'Falsches Passwort',cancelled:'Dateiauswahl abgebrochen.',bad:'Backup konnte nicht gelesen werden. Keine Daten geändert.',fileError:'Datei konnte nicht gespeichert oder gelesen werden (max. 1 MB).',saved:'Backup gespeichert',encryptedSaved:'Verschlüsseltes Backup gespeichert',csvSaved:'CSV-Datei gespeichert',never:'Noch nie gesichert'},en:{heading:'Settings',export:'Export',import:'Import',csv:'CSV export',create:'Create backup',encrypted:'Encrypted backup',pass:'Password',repeat:'Repeat password',restore:'Restore',wrong:'Wrong password',cancelled:'File selection cancelled.',bad:'The backup could not be read. No data was changed.',fileError:'File could not be saved or read (max. 1 MB).',saved:'Backup saved',encryptedSaved:'Encrypted backup saved',csvSaved:'CSV file saved',never:'Never backed up'}};
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
(async()=>{
 const {encryptBackup}=await cryptoModule;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});
 try {
  for(const [lang,viewport] of [['de',{width:390,height:844}],['en',{width:1280,height:840}]]){
   const context=await browser.newContext({locale:lang==='de'?'de-DE':'en-US',viewport,serviceWorkers:'block'});
   const t=texts[lang],external=[],requests=[];
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith('/app/')){external.push(r.request().url());await r.abort();return;}
    requests.push(u.pathname);
    const rel=u.pathname.slice(5);let target=path.resolve(root,rel);
    if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())target=path.join(root,'index.html');
    const headers={'cache-control':'no-store','x-content-type-options':'nosniff'};
    if(target.endsWith('.html'))headers['content-security-policy']=CSP;
    await r.fulfill({status:200,contentType:types[path.extname(target)]||'application/octet-stream',headers,body:fs.readFileSync(target)});
   });
   const initial={version:2,attacks:[a],settings:{language:lang,theme:'system',customTriggers:[],customSymptoms:[],customMedications:[],trackCycle:false,reminderEnabled:false,reminderTime:'20:00',onboardingDone:true},updatedAt:'2099-01-04T00:00:00Z'};
   await context.addInitScript(({key,initial})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(initial));
    window.fixtureRequests=[];
    window.HeadacheNative={onmessage:null,postMessage(raw){window.fixtureRequests.push(JSON.parse(raw));}};
    window.fixtureReply=(status,content,wrongId=false)=>{
      const message=window.fixtureRequests.at(-1),reply={id:wrongId?'00000000000000000000000000000000':message.id,status};
      if(content!==undefined)reply.content=content;
      window.HeadacheNative.onmessage?.({data:JSON.stringify(reply)});
    };
   },{key,initial});
   const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
   const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
   const state=async()=>JSON.parse(await raw());
   const waitRequests=async n=>{await page.waitForFunction(count=>window.fixtureRequests.length===count,n);return page.evaluate(()=>window.fixtureRequests.at(-1));};
   const reply=(status,content,wrongId=false)=>page.evaluate(({status,content,wrongId})=>window.fixtureReply(status,content,wrongId),{status,content,wrongId});
   const plainBtn=()=>page.getByText('Backup (JSON)',{exact:true}).locator('../..').getByRole('button',{name:t.export,exact:true});
   const openBtn=()=>page.getByRole('button',{name:t.import,exact:true});
   await page.goto(origin+'/app/settings');await page.getByRole('heading',{name:t.heading,exact:true}).first().waitFor();await page.getByText(new RegExp(t.never)).waitFor();
   assert.equal(await page.locator('a[href*="ko-fi"]').count(),0);assert.equal(await page.locator('input[type="file"]').count(),0);
   // Explicit export, held reply, wrong reply ID, cancellation and error never mark backup complete.
   await plainBtn().click();let message=await waitRequests(1);assert.equal(message.action,'save');assert.equal(message.mime,'application/json');assert.match(message.filename,/^schmerzverlauf-backup-.*\.json$/);assert(JSON.parse(message.content).attacks.some(x=>x.id===a.id));
   assert(await plainBtn().isDisabled());assert.equal((await state()).settings.lastBackupAt,undefined);
   await reply('ok',undefined,true);assert(await plainBtn().isDisabled());
   await reply('cancel');await page.waitForFunction(()=>!window.HeadacheNative.onmessage);await page.getByText(new RegExp(t.never)).waitFor();assert.equal((await state()).settings.lastBackupAt,undefined);
   await plainBtn().click();await waitRequests(2);await reply('error');await page.getByText(t.fileError,{exact:true}).waitFor();assert.equal((await state()).settings.lastBackupAt,undefined);
   await plainBtn().click();await waitRequests(3);await reply('ok');await page.getByText(t.saved,{exact:true}).waitFor();const timestamp=(await state()).settings.lastBackupAt;assert(timestamp);
   // Explicit restore, cancel, malformed file and valid same-ID merge use the actual existing parser.
   const before=await raw();await openBtn().click();message=await waitRequests(4);assert.deepEqual(Object.keys(message).sort(),['action','id','version']);assert.equal(message.action,'open');await reply('cancel');await page.waitForFunction(()=>!window.HeadacheNative.onmessage);assert.equal(await raw(),before);
   await openBtn().click();await waitRequests(5);await reply('ok',file([b,null]));await page.getByText(t.bad,{exact:true}).waitFor();assert.equal(await raw(),before);
   await openBtn().click();await waitRequests(6);await reply('ok',file([a,b]));await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).attacks.length===2,key);assert.deepEqual((await state()).attacks.map(x=>x.id).sort(),[a.id,b.id]);
   // Encrypted export stays encrypted and a cancelled SAF save keeps the dialog for retry.
   await page.getByRole('button',{name:t.create,exact:true}).click();const dialog=page.getByRole('dialog');await dialog.waitFor();
   await dialog.getByLabel(t.pass,{exact:true}).fill('fixture-password-only');await dialog.getByLabel(t.repeat,{exact:true}).fill('fixture-password-only');
   await dialog.getByRole('button',{name:t.create,exact:true}).click();message=await waitRequests(7);assert.match(message.filename,/\.schmerzverlauf$/);assert(!message.content.includes('Harmless fixture')&&!message.content.includes('fixture-password-only'));
   await reply('cancel');await dialog.getByRole('alert').filter({hasText:t.cancelled}).waitFor();assert.equal((await state()).settings.lastBackupAt,timestamp);
   await dialog.getByRole('button',{name:t.create,exact:true}).click();await waitRequests(8);await reply('ok');await dialog.waitFor({state:'hidden'});await page.getByText(t.encryptedSaved,{exact:true}).waitFor();
   // Restore encrypted fixture; wrong password never mutates disk, then correct password merges once.
   const cipher=await encryptBackup(file([a,b,c]),'fixture-password-only');const beforeEncrypted=await raw();
   await openBtn().click();await waitRequests(9);await reply('ok',cipher);await dialog.waitFor();await dialog.getByLabel(t.pass,{exact:true}).fill('wrong-fixture-password');await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.getByRole('alert').filter({hasText:t.wrong}).waitFor();assert.equal(await raw(),beforeEncrypted);
   await dialog.getByLabel(t.pass,{exact:true}).fill('fixture-password-only');await dialog.getByRole('button',{name:t.restore,exact:true}).click();await dialog.waitFor({state:'hidden'});await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).attacks.length===3,key);
   await page.getByText(t.csv,{exact:true}).locator('../..').getByRole('button',{name:t.export,exact:true}).click();message=await waitRequests(10);assert.equal(message.mime,'text/csv');await reply('ok');await page.getByText(t.csvSaved,{exact:true}).waitFor();
   await page.reload();await page.getByRole('heading',{name:t.heading,exact:true}).first().waitFor();assert.equal((await state()).attacks.length,3);assert(!requests.some(p=>p.endsWith('/sw.js')));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   console.log(`PASS ${lang}/${viewport.width}: explicit message, cancel/error no receipt, stale reply blocked, verified plain/encrypted/CSV save, atomic restore and reload, zero external requests`);
   await context.close();
  }
  // Unsupported port and wrong origin fail closed, even if a fake object is present elsewhere.
  for(const [fixtureOrigin, hasPort] of [[origin,false],['https://fixture-origin.invalid',true]]){
   const context=await browser.newContext({locale:'de-DE',serviceWorkers:'block'});
   const external=[];
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==fixtureOrigin||!u.pathname.startsWith('/app/')){external.push(r.request().url());await r.abort();return;}
    let target=path.resolve(root,u.pathname.slice(5));if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())target=path.join(root,'index.html');
    await r.fulfill({status:200,contentType:types[path.extname(target)]||'application/octet-stream',body:fs.readFileSync(target)});
   });
   await context.addInitScript(({key,a,hasPort})=>{
    localStorage.setItem(key,JSON.stringify({version:2,attacks:[a],settings:{language:'de',theme:'system',customTriggers:[],customSymptoms:[],customMedications:[],trackCycle:false,reminderEnabled:false,reminderTime:'20:00',onboardingDone:true},updatedAt:'2099-01-04T00:00:00Z'}));
    window.fixtureRequests=[];if(hasPort)window.HeadacheNative={onmessage:null,postMessage(raw){window.fixtureRequests.push(raw);}};
   },{key,a,hasPort});
   const page=await context.newPage();await page.goto(fixtureOrigin+'/app/settings');await page.getByRole('heading',{name:'Einstellungen',exact:true}).first().waitFor();
   const before=await page.evaluate(k=>localStorage.getItem(k),key);
   await page.getByText('Backup (JSON)',{exact:true}).locator('../..').getByRole('button',{name:'Exportieren',exact:true}).click();
   await page.getByText(texts.de.fileError,{exact:true}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before);assert.deepEqual(await page.evaluate(()=>window.fixtureRequests),[]);assert.deepEqual(external,[]);
   console.log(`PASS ${hasPort?'wrong-origin fake port':'unsupported port'}: no native request, no receipt or data change`);await context.close();
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
