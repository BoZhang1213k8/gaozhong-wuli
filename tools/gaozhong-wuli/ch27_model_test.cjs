'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch27-lab.js','utf8')+'\nC27LAB;', {INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let states=0;const cases=[];
for(const mode of ['exterior','interior'])for(const value of [...Array.from({length:11},(_,i)=>i*.5),3-1e-5,3+1e-5]){
 const s=lab.model(value,mode),energy=.5*value*value+9;
 for(let i=0;i<=100;i++){
  const t=s.end*i/100,z=lab.sample(s,t);near(z.K+z.U,energy);near(z.Fx,s.mass*z.ax);near(z.Fy,s.mass*z.ay);assert.ok(z.N>=-1e-8);near(z.speed,Math.hypot(z.vx,z.vy));
  if(z.phase==='contact'||z.phase==='rest')near(Math.hypot(z.x,z.y),.9);
  else if(mode==='interior')assert.ok(Math.hypot(z.x,z.y)<=.9+1e-8);
  else assert.ok(Math.hypot(z.x,z.y)>=.9-1e-8);
  if(t>1e-5&&t<s.end-1e-5&&(s.releaseTime===null||Math.abs(t-s.releaseTime)>1e-5)){
   const h=1e-6,a=lab.sample(s,t-h),b=lab.sample(s,t+h);near((b.x-a.x)/(2*h),z.vx,2e-6);near((b.y-a.y)/(2*h),z.vy,2e-6);near((b.vx-a.vx)/(2*h),z.ax,2e-5);near((b.vy-a.vy)/(2*h),z.ay,2e-5);
  }
  states++;
 }
 if(s.releaseTime!==null&&s.releaseTime>0){
  const a=lab.sample(s,s.releaseTime-1e-7),b=lab.sample(s,s.releaseTime);near(a.x,b.x,1e-6);near(a.y,b.y,1e-6);near(a.vx,b.vx,2e-6);near(a.vy,b.vy,2e-6);near(b.N,0);near(b.ax,0);near(b.ay,-10);
 }
 if(s.impactTime!==null&&s.impactTime<=.6){const z=lab.sample(s,s.end);near(Math.hypot(z.x,z.y),.9);assert.equal(z.phase,'pre-impact');}
 const csv=lab.csv([s]);assert.ok(csv.rows.every(r=>r.length===csv.headers.length));near(lab.times(s).at(-1).t,s.end);
 cases.push({mode,value,release:s.releaseTime,impact:s.impactTime,end:s.end,rows:csv.rows.length});
}
assert.equal(lab.sample(lab.model(0),.6).phase,'rest');assert.equal(lab.sample(lab.model(3),.01).phase,'free');assert.equal(lab.sample(lab.model(3,'interior'),.01).phase,'contact');
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases,scope:'physics kernel assertions only; see separate interaction/layout evidence for lesson UI'},null,2));
