'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch28-lab.js','utf8')+'\nC28LAB;',{INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let states=0;const cases=[];
for(const mode of ['launch','scale'])for(const value of mode==='launch'?[...Array.from({length:21},(_,i)=>i/10),Math.SQRT2,Math.SQRT2-1e-6,Math.SQRT2+1e-6,Math.SQRT2-1e-13,Math.SQRT2+1e-13,Math.sqrt(.3/1.15),Math.sqrt(.3/1.15)-1e-6,Math.sqrt(.3/1.15)+1e-6]:[.5,.75,1,1.25,1.5,1.75,2]){
 const s=lab.model(value,mode),z0=lab.sample(s,0);near(z0.x,s.r0);near(z0.y,0);near(z0.vx,0);near(z0.vy,s.v0);
 for(let i=0;i<=120;i++){
  const t=s.end*i/120,z=lab.sample(s,t);states++;near(z.K+z.U,s.energy);near(z.Fx,s.mass*z.ax);near(z.Fy,s.mass*z.ay);near(z.x*z.vy-z.y*z.vx,s.h);near(z.area,s.h*t/2);near(z.r,Math.hypot(z.x,z.y));assert.ok(z.r>=s.bodyRadius-1e-9);
  const h=1e-5;
  if(t>h&&t<s.end-h){const a=lab.sample(s,t-h),b=lab.sample(s,t+h);near((b.x-a.x)/(2*h),z.vx,2e-7);near((b.y-a.y)/(2*h),z.vy,2e-7);near((b.vx-a.vx)/(2*h),z.ax,5e-6);near((b.vy-a.vy)/(2*h),z.ay,5e-6);}
 }
 if(s.impactTime!==null&&s.impactTime<=s.window){const z=lab.sample(s,s.end);near(z.r,.15);assert.equal(z.phase,'pre-impact');}
 if(mode==='scale'){const z=lab.sample(s,s.end);near(z.x,z0.x);near(z.y,z0.y);near(z.vx,z0.vx);near(z.vy,z0.vy);near(s.period**2/s.a**3,4*Math.PI**2);}
 if(s.orbit==='circle')for(const t of [0,.2,1,2]){const z=lab.sample(s,t);near(z.r,1);near(z.speed,1);near(z.x,Math.cos(t));near(z.y,Math.sin(t));}
 const csv=lab.csv([s]);assert.equal(csv.rows.length,41);assert.ok(csv.rows.every(r=>r.length===csv.headers.length));cases.push({mode,value,orbit:s.orbit,end:s.end,impactTime:s.impactTime,a:s.a,e:s.e,period:s.period});
}
assert.equal(lab.model(0).orbit,'radial');assert.equal(lab.model(0).a,null);assert.equal(lab.model(0).period,null);assert.equal(lab.sample(lab.model(0),.1).phase,'radial');assert.equal(lab.model(Math.SQRT2).orbit,'parabola');assert.equal(lab.model(1.5).period,null);assert.ok(lab.model(.4).impactTime<2);
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases,scope:'kernel assertions only; separate full learning-flow and rendering evidence available'},null,2));
