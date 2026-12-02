'use strict';
const assert=require('node:assert/strict');
const api=require('../../site/gaozhong-wuli/lib/ch35-lab.js');
let checks=0;
function near(a,b){checks++;assert.ok(Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b)),`${a} != ${b}`);}
for(const mode of ['speed','force']) for(let i=0;i<17;i++){
 const c=mode==='speed'?i/4:-4+i/2,m=api.createModel(mode,c);
 for(let j=0;j<=400;j++){
  const s=m.sample(j/100); assert.equal(s.valid,true);assert.ok(s.K>=0);near(s.Wnet,s.deltaK);near(s.Fnet.x,2*s.ax);near(s.Wg+s.WN+s.Wpull+s.Wbrake,s.Wnet);
  if(mode==='speed'&&s.t>=m.stopTime){near(s.vx,0);near(s.ax,0);near(s.f.x,0);near(s.Wbrake,-c*c);}
 }
 for(const e of m.events){assert.equal(m.times.filter(t=>t===e.t).length,1);assert.ok(m.sample(e.t).event);near(m.sample(e.t).vx,0);if(e.t>0){const before=m.sample(e.t-1e-10);assert.equal(before.event,null);assert.ok(before.vx>0);if(mode==='speed')near(before.ax,-1);}if(e.t<4){const after=m.sample(e.t+1e-10);assert.equal(after.event,null);if(mode==='speed')near(after.ax,0);else assert.ok(after.vx<0);}}
 for(const t of [-1,4.0001,NaN,Infinity,null,'2',undefined]){const s=m.sample(t);assert.equal(s.valid,false);for(const key of api.fields)assert.equal(s[key],null);}
}
for(const [c,x,v,K,W,d] of [[-4,-8,-6,36,32,10],[-2,0,-2,4,0,4],[-1,4,0,0,-4,4],[0,8,2,4,0,8],[2,16,6,36,32,16],[4,24,10,100,96,24]]){const s=api.createModel('force',c).sample(4);for(const [a,b]of [[s.x,x],[s.vx,v],[s.K,K],[s.Wnet,W],[s.distance,d]])near(a,b);}
assert.equal(api.createModel('force',-1).sample(4).ax,-.5);
assert.equal(api.createModel('force',-.5).zeroTime,8);assert.equal(api.createModel('force',-.5).turnTime,null);
for(const mode of ['speed','force'])for(const c of ['2',null,NaN,Infinity,4.1,-5,.1])assert.throws(()=>api.createModel(mode,c));
assert.throws(()=>api.createModel('bad',2));
// Adjacent IEEE-754 values must not be admitted as grid controls or swallowed as events.
function adjacent(x,up){if(x===0)return up?Number.MIN_VALUE:-Number.MIN_VALUE;const b=new ArrayBuffer(8),d=new DataView(b);d.setFloat64(0,x);let bits=d.getBigUint64(0);bits+=(x>0)===up?1n:-1n;d.setBigUint64(0,bits);return d.getFloat64(0);}
for(const mode of ['speed','force'])for(let i=0;i<17;i++){const c=mode==='speed'?i/4:-4+i/2;for(const n of [adjacent(c,false),adjacent(c,true)]){checks++;assert.throws(()=>api.createModel(mode,n));}}
for(let i=0;i<8;i++){const F=-4+i/2,m=api.createModel('force',F),e=m.zeroTime;if(e<=4){for(const up of [false,true]){const t=adjacent(e,up);if(t<=4){const s=m.sample(t);checks++;assert.equal(s.event,null);assert.notEqual(s.vx,0);assert.equal(Math.sign(s.vx),up?-1:1);}}}}
console.log(JSON.stringify({pass:true,settings:34,uniformSamples:13634,checks}));
