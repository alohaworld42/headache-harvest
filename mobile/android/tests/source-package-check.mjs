// Static native source policy and negative packaging checks; no SDK or actual device.
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, readdirSync, writeFileSync, symlinkSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const moduleRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const packageRoot=path.resolve(process.argv[2]||'');
const read=p=>readFileSync(path.join(moduleRoot,p),'utf8');
const manifest=read('app/src/main/AndroidManifest.xml');
assert.match(manifest,/android:allowBackup="false"/);assert.match(manifest,/android:dataExtractionRules="@xml\/data_extraction_rules"/);
assert.match(manifest,/android:usesCleartextTraffic="false"/);
const permissions=manifest.match(/<uses-permission\b[^>]+>/g)||[];
assert.equal(permissions.length,1);assert.match(permissions[0],/android\.permission\.INTERNET/);assert.match(permissions[0],/tools:node="remove"/);
assert.equal((manifest.match(/android:exported="true"/g)||[]).length,1);assert(!manifest.includes('android.intent.action.VIEW'));
const rules=read('app/src/main/res/xml/data_extraction_rules.xml');assert.match(rules,/<cloud-backup/);assert.match(rules,/<device-transfer>/);assert.equal((rules.match(/<exclude domain="root" path="\."\/>/g)||[]).length,2);
const activity=read('app/src/main/java/de/schmerzverlauf/android/MainActivity.java');
for(const required of ['WebViewAssetLoader','WebViewCompat.addWebMessageListener','Collections.singleton(NativePolicy.ORIGIN)','!isMainFrame','NativePolicy.bridgeOrigin','setBlockNetworkLoads(true)','setAllowFileAccess(false)','setAllowContentAccess(false)','setAllowFileAccessFromFileURLs(false)','setAllowUniversalAccessFromFileURLs(false)','ACTION_CREATE_DOCUMENT','ACTION_OPEN_DOCUMENT','FLAG_SECURE','samePage(job)','pickerGate.retire(requestCode)','pickerGate.reserve()','pickerGate.nextCode()','pickerGate.busy()','setSaveEnabled(false)','setSaveFromParentEnabled(false)'])assert(activity.includes(required),required);
for(const forbidden of ['addJavascriptInterface(','takePersistableUriPermission(','evaluateJavascript(','startActivity(new Intent(Intent.ACTION_VIEW'])assert(!activity.includes(forbidden),forbidden);
assert.match(read('web/native-backup.ts'),/window\.top !== window/);assert.match(read('web/native-backup.ts'),/window\.location\.origin !== ORIGIN/);
assert(!existsSync(path.join(packageRoot,'sw.js')));assert(!existsSync(path.join(packageRoot,'robots.txt')));
assert(!readdirSync(path.join(packageRoot,'assets')).some(name=>name.endsWith('.map')));
const verify=dir=>execFileSync(process.execPath,[path.join(moduleRoot,'prepare-web.mjs'),'--verify',dir],{stdio:'pipe'});
verify(packageRoot);
const temp=mkdtempSync(path.join(os.tmpdir(),'native-package-negative-'));
try{
 for(const [name,mutate] of [
   ['tampered',dir=>writeFileSync(path.join(dir,'index.html'),'synthetic tamper')],
   ['extra',dir=>writeFileSync(path.join(dir,'unexpected.txt'),'synthetic extra')],
   ['symlink',dir=>symlinkSync(path.join(dir,'index.html'),path.join(dir,'unexpected.html'))],
   ['stale',dir=>{const p=path.join(dir,'native-package.json');const m=JSON.parse(readFileSync(p,'utf8'));m.sourceCommit='0'.repeat(40);writeFileSync(p,JSON.stringify(m));}],
 ]){const dir=path.join(temp,name);cpSync(packageRoot,dir,{recursive:true});mutate(dir);assert.throws(()=>verify(dir));}
}finally{rmSync(temp,{recursive:true,force:true});}
console.log('PASS native source permission/origin/SAF boundary and 4 negative generated-package verification cases (no SDK)');
