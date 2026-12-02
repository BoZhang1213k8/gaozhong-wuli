'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch29-lab.js','utf8')+'\nC29LAB;',{INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
let states=0;const cases=[];
for(const mode of ['pair','tunnel'])for(const value of mode==='pair'?[...Array.from({length:24},(_,i)=>.7+i*.1),.6]:[...Array.from({length:11},(_,i)=>i*.25),1-1e-7,1+1e-7]){
 const s=lab.model(value,mode),z0=lab.sample(s,0);
 for(let i=0;i<=100;i++){
  const t=s.end*i/100,z=lab.sample(s,t);states++;near(z.K+z.U,s.energy);
  if(mode==='pair'){
   near(z.FA,-z.FB);near(z.FA,s.M*z.aA);near(z.FB,s.m*z.aB);near(s.M*z.xA+s.m*z.xB,0);near(s.M*z.vA+s.m*z.vB,0);near(z.F,s.Gconst*s.M*s.m/z.d**2);assert.ok(z.surfaceGap>=-1e-10);
  }else{near(z.F,s.m*z.a);if(z.r>=s.R)near(z.a,-s.mu*z.x/z.r**3);else near(z.a,-s.mu*z.x/s.R**3);if(value===0){near(z.x,0);near(z.v,0);near(z.F,0);assert.equal(z.pointMassForce,null);}}
  const h=1e-5;
  if(t>h&&t<s.end-h){const a=lab.sample(s,t-h),b=lab.sample(s,t+h);if(mode==='pair'){near((b.xA-a.xA)/(2*h),z.vA,2e-7);near((b.vA-a.vA)/(2*h),z.aA,1e-6);}else{near((b.x-a.x)/(2*h),z.v,2e-7);near((b.v-a.v)/(2*h),z.a,1e-6);}}
 }
 if(mode==='pair'&&s.impactTime<=s.window){near(lab.sample(s,s.end).d,.6);assert.equal(lab.sample(s,s.end).phase,'pre-contact');}
 if(mode==='tunnel')for(const event of [s.entryTime,s.centerTime])if(event!==null&&event>1e-7&&event<s.end){const a=lab.sample(s,event-1e-7),b=lab.sample(s,event+1e-7);for(const key of ['x','v','a','F','U'])near(a[key],b[key],1e-6);}
 const csv=lab.csv([s]);assert.ok(csv.rows.every(r=>r.length===csv.headers.length));assert.equal(JSON.stringify(lab.model(value,mode)),JSON.stringify(s));cases.push({mode,value,end:s.end,impactTime:s.impactTime??null,entryTime:s.entryTime??null,centerTime:s.centerTime??null,rows:csv.rows.length});
}
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases,scope:'physics kernel only; not UI, classroom learning, or formal acceptance'},null,2));
