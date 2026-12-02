/* ch39: static, externally fixed ideal point charges in vacuum. */
(function(root){
 'use strict';
 const k=9e9;
 const scope='vacuum; static ideal point charges; positions externally fixed; arrows are pairwise electrostatic forces on different bodies, not net forces';
 const summaryPolicy='latest-session-summary; not contemporaneous per trial';
 const domains=Object.freeze({distance:Object.freeze(Array.from({length:17},(_,i)=>40+10*i)),charge:Object.freeze(Array.from({length:17},(_,i)=>-4+.5*i))});
 const made=new WeakSet();
 function settings(mode){
  if(typeof mode!=='string'||!Object.prototype.hasOwnProperty.call(domains,mode))throw new TypeError('mode must be distance or charge');
  return Object.freeze({mode,control:mode==='distance'?'r_cm':'q2_uC',unit:mode==='distance'?'cm':'μC',values:domains[mode],min:domains[mode][0],max:domains[mode][16],step:mode==='distance'?10:.5,default:mode==='distance'?100:2,required:Object.freeze(mode==='distance'?[40,60,80,120,160]:[-4,-2,0,2,4])});
 }
 function model(mode,control){
  const cfg=settings(mode);
  if(typeof control!=='number'||!Number.isFinite(control)||!cfg.values.includes(control))throw new RangeError('control must be a finite number in the exact public setting set');
  const m=Object.freeze({mode,control,control_unit:cfg.unit,k_N_m2_C2:k,q1_uC:2,q2_uC:mode==='distance'?3:control,r_m:mode==='distance'?control/100:.6,scope});
  made.add(m);return m;
 }
 function sample(m){
  if(arguments.length!==1)throw new TypeError('sample accepts one static model; no time or progress parameter');
  if(!made.has(m))throw new TypeError('use model(mode, control)');
  const q1_C=m.q1_uC*1e-6,q2_C=m.q2_uC*1e-6,q_product_C2=q1_C*q2_C,inv_r2_m2=1/(m.r_m*m.r_m);
  const f=k*q_product_C2*inv_r2_m2,F_abs_N=Math.abs(f);
  return Object.freeze({q1_C,q2_C,q1_uC:m.q1_uC,q2_uC:m.q2_uC,r_m:m.r_m,r_cm:m.mode==='distance'?m.control:60,x1_m:0,x2_m:m.r_m,q_product_C2,F_abs_N,F1x_N:f===0?0:-f,F2x_N:f===0?0:f,inv_r2_m2,Fr2_N_m2:F_abs_N*m.r_m*m.r_m,Fsum_N:0,interaction:f===0?'none':f>0?'repulsion':'attraction'});
 }
 const columns=Object.freeze(['trial','mode','control','control_unit','k_N_m2_C2','q1_C','q2_C','q1_uC','q2_uC','r_m','r_cm','x1_m','x2_m','q_product_C2','F_abs_N','F1x_N','F2x_N','inv_r2_m2','Fr2_N_m2','Fsum_N','interaction','model_scope','summary_policy','learning_summary']);
 function csvCell(value){
  if(typeof value==='number')return String(value);
  let s=String(value==null?'':value);
  if(/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-−@]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
 }
 function toCSV(trials,learningSummary){
  if(!Array.isArray(trials))throw new TypeError('trials must be an array');
  const summary=typeof learningSummary==='string'?learningSummary:JSON.stringify(learningSummary==null?{}:learningSummary);
  const rows=[columns.join(',')];
  trials.forEach((trial,i)=>{
   if(!trial||trial.complete!==true)return;
   const m=trial.model,s=sample(m);
   const row=Object.assign({trial:i+1,mode:m.mode,control:m.control,control_unit:m.control_unit,k_N_m2_C2:k},s,{model_scope:scope,summary_policy:summaryPolicy,learning_summary:summary});
   rows.push(columns.map(key=>csvCell(row[key])).join(','));
  });
  return '\uFEFF'+rows.join('\r\n')+'\r\n';
 }
 function formatForce(value){if(typeof value!=='number'||!Number.isFinite(value))throw new TypeError('finite force required');return (value===0?'0':Number(value.toPrecision(7)).toString())+' N';}
 const api=Object.freeze({model,sample,settings,toCSV,formatForce,columns,summaryPolicy,scope,k_N_m2_C2:k});
 root.Ch39Lab=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
// CH39_KERNEL_END
(function(root){
 'use strict';
 if(typeof document!=='object')return;
 const K=root.Ch39Lab,C={one:'#2f6fd0',two:'#c8402f',green:'#1f8a5f',ink:'#1f2427',dim:'#68706f'};
 const state={teacher:false,locked:false,hideExplanations:false,showVectors:true,complete:{},trials:[],log:[],learning:{},view:null,running:false,gate:null};
 function log(action,detail){state.log.push({sequence:state.log.length+1,wallClockISO:new Date().toISOString(),action,detail});}
 function svg(tag,attrs,parent,value){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(value!==undefined)e.textContent=value;if(parent)parent.appendChild(e);return e;}
 function txt(p,x,y,value,size=24,color=C.ink){return svg('text',{x,y,'font-size':size,'font-family':'PingFang SC, sans-serif',fill:color},p,value);}
 function line(p,x1,y1,x2,y2,color=C.dim,attrs={}){return svg('line',Object.assign({x1,y1,x2,y2,stroke:color,'stroke-width':2},attrs),p);}
 function set(e,k,v){e.setAttribute(k,v);}
 function explain(e){e.setAttribute('data-ch39-explanation','true');return e;}
 function base(title,sub){const p=panel(0);p.setAttribute('data-ch39-panel','true');txt(p,90,65,title,34);txt(p,90,103,sub,18,C.dim);return p;}
 function staticStage(title,lines,marks){const p=base(title,'本节：屏幕探究 15—20 分钟；同节纸笔 A 10 + B 10 = 20 分钟');lines.forEach((s,i)=>{const e=explain(txt(p,115,190+i*72,s,24,i===0?C.one:C.ink));if(marks&&marks[i]!==undefined){put(e,{o:0});show(e,marks[i],.35);}});state.view={p};applyTeacher();return p;}
 function modeOf(id){return id.startsWith('a-')?'distance':'charge';}
 function latestModel(mode){for(let i=state.trials.length-1;i>=0;i--)if(state.trials[i].model.mode===mode)return state.trials[i].model;return K.model(mode,K.settings(mode).default);}
 function stage(mode,m=latestModel(mode),formula=false){
  const p=base(mode==='distance'?'A · 距离参数实验':'B · 电荷参数实验','真空、静止、外部固定的理想点电荷；图中只画两体相互静电力，夹具外力未画。');
  const g=svg('g',{'data-ch39-stage':'charges','data-position-px-per-m':300,'data-force-px-per-N':240},p);
  line(g,120,260,970,260,'#c6c5bd',{'stroke-dasharray':'5 5'});txt(g,900,237,'+x 向右',18,C.dim);
  const bodies=[0,1].map((i)=>{
   const b=svg('g',{'data-role':'body-'+(i+1)},g);
   line(b,0,274,0,310,C.dim);line(b,-15,310,15,310,C.dim);line(b,-15,315,15,315,C.dim);
   svg('circle',{cx:0,cy:260,r:13,fill:'#fffef9',stroke:i?C.two:C.one,'stroke-width':2},b);
   const charge=txt(b,-7,267,'',21,i?C.two:C.one);
   return {b,charge};
  });
  const object1=txt(g,145,180,'左体 q₁ · 固定位置 x₁=0',18,C.one);
  const object2=txt(g,360,343,'',18,C.two);
  const vectors=[0,1].map(i=>{
   const a=svg('g',{'data-role':'force-'+(i+1),'data-object':'q'+(i+1),'data-ch39-vector':'true'},g);
   const label=txt(g,0,i?296:221,i?'F₂x（右体）':'F₁x（左体）',17,i?C.two:C.one);label.setAttribute('data-ch39-vector','true');label.setAttribute('data-role','force-label-'+(i+1));return {a,label,shaft:line(a,0,260,0,260,i?C.two:C.one,{'stroke-width':3}),head:svg('path',{fill:i?C.two:C.one},a)};
  });
  const ruler=line(g,230,375,530,375,C.green);line(g,230,365,230,385,C.green);const rightTick=line(g,530,365,530,385,C.green);
  const distance=txt(g,260,400,'',20,C.green);
  const forces=[txt(g,120,437,'',22,C.one),txt(g,555,437,'',22,C.two)];
  const absolute=txt(g,120,469,'',20);const note=txt(g,120,501,'',17,C.dim);
  const equation=explain(txt(p,120,533,'F_abs=k|q₁q₂|/r²；F₁x=−kq₁q₂/r²；F₂x=+kq₁q₂/r²',19,C.green));equation.setAttribute('data-ch39-formula','true');if(!formula)equation.hidden=true;
  const x=v=>mode==='distance'?120+(v-.4)/1.6*850:120+(v+4)/8*850;
  const y=v=>mode==='distance'?742-v/.36*180:742-(v+.22)/.44*180;
  const ticks=mode==='distance'?[0,.09,.18,.27,.36]:[-.2,-.1,0,.1,.2];
  ticks.forEach(v=>{line(p,120,y(v),970,y(v),'#d7d5cd',{'stroke-width':1});txt(p,63,y(v)+5,String(v),16,C.dim);});
  line(p,120,552,120,742);line(p,120,742,970,742);
  (mode==='distance'?[.4,.8,1.2,1.6,2]:[-4,-2,0,2,4]).forEach(v=>{line(p,x(v),742,x(v),749);txt(p,x(v)-12,772,String(v),17,C.dim);});
  txt(p,122,555,mode==='distance'?'F_abs / N':'有符号力 / N',18);
  txt(p,mode==='distance'?765:865,803,mode==='distance'?'中心距 r / m':'q₂ / μC',20);
  const keys=mode==='distance'?['F_abs_N']:['F1x_N','F2x_N'];
  const points=K.settings(mode).values.map(control=>K.sample(K.model(mode,control)));
  keys.forEach((key,i)=>{svg('path',{'data-quantity':key,d:points.map((s,j)=>(j?'L':'M')+x(mode==='distance'?s.r_m:s.q2_uC)+','+y(s[key])).join(' '),fill:'none',stroke:i?C.two:C.one,'stroke-width':3,'stroke-dasharray':i?'8 4':''},p);});
  keys.forEach((key,i)=>{const lx=400+i*230;line(p,lx,788,lx+32,788,i?C.two:C.one,{'stroke-width':3,'stroke-dasharray':i?'8 4':''});txt(p,lx+42,794,(mode==='distance'?'F_abs（大小）':i?'F₂x（右体）':'F₁x（左体）')+' / N',17,i?C.two:C.one);});
  txt(p,120,836,'参考线连接17个理想设置；当前点对应本设置，不是时间曲线或真实测量。',17,C.dim);
  const markers=keys.map((key,i)=>svg('circle',{'data-role':'plot-marker','data-quantity':key,r:6,fill:i?C.two:C.one,stroke:'#fff','stroke-width':2},p));
  let current=m;
  function update(mm){
   const s=K.sample(mm);current=mm;Object.entries(s).forEach(([k,v])=>{g.dataset[k]=String(v);});
   const positions=[230,230+300*s.r_m];
   bodies.forEach((b,i)=>{set(b.b,'transform','translate('+positions[i]+',0)');b.charge.textContent=i?(s.q2_uC>0?'+':s.q2_uC<0?'−':'0'):'+';});
   object1.textContent='左体 q₁ = +2 μC · 固定';object2.textContent='右体 q₂ = '+(s.q2_uC>0?'+':'')+s.q2_uC+' μC · 固定';set(object2,'x',positions[1]-65);
   vectors.forEach((v,i)=>{const f=i?s.F2x_N:s.F1x_N,len=240*f,end=positions[i]+len,dir=f>0?1:-1,h=Math.min(9,Math.abs(len)*.4);set(v.a,'display',f===0||!state.showVectors?'none':'inline');set(v.label,'display',f===0||!state.showVectors?'none':'inline');set(v.label,'data-force-N',f);set(v.label,'x',positions[i]+(i?20:-65));set(v.a,'data-force-N',f);set(v.a,'data-origin-x',positions[i]);set(v.a,'data-end-x',end);set(v.shaft,'x1',positions[i]);set(v.shaft,'x2',end);set(v.head,'d','M'+end+',260 L'+(end-dir*h)+','+(260-h*.55)+' L'+(end-dir*h)+','+(260+h*.55)+' Z');});
   set(ruler,'x2',positions[1]);set(rightTick,'x1',positions[1]);set(rightTick,'x2',positions[1]);distance.textContent='中心距 '+s.r_cm+' cm = '+s.r_m+' m';
   forces[0].textContent='左体受力 F₁x = '+K.formatForce(s.F1x_N);forces[1].textContent='右体受力 F₂x = '+K.formatForce(s.F2x_N);
   absolute.textContent='各自静电力大小 F_abs = '+K.formatForce(s.F_abs_N)+'；'+({attraction:'相吸',repulsion:'相斥',none:'两静电力均为零'})[s.interaction];
   note.textContent='位置比例 300 px/m；力箭头 240 px/N（不逐设置归一化）；两力作用不同物体。';
   markers.forEach((e,i)=>{set(e,'cx',x(mode==='distance'?s.r_m:s.q2_uC));set(e,'cy',y(s[keys[i]]));});
   return s;
  }
  state.view={p,g,update,get model(){return current;}};update(m);applyTeacher();return state.view;
 }
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
 function box(title){const b=el('section','ch39-control');b.setAttribute('aria-label',title);b.appendChild(el('h2','',title));document.getElementById('ui').appendChild(b);return b;}
 function para(b,value,cls=''){const e=el('p',cls,value);b.appendChild(e);return e;}
 function button(b,label,fn,id){const e=el('button','ch39-button',label);e.type='button';if(id){e.id=id;e.dataset.action=id.slice(5);}e.addEventListener('click',fn);b.appendChild(e);return e;}
 function field(b,label,value=''){const l=el('label','',label),a=el('textarea');a.rows=2;a.value=value;a.setAttribute('aria-label',label);l.appendChild(a);b.appendChild(l);return a;}
 function finishGate(id,done){state.complete[id]=true;log('gate-complete',{id});done();}
 function applyTeacher(){document.querySelectorAll('[data-ch39-explanation],[data-ch39-formula]').forEach(e=>{e.style.display=state.hideExplanations||e.hidden?'none':'';});document.querySelectorAll('[data-ch39-vector]').forEach(e=>set(e,'display',state.showVectors&&Number(e.getAttribute('data-force-N'))!==0?'inline':'none'));const c=document.getElementById('ch39-control');if(c)c.disabled=state.locked||state.running;}
 function teacher(b){const l=el('label','ch39-teacher'),v=el('input');v.type='checkbox';v.checked=state.showVectors;v.id='ch39-show-vectors';v.dataset.role='showVectors';l.appendChild(v);l.appendChild(document.createTextNode('显示力矢量（杆、头与标签）'));b.appendChild(l);v.addEventListener('change',()=>{state.showVectors=v.checked;log('vector-visibility',{enabled:v.checked});applyTeacher();});[['teacher','教师模式：允许跳转（不代作答）'],['locked','教师锁定唯一参数'],['hideExplanations','教师隐藏解释 / 方程']].forEach(([key,label])=>{const l=el('label','ch39-teacher'),c=el('input');c.type='checkbox';c.checked=state[key];c.dataset.role=key;l.appendChild(c);l.appendChild(document.createTextNode(label));b.appendChild(l);c.addEventListener('change',()=>{state[key]=c.checked;log('teacher-control',{key,enabled:c.checked});applyTeacher();});});applyTeacher();}
 function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function exportLog(){return JSON.stringify({scope:'session only; wallClockISO is log metadata, not physical time',summary_policy:K.summaryPolicy,learning:state.learning,trials:state.trials,log:state.log},null,2);}
 function exports(b){const csv=button(b,'导出完整试次 CSV',()=>{download('ch39-complete-trials.csv','text/csv;charset=utf-8',K.toCSV(state.trials,JSON.stringify(state.learning)));log('export-csv',{trials:state.trials.length,summary_policy:K.summaryPolicy});},'ch39-export-csv');csv.disabled=!state.trials.length;button(b,'导出学习日志 JSON',()=>download('ch39-learning-log.json','application/json',exportLog()),'ch39-export-log');para(b,'CSV 每完整试次一行；附最新会话学习摘要，并非当时作答。JSON 保留原始文字。','ch39-small');teacher(b);return csv;}
 function records(b,mode){const t=el('table','ch39-records');t.dataset.role='records';t.appendChild(el('caption','','本段全部完整静态试次（保留重复）'));const h=el('tr');['#',mode==='distance'?'r/cm':'q₂/μC','F₁x/N','F₂x/N','F_abs/N'].forEach(s=>h.appendChild(el('th','',s)));t.appendChild(h);state.trials.forEach((trial,i)=>{if(trial.model.mode!==mode||!trial.complete)return;const s=K.sample(trial.model),r=el('tr');[i+1,trial.model.control,s.F1x_N,s.F2x_N,s.F_abs_N].forEach(v=>r.appendChild(el('td','',typeof v==='number'?String(Number(v.toPrecision(7))):String(v))));t.appendChild(r);});b.appendChild(t);return t;}
 function predict(id,done){const mode=modeOf(id),b=box(mode==='distance'?'A · 先独立预测':'B · 先独立预测');para(b,mode==='distance'?'q₁=+2 μC、q₂=+3 μC 均固定。把中心距变成两倍，静电力大小将怎样变化？':'左体 q₁=+2 μC，右体 q₂=+4 μC，距离固定。哪个电荷所受静电力更大？');const select=el('select');select.setAttribute('aria-label','预测选择');['请选择',...(mode==='distance'?['变为一半','变为四分之一','变为两倍','暂不能判断']:['右体电荷大，受力更大','左体受力更大','两体受力大小相等','暂不能判断'])].forEach((s,i)=>{const o=el('option','',s);o.value=String(i);select.appendChild(o);});b.appendChild(select);const old=state.learning[id];if(old)select.value=String(old.option);const reason=field(b,'写出你的理由（保留原想法）',old?old.reason:'');const msg=para(b,'教师请至少留 30 秒独立思考；软件不强制倒计时。','ch39-small');button(b,'保存预测并继续',()=>{if(select.value==='0'||!reason.value.trim()){msg.textContent='请选择并写下理由；文本非空只表示留痕。';return;}state.learning[id]={option:Number(select.value),prediction:select.options[select.selectedIndex].textContent,reason:reason.value};log('prediction',{id,...state.learning[id]});finishGate(id,done);},'ch39-predict-save');exports(b);}
 function fixed(id,done){const mode=modeOf(id),b=box('固定条件与唯一变量');para(b,mode==='distance'?'唯一变量：r_cm=40…200 cm，步长10，共17值；q₁=+2 μC、q₂=+3 μC固定。':'唯一变量：q₂=−4…+4 μC，步长0.5，共17值；q₁=+2 μC、r=0.6 m固定。');para(b,'每个设置由外部夹具固定位置，研究静止理想点电荷的两体相互静电力。夹具外力未画，不从静止推断静电力为零。');para(b,'约2秒只留给观察与确认，不是物理时间；不求运动、速度、加速度或能量。');if(mode==='charge')para(b,'q₂=0 是零净点电荷模型；实际可极化中性导体的感应不在本模型中。');button(b,'确认唯一变量，进入观察',()=>finishGate(id,done),'ch39-fixed-next');exports(b);}
 function observe(id,done){
  const mode=modeOf(id),cfg=K.settings(mode),b=box('五组完整静态观察');const l=el('label','',mode==='distance'?'中心距 r / cm':'右侧点电荷 q₂ / μC'),control=el('input');Object.assign(control,{type:'range',min:String(cfg.min),max:String(cfg.max),step:String(cfg.step),value:String(latestModel(mode).control),id:'ch39-control'});control.setAttribute('aria-label',l.textContent);control.dataset.role='control';l.appendChild(control);b.appendChild(l);
  const info=para(b,''),status=para(b,'选择设置后，点击“观察并确认此设置”。'),need=para(b,'');status.setAttribute('aria-live','polite');let table=records(b,mode),m=K.model(mode,Number(control.value)),timer=null,token=0;
  const view=state.view;
  function refresh(){const have=new Set(state.trials.filter(t=>t.complete&&t.model.mode===mode).map(t=>t.model.control));info.textContent=cfg.control+' = '+m.control+' '+cfg.unit;need.textContent='必测：'+cfg.required.map(v=>(have.has(v)?'✓ ':'□ ')+v).join(' / ');table.remove();table=records(b,mode);next.disabled=!cfg.required.every(v=>have.has(v));run.disabled=state.running;replay.disabled=state.running||!state.trials.some(t=>t.complete&&t.model.mode===mode);csv.disabled=!state.trials.length;applyTeacher();}
  function cancel(){token++;if(timer!==null)clearTimeout(timer);timer=null;state.running=false;}
  const run=button(b,'观察并确认此设置（约2秒）',()=>{if(state.running)return;state.running=true;const mine=++token,gen=P.gen,trialModel=m;log('trial-start',{mode,control:m.control});status.textContent='保持此静态设置，观察后确认；等待不代表物理时间。';view.update(m);refresh();timer=setTimeout(()=>{if(token!==mine||P.gen!==gen)return;timer=null;state.running=false;state.trials.push({model:trialModel,complete:true});log('trial-complete',{mode,control:trialModel.control,rows:1});status.textContent='完整静态试次已记录（CSV一行）。';refresh();},2000);},'ch39-run');
  button(b,'重置 / 取消当前观察',()=>{cancel();view.update(m);status.textContent='当前未完成观察已取消；已完整试次保留。';log('observation-reset',{mode,control:m.control});refresh();},'ch39-reset');
  const replay=button(b,'回看最近完整试次',()=>{if(state.running)return;m=latestModel(mode);control.value=String(m.control);view.update(m);status.textContent='回看最近完整快照；不追加记录。';log('trial-replay',{mode,control:m.control});refresh();},'ch39-replay');
  const next=button(b,'五组齐备，进入重构',()=>finishGate(id,done),'ch39-observe-next');const csv=exports(b);
  para(b,'每次确认对应一行静态记录。允许重复；参数切换、回看、取消均不追加试次。','ch39-small');
  control.addEventListener('input',()=>{if(state.locked||state.running){control.value=String(m.control);return;}cancel();m=K.model(mode,Number(control.value));view.update(m);status.textContent='参数已更新，尚未记录。';log('parameter-change',{mode,control:m.control});refresh();});
  P.cleanup.push(()=>{const active=state.running;cancel();if(active)log('trial-cancelled',{mode,control:m.control,reason:'left beat'});});refresh();view.update(m);
 }
 const rebuilds={
  'a-rebuild1':['从40/80 cm与60/120 cm完整记录各求一次力大小比。','对照原预测：距离加倍是力减半吗？用两组比值说明。'],
  'a-rebuild2':['比较 F_abs·r²。你能用记录重构怎样的关系？','先将 cm 换成 m，再解释为什么分母是距离平方；说明本数据由理想模型生成。'],
  'b-rebuild1':['比较不同 q₂ 的 F₁x、F₂x，电荷量大的一方受力更大吗？','引用至少两组记录，对照原预测；两力分别作用于哪个对象？'],
  'b-rebuild2':['跨过 q₂=0 时两个箭头怎样翻转？零值又怎样？','区分力大小与有符号分量。零净点电荷不是可极化中性金属球。']
 };
 function rebuild(id,done){const b=box(id.endsWith('1')?'重构 · 第一问':'重构 · 第二问');para(b,rebuilds[id][0]);explain(para(b,rebuilds[id][1],'ch39-small'));records(b,modeOf(id));const old=state.learning[id.startsWith('a-')?'a-predict':'b-predict'];if(old)explain(para(b,'原预测：'+old.prediction+'；原理由：'+old.reason,'ch39-original'));const a=field(b,'引用记录，解释原判断的保留或修改',state.learning[id]||''),msg=para(b,'非空只留痕，解释的因果由教师判断。','ch39-small');button(b,'保存解释并继续',()=>{if(!a.value.trim()){msg.textContent='请写下你的解释与记录依据。';return;}state.learning[id]=a.value;log('reconstruction',{id,text:a.value});finishGate(id,done);},'ch39-rebuild-save');exports(b);}
 function transfer(id,done){const aMode=id.startsWith('a-'),b=box('新条件迁移 · 数值与解释');para(b,aMode?'q₁=+1 μC、q₂=−4 μC；依次取 r=0.3 m、0.6 m，输入两次力大小（N）。':'q₁=+1 μC 在左，q₂=−3 μC 在右，r=0.3 m。向右为正，输入 F₁x、F₂x（N）。');const inputs=(aMode?['r=0.3 m 时力大小 / N','r=0.6 m 时力大小 / N']:['左体 F₁x / N','右体 F₂x / N']).map(label=>{const l=el('label','',label),i=el('input');i.type='text';i.inputMode='decimal';i.setAttribute('aria-label',label);l.appendChild(i);b.appendChild(l);return i;});const reason=field(b,aMode?'说明比值、方向与两体受力关系':'说明两力作用对象，区分静电力与合力'),msg=para(b,'先独立计算；错误尝试同样保留在日志。','ch39-small');button(b,'检查迁移并继续',()=>{const raw=inputs.map(i=>i.value),expected=aMode?[.4,.1]:[.3,-.3],number=raw.map(v=>Number(v.replace(/−/g,'-'))),ok=raw.every(v=>v.trim()!=='')&&number.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=1e-12)&&!!reason.value.trim();const attempt={id,raw,reason:reason.value,numericalCorrect:raw.every(v=>v.trim()!=='')&&number.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=1e-12),textRecorded:!!reason.value.trim(),causalExplanationVerified:false};log('transfer-attempt',attempt);state.learning[id]=attempt;if(!ok){msg.textContent='请核对 μC→C、中心距平方、大小与有符号分量，并写解释。';return;}finishGate(id,done);},'ch39-transfer-check');exports(b);}
 function paperTasks(){return '第9.2节 库仑定律 · 同节纸笔20分钟\nA（10分钟）：保留原预测，抄40、60、80、120、160 cm五组静态记录；算两组距离加倍的力大小比及F·r²，解释原判断。新条件+1 μC、−4 μC在0.3/0.6 m，求力大小、比值及两体方向。\nB（10分钟）：抄−4、−2、0、2、4 μC五组；画F₁x、F₂x及零值，区分大小与分量、不同对象上的牛三力与同体平衡。新条件+1 μC、−3 μC、0.3 m，求两分量，说明夹具外力未画。\n模型边界：真空静止理想点电荷；球心等效须分布保持球对称且互不重叠；相邻金属球可能极化，半径R中心距3R不可直接套用。\n拓展：等边边长0.5 m、三个同正2 μC，分别画对一个顶点的两力（夹角60°）并求合力；不可把不同对象的作用反作用抵消。扭秤扭转平衡用于比较静电力；相同绝缘金属球接触后分开足够远才作等分近似。原子Fe/Fg只作量级比较，不推定经典电子轨道。\n纸笔完成与因果解释请由教师核验；下载或记下任务不代表完成。\n';}
 function paper(id,done){const b=box('同节纸笔 · '+(id.startsWith('a-')?'A 10分钟':'B 10分钟'));para(b,'请在本节课完成本段10分钟纸笔任务；A+B合计20分钟。抄录本段五组，回看原预测并完成新条件受力图。');para(b,'下载或记下任务只留痕；离屏完成与解释质量由教师核验。','ch39-small');button(b,'下载本节纸笔任务',()=>{download('ch39-paper-tasks.txt','text/plain;charset=utf-8',paperTasks());log('paper-download',{id,completionVerified:false});},'ch39-paper-download');button(b,'已记下同节任务，继续',()=>{state.learning[id]={minutes:10,taskRecorded:true,completionVerified:false};log('paper-task-recorded',{id,minutes:10,completionVerified:false});finishGate(id,done);},'ch39-paper-next');exports(b);}
 function runGate(id){const mode=modeOf(id);state.gate=id;if(id.endsWith('predict'))return staticStage(mode==='distance'?'A · 先写预测':'B · 先写预测',mode==='distance'?['固定 q₁=+2 μC，q₂=+3 μC','两处位置由外部夹具固定','只改变中心距，比较不同静态设置','中心距变为两倍时，请预测力大小变化']:['左体 q₁=+2 μC，右体 q₂=+4 μC','两处位置由外部夹具固定，中心距0.6 m','哪个电荷所受静电力更大？','先写预测与理由，随后改变右侧电荷量']);if(id.endsWith('fixed'))return staticStage('控制变量 · 先核对模型',[mode==='distance'?'唯一变量：中心距 r / cm':'唯一变量：右侧电荷 q₂ / μC','真空、静止、外部固定的理想点电荷','每个设置是独立静态快照','约2秒只是观察确认，不是物理时间']);if(id.endsWith('transfer'))return staticStage('迁移 · 先独立计算新条件',id.startsWith('a-')?['新条件：q₁=+1 μC，q₂=−4 μC','分别取 r=0.3 m 与0.6 m','求两次力大小（N），纸写比值与方向','公共控参保持原设置；本题独立纸笔计算']:['新条件：左体q₁=+1 μC，右体q₂=−3 μC','r=0.3 m；向右为+x','分别求 F₁x 与 F₂x（N）','纸写受力对象；位置由外部固定']);if(id.endsWith('paper'))return staticStage('同节纸笔 · 把证据带回纸上',['本段10分钟；A+B共20分钟','抄五组完整静态记录，保留原预测','解释比值、方向、受力对象与模型边界','软件只记录任务，离屏完成由教师核验']);return stage(mode,latestModel(mode),id.endsWith('rebuild2')||!!state.complete[(mode==='distance'?'a':'b')+'-rebuild1']);}
 function askGate(id,done){if(id.endsWith('predict'))predict(id,done);else if(id.endsWith('fixed'))fixed(id,done);else if(id.endsWith('observe'))observe(id,done);else if(id.includes('rebuild'))rebuild(id,done);else if(id.endsWith('transfer'))transfer(id,done);else paper(id,done);}
 function guardStep(target){if(state.teacher)return target;for(let i=1;i<target;i++){const beat=root.CH39_BEATS&&root.CH39_BEATS[i];if(beat&&beat.gate&&!state.complete[beat.id])return i;}return target;}
 const examples={
  superposition:['静态叠加 · 三个固定点电荷','等边边长0.5 m，三个同正电荷各2 μC','对一个顶点：两力各0.144 N，夹角60°','合力 √3×0.144 ≈ 0.249415 N','沿相对边垂直平分线向外；不是不同体牛三力抵消','第三电荷不改变既定固定点电荷的成对库仑力'],
  torsion:['扭秤与接触 · 静态模型边界','扭秤通过扭转平衡比较静电力','接触等分：完全相同金属球，与外界绝缘','分开足够远后才使用等分电荷近似','本交互不求接触过程、电荷交换或导体极化'],
  atom:['原子量级 · 静态比较','r=5.3×10⁻¹¹ m，e≈1.6×10⁻¹⁹ C','k≈9.0×10⁹；G≈6.67×10⁻¹¹（SI）','m_p≈1.67×10⁻²⁷ kg；m_e≈9.1×10⁻³¹ kg','Fe≈8.2×10⁻⁸ N，Fg≈3.6×10⁻⁴⁷ N','Fe/Fg≈2.3×10³⁹；仅比较量级','不推定经典确定电子轨道或所有宏观重力可忽略']
 };
 function showExample(key){if(state.view&&state.view.p)state.view.p.remove();const rows=examples[key];const p=staticStage(rows[0],rows.slice(1));if(key==='superposition'){const g=svg('g',{'data-role':'superposition-static'},p),top=[530,660],left=[450,660+80*Math.sqrt(3)],right=[610,660+80*Math.sqrt(3)];[[top,left],[left,right],[right,top]].forEach(pair=>line(g,pair[0][0],pair[0][1],pair[1][0],pair[1][1],'#b9b6aa'));[top,left,right].forEach(([x,y])=>svg('circle',{cx:x,cy:y,r:9,fill:C.two},g));function staticArrow(x,y,color){const dx=x-530,dy=y-660,n=Math.hypot(dx,dy),ux=dx/n,uy=dy/n;line(g,530,660,x,y,color);svg('path',{d:'M'+x+','+y+' L'+(x-10*ux-5*uy)+','+(y-10*uy+5*ux)+' L'+(x-10*ux+5*uy)+','+(y-10*uy-5*ux)+' Z',fill:color},g);}[[500,660-30*Math.sqrt(3)],[560,660-30*Math.sqrt(3)]].forEach(([x,y])=>staticArrow(x,y,C.one));staticArrow(530,660-60*Math.sqrt(3),C.green);txt(g,650,670,'顶点电荷的两力与合力',18);txt(g,650,703,'静态纸笔示意；未接入两控实验',16,C.dim);}log('static-example',{key});return p;}
 function media(id,m){
  const lines={intro:['两处固定位置，两个待比较的静态设置','先预测并写理由，再改变唯一参数','每段完成五组记录，用证据回看原判断','随后完成新条件迁移与同节纸笔'],law:['F_abs = k|q₁q₂|/r²；r 用 m，q 用 C','k≈9.0×10⁹ N·m²/C²；1 μC=10⁻⁶ C','同种相斥，异种相吸；大小与分量分开','真空、静止理想点电荷，重合位置排除'],sphere:['真空、静止理想点电荷；尺寸要相对距离判断','孤立球对称分布：球外可等效为中心点','两球须保持球对称分布、互不重叠','邻近真实金属球会极化，不能无条件球心等效','半径R、中心距3R：不能直接套两个中心点公式'],q1:['保持两个点电荷的电荷量不变','中心距变为原来的两倍','请独立作答，并写下判断依据'],direction:['同种相斥，异种相吸','左体的F₁x、右体的F₂x等大反向','两个力作用在不同物体上，不是同体平衡','固定夹具的外力未画；静止不代表静电力为零'],q2:['左侧点电荷为正，右侧点电荷为负','只给电荷正负条件','请独立判断相互作用，不预画力箭头'],ratio:['F′/F = |q₁′q₂′| / |q₁q₂| × (r/r′)²','两电荷量分别变2、3倍，距离不变：6倍','若中心距也变2倍：6/4=1.5倍','方向由正负判断；质量不进入库仑力公式'],methodcard:LESSON23.workedExample,review:['① 用两组记录比较距离加倍的力大小','② q₂正负跨零，区分大小与有符号分量','③ 两体等大反向，为什么不能说同体平衡？','④ 球心等效须有条件，不泛化邻近金属球'],wrap:['① 真空静止理想点电荷：F_abs=k|q₁q₂|/r²','② 电荷固定：力大小与距离平方成反比','③ 两体静电力等大反向，作用在不同对象','④ 球心等效有条件，邻近金属球可能极化'],final1:['原有五道完整练习','先独立作答，再查看反馈','本组p-5局部约定：','球对称分布保持、互不重叠；不泛指邻近真实金属球'],finish:['保留预测、五组静态记录与两问重构','同节完成纸笔A 10分钟+B 10分钟','下载或记录任务不代表已经完成','因果解释与离屏完成由教师核验']};
  const marks={intro:['title','title','title','title'],law:['go','combine','combine','combine'],sphere:['go','force','force','force','force'],direction:['go','force','force','force'],ratio:['go','go','combine','combine'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
  staticStage(({intro:'库仑定律 · 先预测再观察',law:'库仑定律',sphere:'模型边界',q1:'快速检查一',q2:'快速检查二',direction:'受力对象与方向',ratio:'比例与静态拓展',methodcard:'例题精讲',review:'回看原预测',wrap:'四点带走',final1:'原有五题练习',finish:'屏幕探究结束'})[id],id==='intro'?[LESSON23.subtitle,...lines[id].slice(1)]:lines[id],(marks[id]||[]).map(key=>m(key)));
  if(!['q1','q2','final1'].includes(id)){const b=box(id==='ratio'?'静态教材拓展':'本节记录与教师控制');if(id==='ratio'){para(b,'以下为静态说明与纸笔，不是本两控交互的数值求解。','ch39-small');[['superposition','三电荷叠加'],['torsion','扭秤与接触边界'],['atom','原子力的量级']].forEach(([key,label])=>button(b,label,()=>showExample(key),'ch39-example-'+key));button(b,'回到比例卡',()=>{if(state.view)state.view.p.remove();staticStage('比例式',['F′/F=|q₁′q₂′|/|q₁q₂|×(r/r′)²','质量不进入库仑力公式']);},'ch39-example-back');}exports(b);}
 }
 function practiceBoundary(){
  const condition='本题的均匀带电球假定球对称分布保持、互不重叠；不泛指相邻真实金属球。';
  const apply=()=>{document.querySelectorAll('.card').forEach(card=>{if(!card.textContent.includes('两个均匀带电球之间的库仑力，距离 r 应取？')||card.querySelector('[data-ch39-p5-condition]'))return;const p=el('p','ch39-p5-condition','p-5 局部约定：'+condition);p.setAttribute('data-ch39-p5-condition','true');card.insertBefore(p,card.firstChild);});};
  const watcher=new MutationObserver(apply);watcher.observe(document.getElementById('ui'),{childList:true,subtree:true});P.cleanup.push(()=>watcher.disconnect());apply();
 }
 root.Ch39UI={state,stage,staticStage,runGate,askGate,guardStep,media,paperTasks,practiceBoundary,exportCSV:()=>K.toCSV(state.trials,JSON.stringify(state.learning)),exportLog,setTeacher(enabled){state.teacher=!!enabled;log('teacher-toggle',{enabled:state.teacher,source:'api'});}};
})(typeof window==='object'?window:globalThis);
