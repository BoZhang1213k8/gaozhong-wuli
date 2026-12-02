/* Local implementation checks. DOM VM is not a real browser or an independent physics oracle.
 * Run: NODE_PATH=/tmp/ch39-worker/deps/node_modules node tools/gaozhong-wuli/ch39_model_test.cjs
 */
'use strict';
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const root=path.resolve(__dirname,'../..'),file=path.join(root,'site/gaozhong-wuli/lib/ch39-lab.js');
const code=fs.readFileSync(file,'utf8'),marker='// CH39_KERNEL_END\n',prefix=Buffer.from(code.slice(0,code.indexOf(marker)+marker.length));
const K=require(file),spec=JSON.parse(fs.readFileSync(path.join(root,'books/gaozhong-wuli/curriculum23/ch39.json'))),html=fs.readFileSync(path.join(root,'site/gaozhong-wuli/ch39/index.html'),'utf8');
let checks=0;function ok(value,msg){checks++;assert.ok(value,msg);}function eq(a,b,msg){checks++;assert.deepEqual(a,b,msg);}function near(a,b,msg){ok(Math.abs(a-b)<=Math.max(1e-12,Math.abs(b)*1e-12),msg);}
async function main(){
 eq(prefix.length,3716);eq(crypto.createHash('sha256').update(prefix).digest('hex'),'3cbbea5a99bad0b2dfe8292320b255f9d32749f21625812c6bf5d5f4e4b53f41');
 eq(K.columns.length,24);eq(K.settings('distance').values.length,17);eq(K.settings('charge').values.length,17);
 const original=JSON.parse(fs.readFileSync(path.join(root,'books/gaozhong-wuli/review/ch39-interaction-pilot/original-questions.json')));
 eq([...spec.beats.filter(b=>b.question).map(b=>b.question),...spec.practice],original,'original seven complete objects');
 const narr=JSON.parse(fs.readFileSync(path.join(root,'content/gaozhong-wuli/ch39/narration.zh.json'))).beats;
 eq(spec.narration_all,narr);eq(spec.book_pages,[6,10]);
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<!doctype html><body><svg id="scene"></svg><div id="ui"></div></body>',{runScripts:'outside-only'}),w=dom.window,ctx=dom.getInternalVMContext();
 const timers=new Map(),downloads=[];let nextTimer=0,done=0;
 w.setTimeout=(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,ms});return id;};w.clearTimeout=id=>timers.delete(id);
 w.Blob=Blob;w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:ch39-vm';};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){};
 w.P={cleanup:[],gen:0};w.panel=()=>{w.document.getElementById('scene').replaceChildren();const g=w.document.createElementNS('http://www.w3.org/2000/svg','g');w.document.getElementById('scene').appendChild(g);return g;};w.put=(e,a)=>{if(a.o!==undefined)e.setAttribute('opacity',a.o);};w.show=(e,t)=>{ok(Number.isFinite(t),'finite mark time');e.setAttribute('opacity',1);};
 w.boot=()=>{};w.finishCard=()=>{};let practiceCalls=0;
 w.V23={askBeat:()=>{},askPractice:()=>{practiceCalls++;eq(w.document.querySelectorAll('[data-ch39-panel]').length,0,'final practice removes own panel');const card=w.document.createElement('div');card.className='card';card.textContent=spec.practice[4].prompt;w.document.getElementById('ui').appendChild(card);}};
 vm.runInContext(code,ctx,{filename:'ch39-lab.js'});vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx,{filename:'ch39-inline.js'});
 const U=w.Ch39UI,B=w.CH39_BEATS,doc=w.document;eq(B.length,26);eq(B.filter(b=>b.gate).length,14);
 function clear(){w.P.cleanup.splice(0).forEach(fn=>fn());w.P.gen++;doc.getElementById('ui').replaceChildren();doc.getElementById('scene').replaceChildren();}
 function gate(id){clear();U.runGate(id);U.askGate(id,()=>{done++;});}
 function click(id){const e=doc.querySelector(id);ok(!!e,'selector '+id);e.click();}
 function input(selector,value,type='input'){const e=doc.querySelector(selector);ok(!!e,selector);e.value=String(value);e.dispatchEvent(new w.Event(type,{bubbles:true}));return e;}
 function toggle(selector,value){const e=doc.querySelector(selector);ok(!!e,selector);e.checked=value;e.dispatchEvent(new w.Event('change',{bubbles:true}));}
 function confirm(){const list=[...timers.entries()].filter(([id,t])=>t.ms===2000);eq(list.length,1,'one pending confirmation');list.forEach(([id,t])=>{timers.delete(id);t.fn();});}
 U.media('intro',()=>0);ok(!/平方|牛顿|四分之一|等大反向/.test(doc.getElementById('scene').textContent),'neutral intro');
 for(const [p,mode,required,repeat,wrong,answers] of [['a','distance',[40,60,80,120,160],80,1,[.4,.1]],['b','charge',[-4,-2,0,2,4],2,1,[.3,-.3]]]){
  gate(p+'-predict');ok(!doc.querySelector('[data-ch39-stage]'),'prediction has no calculated stage');
  input('select',wrong,'change');input('textarea','\u0001=原预测\n含"引号"、−符号');click('#ch39-predict-save');ok(U.state.complete[p+'-predict']);
  gate(p+'-fixed');click('#ch39-fixed-next');gate(p+'-observe');
  eq(doc.querySelector('#ch39-control').min,String(K.settings(mode).min));ok(doc.querySelector('#ch39-observe-next').disabled);
  toggle('[data-role="locked"]',true);const prior=U.state.view.model.control;input('#ch39-control',required[0]);eq(U.state.view.model.control,prior);toggle('[data-role="locked"]',false);
  input('#ch39-control',required[0]);const before=U.state.trials.length;click('#ch39-run');eq(U.state.trials.length,before,'no premature trial');click('#ch39-reset');eq([...timers.values()].filter(t=>t.ms===2000).length,0);eq(U.state.trials.length,before,'cancel adds nothing');
  click('#ch39-run');clear();eq(U.state.trials.length,before,'leaving observation cancels');eq([...timers.values()].filter(t=>t.ms===2000).length,0);gate(p+'-observe');
  for(const setting of required.concat(repeat)){
   input('#ch39-control',setting);const count=U.state.trials.length;click('#ch39-run');eq(U.state.view.model.control,setting);const snapshot=JSON.stringify(U.state.view.g.dataset);confirm();eq(JSON.stringify(U.state.view.g.dataset),snapshot,'confirmation does not evolve physics');eq(U.state.trials.length,count+1);
  }
  ok(!doc.querySelector('#ch39-observe-next').disabled);const count=U.state.trials.length;click('#ch39-replay');click('#ch39-reset');eq(U.state.trials.length,count,'replay/reset adds nothing');eq(U.state.view.model.control,repeat);
  const force=doc.querySelector('[data-role="force-1"]'),curve=doc.querySelector('[data-quantity="'+(mode==='distance'?'F_abs_N':'F1x_N')+'"]'),curveBefore=curve.getAttribute('d');
  toggle('#ch39-show-vectors',false);eq(force.getAttribute('display'),'none');eq(doc.querySelector('[data-role="force-label-1"]').getAttribute('display'),'none');eq(curve.getAttribute('d'),curveBefore);toggle('#ch39-show-vectors',true);eq(force.getAttribute('display'),'inline');
  click('#ch39-export-csv');ok(downloads.length>0);click('#ch39-observe-next');
  gate(p+'-rebuild1');eq(U.state.view.model.control,repeat,'reconstruction retains latest actual trial');input('textarea','用两组完整记录比较，并对照原预测。');click('#ch39-rebuild-save');
  gate(p+'-rebuild2');eq(U.state.view.model.control,repeat);toggle('[data-role="hideExplanations"]',true);ok([...doc.querySelectorAll('[data-ch39-explanation]')].every(e=>e.style.display==='none'));toggle('[data-role="hideExplanations"]',false);input('textarea','区分大小、有符号分量与受力对象。');click('#ch39-rebuild-save');
  gate(p+'-transfer');const ins=doc.querySelectorAll('input[type="text"]');ins[0].value='9';ins[1].value='9';input('textarea','原始迁移理由\n=保留JSON');click('#ch39-transfer-check');ok(!U.state.complete[p+'-transfer']);ins.forEach((e,i)=>{e.value=String(answers[i]);});click('#ch39-transfer-check');ok(U.state.complete[p+'-transfer']);
  gate(p+'-paper');click('#ch39-paper-download');const paper=await downloads[downloads.length-1].text();ok(paper.includes('同节纸笔20分钟'));click('#ch39-paper-next');eq(U.state.learning[p+'-paper'].completionVerified,false);
 }
 eq(U.state.trials.length,12);eq(U.state.log.filter(x=>x.action==='trial-complete').length,12);
 // Bind all 34 allowed static renderer settings to the frozen scientific sample, without redoing independent science validation.
 for(const mode of ['distance','charge'])for(const control of K.settings(mode).values){
  clear();const model=w.Ch39Lab.model(mode,control),s=w.Ch39Lab.sample(model),v=U.stage(mode,model,true);
  Object.entries(s).forEach(([key,value])=>eq(v.g.dataset[key],String(value),'renderer dataset '+key));
  for(let i=1;i<=2;i++){const f=s[i===1?'F1x_N':'F2x_N'],a=doc.querySelector('[data-role="force-'+i+'"]'),origin=i===1?230:230+300*s.r_m;near(Number(a.getAttribute('data-origin-x')),origin);near(Number(a.getAttribute('data-end-x')),origin+240*f);eq(a.getAttribute('display'),f===0?'none':'inline');const label=doc.querySelector('[data-role="force-label-'+i+'"]');eq(label.getAttribute('display'),f===0?'none':'inline');}
  ok(doc.getElementById('scene').textContent.includes(mode==='distance'?'F_abs（大小） / N':'F₁x（左体） / N'),'legend names and units');
  const markers=doc.querySelectorAll('[data-role="plot-marker"]');eq(markers.length,mode==='distance'?1:2);
 }
 for(const [id,text] of Object.entries(narr)){clear();const timing={};let at=0;for(const mark of text.matchAll(/\[\[(\w+)\]\]/g))timing[mark[1]]=at++;U.media(id,key=>{ok(key in timing,'existing mark '+id+'/'+key);return timing[key];});}
 clear();const final=B.find(b=>b.id==='final1');final.run(()=>0);final.ask(()=>{});await Promise.resolve();eq(practiceCalls,1);ok(doc.querySelector('[data-ch39-p5-condition]'));ok(doc.querySelector('[data-ch39-p5-condition]').textContent.includes('球对称分布保持、互不重叠'));
 const raw=JSON.parse(U.exportLog());eq(raw.learning['a-predict'].reason,'\u0001=原预测\n含"引号"、−符号');eq(raw.summary_policy,K.summaryPolicy);eq(U.guardStep(25),25);ok(raw.log.some(x=>x.action==='transfer-attempt'&&!x.detail.numericalCorrect));
 clear();const freshBefore=U.state.trials.length;U.runGate('a-observe');U.askGate('a-observe',()=>{});input('#ch39-control',40);click('#ch39-run');const sampleBefore=JSON.stringify(U.state.view.g.dataset);eq(U.state.trials.length,freshBefore);eq(JSON.stringify(U.state.view.g.dataset),sampleBefore);clear();eq(U.state.trials.length,freshBefore);
 console.log(JSON.stringify({status:'pass',checks,beats:B.length,gates:14,completeTrials:12,rendererSettings:34,scope:'production chapter UI evaluated in jsdom VM with deterministic confirmation timers; no real browser/media playback, no independent numerical oracle suite'},null,2));dom.window.close();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
