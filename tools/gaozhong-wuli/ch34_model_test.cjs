'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('site/gaozhong-wuli/lib/ch34-lab.js','utf8').split('// Numerical model ends here.')[0];
const {model,sample,times,csv}=vm.runInNewContext(src+'return {model,sample,times,csv};})(); C34LAB;');
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let samples=0;
for(const mode of ['path','reference'])for(let i=0;i<=(mode==='path'?32:6);i++){
  const s=model(mode==='path'?i/16:i,mode);assert.ok(s.valid);assert.equal(s.end,4);
  const ts=times(s);assert.equal(ts[0].t,0);assert.equal(ts.at(-1).t,4);assert.equal(new Set(ts.map(q=>q.t)).size,ts.length);
  assert.equal(sample(s,0).vy,0);assert.equal(sample(s,4).vy,0);assert.equal(sample(s,4).Wg,60);assert.equal(sample(s,4).WD,-60);
  if(s.A>9/16){assert.equal(ts.filter(q=>q.kind==='turning').length,1);assert.equal(sample(s,s.turnTime).vy,0);assert.equal(sample(s,s.turnTime).v,1);}
  else assert.equal(ts.filter(q=>q.kind==='turning').length,0);
  for(const q of ts){const z=sample(s,q.t);samples++;near(z.Ep-z.Ep0,z.deltaEp);near(z.Wg,-z.deltaEp);near(z.Gy+z.Dy,z.FnetY);near(z.FnetY,2*z.ay);near(z.Wg+z.WD,z.Wnet);near(z.K-1,z.deltaK);assert.ok(z.y>=1);}
  // Independent derivative and force-work quadrature, unrelated to CSV row construction.
  const dt=4/20000;let wd=0,wg=0;
  for(let j=0;j<20000;j++){const z=sample(s,(j+.5)*dt);wd+=z.Dy*z.vy*dt;wg+=z.Gy*z.vy*dt;}
  near(wd,-60,2e-6);near(wg,60,2e-6);
  for(const t of [.013,.3,1.23,3.94]){const h=1e-5,z=sample(s,t),l=sample(s,t-h),r=sample(s,t+h);near((r.y-l.y)/(2*h),z.vy,1e-8);near((r.vy-l.vy)/(2*h),z.ay,1e-8);}
  const d=csv([s]);assert.ok(d.rows.every(r=>r.length===d.headers.length));
  for(const bad of [-1,4.00001,NaN,Infinity,'',null,true])assert.equal(sample(s,bad).t,null);
}
for(const [v,m] of [[.01,'path'],[.7,'reference'],[-1,'path'],[3,'path'],[7,'reference'],[0,'bad'],[null,'path'],[true,'path'],['','path']]){const s=model(v,m);assert.equal(s.valid,false);assert.equal(sample(s,0).Ep,null);assert.equal(times(s)[0].t,null);}
for(const Z of [0,1,4,6])for(const t of [0,.1,1,2,4]){const a=sample(model(1),t),b=sample(model(Z,'reference'),t);for(const k of ['x','y','vx','vy','ay','Dy','Wg','WD','deltaEp'])near(a[k],b[k]);near(a.Ep-b.Ep,20*Z);}
assert.equal(sample(model(6,'reference'),0).Ep,-40);assert.equal(sample(model(4,'reference'),4).Ep,-60);
console.log(JSON.stringify({ok:true,controls:40,samples,checks:['exact events','derivatives','force balance','energy identities','independent work integration','datum invariance','invalid domains','CSV shape']}));
