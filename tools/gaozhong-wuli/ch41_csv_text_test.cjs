/* Pure CSV adapter serialization; actual browser downloads are separately verified by main. */
'use strict';
const fs=require('fs'),vm=require('vm'),cp=require('child_process'),crypto=require('crypto'),assert=require('assert');
const source=fs.readFileSync('site/gaozhong-wuli/lib/ch41-lab.js','utf8'),api=vm.runInNewContext(source+';Ch41Lab;',{});
const texts=['=SUM(1,2)','+1+2','-1+2','−1+2','@A1',' \t=SUM(1,2)','\u0001@A1','逗号,与双引号"及换行\r\n下一行','普通纯文本','','\u0000=1+1','\u007f@A1','\u0080+1+1','\ufeff=1+1'];
const cases=[];
for(const mode of ['shield','particle'])for(const raw of texts){
 const m=api.model(mode,mode==='shield'?2000:-2),trial={model:m,complete:true};
 cases.push({mode,raw,kind:'raw-string',text:api.toCSV([trial],raw)});
 const summary={reason:raw,evidence:'证据,"原话"\n下一行',transfer:['1','-3']};
 cases.push({mode,raw,kind:'json-summary',summary,text:api.toCSV([trial],JSON.stringify(summary))});
}
const py=String.raw`import csv,io,json,re,sys
cases=json.load(open(sys.argv[1],encoding='utf-8'));n=0
for case in cases:
 rows=list(csv.DictReader(io.StringIO(case['text'].lstrip('\ufeff'))))
 assert len(rows)==(1 if case['mode']=='shield'else 81)
 for row in rows:
  assert len(row)==45 and None not in row and None not in row.values()
  if case['kind']=='raw-string':
   raw=case['raw'];safe="'"+raw if re.match(r'^[\s\ufeff\x00-\x1f\x7f-\x9f]*[=+\-\u2212@]',raw) else raw
   assert row['learning_summary']==safe,(repr(raw),repr(row['learning_summary']))
  else:assert json.loads(row['learning_summary'])==case['summary']
  assert row['summary_policy']=='latest-session-summary; not contemporaneous per trial'
  for col in ['control','q_C','E0_N_per_C','Fy_N','E_y_N_per_C','t_s','K_J']:
   assert not row[col].startswith("'")
  n+=1
print(json.dumps({'passed':True,'cases':len(cases),'parsed_rows':n,'columns':45,'scope':'CSV adapter only; not actual browser downloads or classroom evidence'}))`;
const path=require('path'),dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'ch41-csv-')),file=path.join(dir,'fixtures.json');fs.writeFileSync(file,JSON.stringify(cases));
const r=cp.spawnSync('python3',['-c',py,file],{encoding:'utf8',maxBuffer:8e6,timeout:30000});fs.rmSync(dir,{recursive:true});assert.equal(r.status,0,r.stderr);const out=JSON.parse(r.stdout);out.source_sha256=crypto.createHash('sha256').update(source).digest('hex');console.log(JSON.stringify(out,null,2));
