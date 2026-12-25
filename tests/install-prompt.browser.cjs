const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../dist');
const server = http.createServer((request, response) => {
  const relative = new URL(request.url, 'http://localhost').pathname;
  let file = path.join(root, relative);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(root, 'index.html');
  const types = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
  response.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); response.end(fs.readFileSync(file));
});
(async()=> {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); const origin=`http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});
  const context = (opts={})=>browser.newContext({locale:'de-DE',viewport:{width:393,height:873},serviceWorkers:'block',...opts});
  async function setup(ctx){await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await ctx.newPage();await p.goto(origin);await p.getByRole('dialog').waitFor();await p.getByRole('dialog').getByRole('button',{name:'DE',exact:true}).click();await p.getByRole('dialog').getByRole('button').filter({hasText:/Los geht|Loslegen|Start|Beginnen/i}).click();return p;}
  try {
    const a=await context(), p=await setup(a);const native=()=>p.getByRole('region',{name:'Als App installieren'});
    await p.evaluate(()=>{window.promptCount=0;const ev=new Event('beforeinstallprompt',{cancelable:true});ev.prompt=async()=>{window.promptCount++};ev.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(ev);window.promptIntercepted=ev.defaultPrevented;});
    await native().waitFor();assert.equal(await p.evaluate(()=>window.promptIntercepted),true);await native().getByRole('button',{name:'Hinzufügen'}).click();await native().waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>window.promptCount),1);await p.goto(origin+'/settings');await native().waitFor();assert.match(await native().innerText(),/Browser-Menü/);await p.goto(origin+'/legal/imprint');assert.equal(await native().count(),0);await a.close();
    const i=await context({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'});const q=await setup(i);const region=q.getByRole('region',{name:'Als App installieren'});await region.waitFor();assert.match(await region.innerText(),/Safari.*Teilen/s);await region.getByRole('button',{name:'Später'}).click();await q.reload();await region.waitFor({state:'hidden'});await q.goto(origin+'/settings');await region.waitFor();assert.match(await region.innerText(),/Safari/);await i.close();
    const d=await context();await d.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=query=>query==='(display-mode: standalone)'?{matches:true,addEventListener(){},removeEventListener(){}}:original(query);});const k=await setup(d);assert.equal(await k.getByRole('region',{name:'Als App installieren'}).count(),0);await k.goto(origin+'/settings');assert.equal(await k.getByRole('region',{name:'Als App installieren'}).count(),0);await d.close();
    console.log('PASS built UI: mocked native one-time event, manual iOS instructions, persistent dismissal, settings rediscovery, standalone hidden, legal untouched');
  } finally {await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
