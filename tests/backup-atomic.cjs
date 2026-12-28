const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');

async function load(file) {
  const source = fs.readFileSync(file, 'utf8');
  const { outputText, diagnostics } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 }, reportDiagnostics: true,
  });
  assert.equal(diagnostics.length, 0);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const modules = Promise.all([load('src/lib/storage.ts'), load('src/lib/crypto.ts')]);
const a = { id: 'fixture-a', date: '2099-01-03', startTime: '12:00', intensity: 3, notes: 'Fixture A',
  createdAt: '2099-01-03T10:00:00Z', updatedAt: '2099-01-03T13:00:00Z', medications: [{ id:'med-a',name:'Fixture medicine', time:'', doseMg:0, medClass:'other', effectiveness:'unknown' }]};
const b = { ...a, id: 'fixture-b', notes: 'Fixture B' };
const wrap = (attacks, settings) => JSON.stringify({ app:'headtrack', version:2, exportedAt:'2099-01-05T00:00:00Z', attacks, settings });

test('current wrapped or raw backup is validated completely before merge', async () => {
  const [storage] = await modules;
  for (const invalid of [null, {}, { broken:true }, {...b,id:''}, {...b,date:'2099-02-29'}, {...b,intensity:0},
    {...b,intensity:3.5}, {...b,intensity:'4'}, {...b,updatedAt:'nonsense'}, {...b,locations:['ok',42]},
    {...b,medications:[{name:'fixture',effectiveness:'invalid'}]}, {...b,medications:[{name:'fixture',doseMg:-1}]},
    {...b,startTime:'99:17'}, {...b,aura:'false'}, {...b,stressLevel:14}, {...b,id:a.id}]) {
    assert.throws(() => storage.parseBackup(wrap([a,invalid])));
    assert.throws(() => storage.parseBackup(JSON.stringify([a,invalid])));
  }
  for (const settings of [null, {language:'fr'}, {theme:'neon'}, {trackCycle:'false'}, {customTriggers:[1]}, {patientBirthDate:'2099-02-29'}, {lastBackupAt:'not-a-date'}, {unexpected:'x'}]) {
    assert.throws(() => storage.parseBackup(wrap([a,b], settings)));
  }
  assert.throws(() => storage.parseBackup(JSON.stringify({app:'wrong',version:2,attacks:[a]})));
  assert.throws(() => storage.parseBackup(JSON.stringify({app:'headtrack',version:99,attacks:[a]})));
  const valid = storage.parseBackup(wrap([a,b], {language:'de',theme:'system',trackCycle:false,reminderTime:'',patientBirthDate:'',customTriggers:['fixture']}));
  assert.equal(valid.attacks.length,2);
  assert.equal(valid.attacks[0].medications[0].time,'');
  assert.equal(valid.settings.patientBirthDate,'');
  assert.deepEqual(storage.parseBackup(JSON.stringify([a,b])).attacks,valid.attacks);
});

test('merge preserves distinct stable IDs, only a strictly newer exact ID updates', async () => {
  const [storage] = await modules;
  const [first,second] = storage.parseBackup(wrap([a,b])).attacks;
  const merged = storage.mergeAttacks([first],[second]);
  assert.deepEqual(merged.map(x=>x.id), [first.id,second.id]);
  assert.equal(merged[0].notes,'Fixture A');
  assert.equal(merged[1].notes,'Fixture B');
  const same = storage.mergeAttacks(merged, storage.parseBackup(wrap([a,b])).attacks);
  assert.equal(same[0],merged[0]); assert.equal(same[1],merged[1]);
  const outdated = {...first,notes:'Older',updatedAt:'2099-01-02T00:00:00Z'};
  const equal = {...first,notes:'Equal timestamp should not replace'};
  assert.equal(storage.mergeAttacks(merged,[outdated,equal])[0],first);
  const changed = {...first,notes:'Newer',updatedAt:'2099-01-06T00:00:00Z'};
  const updated = storage.mergeAttacks(merged,[changed]);
  assert.equal(updated[0],changed); assert.equal(updated[1],second);
  assert.throws(() => storage.mergeAttacks([first,first],[second]));
  assert.throws(() => storage.mergeAttacks([first],[{...second,updatedAt:'bad'}]));
});

test('genuine legacy array with optional/no IDs replays idempotently and keeps separate identical rows', async () => {
  const [storage] = await modules;
  const old = {date:'2099-01-03T00:00:00.000Z',intensity:'3',duration:'short',location:['fixture-location'],medications:['synthetic medicine'],effectivenessRating:'wenig',notes:'Old fixture'};
  const json = JSON.stringify([old,old,{...old,id:'legacy-stable',notes:'Different'}]);
  const first = storage.parseBackup(json).attacks;
  const next = storage.parseBackup(json).attacks;
  assert.equal(new Set(first.map(x=>x.id)).size,3);
  assert.deepEqual(first,next);
  assert.equal(first[0].durationMinutes,180);
  assert.equal(first[0].medications[0].effectiveness,'partial');
  assert.equal(first[0].date,'2099-01-03');
  const replay = storage.mergeAttacks(first,next);
  assert.equal(replay.length,3); assert.equal(replay[0],first[0]);
  const edited = {...first[2],notes:'Edited locally',updatedAt:'2099-01-05T00:00:00Z'};
  assert.equal(storage.mergeAttacks([edited],next).find(x=>x.id===edited.id),edited);
  const partial = storage.parseBackup(wrap([{id:'fixture-a',date:'2099-01-03',intensity:3,createdAt:'2099-01-05T00:00:00Z'}])).attacks[0];
  assert.equal(storage.mergeAttacks(storage.parseBackup(wrap([a])).attacks,[partial])[0].notes,'Fixture A');
  assert.throws(() => storage.parseBackup(JSON.stringify([old,a])));
  assert.throws(() => storage.parseBackup(JSON.stringify([old,{...old,medications:[42]}])));
  assert.throws(() => storage.parseBackup(JSON.stringify([old,{...old,date:'bad'}])));
});

test('own exports round-trip and encrypted backups still parse after decryption', async () => {
  const [storage, crypto] = await modules;
  const data = storage.emptyData();
  data.attacks = storage.parseBackup(wrap([a,b])).attacks;
  data.settings.patientBirthDate = '';
  const plain = JSON.stringify(storage.buildBackup(data));
  assert.equal(storage.parseBackup(plain).attacks.length,2);
  const encrypted = await crypto.encryptBackup(plain,'fixture-password-only');
  assert(crypto.isEncryptedBackup(encrypted));
  assert.equal(storage.parseBackup(await crypto.decryptBackup(encrypted,'fixture-password-only')).attacks.length,2);
  await assert.rejects(() => crypto.decryptBackup(encrypted,'wrong-fixture-password'),crypto.WrongPassphraseError);
  const invalid = await crypto.encryptBackup(wrap([a,null]),'fixture-password-only');
  assert.throws(() => storage.parseBackup(wrap([a,null])));
  const decrypted = await crypto.decryptBackup(invalid,'fixture-password-only');
  assert.throws(() => storage.parseBackup(decrypted));
});
