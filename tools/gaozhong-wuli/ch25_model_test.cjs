'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const lab=vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch25-lab.js','utf8')+'\nC25LAB;', {INQUIRY:{create:()=>({})}});
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
let states=0;const cases=[];
for(const mode of ['speed','slack','cut']) {
  const values=mode==='speed'?Array.from({length:9},(_,i)=>i*.5):mode==='slack'?Array.from({length:7},(_,i)=>1+i*.1):[0,.3,.8];
  for(const value of values){
    const s=lab.model(value,mode),ts=lab.times(s);
    near(ts.at(-1).t,s.end);assert.ok(ts.every(q=>q.t>=0&&q.t<=s.end+1e-10));
    if(s.loose)near(lab.sample(s,s.end).distance,s.length);
    for(let n=0;n<=100;n++){
      const t=s.end*n/100,z=lab.sample(s,t),free=['broken','slack','pre-taut','cut-free'].includes(z.phase);
      near(Math.hypot(z.vx,z.vy),z.speed);near(z.Fx,s.mass*z.ax);near(z.Fy,s.mass*z.ay);near(Math.hypot(z.Fx,z.Fy),z.Tension);
      near(z.K,.5*s.mass*z.speed*z.speed);near(z.N,z.weight);near(z.Fx*z.vx+z.Fy*z.vy,0);
      if(free){near(z.Tension,0);near(z.ax,0);near(z.ay,0);}
      else{near(z.distance,s.r);near(z.Tension,s.mass*s.v0*s.v0/s.r);near(z.x*z.vx+z.y*z.vy,0);near(z.ax,-s.v0*s.v0*z.x);near(z.ay,-s.v0*s.v0*z.y);}
      if(t>1e-4&&t<s.end-1e-4&&!(s.cutTime!==null&&Math.abs(t-s.cutTime)<1e-4)){
        const h=1e-6,a=lab.sample(s,t-h),b=lab.sample(s,t+h);
        near((b.x-a.x)/(2*h),z.vx,1e-7);near((b.y-a.y)/(2*h),z.vy,1e-7);
        near((b.vx-a.vx)/(2*h),z.ax,1e-7);near((b.vy-a.vy)/(2*h),z.ay,1e-7);
      }
      states++;
    }
    const c=lab.csv([s]);assert.equal(c.rows.length,ts.length);assert.ok(c.rows.every(r=>r.length===c.headers.length));
    const rows=c.rows.map(r=>Object.fromEntries(c.headers.map((k,i)=>[k,r[i]])));
    for(const row of rows){near(+row.T_actual_N,Math.hypot(+row.Fnet_x_N,+row.Fnet_y_up_N),2e-10);near(+row.K_J,.5*(+row.mass_kg)*(+row.speed_m_s)**2);}
    cases.push({mode,value,end:s.end,rows:rows.length,phase:lab.sample(s,s.end).phase});
  }
}
for(const v of [3-1e-5,3,3+1e-5]){const s=lab.model(v);assert.equal(s.broken,v>3);near(lab.sample(s,0).Tension,v>3?0:v*v);}
const cut=lab.model(.3,'cut'),pre=lab.sample(cut,.3,'pre'),post=lab.sample(cut,.3,'post');
for(const k of ['x','y','vx','vy','K'])near(pre[k],post[k]);near(pre.Tension,4);near(post.Tension,0);
assert.equal(lab.times(cut).filter(q=>Math.abs(q.t-.3)<1e-10).length,2);
assert.equal(lab.sample(lab.model(1,'slack'),.1).phase,'circle');
near(lab.model(1.4,'slack').end,Math.sqrt(.96)/2);near(lab.sample(lab.model(1.4,'slack'),1).x,Math.sqrt(.96));
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases,cut:{pre,post}},null,2));
