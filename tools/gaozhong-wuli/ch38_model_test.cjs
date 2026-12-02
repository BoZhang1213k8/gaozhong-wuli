'use strict';
const assert=require('node:assert/strict');
const K=require('../../site/gaozhong-wuli/lib/ch38-lab.js');
let checks=0;
function same(a,b){assert.equal(a,b);checks++;}
function neighbor(x,d){const b=new ArrayBuffer(8),v=new DataView(b);v.setFloat64(0,x);v.setBigUint64(0,v.getBigUint64(0)+(d>0?1n:-1n));return v.getFloat64(0);}
for(const mode of ['transfer','total']) for(let c=-8;c<=8;c++){
 const m=K.model(mode,c),rows=K.samples(m);
 same(rows.length,81+2*m.k);
 for(const p of [...rows.map(x=>x.progress),...K.events(m).filter(x=>x.progress>0&&x.progress<1).flatMap(x=>[neighbor(x.progress,-1),neighbor(x.progress,1)])]){
  const s=K.sample(m,p);let D=0,R=0;
  for(let j=1;j<=m.k;j++){if(p>=(2*j-1)/17)D++;if(p>=2*j/17)R++;}
  same(s.NA,m.NA0+(m.dir>0?-D:m.dir<0?R:0));same(s.NB,m.NB0+(m.dir>0?R:m.dir<0?-D:0));same(s.NC,D-R);
  same(s.Ntotal,m.NA0+m.NB0);same(s.Qt_e,m.QA0_e+m.QB0_e);same(s.QA_e,16-s.NA);same(s.QB_e,16-s.NB);same(s.QC_e,-s.NC||0);
  for(const key of ['QA','QB','QC','Qt','Qpair','Qt0']){same(Number.isInteger(s[key+'_e']),true);assert.ok(Math.abs(s[key+'_C']-s[key+'_e']*1.6e-19)<=Math.max(1e-33,1e-12*Math.abs(s[key+'_e']*1.6e-19)));checks++;}
  same(K.samples(m,p).every(r=>r.progress<=p),true);
 }
 for(const ev of K.events(m).slice(1,-1)){const at=K.sample(m,ev.progress),before=K.sample(m,neighbor(ev.progress,-1));same(at.eventId,ev.eventId);same(before.eventId,null);same(ev.sampleKind==='depart'?at.departed-before.departed:at.arrived-before.arrived,1);}
 for(const p of [-1,1.001,NaN,Infinity,undefined,null,'0',{},new Number(.5)]){const s=K.sample(m,p);same(s.valid,false);K.SCIENCE.forEach(k=>same(s[k],null));}
 same(K.toCSV([{model:m,progress:1,complete:true}]).split('\r\n').length,rows.length+1);
}
for(const mode of [undefined,null,'bad',new String('transfer'),0,{}]) assert.throws(()=>K.model(mode,0),RangeError);
for(const c of [undefined,null,'0',NaN,Infinity,-9,9,.5,new Number(1),{}]) assert.throws(()=>K.model('transfer',c),RangeError);
assert.throws(()=>K.toCSV([{model:K.model('transfer',4),progress:.9,complete:false}]),RangeError);
const anchor=K.sample(K.model('total',0),5/17);same(anchor.QA_e,3);same(anchor.QB_e,-4);same(anchor.QC_e,-1);same(anchor.Qt_e,-2);same(anchor.Qpair_e,-1);
same(K.formatCharge(1.6e-19),'1.600e-19 C');
console.log(JSON.stringify({settings:34,checks,integer_e:'PASS',SI_strict_1e_33:'PASS',original_C3:'not diagnostic at electron-charge scale',events_IEEE_neighbors:'PASS',domains:'PASS'}));
same(K.CSV_COLUMNS.length,35);
for(const str of ['=1+1',' +sum(A1)','\t-1','\r−2','\u0001@x']){
 const line=K.toCSV([{model:K.model('transfer',-4),progress:1,complete:true}],str).split('\r\n')[1];
 assert.ok(line.includes('"\''+str+'"'));assert.ok(line.includes('"-4"'));assert.ok(line.includes('"latest-session-summary; not contemporaneous per progress"'));
}
console.log('v2 CSV formula protection: PASS; columns=35; numeric negatives preserved');
