const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');
const lab = vm.runInNewContext(fs.readFileSync('site/gaozhong-wuli/lib/ch24-lab.js','utf8')+'\nC24LAB;', { INQUIRY: {create: () => ({})} });
const near = (a,b,tol=1e-9) => assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const cases=[];
let states=0;
for (const mode of ['disk','axle','belt']) {
  const values = mode==='disk' ? Array.from({length:8},(_,i)=>(i+1)/10) : mode==='axle' ? [.5,1,1.5,2,2.5] : Array.from({length:11},(_,i)=>1+i*.5);
  for (const value of values) {
    const s=lab.model(value,mode);
    for(let i=0;i<=100;i++) for(const point of ['A','B']) {
      const z=lab.sample(s,i*s.end/100,point);
      near(z.x*z.x+z.y*z.y,z.r*z.r);
      near(z.x*z.vx+z.y*z.vy,0);
      near(Math.hypot(z.vx,z.vy),z.speed);
      near(z.ax,-z.w*z.w*z.x);near(z.ay,-z.w*z.w*z.y);
      near(z.Fx,s.mass*z.ax);near(z.Fy,s.mass*z.ay);near(Math.hypot(z.ax,z.ay),z.r*z.w*z.w);
      near(z.ax*z.vx+z.ay*z.vy,0);
      near(z.theta,z.w*z.t);near(z.arc,z.r*z.theta);near(z.speed,z.r*z.w);
      near(z.period*z.w,2*Math.PI);near(z.frequency*z.period,1);
      if(mode==='disk') near(lab.sample(s,z.t,'A').theta,z.theta);
      if(mode==='belt') near(z.slip,.6-.15*s.wB);
      // Clockwise positive, so x*vy-y*vx is negative.
      assert.ok(z.x*z.vy-z.y*z.vx<0);
      states++;
    }
    const raw=lab.csv([s]);assert.equal(raw.rows.length,82);assert.ok(raw.rows.every(r=>r.length===raw.headers.length));
    near(lab.times().at(-1),4);near(lab.times()[1]-.1,0);
    cases.push({mode,value,wA:s.wA,wB:s.wB,vA:s.rA*s.wA,vB:s.rB*s.wB,relative:mode==='belt'?.6-.15*s.wB:null});
  }
}
near(lab.sample(lab.model(4,'belt'),4,'B').slip,0);
assert.ok(lab.sample(lab.model(4-1e-5,'belt'),4,'B').slip>0);
assert.ok(lab.sample(lab.model(4+1e-5,'belt'),4,'B').slip<0);
assert.notEqual(lab.model(1.5,'axle').wA,lab.model(1.5,'axle').wB);
console.log(JSON.stringify({passed:true,parameterCases:cases.length,states,cases},null,2));
