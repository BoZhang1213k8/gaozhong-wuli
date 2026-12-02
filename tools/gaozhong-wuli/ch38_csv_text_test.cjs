/* Pure CSV adapter serialization; actual browser downloads are separately verified by main. */
'use strict';
const fs=require('fs'),vm=require('vm'),cp=require('child_process'),crypto=require('crypto'),assert=require('assert');
const source=fs.readFileSync('site/gaozhong-wuli/lib/ch38-lab.js','utf8'),api=vm.runInNewContext(source+';Ch38Lab;',{});
const texts=['=SUM(1,2)','+1+2','-1+2','−1+2','@A1',' \t=SUM(1,2)','\u0001@A1','逗号,与双引号"及换行\r\n下一行','普通纯文本',''];
const cases=[];
for(const mode of ['transfer','total'])for(const raw of texts){
 const m=api.model(mode,mode==='transfer'?-4:0),trial={model:m,progress:1,complete:true};
 cases.push({mode,raw,kind:'raw-string',text:api.toCSV([trial],raw)});
 const summary={reason:raw,evidence:'证据,"原话"\n下一行',transfer:['1','-3']};
 cases.push({mode,raw,kind:'json-summary',summary,text:api.toCSV([trial],summary)});
}
const py=String.raw`import csv,io,json,re,sys
cases=json.load(open(sys.argv[1],encoding='utf-8'));n=0
for case in cases:
 rows=list(csv.DictReader(io.StringIO(case['text'].lstrip('\ufeff'))))
 assert len(rows)==89
 for row in rows:
  assert len(row)==35 and None not in row and None not in row.values()
  if case['kind']=='raw-string':
   raw=case['raw'];safe="'"+raw if re.match(r'^[\s\x00-\x1f]*[=+\-\u2212@]',raw) else raw
   assert row['learningSummary']==safe,(repr(raw),repr(row['learningSummary']))
  else:assert json.loads(row['learningSummary'])==case['summary']
  assert row['summaryPolicy']=='latest-session-summary; not contemporaneous per progress'
  for col in ['control','n','QA_e','QB_e','QC_e','Qt_e']:
   assert not row[col].startswith("'")
  n+=1
print(json.dumps({'passed':True,'cases':len(cases),'parsed_rows':n,'columns':35,'scope':'CSV adapter only; not actual browser downloads or classroom evidence'}))`;
const path=require('path'),dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'ch38-csv-')),file=path.join(dir,'fixtures.json');fs.writeFileSync(file,JSON.stringify(cases));
const r=cp.spawnSync('python3',['-c',py,file],{encoding:'utf8',maxBuffer:8e6,timeout:30000});fs.rmSync(dir,{recursive:true});assert.equal(r.status,0,r.stderr);const out=JSON.parse(r.stdout);out.source_sha256=crypto.createHash('sha256').update(source).digest('hex');console.log(JSON.stringify(out,null,2));
