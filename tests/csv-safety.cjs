const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
const source=fs.readFileSync('src/lib/export.ts','utf8');
const {outputText,diagnostics}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
assert.equal(diagnostics.length,0);
const mod={exports:{}};
vm.runInNewContext(outputText+'\nexports.csvCell = csvCell;',{exports:mod.exports,module:mod,require:id=>id==='date-fns'?{format:()=>''}:{resolveLabel:(_,id)=>id}});
const {csvCell,attacksToCsv}=mod.exports;
for(const value of ['=1+1','+1','-1','@name','  =1','\tplain','\rplain','\uFEFF=1'])assert(csvCell(value,';').startsWith("'")||csvCell(value,';').startsWith('"\''), value);
assert.equal(csvCell('normal note',';'),'normal note');
assert.equal(csvCell('a;b',';'),'"a;b"');
assert.equal(csvCell('a\rb',';'),'"a\rb"');
assert.equal(csvCell('a"b',','),'"a""b"');
const entry={date:'2026-01-01',intensity:3,type:'other',aura:false,locations:[],qualities:[],symptoms:[],triggers:[],medications:[{name:'=1+1',effectiveness:'none'}],relief:[],impact:'none',notes:'@note'};
for(const lang of ['de','en']){const csv=attacksToCsv([entry],lang);assert(csv.includes("'=1+1"));assert(csv.includes("'@note"));assert(csv.includes('2026-01-01'));}
console.log('PASS CSV formula prefixes treated literally; ordinary values, delimiters, quote, CR and German/English synthetic export');
