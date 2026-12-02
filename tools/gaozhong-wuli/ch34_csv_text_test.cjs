/* Exact UI CSV adapter + unchanged join-download serialization parsed independently by Python. */
'use strict';
const fs=require('fs'),vm=require('vm'),cp=require('child_process'),crypto=require('crypto'),assert=require('assert');
const source=fs.readFileSync('site/gaozhong-wuli/lib/ch34-lab.js','utf8'),cfgs=[];
const app=vm.runInNewContext(source+';C34LAB;',{INQUIRY:{create:cfg=>{cfgs.push(cfg);return {...cfg,ask(){},isComplete(){return false;}};}}});
const cases=['=SUM(1,2)','+1+2','-1+2','−1+2','@A1',' \t=SUM(1,2)','\u0001@A1','逗号,与双引号"及换行\r\n下一行','普通纯文本',''];
const fixtures=[];
for(const [i,mode]of ['path','reference'].entries())for(const raw of cases){
 app.journal[mode].length=0;app.journal[mode].push({prediction:'1',reason:raw,evidence:'证据,"原话"\n下一行',reconstruction:'@A1',transfer:['90','-90']});
 const data=cfgs[i].csv([app.model(mode==='path'?0:0,mode)]);
 fixtures.push({mode,raw,original:app.journal[mode][0],text:[data.headers.join(','),...data.rows.map(r=>r.join(','))].join('\n')});
}
const python=String.raw`import csv,io,json,re,sys
cases=json.load(sys.stdin);n=0
for case in cases:
 rows=list(csv.DictReader(io.StringIO(case['text'])))
 assert len(rows)==(101 if case['mode']=='path' else 102)
 for r in rows:
  assert len(r)==51 and None not in r and None not in r.values()
  raw=case['raw'];safe="'"+raw if re.match(r'^[\s\x00-\x1f]*[=+\-\u2212@]',raw) else raw
  assert r['prediction_reason']==safe,(repr(raw),repr(r['prediction_reason']))
  assert json.loads(r['learning_trace'])[-1]==case['original']
  assert r['written_evidence']=='证据,"原话"\n下一行'
  assert r['written_reconstruction']=="'@A1"
  n+=1
print(json.dumps({'passed':True,'cases':len(cases),'parsed_rows':n,'columns':51,'scope':'CSV adapter text serialization only; not actual browser download'}))`;
const run=cp.spawnSync('python3',['-c',python],{input:JSON.stringify(fixtures),encoding:'utf8',maxBuffer:8e6});assert.equal(run.status,0,run.stderr);const result=JSON.parse(run.stdout);result.source_sha256=crypto.createHash('sha256').update(source).digest('hex');console.log(JSON.stringify(result,null,2));
