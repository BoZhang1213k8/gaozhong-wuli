'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const lab=require('../../site/gaozhong-wuli/lib/ch37-lab.js');
let checks=0;
function check(v,msg){checks++;assert.ok(v,msg);}
function near(actual,expected,msg){check(Number.isFinite(actual)&&Math.abs(actual-expected)<=1e-10,msg+': '+actual+' vs '+expected);}
const configurations=[];
for(const [mode,spec] of Object.entries(lab.limits))for(let value=spec.min;value<=spec.max;value+=spec.step)configurations.push([mode,value]);
check(configurations.length===22,'22 public configurations');
for(const [mode,value] of configurations){
  const model=lab.createModel(mode,value), delta=mode==='origin'?value/1000:.1, dt=mode==='clock'?value/1000:.02;
  check(model.times.length===81&&model.dotTimes.length===21,'81 states / 21 acquisitions');
  for(const t of model.times){
    const s=model.sample(t);near(s.y_down,5*(delta+t)**2,'Newton position');near(s.E,6,'physical energy');near(s.deltaK_record,s.WG_record,'path work');
    check(s.event===null||s.t===s.event.t,'exact event identity');
  }
  for(let i=0;i<=20;i++){
    const a=model.analysis(i), raw=5*(delta+i/50)**2;
    near(a.p,raw,'all original positions retained');
    if(i===0||i===20){check(a.raw_valid&&!a.analysis_valid&&a.availableAt===null,'endpoint semantics');lab.estimateFields.forEach(k=>check(a[k]===null,'endpoint null '+k));continue;}
    const left=5*(delta+(i-1)/50)**2,right=5*(delta+(i+1)/50)**2,v=(right-left)/(2*dt),ref=(5*(delta+.04)**2-5*delta**2)/(2*dt),gh=10*(raw-5*(delta+.02)**2);
    near(a.v_est,v,'raw difference speed');near(a.v_A_est,ref,'raw reference speed');near(a.gDy,gh,'height difference');near(a.deltaK_est_perkg,.5*(v*v-ref*ref),'kinetic difference');near(a.naiveK_perkg,.5*v*v,'naive algorithm');
    near(a.residual,gh-.5*(v*v-ref*ref),'residual');
    check(a.availableAt===(i+1)/50,'exact availableAt');
    const before=a.availableAt-Number.EPSILON;
    check(model.analysis(i,before).v_est===null,'no future speed');
    check(!model.availableRows(before).some(r=>r.i===i),'no future plotted point');
    check(model.analysis(i,a.availableAt).analysis_valid,'ready at next acquisition');
    check(model.sample(i/50).v_est===null,'acquisition is not estimation time');
  }
  check(model.availableRows(.04-Number.EPSILON).length===0,'reference unavailable before .04');
  for(const t of [-Number.MIN_VALUE,.4+Number.EPSILON,NaN,Infinity,'0',null]){const s=model.sample(t);check(!s.valid,'reject invalid t');lab.fields.forEach(k=>check(s[k]===null,'invalid scientific field '+k));}
  for(const i of [-1,21,.5,'1',NaN])check(!model.analysis(i).valid,'reject invalid index');
  check(model.sample(.020000000000000004).reason==='not-acquisition','no epsilon merging');
  const csv=lab.csv([{model,complete:true}],mode,[{action:'test',reason:'=x,"quoted"\n原文',evidence:'  @SUM(1)',reconstruction:'\t-2'}]);
  check(csv.rows.length===21,'21 CSV rows');csv.rows.forEach(r=>check(r.length===csv.headers.length,'CSV exact width'));
  const col=k=>csv.headers.indexOf(k);
  for(const i of [0,20]){check(csv.rows[i][col('v_est_m_s')]==='','CSV unavailable is empty');check(csv.rows[i][col('raw_position_m')]!==''&&csv.rows[i][col('available_at_s')]==='','raw endpoints valid');}
  check(csv.rows[0][col('prediction_reason')].startsWith('"\''),'formula protection');
  assert.throws(()=>lab.csv([{model,complete:false}],mode),RangeError);
}
for(const [mode,spec]of Object.entries(lab.limits))for(const value of [NaN,Infinity,null,String(spec.default),spec.min-spec.step,spec.max+spec.step,spec.min+.01])assert.throws(()=>lab.createModel(mode,value),RangeError);
assert.throws(()=>lab.createModel('other',100),RangeError);
for(const mode of [{toString:()=> 'origin'},new String('origin'),null,undefined,1,Symbol('origin')])assert.throws(()=>lab.createModel(mode,100),RangeError);
for(const value of [Number.MIN_VALUE,-Number.MIN_VALUE])assert.throws(()=>lab.createModel('origin',value),RangeError);
const aValues=[0,50,100,150,200],av=[.2,.7,1.2,1.7,2.2],intercepts=[.02,.245,.72,1.445,2.42],ghs=[7.2,9,10.8,12.6,14.4];
aValues.forEach((v,i)=>{const model=lab.createModel('origin',v),a=model.analysis(1),b=model.analysis(19);near(a.v_est,av[i],'A reference');near(a.naiveK_perkg,intercepts[i],'naive intercept');near(b.gDy,ghs[i],'B height anchor');near(b.naiveK_perkg,ghs[i]+intercepts[i],'naive B anchor');});
const bValues=[10,15,20,25,40],dks=[43.2,19.2,10.8,6.912,2.7],res=[-32.4,-8.4,0,3.888,8.1];
bValues.forEach((v,i)=>{const model=lab.createModel('clock',v),b=model.analysis(19);near(b.deltaK_est_perkg,dks[i],'clock DK');near(b.residual,res[i],'clock residual');check(JSON.stringify(model.positions)===JSON.stringify(lab.createModel('clock',20).positions),'clock never changes raw');const rr=model.rows.filter(r=>r.analysis_valid),x=rr.map(r=>r.gDy),y=rr.map(r=>r.deltaK_est_perkg),xm=x.reduce((a,b)=>a+b)/19,ym=y.reduce((a,b)=>a+b)/19;const slope=x.reduce((s,z,j)=>s+(z-xm)*(y[j]-ym),0)/x.reduce((s,z)=>s+(z-xm)**2,0);near(slope,(20/v)**2,'unforced fit slope');});
function transfer(raw,T,m){const va=(raw[2]-raw[0])/(2*T),vb=(raw[4]-raw[2])/(2*T);return [va,.5*m*(vb*vb-va*va)];}
const ta=transfer([.020,.032,.048,.068,.092],.02,.3);near(ta[0],.7,'transfer A speed');near(ta[1],.108,'transfer A DK');
const rawB=[0,.028,.072,.132,.208],correct=transfer(rawB,.04,1),wrong=transfer(rawB,.02,1);near(correct[1],1.04,'transfer B DK');near(wrong[1]/correct[1],4,'transfer B factor');
const result={passed:true,checks,configurations:configurations.length,csvHeaders:lab.csvHeaders,csvColumnCount:lab.csvHeaders.length,rowsPerTrial:21,note:'Worker numerical self-check; independent oracle and formal browsers belong to main.'};
console.log(JSON.stringify(result,null,2));
if(process.argv[2])fs.writeFileSync(path.resolve(process.argv[2]),JSON.stringify(result,null,2)+'\n');
