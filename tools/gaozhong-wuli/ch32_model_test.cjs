/* Targeted SI model assertions. No browser gate/layout coverage is implied. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../../site/gaozhong-wuli/lib/ch32-lab.js'),'utf8');
const k=vm.runInNewContext(source.split('// Numerical model ends here.')[0]+'return {model,sample,times,csv};})();C32LAB;');
let checks=0;
function near(a,b,relative=1e-12,absolute=1e-25){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(absolute,relative*Math.max(Math.abs(a),Math.abs(b))),`${a} vs ${b}`);checks++;}
const values=[0,.1,.3,.6,.8,.9,1];
for(const mode of ['clock','ruler'])for(const beta of values){
 const s=k.model(beta,mode),ts=k.times(s);assert.equal(s.value,beta);assert.equal(s.mode,mode);
 if(beta===1){
  assert.equal(s.valid,false);assert.equal(ts.length,1);assert.equal(s.period,null);assert.equal(s.L,null);
  const z=k.sample(s,0);for(const name of ['t','x','y','vx','vy','tau','L','badFrontT'])assert.equal(z[name],null);
  const data=k.csv([s]),row=Object.fromEntries(data.headers.map((h,i)=>[h,data.rows[0][i]]));
  for(const name of ['t_s','x_m','v_m_s','gamma','observation_end_s','clock_period_s','L_m','bad_delta_x_S_m'])assert.equal(row[name],'');
  assert.equal(row.beta_v_over_c,1);assert.equal(row.valid,0);continue;
 }
 assert.equal(s.valid,true);near(s.gamma,1/Math.sqrt(1-beta*beta));near(s.v,beta*299792458);
 near(s.H,.299792458);near(s.epsilon,1-Math.sqrt(1-beta*beta));
 assert.equal(ts[0].t,0);assert.equal(ts[ts.length-1].t,s.end);
 for(const {t} of ts){
  const z=k.sample(s,t);near(z.t,t);near(z.tau,t/s.gamma);near(z.x,s.v*t);
  if(mode==='clock'){
   near(z.speed,299792458);near(z.y,t<s.end/2?s.c*t/s.gamma:s.c*(s.end-t)/s.gamma);
   if(t===s.reflectionTime){assert.equal(z.vy,null);near(z.vyBefore,s.c/s.gamma);near(z.vyAfter,-s.c/s.gamma);}
   else near(Math.hypot(z.vx,z.vy),s.c);
  }else{
   near(z.frontX-z.rearX,s.L);near(z.L,s.L0/s.gamma);near(z.tPrimeFront-z.tPrimeRear,-s.beta*s.L0/s.c);
   near(z.badDeltaT,s.gamma*s.beta*s.L0/s.c);near(z.badDeltaX,s.gamma*s.L0);
   // Compare Lorentz transformed events at physical ns scale; double cancellation is not exact zero.
   near(s.gamma*(z.badFrontT-s.v*z.badFrontX/s.c**2),z.tau,1e-12,1e-22);
   near(s.gamma*(z.frontX-s.v*t),s.L0,1e-12,1e-14);
  }
 }
 // True interval interpolation, not control-point checks: all model graph segments are linear here.
 for(let i=1;i<ts.length;i++){
  const a=k.sample(s,ts[i-1].t),b=k.sample(s,ts[i].t),m=k.sample(s,(ts[i-1].t+ts[i].t)/2);
  for(const name of mode==='clock'?['x','y','tau']:['L','tPrimeRear','tPrimeFront','rearX','frontX'])near(m[name],(a[name]+b[name])/2,1e-12,1e-23);
 }
 assert.equal(k.sample(s,s.end).phase,mode==='clock'?'return':'same-S-time');
 const data=k.csv([s]);assert.equal(data.headers.length,52);assert.ok(data.rows.every(r=>r.length===52));
}
for(let i=0;i<1000;i++){
 const s=k.model(i/1000),last=k.times(s).at(-1);assert.equal(last.t,s.end);assert.equal(k.sample(s,last.t).event,'E2-lower');
}
near(k.model(.6).period,2.5e-9);near(k.model(.8).period,10e-9/3);near(k.model(.8,'ruler').L,.6);
assert.ok(k.model(.1).epsilon<=.01);assert.ok(k.model(.2).epsilon>.01);assert.equal(k.model(.9).valid,true);
for(const bad of [-.1,1.1,NaN,Infinity])assert.equal(k.model(bad).valid,false);
const old=JSON.parse(fs.readFileSync('/tmp/ch32-worker/original-7-questions.json','utf8'));
const lesson=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../books/gaozhong-wuli/curriculum23/ch32.json'),'utf8'));
const questions=lesson.beats.filter(b=>b.question).map(b=>b.question).concat(lesson.practice);
assert.equal(questions.length,7);
for(let i=0;i<7;i++){
 assert.equal(questions[i].id,old[i].id);assert.deepEqual(questions[i].options,old[i].options);assert.equal(questions[i].right,old[i].right);
 const boxes=q=>(q.rows||[]).flatMap(r=>r.parts.filter(p=>typeof p==='object').map(p=>p.box));assert.deepEqual(boxes(questions[i]),boxes(old[i]));
}
console.log(JSON.stringify({status:'passed',numericalComparisons:checks,endpointCases:1000,modes:2,coreCsvColumns:52,originalQuestionsUnchanged:7,scope:'SI model, event identity, interval interpolation; not browser acceptance'},null,2));

// Parse the exact r.join(',') download bytes with Python's independent CSV parser.
const {spawnSync}=require('node:child_process'),configs=[];
const app=vm.runInNewContext(source+';C32LAB',{INQUIRY:{create:cfg=>{configs.push(cfg);return {...cfg,ask(){},isComplete(){return false;}};}}});
const textCases=['=SUM(1,2)','+1+2','-1+2','−1+2','@A1',' \t=SUM(1,2)','逗号,引号"与换行\r\n第二行','纯文本',''];
const csvFixtures=[];
for(const mode of ['clock','ruler'])for(const raw of textCases){
 const entry={prediction:'1',reason:raw,evidence:'证据,"原文"\r\n换行',reconstruction:'@A1',transfer:['3.75','1.25']};
 app.journal[mode].length=0;app.journal[mode].push(entry);
 const trials=values.map(b=>app.model(b,mode)),data=configs.find(c=>c.id==='ch32-'+mode).csv(trials);
 csvFixtures.push({mode,raw,entry,expectedRows:607,encoded:[data.headers.join(','),...data.rows.map(row=>row.join(','))].join('\r\n')});
}
const parsed=spawnSync('python3',['-c',`
import sys,json,csv,io,re
fixtures=json.load(sys.stdin)
for case in fixtures:
 rows=list(csv.DictReader(io.StringIO(case['encoded'],newline='')))
 assert len(rows)==case['expectedRows'],case['mode']
 for row in rows:
  assert len(row)==58 and None not in row,(case['mode'],len(row))
  raw=case['raw']
  safe="'"+raw if re.match(r'^[\\s\\x00-\\x1f]*[=+\\-\\u2212@]',raw) else raw
  assert row['prediction_reason']==safe,(raw,row['prediction_reason'])
  assert row['written_evidence']==case['entry']['evidence']
  assert row['written_reconstruction']=="'@A1"
  assert json.loads(row['learning_trace'])==[case['entry']]
  assert json.loads(row['transfer_inputs'])==case['entry']['transfer']
  if row['valid']=='0':
   assert row['beta_v_over_c']=='1' and row['L_m']=='' and row['t_s']==''
print(json.dumps({'csvTextCases':len(fixtures),'parsedRows':sum(c['expectedRows'] for c in fixtures),'columns':58,'originalTextInJson':True,'status':'passed'}))
`],{input:JSON.stringify(csvFixtures),encoding:'utf8',maxBuffer:1024*1024});
assert.equal(parsed.status,0,parsed.stderr);console.log(parsed.stdout.trim());
