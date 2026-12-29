#!/usr/bin/env node
// Owner-local build preparation. Reads committed Git blobs only; never alters the PWA checkout.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo=realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const git=(args,options={})=>execFileSync('git',args,{cwd:repo,maxBuffer:40*1024*1024,...options});
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const commit=()=>git(['rev-parse','--verify','HEAD^{commit}'],{encoding:'utf8'}).trim();
const roots=new Set(['package.json','package-lock.json','eslint.config.js','tsconfig.json','tsconfig.app.json','tsconfig.node.json','vite.config.ts','postcss.config.js','tailwind.config.ts','index.html']);
const publics=new Set(['manifest.webmanifest','favicon-32.png','apple-touch-icon.png','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','og-image.png']);
const extra=new Set(['mobile/android/web/overlay.patch','mobile/android/web/native-backup.ts','mobile/android/prepare-web.mjs']);
// Explicit reviewed PWA paths; adding source/media requires a new review, not a recursive copy.
const reviewedSrc=new Set(["src/App.tsx","src/components/InstallPrompt.tsx","src/components/Onboarding.tsx","src/components/backup/BackupDialog.tsx","src/components/calendar/MonthGrid.tsx","src/components/calendar/YearHeatmap.tsx","src/components/common/AttackList.tsx","src/components/common/InsightCard.tsx","src/components/common/RangeSelect.tsx","src/components/common/StatTile.tsx","src/components/entry/ChipSelect.tsx","src/components/entry/EntryDialog.tsx","src/components/entry/QuickEntrySheet.tsx","src/components/layout/AppShell.tsx","src/components/ui/alert-dialog.tsx","src/components/ui/button.tsx","src/components/ui/dialog.tsx","src/components/ui/input.tsx","src/components/ui/label.tsx","src/components/ui/select.tsx","src/components/ui/sonner.tsx","src/components/ui/switch.tsx","src/components/ui/tabs.tsx","src/components/ui/textarea.tsx","src/components/ui/tooltip.tsx","src/hooks/use-media-query.ts","src/index.css","src/lib/analytics.ts","src/lib/catalog.ts","src/lib/crypto.ts","src/lib/donate.ts","src/lib/export.ts","src/lib/i18n.ts","src/lib/install-prompt.ts","src/lib/storage.ts","src/lib/types.ts","src/lib/utils.ts","src/lib/version.ts","src/main.tsx","src/pages/CalendarPage.tsx","src/pages/Clinicians.tsx","src/pages/Dashboard.tsx","src/pages/InsightsPage.tsx","src/pages/Legal.tsx","src/pages/NotFound.tsx","src/pages/ReportPage.tsx","src/pages/SettingsPage.tsx","src/store/app-store.tsx","src/vite-env.d.ts"]);
function isSource(p){
  return roots.has(p)||p==='public/sw.js'||(p.startsWith('public/')&&publics.has(p.slice(7)))||extra.has(p)||reviewedSrc.has(p);
}
function safePath(p){return typeof p==='string'&&!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(part=>part!=='.'&&part!=='..'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part));}
function isAsset(p){return p==='index.html'||publics.has(p)||/^assets\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(js|css|png|svg|woff2)$/.test(p);}
function enumerate(dir,relative=''){
  const files=[];
  for(const name of readdirSync(path.join(dir,relative))){
    const rel=relative?`${relative}/${name}`:name;
    if(!safePath(rel))throw Error(`Invalid package path: ${rel}`);
    const st=lstatSync(path.join(dir,rel));
    if(st.isSymbolicLink())throw Error(`Symlink not allowed: ${rel}`);
    if(st.isDirectory())files.push(...enumerate(dir,rel));
    else if(st.isFile())files.push(rel);
    else throw Error(`Unexpected package entry: ${rel}`);
  }
  return files.sort();
}
function sourceEntries(ref){
  const entries=[];
  for(const raw of git(['ls-tree','-r','-z',ref],{encoding:'utf8'}).split('\0').filter(Boolean)){
    const [meta,p]=raw.split('\t');
    if((p.startsWith('src/')||p.startsWith('public/'))&&!isSource(p))throw Error(`Unreviewed web source path: ${p}`);
    if(!isSource(p))continue;
    const [mode,type,blob]=meta.split(' ');
    if(!safePath(p)||!['100644','100755'].includes(mode)||type!=='blob')throw Error(`Unsafe source: ${p}`);
    entries.push({path:p,blob});
  }
  const names=new Set(entries.map(e=>e.path));
  for(const p of [...roots,...extra,...reviewedSrc,'public/sw.js',...[...publics].map(p=>`public/${p}`),'src/main.tsx','src/pages/SettingsPage.tsx','src/lib/storage.ts','src/lib/crypto.ts'])if(!names.has(p))throw Error(`Missing tracked source: ${p}`);
  if(new Set(entries.map(e=>e.path.toLowerCase())).size!==entries.length)throw Error('Case-colliding source paths');
  const script=entries.find(e=>e.path==='mobile/android/prepare-web.mjs');
  if(!script||gitBlob(readFileSync(fileURLToPath(import.meta.url)))!==script.blob)throw Error('Use the exact committed packaging script');
  return entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function validateManifest(output){
  if(!existsSync(output)||!lstatSync(output).isDirectory()||lstatSync(output).isSymbolicLink())throw Error('Expected real generated assets directory');
  const names=enumerate(output);
  const manifest=JSON.parse(readFileSync(path.join(output,'native-package.json'),'utf8'));
  if(manifest.kind!=='offline-android-source-candidate'||manifest.sourceCommit!==commit()||manifest.origin!=='https://appassets.androidplatform.net/app/')throw Error('Stale or wrong native asset package');
  const source=sourceEntries(manifest.sourceCommit);
  if(JSON.stringify(source)!==JSON.stringify(manifest.source))throw Error('Source manifest mismatch');
  const assets=names.filter(p=>p!=='native-package.json');
  if(!assets.includes('index.html')||assets.some(p=>!isAsset(p))||new Set(assets.map(p=>p.toLowerCase())).size!==assets.length)throw Error('Unexpected packaged asset');
  const listed=assets.map(p=>({path:p,sha256:sha256(readFileSync(path.join(output,p)))}));
  if(JSON.stringify(listed)!==JSON.stringify(manifest.assets))throw Error('Packaged file hashes mismatch');
  const index=readFileSync(path.join(output,'index.html'),'utf8');
  if(!/src="\/app\/assets\/[^" ]+\.js"/.test(index)||!assets.some(p=>p.startsWith('assets/')&&p.endsWith('.js')))throw Error('Native /app/ base missing');
  console.log(`Verified ${source.length} exact tracked source entries, ${assets.length} packaged assets, source ${manifest.sourceCommit}`);
  return manifest;
}
function build(output){
  if(existsSync(output))throw Error('Choose a fresh output directory (no overwriting packaged assets)');
  const ref=commit();const source=sourceEntries(ref);
  const deps=path.join(repo,'node_modules');if(!existsSync(path.join(deps,'vite','bin','vite.js')))throw Error('Install pinned checkout dependencies separately before preparing native assets');
  const temp=mkdtempSync(path.join(os.tmpdir(),'schmerzverlauf-native-'));
  try {
    for(const entry of source){
      const bytes=git(['cat-file','blob',entry.blob]);if(gitBlob(bytes)!==entry.blob)throw Error(`Blob mismatch: ${entry.path}`);
      if(!entry.path.endsWith('.png')){
        // Source text only, not a local database, generated health data or credential file.
        new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        if(bytes.includes(0)||/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(bytes.toString('utf8')))throw Error(`Unexpected private/binary source: ${entry.path}`);
      }
      const target=path.join(temp,entry.path);mkdirSync(path.dirname(target),{recursive:true});writeFileSync(target,bytes,{flag:'wx'});
    }
    const overlay=path.join(temp,'mobile/android/web/overlay.patch');
    execFileSync('git',['apply','--check',overlay],{cwd:temp,stdio:'inherit'});
    execFileSync('git',['apply',overlay],{cwd:temp,stdio:'inherit'});
    const bridge=path.join(temp,'src/lib/native-backup.ts');
    writeFileSync(bridge,readFileSync(path.join(temp,'mobile/android/web/native-backup.ts')),{flag:'wx'});
    symlinkSync(realpathSync(deps),path.join(temp,'node_modules'),'dir');
    mkdirSync(path.join(temp,'home'));
    const env={PATH:process.env.PATH??'',HOME:path.join(temp,'home'),APP_BASE:'/app/',SITE_URL:'https://appassets.androidplatform.net/app'};
    execFileSync(process.execPath,[path.join(temp,'node_modules/typescript/bin/tsc'),'-p','tsconfig.app.json','--noEmit'],{cwd:temp,env,stdio:'inherit'});
    execFileSync(process.execPath,[path.join(temp,'node_modules/vite/bin/vite.js'),'build'],{cwd:temp,env,stdio:'inherit'});
    const dist=path.join(temp,'dist');
    const generated=enumerate(dist);
    // Native build intentionally has no service worker or crawler files; they are never served from APK.
    const assets=generated.filter(p=>!['sw.js','robots.txt','sitemap.xml'].includes(p));
    if(assets.some(p=>!isAsset(p)))throw Error('Build contains an unexpected native asset');
    mkdirSync(path.dirname(output),{recursive:true});
    mkdirSync(output,{recursive:false});
    for(const p of assets){const target=path.join(output,p);mkdirSync(path.dirname(target),{recursive:true});writeFileSync(target,readFileSync(path.join(dist,p)),{flag:'wx'});}
    const manifest={kind:'offline-android-source-candidate',sourceCommit:ref,origin:'https://appassets.androidplatform.net/app/',source,assets:assets.map(p=>({path:p,sha256:sha256(readFileSync(path.join(output,p)))}))};
    writeFileSync(path.join(output,'native-package.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    validateManifest(output);
  }finally{rmSync(temp,{recursive:true,force:true});}
}
const args=process.argv.slice(2);
if(args.length===2&&args[0]==='--verify')validateManifest(path.resolve(args[1]));
else if(args.length===1){const output=path.resolve(args[0]);build(output);}
else{throw Error('Usage: node mobile/android/prepare-web.mjs <fresh-output> OR --verify <generated-output>');}
