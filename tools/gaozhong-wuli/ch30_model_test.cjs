'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch30-lab.js','utf8')+'\nC30LAB;',{INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-10,scale=1)=>assert.ok(Math.abs(a-b)<=tol*Math.max(scale,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
let states=0;const cases=[];
for(const mode of ['height','binary'])for(const value of mode==='height'?Array.from({length:14},(_,i)=>i-1):[.001,.002,.01,.05,.1,.2,.5,.75,1]){
 const s=lab.model(value,mode),raw=lab.csv([s]);assert.ok(raw.rows.every(r=>r.length===raw.headers.length));const ts=lab.times(s);assert.equal(ts[0].t,0);assert.equal(ts.at(-1).t,s.end);
 if(!s.valid){assert.equal(s.end,0);assert.equal(s.T,null);assert.equal(s.energy,null);assert.equal(ts.length,1);const z=lab.sample(s,100);for(const k of ['vxB','axB','FxB','K','U'])assert.equal(z[k],null);assert.equal(z.xB,s.d);cases.push({mode,value,valid:false,rows:raw.rows.length});continue;}
 near(s.inferredM,s.mode==='height'?s.M:s.M+s.m);if(mode==='height')near(s.wrongHeightM/s.M,(s.h/s.d)**3);
 for(let i=0;i<=100;i++){
  const t=s.T*i/100,z=lab.sample(s,t);states++;const dx=z.xB-z.xA,dy=z.yB-z.yA,r=Math.hypot(dx,dy);near(r,s.d);near(z.K+z.U,s.energy);near(z.FxB,s.m*z.axB,1e-10,s.Gconst*s.M*s.m/s.d**2);near(z.FyB,s.m*z.ayB,1e-10,s.Gconst*s.M*s.m/s.d**2);near(z.FxB,-s.Gconst*s.M*s.m*dx/r**3,1e-10,s.Gconst*s.M*s.m/s.d**2);near(z.FyB,-s.Gconst*s.M*s.m*dy/r**3,1e-10,s.Gconst*s.M*s.m/s.d**2);
  if(mode==='binary'){
   near(z.FxA,-z.FxB);near(z.FyA,-z.FyB);near(z.FxA,s.M*z.axA,1e-10,s.Gconst*s.M*s.m/s.d**2);near(z.FyA,s.M*z.ayA,1e-10,s.Gconst*s.M*s.m/s.d**2);near((s.M*z.xA+s.m*z.xB)/((s.M+s.m)*s.d),0);near((s.M*z.yA+s.m*z.yB)/((s.M+s.m)*s.d),0);near((s.M*z.vxA+s.m*z.vxB)/((s.M+s.m)*s.d*s.omega),0);near((s.M*z.vyA+s.m*z.vyB)/((s.M+s.m)*s.d*s.omega),0);
  }else{near(z.xA,0);near(z.vxA,0);assert.equal(z.FxA,null);}
  if(i>0&&i<100){const dt=s.T*1e-6,a=lab.sample(s,t-dt),b=lab.sample(s,t+dt);near((b.xB-a.xB)/(2*dt),z.vxB,1e-8,s.d*s.omega);near((b.yB-a.yB)/(2*dt),z.vyB,1e-8,s.d*s.omega);near((b.vxB-a.vxB)/(2*dt),z.axB,1e-8,s.d*s.omega*s.omega);}
 }
 const z0=lab.sample(s,0),z1=lab.sample(s,s.end);for(const k of ['xA','yA','xB','yB','vxA','vyA','vxB','vyB'])assert.equal(z0[k],z1[k]);assert.equal(z1.phase,'one-period');assert.equal(JSON.stringify(lab.model(value,mode)),JSON.stringify(s));cases.push({mode,value,valid:true,T:s.T,inferredM:s.inferredM,rows:raw.rows.length});
}
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases,scope:'kernel only; UI not connected and not formal lesson acceptance'},null,2));
