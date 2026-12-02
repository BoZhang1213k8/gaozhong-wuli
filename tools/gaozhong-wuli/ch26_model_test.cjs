'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch26-lab.js','utf8')+'\nC26LAB;', {INQUIRY:{create:()=>({guardStep:()=>1})}});
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let states=0;const cases=[];
for(let alpha=-2;alpha<=2;alpha+=.5){
 const s=lab.model(alpha),ts=lab.times(s);near(ts.at(-1).t,s.end);
 for(let i=0;i<=100;i++){
  const t=s.end*i/100,z=lab.sample(s,t);near(z.x*z.x+z.y*z.y,s.r*s.r);near(Math.hypot(z.vx,z.vy),z.speed);
  near(z.an,z.speed*z.speed/s.r);near(z.atSigned,s.r*alpha);near(z.anx*z.atx+z.any*z.aty,0);
  near(z.ax,z.anx+z.atx);near(z.ay,z.any+z.aty);near(z.total,Math.hypot(z.an,z.atSigned));
  near(z.Fx,s.mass*z.ax);near(z.Fy,s.mass*z.ay);near(z.friction,Math.hypot(z.Fx,z.Fy));near(z.N,z.weight);
  assert.ok(z.friction<=s.maxForce+1e-9);near(z.K,.5*s.mass*z.speed*z.speed);
  near(z.Fx*z.vx+z.Fy*z.vy,s.mass*s.r*s.r*alpha*z.w);
  if(t>1e-4&&t<s.end-1e-4){const h=1e-6,a=lab.sample(s,t-h),b=lab.sample(s,t+h);near((b.x-a.x)/(2*h),z.vx,1e-7);near((b.y-a.y)/(2*h),z.vy,1e-7);near((b.vx-a.vx)/(2*h),z.ax,1e-7);near((b.vy-a.vy)/(2*h),z.ay,1e-7);}
  states++;
 }
 if(s.stopTime!==null){const z=lab.sample(s,s.stopTime);near(z.speed,0);near(z.an,0);near(z.total,Math.abs(alpha));assert.notEqual(z.total,0);assert.equal(z.phase,'instant-rest');}
 if(s.limited){near(lab.sample(s,s.end).friction,4);assert.equal(lab.sample(s,s.end).phase,'incipient-slip');assert.ok(Math.hypot((1+alpha*(s.end+1e-5))**2,alpha)>4);}
 const c=lab.csv([s]);assert.equal(c.rows.length,ts.length);assert.ok(c.rows.every(r=>r.length===c.headers.length));
 cases.push({alpha,end:s.end,stop:s.stopTime,limited:s.limited,rows:c.rows.length});
}
const s=lab.model(-2);assert.equal(lab.sample(s,.49).phase,'forward');assert.equal(lab.sample(s,.51).phase,'reverse');
near(lab.sample(s,.5).atx,-2*Math.cos(.25));near(lab.sample(s,.5).aty,2*Math.sin(.25));
near(lab.model(2).end,(Math.pow(12,.25)-1)/2);
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases},null,2));
