/* Worker model/static-geometry checks. No browser, service or shared-source writes. */
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const root=path.resolve(__dirname,'../..'),target=path.join(root,'site/gaozhong-wuli/lib/ch36-lab.js'),code=fs.readFileSync(target,'utf8'),k=require(target);
const output='/tmp/ch36-worker';fs.mkdirSync(output,{recursive:true});
let samples=0,checks=0,maxAbsError=0,c3Failed=0,strictFailed=0;
const failures=[];
function test(label,f){try{f();checks++;}catch(e){failures.push({label,error:e.message});}}
function near(actual,expected){const err=Math.abs(actual-expected);maxAbsError=Math.max(maxAbsError,err);if(err>Math.max(1e-8,.01*Math.abs(expected)))c3Failed++;if(err>1e-10)strictFailed++;assert.ok(err<=1e-10,`${actual} != ${expected}`);}
function next(x,up){if(x===0)return up?Number.MIN_VALUE:-Number.MIN_VALUE;const b=new ArrayBuffer(8),d=new DataView(b);d.setFloat64(0,x);let n=d.getBigUint64(0);n+=((x>0)===up)?1n:-1n;d.setBigUint64(0,n);return d.getFloat64(0);}
const settings=[...Array.from({length:21},(_,i)=>['force',i]),...Array.from({length:17},(_,i)=>['return',i/4])];
let minE=Infinity,maxE=-Infinity,minS=Infinity,maxS=-Infinity;
for(const [mode,value] of settings){const m=k.uiModel(mode,value),F=mode==='force'?value:16,u=mode==='return'?value:2,a=(2*10*.6-F)/2;
 test(`grid/events ${mode} ${value}`,()=>{assert.equal(m.times[0],0);assert.equal(m.times.at(-1),2);assert.equal(new Set(m.times).size,m.times.length);assert.equal(m.times.filter(t=>t===0).length,1);assert.equal(m.times.filter(t=>t===2).length,1);for(let i=0;i<=80;i++)assert.ok(m.times.includes(i/40));for(const e of m.events){assert.ok(m.times.includes(e.t));assert.equal(m.sample(e.t).event,e);}});
 const ts=[...m.times,...Array.from({length:2001},(_,i)=>i/1000)];
 for(const e of m.events)for(const t of [next(e.t,false),next(e.t,true)])if(t>=0&&t<=2)ts.push(t);
 for(const t of ts)test(`sample ${mode}/${value}/${t}`,()=>{
  const q=m.sample(t);assert.ok(q.valid);samples++;
  const s=u*t+a*t*t/2,v=u+a*t,h=12-.6*s,K=v*v,Ep=20*h,E=K+Ep;
  // Work comes from independent force projections on the slope, not implementation delta energies.
  const dx=.8*s,dy=-.6*s,WG=0*dx+(-20)*dy,WN=9.6*dx+12.8*dy,WF=(-.8*F)*dx+(.6*F)*dy;
  for(const [key,want] of Object.entries({s,x:dx,h,v_s:v,a_s:a,vx:.8*v,vy:-.6*v,ax:.8*a,ay:-.6*a,K,Ep,E,WG,WN,WF,Wnet:WG+WN+WF,deltaK:K-u*u,deltaE:E-(240+u*u)}))near(q[key],want);
  near(q.G.x+q.N.x+q.F_pull.x,2*q.ax);near(q.G.y+q.N.y+q.F_pull.y,2*q.ay);
  near(q.deltaK,q.Wnet);near(q.deltaE,q.WF);
  assert.ok(q.K>=0&&q.K<=196+1e-10);assert.ok(q.Ep<=288+1e-10);assert.ok(q.E>=160&&q.E<=340);assert.ok(q.deltaE>=-64-1e-10&&q.deltaE<=80+1e-10);
  minE=Math.min(minE,E);maxE=Math.max(maxE,E);minS=Math.min(minS,s);maxS=Math.max(maxS,s);
 });
 if(m.zeroTime!==null&&m.zeroTime>=0&&m.zeroTime<=2)test(`zero/adjacent ${mode}/${value}`,()=>{assert.equal(m.sample(m.zeroTime).v_s,0);for(const t of [next(m.zeroTime,false),next(m.zeroTime,true)])if(t>=0&&t<=2)assert.notEqual(m.sample(t).v_s,0);if(m.zeroTime===0||m.zeroTime===2)assert.equal(m.sample(m.zeroTime).isTurn,false);else assert.equal(m.sample(m.zeroTime).isTurn,true);});
 for(const t of [-1,next(0,false),next(2,true),3,NaN,Infinity,-Infinity,'1',null,undefined,{},[]])test(`invalid t ${mode}/${value}/${String(t)}`,()=>{const q=m.sample(t);assert.equal(q.valid,false);k.fields.forEach(f=>assert.equal(q[f],null));});
}
for(const mode of ['force','return'])for(const value of ['2',NaN,Infinity,-Infinity,null,undefined,{},[],next(0,false),next(1,true),next(1,false),mode==='force'?21:4.25])test('invalid control '+mode+'/'+String(value),()=>assert.throws(()=>k.uiModel(mode,value)));
test('declared extrema and fixed axes',()=>{near(minE,180);near(maxE,324);near(minS,-4);near(maxS,16);assert.deepEqual(k.axes.energy,[160,340]);assert.deepEqual(k.axes.velocity,[-6,14]);near(k.uiModel('return',4).sample(2).E,192);near(k.uiModel('return',2).sample(1).E,228);assert.equal(k.uiModel('return',0).returnTime,null);assert.ok(k.uiModel('force',13).returnTime>2);assert.equal(k.uiModel('force',14).events.find(e=>e.t===2).id,'final+zero-speed');assert.equal(k.uiModel('return',2).events.find(e=>e.t===2).id,'final+return');});
test('frozen prefix',()=>{const marker='// Numerical model ends here.',bytes=Buffer.from(code.slice(0,code.indexOf(marker)+marker.length));const ready=JSON.parse(fs.readFileSync(output+'/kernel-ready.json'));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),ready.prefix_sha256);});
// Minimal drawing adapter: evaluates only deterministic SVG rendering; never opens a browser.
const nodes=[];
function node(tag,attrs={},parent){const n={tag,attrs:{...attrs},dataset:{},style:{},children:[],textContent:'',setAttribute(key,value){this.attrs[key]=value;}};if(parent)parent.children.push(n);nodes.push(n);return n;}
const ctx={module:{exports:{}},console,window:null,globalThis:null,Ch36Lab:null,BLUE:'#267',GRN:'#183',INK:'#123',RED:'#933',ORAN:'#b70',COL:{dim:'#888'},panel:()=>node('g'),txt:(p,text,x,y,t,opt={})=>{const n=node('text',{x,y,...opt},p);n.textContent=text;return n;},mk:node,G:p=>node('g',{},p),path:(p,d,attrs)=>node('path',{d,...attrs},p)};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(code,ctx);
let renderings=0;
function nums(d){return String(d).match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi)?.map(Number)||[];}
for(const [mode,value] of settings){nodes.length=0;const stage=ctx.C36LAB.drawStage(mode),m=k.uiModel(mode,value);
 test('unlaunched graph/data '+mode+'/'+value,()=>{stage.render(m,0,false,true);for(const n of nodes.filter(n=>n.dataset.plot))assert.equal(n.attrs.d,'');assert.equal(nodes.find(n=>n.dataset.lab==='ch36').dataset.E,'');});
 const viewTimes=[0,.25,1,1.75,2,...m.events.map(e=>e.t)];
 for(const t of viewTimes)test('render '+mode+'/'+value+'/'+t,()=>{stage.render(m,t,true,true);renderings++;const q=m.sample(t);
  for(const type of ['v-t','v-t-progress','E-t','E-t-progress']){const n=nodes.find(n=>n.dataset.plot===type),v=nums(n.attrs.d);assert.equal(Number(n.dataset.tEnd),t);
   if(type.startsWith('v')){near(v[0],130);near(v[1],670-(m.v0+6)*7.5);near(v[2],130+145*t);near(v[3],670-(q.v_s+6)*7.5);}
   else{assert.equal(v.length,6);for(const f of [0,.13,.5,.87,1]){const px=(1-f)**2*v[0]+2*(1-f)*f*v[2]+f*f*v[4],py=(1-f)**2*v[1]+2*(1-f)*f*v[3]+f*f*v[5];near(px,510+145*t*f);near(py,670-(m.sample(t*f).E-160)*150/180);assert.ok(py>=520-1e-9&&py<=670+1e-9);}}
  }
  for(const n of nodes.filter(n=>n.dataset.vector)){const key=n.dataset.vector,z=key==='v'?{x:q.vx,y:q.vy}:key==='a'?{x:q.ax,y:q.ay}:q[key],v=nums(n.attrs.d),scale=Number(n.dataset.scale);if(z.x===0&&z.y===0){assert.equal(n.attrs.d,'');assert.equal(nodes.find(h=>h.dataset.vectorHead===key).attrs.d,'');}else{near(v[2]-v[0],scale*z.x);near(v[3]-v[1],-scale*z.y);const tri=nums(nodes.find(h=>h.dataset.vectorHead===key).attrs.d);for(let i=1;i<tri.length;i+=2){assert.ok(tri[i]>355&&tri[i]<439,'head intrudes into conservative label/name bands');}}}
  for(const n of nodes.filter(n=>n.dataset.energy)){const z=q[n.dataset.energy];near(Number(n.dataset.value),z);near(Number(n.attrs.width),Math.abs(z*Number(n.dataset.scale)));assert.ok(Number(n.attrs.x)>=250&&Number(n.attrs.x)+Number(n.attrs.width)<=650);}
  const body=nodes.find(n=>n.dataset.role==='particle');near(Number(body.attrs.cx),230+6.4*q.s);near(Number(body.attrs.cy),210+4.8*q.s);
 });
}
test('CSV schema, sampling and string safety',()=>{const m=k.uiModel('force',16),entries=[{prediction:'1',reason:' =HYPERLINK("x")\n逗号,引号"',evidence:'原文',reconstruction:'\t+1',transfer:['51','-45']}],d=k.csv([m],'force',entries);assert.equal(d.rows.length,m.times.length);assert.ok(d.rows.every(r=>r.length===d.headers.length));assert.equal(new Set(d.headers).size,d.headers.length);assert.ok(d.rows[0][d.headers.indexOf('prediction_reason')].startsWith('"\' '));assert.ok(d.rows[0][d.headers.indexOf('written_reconstruction')].startsWith('"\'\t'));assert.equal(entries[0].reconstruction,'\t+1');assert.equal(d.headers.length,50);fs.writeFileSync(output+'/csv-schema.json',JSON.stringify(d.headers,null,2));});
const report={status:failures.length?'failed':'passed',scope:'worker numerical and deterministic static SVG adapter; no browser/audio-listening claim',settings:settings.length,samples,renderings,checks,c3:{failed:c3Failed,threshold:'max(1e-8,.01*abs(expected))'},strict:{failed:strictFailed,threshold:'absolute 1e-10'},maxAbsError,extrema:{minE,maxE,minS,maxS},geometry:'head vertices outside conservative name/readout bands; actual font bbox/browser review belongs to main',failures};
const timestamp=new Date().toISOString().replace(/[:.]/g,'-');fs.writeFileSync(output+'/model-test-'+timestamp+'.json',JSON.stringify(report,null,2));fs.writeFileSync(output+'/model-test.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));process.exitCode=failures.length?1:0;
