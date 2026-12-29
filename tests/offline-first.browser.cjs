const { chromium }=require(process.env.QA_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const cases=[{base:'/',dir:'dist',viewport:{width:1280,height:840},lang:'en-US'},{base:'/headache-harvest/',dir:'dist-pages',viewport:{width:393,height:873},lang:'de-DE'}];
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
(async()=>{
 for(const item of cases){
  const root=path.resolve(item.dir),requests=[],external=[];let updateMode=false,unavailable=false;
  const swText=fs.readFileSync(path.join(root,'sw.js'),'utf8'),buildId=swText.match(/const BUILD_ID = "([a-f0-9]+)"/)?.[1];
  const manifest=JSON.parse(swText.match(/const BUILD_FILES = (\[.*\]);/)[1]);
  const expectedFiles=['index.html','manifest.webmanifest','favicon-32.png','apple-touch-icon.png','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','og-image.png',...fs.readdirSync(path.join(root,'assets')).map(x=>'assets/'+x)].sort();
  assert.deepEqual(manifest.map(x=>x.path).sort(),expectedFiles,'all emitted assets and shell must be covered');
  for(const entry of manifest)assert.equal(entry.integrity,'sha256-'+crypto.createHash('sha256').update(fs.readFileSync(path.join(root,entry.path))).digest('base64'));
  const prefix='schmerzverlauf-offline:'+encodeURIComponent(item.base)+':', cacheName=prefix+buildId, otherScope='schmerzverlauf-offline:%2Fother-app%2F:fixture';

  const server=http.createServer((req,res)=>{
   const p=new URL(req.url,'http://127.0.0.1').pathname;requests.push(p);
   if(p==='/fixture-seed'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Synthetic fixture seed</title>')}
   if(p==='/api/fixture'||p===item.base+'api/fixture'){res.setHeader('content-type','application/json');return res.end('{"fixture":true}')}
   if(p===item.base+'successful-fixture'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Distinct successful response</title>')}
   if(p===item.base+'unavailable-fixture'){res.statusCode=503;res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Fixture unavailable</title>')}
   if(!p.startsWith(item.base)){res.statusCode=404;return res.end()}
   const rel=p.slice(item.base.length)||'index.html';let target=path.resolve(root,rel);if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){if(rel.includes('.')){res.statusCode=404;return res.end()}target=path.join(root,'index.html')}
   res.setHeader('content-type',types[path.extname(target)]||'application/octet-stream');res.setHeader('cache-control','no-store');
   if(updateMode&&rel==='sw.js'){
    let sw=fs.readFileSync(target,'utf8');sw=sw.replace(/const BUILD_ID = "[^"]+"/,'const BUILD_ID = "fixture-failed-update"');return res.end(sw)
   }
   if(unavailable&&rel.startsWith('assets/')&&rel.endsWith('.js'))return res.end('fixture corrupted 200 response');
   res.end(fs.readFileSync(target));
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,origin='http://127.0.0.1:'+port,url=origin+item.base;
  const stopServer=()=>new Promise(resolve=>{if(!server.listening)return resolve();server.close(resolve);server.closeAllConnections?.()});
  const restartServer=()=>new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'headache-offline-fixture-'));
  const opts={executablePath:process.env.QA_CHROME||process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],viewport:item.viewport,locale:item.lang,serviceWorkers:'allow'};
  let ctx;
  async function open(offline=false){ctx=await chromium.launchPersistentContext(profile,opts);await ctx.setOffline(offline);await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort()});return ctx.pages()[0]||await ctx.newPage()}
  try{
   let p=await open();
   await p.goto(origin+'/fixture-seed');
   // Same origin, unrelated application cache must survive; no app assets loaded yet.
   await p.evaluate(async({prefix,otherScope})=>{
    for(const name of ['other-app-fixture',otherScope,'schmerzverlauf-v1',prefix+'obsolete']){
     const c=await caches.open(name);await c.put('/other-fixture',new Response('unrelated'))
    }
   },{prefix,otherScope});
   await p.goto(url);await p.getByRole('dialog').waitFor();
   await p.getByRole('dialog').getByRole('button',{name:item.lang==='de-DE'?'DE':'EN',exact:true}).click();
   await p.getByRole('dialog').getByRole('button').filter({hasText:/Los geht|Loslegen|Start|Beginnen|Get started/i}).click();
   await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:20000});
   const installed=await p.evaluate(async()=>{const all=await caches.keys();return Promise.all(all.map(async k=>({name:k,urls:(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)})))});
   const stored=installed.find(x=>x.name===cacheName);assert(stored);assert.deepEqual(stored.urls.sort(),expectedFiles.map(x=>item.base+x).sort());
   for(const name of ['other-app-fixture',otherScope,'schmerzverlauf-v1'])assert(installed.some(x=>x.name===name),'Unrelated or unscoped legacy cache was deleted');
   assert(!installed.some(x=>x.name===prefix+'obsolete'),'Obsolete cache of this exact scope remains');
   console.log('Initial caches',item.base,stored.urls.length,'all build assets; unrelated caches preserved');
   await ctx.close();ctx=null;
   const before=requests.length;
   await stopServer(); // Physical local-server outage, not just DevTools emulation.
   p=await open(true);
   // No application reload/navigation happened after the first online visit.
   await p.goto(url,{waitUntil:'domcontentloaded'});
   const entry=p.getByRole('button',{name:item.lang==='de-DE'?'Schmerz eintragen':'Log pain',exact:true}).first();
   await entry.waitFor({timeout:8000});
   assert.equal(await entry.isVisible(),true,'First cold offline startup must render actual UI');
   assert((await p.evaluate(()=>caches.keys())).includes('other-app-fixture'),'Unrelated origin cache lost');
   assert.deepEqual(requests.slice(before).filter(x=>x!==item.base+'sw.js'),[],'Unexpected offline server requests');
   console.log('PASS first cold offline restart',item.base,item.viewport);
   // Create a purely synthetic entry offline and validate it after another cold restart.
   await entry.click();
   if(item.lang==='de-DE'){const d=p.getByRole('dialog',{name:'Schmerz eintragen'});await d.getByRole('button',{name:'4',exact:true}).click();await d.getByRole('button',{name:'Speichern',exact:true}).click()}
   else{const d=p.getByRole('dialog',{name:'New entry'});await d.getByPlaceholder('Anything special about this day?').fill('Synthetic offline fixture');await d.getByRole('button',{name:'Save',exact:true}).click()}
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('headtrack.v2')).attacks.length===1);
   const diary=await p.evaluate(()=>localStorage.getItem('headtrack.v2'));
   await p.goto(url+'settings');await p.getByText(item.lang==='de-DE'?/· 1 Eintr(ag|äge) ·/:/· 1 entr(y|ies) ·/).first().waitFor();
   await ctx.close();ctx=null;
   p=await open(true);await p.goto(url+'calendar',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:item.lang==='de-DE'?'Schmerz eintragen':'Log pain',exact:true}).first().waitFor();
   assert.equal(await p.evaluate(()=>localStorage.getItem('headtrack.v2')),diary);
   assert.deepEqual(requests.slice(before).filter(x=>x!==item.base+'sw.js'),[],'Unexpected offline server requests');
   await ctx.close();ctx=null;
   // Online non-OK and distinct successful routes must not replace the build shell.
   await restartServer();p=await open();await p.goto(url);
   const shell=()=>p.evaluate(async({cacheName,url})=>(await (await caches.open(cacheName)).match(url+'index.html')).text(),{cacheName,url});
   const originalShell=await shell();assert.equal(originalShell,fs.readFileSync(path.join(root,'index.html'),'utf8'));
   let resp=await p.goto(url+'unavailable-fixture');assert.equal(resp.status(),503);assert.equal(await shell(),originalShell);
   resp=await p.goto(url+'successful-fixture');assert.equal(resp.status(),200);assert.equal(await shell(),originalShell);
   await p.goto(url);await p.evaluate(async({url,origin})=>{await fetch(origin+'/api/fixture');await fetch(url+'api/fixture')},{url,origin});
   assert.equal(await p.evaluate(async cacheName=>(await(await caches.open(cacheName)).keys()).some(r=>new URL(r.url).pathname.includes('/api/')),cacheName),false);
   // A changed worker's install must fail on an otherwise-200 corrupt asset
   // (integrity mismatch), and its predecessor must retain the complete cache.
   updateMode=true;unavailable=true;
   const updateState=await p.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready;
    return new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('Update did not settle')),20000);
     registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;
      const check=()=>{if(worker&&(worker.state==='redundant'||worker.state==='activated')){clearTimeout(timeout);resolve(worker.state)}};
      worker?.addEventListener('statechange',check);check()
     },{once:true});
     registration.update().catch(error=>{clearTimeout(timeout);reject(error)});
    })
   });
   assert.equal(updateState,'redundant','Corrupt update incorrectly activated');
   const retained=await p.evaluate(async cacheName=>({keys:await caches.keys(),files:(await(await caches.open(cacheName)).keys()).map(r=>new URL(r.url).pathname)}),cacheName);
   assert(retained.keys.includes(cacheName));assert(!retained.keys.includes(prefix+'fixture-failed-update'));assert.deepEqual(retained.files.sort(),expectedFiles.map(x=>item.base+x).sort());
   assert.equal(await shell(),originalShell);
   updateMode=false;unavailable=false;await ctx.setOffline(true);await stopServer();
   await p.goto(url+'settings',{waitUntil:'domcontentloaded'});await p.getByText(item.lang==='de-DE'?/· 1 Eintr(ag|äge) ·/:/· 1 entr(y|ies) ·/).first().waitFor();
   assert.equal(await p.evaluate(()=>localStorage.getItem('headtrack.v2')),diary);
   assert.deepEqual(external,[]);
   console.log('PASS offline entry + cold reload, 503/API/cache isolation, corrupt update atomic rollback',item.base,item.viewport);
  }finally{if(ctx)await ctx.close();await stopServer();fs.rmSync(profile,{recursive:true,force:true})}
 }
})().catch(err=>{console.error(err);process.exitCode=1});
