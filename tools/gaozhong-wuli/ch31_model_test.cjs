'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto');
const source=fs.readFileSync('site/gaozhong-wuli/lib/ch31-lab.js','utf8');
const lab=vm.runInNewContext(source+'\nC31LAB;',{INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-10,scale=1)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(scale,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
const R=6.371e6,mu=3.986004418e14,Tspin=86164.0905,rs=Math.cbrt(mu*(Tspin/(2*Math.PI))**2),hit=Math.sqrt(1/2.1);
const cases=[];let states=0;
const domains=[['launch',[...Array.from({length:13},(_,i)=>i/10),hit-1e-8,hit,hit+1e-8,Math.SQRT1_2,1-1e-8,1+1e-8]],['sync',[...Array.from({length:16},(_,i)=>(i+1)/10),R/rs,(R/rs)*(1-1e-8),(R/rs)*(1+1e-8)]]];
for(const [mode,values] of domains)for(const value of values){
 const s=lab.model(value,mode),raw=lab.csv([s]),ts=lab.times(s);near(s.mu,mu);near(s.R,R);assert.equal(raw.headers.length,36);assert.ok(raw.rows.every(r=>r.length===raw.headers.length));assert.equal(ts[0].t,0);assert.equal(ts.at(-1).t,s.end);
 assert.equal(lab.sample(s,-1).t,0);assert.equal(lab.sample(s,s.end+100).t,s.end);
 if(!s.valid){assert.equal(s.end,0);assert.equal(ts.length,1);assert.equal(s.nominalPeriod,null);const z=lab.sample(s,0);near(z.x,s.r0);for(const key of ['vx','vy','speed','ax','ay','Fx','Fy','K','U','relativeLongitude'])assert.equal(z[key],null);cases.push({mode,value,valid:false,rows:raw.rows.length});continue;}
 assert.equal(raw.rows.length,41);const length=s.r0,vu=Math.sqrt(mu/length),timeUnit=length/vu,E=.5*s.mass*s.v0**2-mu*s.mass/length,h=s.r0*s.v0;
 if(mode==='launch'){
  near(s.r0,1.1*R);near(s.v0,value*Math.sqrt(2*mu/s.r0));assert.ok(s.end<=6000);if(value<=hit){assert.notEqual(s.impactTime,null);near(s.end,s.impactTime);}else assert.equal(s.impactTime,null);
  if(value===0)assert.equal(s.nominalPeriod,null);else if(value<1)near(s.nominalPeriod,2*Math.PI*Math.sqrt((s.r0/(2-2*value*value))**3/mu));else assert.equal(s.nominalPeriod,null);
 }else{near(s.r0,value*rs);near(s.end,2*Math.PI*Math.sqrt(s.r0**3/mu));near(s.v0,Math.sqrt(mu/s.r0));}
 for(let i=0;i<=100;i++){
  const t=s.end*i/100,z=lab.sample(s,t);states++;near(z.t,t);near(z.r,Math.hypot(z.x,z.y));near(z.speed,Math.hypot(z.vx,z.vy));assert.ok(z.r>=R*(1-3e-10));
  const acc=mu/z.r**2;near(z.ax,-mu*z.x/z.r**3,1e-10,mu/length**2);near(z.ay,-mu*z.y/z.r**3,1e-10,mu/length**2);near(z.Fx,s.mass*z.ax,1e-10,s.mass*mu/length**2);near(z.Fy,s.mass*z.ay,1e-10,s.mass*mu/length**2);near(z.K+z.U,E,1e-10,s.mass*mu/length);near(z.x*z.vy-z.y*z.vx,h,1e-10,length*vu);
  assert.ok(acc>0);if(mode==='sync'){near(z.r,s.r0);near(z.relativeLongitude,(Math.sqrt(mu/s.r0**3)-2*Math.PI/Tspin)*t,1e-10,1);if(value===1)assert.equal(z.relativeLongitude,0);}
  if(i>0&&i<100){const dt=Math.min(s.end*1e-6,timeUnit*1e-5),a=lab.sample(s,t-dt),b=lab.sample(s,t+dt);near((b.x-a.x)/(2*dt),z.vx,3e-8,vu);near((b.y-a.y)/(2*dt),z.vy,3e-8,vu);near((b.vx-a.vx)/(2*dt),z.ax,3e-8,mu/length**2);near((b.vy-a.vy)/(2*dt),z.ay,3e-8,mu/length**2);}
 }
 const end=lab.sample(s,s.end);if(s.impactTime!==null){near(end.r,R,3e-10,R);assert.equal(end.phase,'pre-impact');assert.equal(end.measuredPeriod,null);}else if(s.end===s.nominalPeriod){assert.equal(end.phase,'one-period');near(end.measuredPeriod,s.end);const a=lab.sample(s,0);for(const key of ['x','y'])near(end[key],a[key],1e-10,length);for(const key of ['vx','vy'])near(end[key],a[key],1e-10,vu);}else assert.equal(end.measuredPeriod,null);
 const serialized=raw.rows.map(row=>Object.fromEntries(raw.headers.map((key,i)=>[key,row[i]])));assert.ok(serialized.every(r=>r.t_s>=0&&r.t_s<=s.end));assert.equal(serialized.at(-1).t_s,s.end);assert.equal(serialized.at(-1).measured_period_s,end.measuredPeriod===null?'':end.measuredPeriod);
 assert.equal(JSON.stringify(lab.model(value,mode)),JSON.stringify(s));cases.push({mode,value,valid:true,rows:raw.rows.length,end:s.end,phase:end.phase,nominalPeriod:s.nominalPeriod,measuredPeriod:end.measuredPeriod});
}
const result={passed:true,parameterCases:cases.length,states,cases,source_sha256:crypto.createHash('sha256').update(source).digest('hex'),scope:'kernel contracts/conservation/differential checks only, not independent ODE or browser/classroom evidence'};fs.mkdirSync('books/gaozhong-wuli/review/ch31-interaction-pilot',{recursive:true});fs.writeFileSync('books/gaozhong-wuli/review/ch31-interaction-pilot/model-results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,parameterCases:cases.length,states},null,2));
