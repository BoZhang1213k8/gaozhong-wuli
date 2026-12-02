/* ch40: static field at P=(+0.6 m,0); small probe, fixed external source. */
(function(root){
 'use strict';
 const k=9e9;
 const scope='static external field; ideal small probe does not disturb source; P=(+0.6m,0) externally fixed; electric force only, not net force or motion';
 const summaryPolicy='latest-session-summary; not contemporaneous per trial';
 const values=Object.freeze(Array.from({length:17},(_,i)=>-4+i*.5));
 const required=Object.freeze([-4,-2,0,2,4]);
 const made=new WeakSet();
 const columns=Object.freeze(['trial','mode','control','control_unit','k_N_m2_C2','field_model','Q_C','Q_uC','r_m','probe_x_m','q_C','q_nC','Ex_N_per_C','E_abs_N_per_C','Fx_N','F_abs_N','Fx_over_q_N_per_C','quotient_defined','quotient_status','E_direction','F_direction','model_scope','summary_policy','learning_summary']);
 function settings(mode){
  if(arguments.length!==1||typeof mode!=='string'||(mode!=='probe'&&mode!=='source'))throw new TypeError('settings requires exactly one primitive mode: probe or source');
  return Object.freeze({mode,control:mode==='probe'?'q_nC':'Q_uC',unit:mode==='probe'?'nC':'μC',values,min:-4,max:4,step:.5,default:2,required});
 }
 function model(mode,control){
  if(arguments.length!==2)throw new TypeError('model requires exactly mode and control');
  const cfg=settings(mode);
  if(typeof control!=='number'||!Number.isFinite(control)||!values.includes(control))throw new RangeError('control must be a primitive finite number in the exact 17-value domain');
  const c=control===0?0:control,uniform=mode==='probe',q=uniform?c:2;
  const m=Object.freeze({mode,control:c,control_unit:cfg.unit,k_N_m2_C2:k,field_model:uniform?'uniform':'point-charge',Q_C:uniform?null:c*1e-6,Q_uC:uniform?null:c,r_m:uniform?null:.6,probe_x_m:.6,q_C:q*1e-9,q_nC:q,scope});
  made.add(m);return m;
 }
 function direction(value){return value===0?'none':value>0?'right':'left';}
 function sample(m){
  if(arguments.length!==1||!made.has(m))throw new TypeError('sample requires exactly one model created by this kernel');
  const Ex=m.mode==='probe'?2000:25000*m.control;
  const Fx=m.mode==='probe'?2e-6*m.control:5e-5*m.control;
  const defined=m.q_nC!==0;
  return Object.freeze({field_model:m.field_model,Q_C:m.Q_C,Q_uC:m.Q_uC,r_m:m.r_m,probe_x_m:m.probe_x_m,q_C:m.q_C,q_nC:m.q_nC,Ex_N_per_C:Ex,E_abs_N_per_C:Math.abs(Ex),Fx_N:Fx,F_abs_N:Math.abs(Fx),Fx_over_q_N_per_C:defined?Ex:null,quotient_defined:defined,quotient_status:defined?'defined':'undefined-at-q=0',E_direction:direction(Ex),F_direction:direction(Fx)});
 }
 function csvCell(value){
  if(value===null||value===undefined)return '';
  if(typeof value==='number'||typeof value==='boolean')return String(value);
  let text=String(value);
  if(/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-−@]/.test(text))text="'"+text;
  return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
 }
 function toCSV(trials,summary){
  if(arguments.length!==2||!Array.isArray(trials)||typeof summary!=='string')throw new TypeError('toCSV requires trials array and an unchanged summary string');
  const rows=[columns.join(',')];let n=0;
  trials.forEach(trial=>{
   if(!trial||trial.complete!==true)return;
   const m=trial.model,s=sample(m);
   const row=Object.assign({trial:++n,mode:m.mode,control:m.control,control_unit:m.control_unit,k_N_m2_C2:k},s,{model_scope:scope,summary_policy:summaryPolicy,learning_summary:summary});
   rows.push(columns.map(key=>csvCell(row[key])).join(','));
  });
  return '\uFEFF'+rows.join('\r\n')+'\r\n';
 }
 function formatForce(value){
  if(arguments.length!==1||typeof value!=='number'||!Number.isFinite(value))throw new TypeError('finite force required');
  return value===0?'0 N':value.toExponential(6)+' N';
 }
 function formatField(value){
  if(arguments.length!==1||typeof value!=='number'||!Number.isFinite(value))throw new TypeError('finite field required');
  return String(value)+' N/C';
 }
 const api=Object.freeze({model,sample,settings,toCSV,formatForce,formatField,columns,k_N_m2_C2:k,scope,summaryPolicy});
 root.Ch40Lab=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
/* CH40_KERNEL_END */
(function(root){
 'use strict';
 if(typeof document!=='object')return;
 const K=root.Ch40Lab,C={field:'#2f6fd0',force:'#c8402f',green:'#1f8a5f',ink:'#1f2427',dim:'#68706f'};
 const state={teacher:false,locked:false,hideExplanations:false,showFieldVectors:false,showForceVectors:false,complete:{},trials:[],log:[],learning:{},view:null,running:false,gate:null};
 function log(action,detail){state.log.push({sequence:state.log.length+1,wallClockISO:new Date().toISOString(),action,detail});}
 function svg(tag,attrs,parent,value){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(value!==undefined)e.textContent=value;if(parent)parent.appendChild(e);return e;}
 function txt(p,x,y,value,size=23,color=C.ink){return svg('text',{x,y,'font-size':size,'font-family':'PingFang SC, sans-serif',fill:color},p,value);}
 function line(p,x1,y1,x2,y2,color=C.dim,attrs={}){return svg('line',Object.assign({x1,y1,x2,y2,stroke:color,'stroke-width':2},attrs),p);}
 function set(e,k,v){e.setAttribute(k,v);}
 function explain(e){set(e,'data-ch40-explanation','true');return e;}
 function base(title,sub){const p=panel(0);set(p,'data-ch40-panel','true');txt(p,85,65,title,33);txt(p,85,105,sub,17,C.dim);return p;}
 function staticStage(title,rows,marks){const p=base(title,'静态电场探究 · 同节纸笔 A 10分钟 + B 10分钟 = 20分钟');rows.forEach((s,i)=>{const e=explain(txt(p,110,185+i*65,s,23,i===0?C.field:C.ink));if(marks&&marks[i]!==undefined){put(e,{o:0});show(e,marks[i],.3);}});state.view={p};applyTeacher();return p;}
 function modeOf(id){return id.startsWith('a-')?'probe':'source';}
 function latestModel(mode){for(let i=state.trials.length-1;i>=0;i--)if(state.trials[i].complete&&state.trials[i].model.mode===mode)return state.trials[i].model;return K.model(mode,K.settings(mode).default);}
 function stage(mode,m=latestModel(mode),formula=false){
  const probe=mode==='probe',p=base(probe?'A · 改变试探电荷 q':'B · 改变点源电荷 Q','外源保持；理想小试探电荷忽略扰动；位置由夹具固定，只求电场力。');
  const scaleE=probe?.08:.002,scaleF=probe?2e7:1e6;
  const g=svg('g',{'data-ch40-stage':'field','data-mode':mode,'data-position-px-per-m':500,'data-field-px-per-N-per-C':scaleE,'data-force-px-per-N':scaleF},p);
  line(g,140,275,985,275,'#c6c5bd',{'stroke-dasharray':'5 5'});txt(g,905,255,'+x 向右',18,C.dim);
  const sourceBody=svg('circle',{cx:260,cy:275,r:15,fill:'#fffef9',stroke:C.green,'stroke-width':2,'data-role':'source-body',display:probe?'none':'inline'},g);
  const sourceLabel=txt(g,120,170,'',20,C.green),sourceSign=txt(g,253,282,'',22,C.green);set(sourceSign,'data-role','source-sign');set(sourceSign,'display',probe?'none':'inline');
  svg('circle',{cx:560,cy:275,r:9,fill:'#fffef9',stroke:C.ink,'stroke-width':2},g);
  line(g,560,284,560,303);line(g,543,303,577,303);line(g,543,308,577,308);
  txt(g,510,170,'P=(+0.6 m, 0)',20);const probeLabel=txt(g,110,370,'',19);
  txt(g,110,405,'E 与 F 是同一 P 的分行矢量示意，不代表两个位置。',18,C.dim);
  txt(g,110,432,'E 比例 '+scaleE+' px/(N/C)；F 比例 '+scaleF+' px/N；两种量不比箭长。',17,C.dim);
  const vector=(kind,y,color)=>{const a=svg('g',{'data-ch40-vector':kind,'data-quantity':kind==='field'?'Ex_N_per_C':'Fx_N'},g);const shaft=line(a,560,y,560,y,color,{'stroke-width':4,'data-role':'shaft'}),head=svg('path',{fill:color,'data-role':'head'},a),label=txt(a,805,y+6,kind==='field'?'E（N/C）':'F（N）',19,color);set(label,'data-role','vector-label');return {a,shaft,head,label,y};};
  const fieldVector=vector('field',220,C.field),forceVector=vector('force',320,C.force);
  const fieldRead=txt(g,110,462,'',20,C.field);set(fieldRead,'data-role','field-readout');
  const forceRead=txt(g,110,490,'',20,C.force);set(forceRead,'data-role','force-readout');
  const quotient=txt(g,110,835,'',19,C.green);set(quotient,'data-role','quotient-readout');
  const equation=explain(txt(g,110,865,probe?'带符号 Ex=Fx/q（q≠0）；Fx=qEx；大小 E_abs=|Ex|':'局部点源：Ex=kQ/r²；E_abs=k|Q|/r²；r=0.6 m>0',18,C.green));set(equation,'data-ch40-formula','true');equation.hidden=!formula;
  function plot(key,x0,x1,min,max,color){
   const pg=svg('g',{'data-ch40-plot':key,'data-unit':key==='Ex_N_per_C'?'N/C':'N','data-y-min':min,'data-y-max':max,'data-y-top':570,'data-y-bottom':735,'data-x-min':-4,'data-x-max':4,'data-x-left':x0,'data-x-right':x1},p);
   const x=c=>x0+(c+4)/8*(x1-x0),y=v=>735-(v-min)/(max-min)*165;
   txt(pg,x0-45,520,key==='Ex_N_per_C'?'有符号 Ex / (N/C)':'有符号 Fx / N',20,color);
   [min,0,max].forEach(v=>{line(pg,x0,y(v),x1,y(v),'#d8d6cd',{'stroke-width':1});const t=txt(pg,x0-10,y(v)+5,v===0?'0':key==='Fx_N'?v.toExponential(1):String(v),15,C.dim);set(t,'text-anchor','end');});
   line(pg,x0,570,x0,735);line(pg,x0,735,x1,735);
   [-4,-2,0,2,4].forEach(v=>{line(pg,x(v),735,x(v),742);const t=txt(pg,x(v),762,String(v),16,C.dim);set(t,'text-anchor','middle');});
   const axis=txt(pg,(x0+x1)/2,787,probe?'q / nC':'Q / μC',18);set(axis,'text-anchor','middle');
   txt(pg,x0,808,key==='Ex_N_per_C'?'蓝线：Ex，单位 N/C':'红线：Fx，单位 N',16,color);
   const points=K.settings(mode).values.map(c=>K.sample(K.model(mode,c)));
   svg('path',{'data-role':'plot-line','data-quantity':key,d:points.map((s,i)=>(i?'L':'M')+x(K.settings(mode).values[i])+','+y(s[key])).join(' '),fill:'none',stroke:color,'stroke-width':3},pg);
   const marker=svg('circle',{'data-role':'plot-marker','data-quantity':key,r:5,fill:color,stroke:'#fff','stroke-width':2},pg);
   return {key,pg,marker,x,y,min,max};
  }
  const plots=[plot('Ex_N_per_C',170,485,probe?-2500:-100000,probe?2500:100000,C.field),plot('Fx_N',670,985,probe?-8e-6:-.0002,probe?8e-6:.0002,C.force)];
  txt(p,110,548,'17个理想设置的参考线；圆点为当前设置；不是时间曲线或实验测量。',17,C.dim);
  let current=m;
  function update(mm){
   if(mm.mode!==mode)throw new TypeError('view mode is fixed');
   const s=K.sample(mm);current=mm;Object.entries(s).forEach(([key,value])=>{g.dataset[key]=String(value);});
   sourceLabel.textContent=probe?'给定匀强外场（无等效点源 Q）':'固定原点点源 Q='+s.Q_uC+' μC';sourceSign.textContent=probe?'场':s.Q_uC>0?'+':s.Q_uC<0?'−':'0';
   probeLabel.textContent=probe&&s.q_nC===0?'未放试探电荷，仅保留位置 P':'理想小试探电荷 q='+s.q_nC+' nC；在 P 固定';
   [[fieldVector,s.Ex_N_per_C,scaleE],[forceVector,s.Fx_N,scaleF]].forEach(([v,value,scale])=>{const end=560+value*scale,dir=value>0?1:-1,h=Math.min(9,Math.abs(end-560)*.4);set(v.a,'data-value',value);set(v.a,'data-unit',v===fieldVector?'N/C':'N');set(v.a,'data-origin-x',560);set(v.a,'data-origin-y',v.y);set(v.a,'data-end-x',end);set(v.a,'data-end-y',v.y);set(v.a,'data-direction',v===fieldVector?s.E_direction:s.F_direction);set(v.shaft,'x1',560);set(v.shaft,'x2',end);set(v.head,'d','M'+end+','+v.y+' L'+(end-dir*h)+','+(v.y-h*.55)+' L'+(end-dir*h)+','+(v.y+h*.55)+' Z');});
   fieldRead.textContent='Ex = '+K.formatField(s.Ex_N_per_C)+'；E_abs = '+K.formatField(s.E_abs_N_per_C)+'；'+({left:'向左',right:'向右',none:'无方向'})[s.E_direction];
   forceRead.textContent='Fx = '+K.formatForce(s.Fx_N)+'；F_abs = '+K.formatForce(s.F_abs_N)+'；'+({left:'向左',right:'向右',none:'无方向'})[s.F_direction];
   set(fieldRead,'data-value',s.Ex_N_per_C);set(fieldRead,'data-abs',s.E_abs_N_per_C);set(fieldRead,'data-unit','N/C');set(fieldRead,'data-direction',s.E_direction);
   set(forceRead,'data-value',s.Fx_N);set(forceRead,'data-abs',s.F_abs_N);set(forceRead,'data-unit','N');set(forceRead,'data-direction',s.F_direction);
   quotient.textContent=s.quotient_defined?'Fx/q = '+K.formatField(s.Fx_over_q_N_per_C)+'（带符号；q≠0，比值有定义）':'q=0：Fx/q 未定义（null），不能做 0/0；外源仍给定 Ex=2000 N/C';
   set(quotient,'data-value',s.Fx_over_q_N_per_C===null?'null':s.Fx_over_q_N_per_C);set(quotient,'data-defined',s.quotient_defined);set(quotient,'data-status',s.quotient_status);set(quotient,'data-unit','N/C');
   plots.forEach(t=>{set(t.marker,'cx',t.x(mm.control));set(t.marker,'cy',t.y(s[t.key]));set(t.marker,'data-value',s[t.key]);set(t.marker,'data-control',mm.control);});applyTeacher();return s;
  }
  state.view={p,g,update,fieldVector,forceVector,fieldRead,forceRead,quotient,plots,get model(){return current;}};update(m);return state.view;
 }
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
 function box(title){const b=el('section','ch40-control');b.setAttribute('aria-label',title);b.appendChild(el('h2','',title));document.getElementById('ui').appendChild(b);return b;}
 function para(b,value,cls=''){const e=el('p',cls,value);b.appendChild(e);return e;}
 function button(b,label,fn,id){const e=el('button','ch40-button',label);e.type='button';if(id){e.id=id;e.dataset.action=id.slice(5);}e.addEventListener('click',fn);b.appendChild(e);return e;}
 function field(b,label,value='',id){const l=el('label','',label),a=el('textarea');a.rows=2;a.value=value;a.setAttribute('aria-label',label);if(id)a.id=id;l.appendChild(a);b.appendChild(l);return a;}
 function finishGate(id,done){state.complete[id]=true;log('gate-complete',{id});done();}
 function applyTeacher(){document.querySelectorAll('[data-ch40-explanation],[data-ch40-formula]').forEach(e=>{e.style.display=state.hideExplanations||e.hidden?'none':'';});document.querySelectorAll('[data-ch40-vector]').forEach(e=>{const visible=e.getAttribute('data-ch40-vector')==='field'?state.showFieldVectors:state.showForceVectors;set(e,'display',visible&&Number(e.getAttribute('data-value'))!==0?'inline':'none');});const c=document.getElementById('ch40-control');if(c)c.disabled=state.locked||state.running;}
 function teacher(b){[['showFieldVectors','显示场强矢量 E（杆、头与标签）','ch40-show-field-vectors'],['showForceVectors','显示力矢量 F（杆、头与标签）','ch40-show-force-vectors'],['teacher','教师模式：允许跳转，不代作答'],['locked','教师锁定唯一参数'],['hideExplanations','教师隐藏解释 / 方程']].forEach(([key,label,id])=>{const l=el('label','ch40-teacher'),c=el('input');c.type='checkbox';c.checked=state[key];c.dataset.role=key;if(id)c.id=id;l.appendChild(c);l.appendChild(document.createTextNode(label));b.appendChild(l);c.addEventListener('change',()=>{state[key]=c.checked;log('display-or-teacher-control',{key,enabled:c.checked});applyTeacher();});});applyTeacher();}
 function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function exportLog(){return JSON.stringify({scope:'session only; wallClockISO is log metadata, not physical time',summary_policy:K.summaryPolicy,learning:state.learning,trials:state.trials,log:state.log},null,2);}
 function exports(b){const csv=button(b,'导出完整试次 CSV',()=>{download('ch40-complete-trials.csv','text/csv;charset=utf-8',K.toCSV(state.trials,JSON.stringify(state.learning)));log('export-csv',{rows:state.trials.length,summary_policy:K.summaryPolicy});},'ch40-export-csv');csv.disabled=!state.trials.length;button(b,'导出学习日志 JSON',()=>download('ch40-learning-log.json','application/json',exportLog()),'ch40-export-log');para(b,'CSV 每完整静态设置一行；附最新会话摘要，并非当时作答。JSON 保留原文与错误尝试。','ch40-small');teacher(b);return csv;}
 function records(b,mode){const wrap=el('div','ch40-table-scroll'),t=el('table','ch40-records');t.dataset.role='records';t.appendChild(el('caption','','本段全部完整静态试次（保留重复）'));const h=el('tr');['#',mode==='probe'?'q/nC':'Q/μC','Ex/N/C','E_abs/N/C','Fx/N','F_abs/N','Fx/q/N/C'].forEach(s=>h.appendChild(el('th','',s)));t.appendChild(h);state.trials.forEach((trial,i)=>{if(!trial.complete||trial.model.mode!==mode)return;const s=K.sample(trial.model),row=el('tr');[i+1,trial.model.control,s.Ex_N_per_C,s.E_abs_N_per_C,s.Fx_N,s.F_abs_N,s.Fx_over_q_N_per_C===null?'未定义':s.Fx_over_q_N_per_C].forEach(v=>row.appendChild(el('td','',String(v))));t.appendChild(row);});wrap.appendChild(t);b.appendChild(wrap);return wrap;}
 function predict(id,done){const probe=modeOf(id)==='probe',b=box(probe?'A · 先独立预测':'B · 先独立预测');para(b,probe?'同一点 P，把试探电荷从 +2 改为 +4 nC，场强是否随它变化？':'点源电荷由正换成等量负，P 不变。场强方向会怎样？会不会与试探电荷正负混淆？');const select=el('select');select.id='ch40-prediction';select.setAttribute('aria-label','预测选择');['请选择',...(probe?['场强加倍','场强不变','场强减半','暂不能判断']:['场强方向反转','场强方向不变','要看试探电荷正负','暂不能判断'])].forEach((s,i)=>{const o=el('option','',s);o.value=String(i);select.appendChild(o);});b.appendChild(select);const old=state.learning[id];if(old)select.value=String(old.option);const reason=field(b,'写出理由，保留原想法',old?old.reason:'','ch40-predict-reason'),msg=para(b,'教师请至少留 30 秒独立思考；软件不强制倒计时。','ch40-small');button(b,'保存预测并继续',()=>{if(select.value==='0'||!reason.value.trim()){msg.textContent='请选择并写下理由；非空仅表示留痕。';return;}if(!state.learning['a-predict']){state.showFieldVectors=true;state.showForceVectors=true;}state.learning[id]={option:Number(select.value),prediction:select.options[select.selectedIndex].textContent,reason:reason.value,causalExplanationVerified:false};log('prediction',{id,...state.learning[id]});finishGate(id,done);},'ch40-predict-save');exports(b);}
 function fixed(id,done){const probe=modeOf(id)==='probe',b=box('固定条件与唯一变量');para(b,probe?'唯一变量 q_nC：−4…+4 nC，步长0.5，共17值。给定 Ex=+2000 N/C；P=(+0.6m,0)。无点源等效 Q，Q 与 r 均为 null。':'唯一变量 Q_uC：−4…+4 μC，步长0.5，共17值。点源固定原点，P 在源右0.6m；q_probe=+2 nC；k≈9×10⁹。');para(b,'外部场源保持，试探电荷理想且很小，忽略它对原场的扰动。夹具固定位置；只显示场强及电场力，不把电场力称作合力，不求放手运动。');para(b,probe?'q=0 表示未放试探电荷，仅保留 P；不是可极化中性导体。':'Q=0 表示本点源模型没有源电荷，不是 A 的 q=0 情形。');para(b,'约2秒是观察确认的界面等待，不是物理时间；每完整设置只记一行。');button(b,'确认唯一变量，进入观察',()=>finishGate(id,done),'ch40-fixed-next');exports(b);}
 function observe(id,done){
  const mode=modeOf(id),cfg=K.settings(mode),b=box('五组完整静态观察'),l=el('label','',mode==='probe'?'试探电荷 q / nC':'点源电荷 Q / μC'),control=el('input');Object.assign(control,{type:'range',min:String(cfg.min),max:String(cfg.max),step:String(cfg.step),value:String(latestModel(mode).control),id:'ch40-control'});control.setAttribute('aria-label',l.textContent);control.dataset.role='control';l.appendChild(control);b.appendChild(l);
  const info=para(b,''),status=para(b,'选好设置后，点击观察并确认。'),need=para(b,'');status.setAttribute('aria-live','polite');status.dataset.role='observation-status';let table=records(b,mode),m=K.model(mode,Number(control.value)),timer=null,token=0;const view=state.view;
  function refresh(){const have=new Set(state.trials.filter(t=>t.complete&&t.model.mode===mode).map(t=>t.model.control));info.textContent=cfg.control+' = '+m.control+' '+cfg.unit;need.textContent='必测：'+cfg.required.map(v=>(have.has(v)?'✓ ':'□ ')+v).join(' / ');table.remove();table=records(b,mode);next.disabled=!cfg.required.every(v=>have.has(v));run.disabled=state.running;replay.disabled=state.running||!state.trials.some(t=>t.complete&&t.model.mode===mode);csv.disabled=!state.trials.length;applyTeacher();}
  function cancel(){token++;if(timer!==null)clearTimeout(timer);timer=null;state.running=false;}
  const run=button(b,'观察并确认此设置（约2秒）',()=>{if(state.running)return;state.running=true;const mine=++token,gen=P.gen,trialModel=m;log('trial-start',{mode,control:m.control});status.textContent='保持本静态设置，等待观察确认；不是物理时间。';view.update(m);refresh();timer=setTimeout(()=>{if(token!==mine||P.gen!==gen)return;timer=null;state.running=false;state.trials.push({model:trialModel,complete:true});log('trial-complete',{mode,control:trialModel.control,rows:1});status.textContent='已记录一行完整静态试次；可重复 +2 比较。';refresh();},2000);},'ch40-run');
  button(b,'重置 / 取消当前观察',()=>{cancel();view.update(m);status.textContent='未完成观察已取消；已完成记录保留。';log('observation-reset',{mode,control:m.control});refresh();},'ch40-reset');
  const replay=button(b,'回看最近完整试次',()=>{if(state.running)return;m=latestModel(mode);control.value=String(m.control);view.update(m);status.textContent='回看最近完整快照，不追加试次。';log('trial-replay',{mode,control:m.control});refresh();},'ch40-replay');
  const next=button(b,'五组齐备，进入重构',()=>finishGate(id,done),'ch40-observe-next'),csv=exports(b);
  para(b,'五个指定设置均须完整确认；再重复 +2，检查重复记录。回看、改参数、取消和跳转均不增加行数。','ch40-small');
  control.addEventListener('input',()=>{cancel();m=K.model(mode,Number(control.value));view.update(m);status.textContent='参数已改变，尚未完整确认。';log('parameter-change',{mode,control:m.control});refresh();});P.cleanup.push(cancel);refresh();
 }
 const rebuilds={
  'a-rebuild1':['比较五组的 Fx/q；q 变号时，Ex 与 Fx 的符号分别怎样？','非零 q 要带符号相除；引用至少正、负两组，不把大小 E_abs 写负。'],
  'a-rebuild2':['q=0 测不到比值，是否就说明原场为零？引用五组修正原预测。','q=0 比值 null/未定义，力为零；给定外场 Ex=+2000 N/C 仍在。'],
  'b-rebuild1':['比较 A 的 q=0 与 B 的 Q=0：场、力、比值各是什么？','A 无试探电荷时原场仍在；B 无点源时场与力为零，q_probe≠0，比值合法为0。'],
  'b-rebuild2':['用五组区分 Ex 与 E_abs，场源 Q 变号怎样决定方向？如何修正原预测？','本点源且 P 在源右：Ex=kQ/r²；大小 E_abs=k|Q|/r²≥0。场由场源与位置决定。']
 };
 function rebuild(id,done){const b=box(id.endsWith('1')?'重构 · 第一追问':'重构 · 第二追问');para(b,rebuilds[id][0]);explain(para(b,rebuilds[id][1],'ch40-small'));records(b,modeOf(id));const old=state.learning[id.startsWith('a-')?'a-predict':'b-predict'];if(old)explain(para(b,'原预测：'+old.prediction+'；原理由：'+old.reason,'ch40-original'));const a=field(b,'引用记录，解释保留或修正的原因',state.learning[id]||'','ch40-rebuild-reason'),msg=para(b,'非空仅表示记录；因果解释由教师核验。','ch40-small');button(b,'保存解释并继续',()=>{if(!a.value.trim()){msg.textContent='请写解释与记录依据。';return;}state.learning[id]=a.value;log('reconstruction',{id,text:a.value,causalExplanationVerified:false});finishGate(id,done);},'ch40-rebuild-save');exports(b);}
 function transfer(id,done){const probe=modeOf(id)==='probe',b=box('新条件迁移 · 数值与理由');para(b,probe?'独立新条件：Ex=−3000 N/C；依次放入 q=+2 nC、−2 nC。求两次 Fx（N），说明 E 与 F 的方向。':'独立新条件：Q=−1 μC，r=0.3m，q=+3nC；P 在源右。求 Ex（N/C）、Fx（N），并区分大小与方向。');const old=state.learning[id],inputs=(probe?['q=+2 nC 时 Fx / N','q=−2 nC 时 Fx / N']:['Ex / (N/C)','Fx / N']).map((label,index)=>{const l=el('label','',label),v=el('input');v.type='text';v.inputMode='decimal';v.id='ch40-transfer-'+(index+1);v.setAttribute('aria-label',label);if(old)v.value=old.raw[index];l.appendChild(v);b.appendChild(l);return v;});const reason=field(b,probe?'用带符号 F=qE 说明方向与量级':'说明源电荷符号、距离平方、大小与方向',old?old.reason:'','ch40-transfer-reason'),msg=para(b,'可输入科学计数法。错误尝试保留；公共实验参数域保持原样。','ch40-small');button(b,'检查迁移并继续',()=>{const raw=inputs.map(v=>v.value),expected=probe?[-6e-6,6e-6]:[-100000,-.0003],numbers=raw.map(v=>Number(v.replace(/−/g,'-'))),numeric=raw.every(v=>v.trim()!=='')&&numbers.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=Math.max(1e-14,1e-12*Math.abs(expected[i]))),attempt={id,raw,reason:reason.value,numericalCorrect:numeric,textRecorded:!!reason.value.trim(),causalExplanationVerified:false};state.learning[id]=attempt;log('transfer-attempt',attempt);if(!numeric||!reason.value.trim()){msg.textContent='请核对 nC/μC→C、距离平方、带符号分量，并写理由。';return;}finishGate(id,done);},'ch40-transfer-check');exports(b);}
 function paperTasks(){return '第9.3节 电场 电场强度 · 同节纸笔20分钟\nA（10分钟）：保留+2→+4nC的原预测。抄−4、−2、0、+2、+4nC五组及重复+2记录，画Ex-q与Fx-q两张图并分别标N/C和N。逐组算非零q的Fx/q；解释q变号和q0比值未定义是否说明原场0。新条件Ex=−3000N/C，q=±2nC求Fx，分别画同一点场与力，带符号检验F=qE及量级。\nB（10分钟）：保留正源变等量负源的原预测。抄−4、−2、0、+2、+4μC五组及重复+2，分图画Ex-Q与Fx-Q。区分Ex与E_abs，比较A q0和B Q0的场、力、比值；用五组证据修正理由。新条件Q=−1μC、r=.3m、q=+3nC，P在源右，求Ex和Fx，写大小、方向与单位。\n静态补充：两个等量同正源位于±.3m，中点合场0但有场源。垂直分量300/400N/C合500N/C，负2nC电荷受力反向、大小1e−6N。场线是假想线、切线示方向；同图疏密才能比强弱，不是轨迹。匀强场处处大小方向同；平行板只在板内非边缘近似。球外中心等效须保持球对称，不能推广球内或邻近极化导体。\n每次是完整静态设置；约2秒不是物理时间。很小试探电荷忽略扰动，位置外部固定，不求合力或放手运动。下载/记录任务不代表已完成；因果解释与离屏纸笔由教师核验。\n';}
 function paper(id,done){const b=box('同节纸笔 · '+(modeOf(id)==='probe'?'A 10分钟':'B 10分钟'));para(b,'本段10分钟，同节A+B共20分钟。抄五组与重复试次，保留预测，写两问证据重构及新条件计算。');para(b,'下载或记下只表示留痕，离屏完成与解释质量由教师核验。','ch40-small');button(b,'下载本节纸笔任务',()=>{download('ch40-paper-tasks.txt','text/plain;charset=utf-8',paperTasks());log('paper-download',{id,completionVerified:false});},'ch40-paper-download');button(b,'已记下同节任务，继续',()=>{state.learning[id]={minutes:10,taskRecorded:true,completionVerified:false};log('paper-task-recorded',{id,minutes:10,completionVerified:false});finishGate(id,done);},'ch40-paper-next');exports(b);}
 function runGate(id){state.gate=id;const probe=modeOf(id)==='probe';if(id.endsWith('predict'))return staticStage(probe?'A · 先预测再观察':'B · 先预测再观察',probe?['同一点 P，试探电荷由 +2 改成 +4 nC','你预测场强怎样变化？','先写选择与理由，随后用五组设置检验','教师请留至少30秒独立思考']:['点源由正电荷变为等量负电荷，P 不变','场强方向怎样改变？','这与试探电荷正负有何区别？','先写理由，再用五组证据检查']);if(id.endsWith('fixed'))return staticStage('模型与控制变量',[probe?'给定匀强外场 Ex=+2000 N/C；唯一变量 q/nC':'原点固定点源，唯一变量 Q/μC；q_probe=+2 nC','P 固定在 (+0.6 m,0)，很小试探电荷忽略扰动','各设置是静态快照；只显示电场强度与电场力','约2秒仅界面观察确认，不是物理时间']);if(id.endsWith('transfer'))return staticStage('迁移 · 独立新条件',probe?['Ex=−3000 N/C；q 分别为 +2 nC、−2 nC','求两次带符号 Fx（N）','两次场强方向是什么？电场力方向呢？','写 F=qE，检查单位换算与数量级']:['Q=−1 μC，r=0.3 m，q=+3 nC','P 在点源右侧；向右为 +x','求 Ex（N/C）和 Fx（N）','分别说明分量、大小与方向']);if(id.endsWith('paper'))return staticStage('同节纸笔 · 本段10分钟',['A+B同节共20分钟','抄五组完整静态记录及重复试次','保留预测，用两问证据重构，再做迁移','软件仅记录任务，完成由教师核验']);return stage(probe?'probe':'source',latestModel(probe?'probe':'source'),id.endsWith('rebuild2'));}
 function askGate(id,done){if(id.endsWith('predict'))predict(id,done);else if(id.endsWith('fixed'))fixed(id,done);else if(id.endsWith('observe'))observe(id,done);else if(id.includes('rebuild'))rebuild(id,done);else if(id.endsWith('transfer'))transfer(id,done);else paper(id,done);}
 function guardStep(target){if(state.teacher)return target;for(let i=0;i<target;i++){const beat=root.CH40_BEATS&&root.CH40_BEATS[i];if(beat&&beat.gate&&!state.complete[beat.id])return i;}return target;}
 const examples={midpoint:['静态叠加 · 中点抵消',['等量同正源分别固定在 x=−0.3m 与 +0.3m','中点 P=0：两场等大反向，合 E=0','合场为零不表示没有场源','只讨论给定源的静态场；不冒公共API新增模式']],components:['静态叠加 · 垂直分量',['Ex=+300 N/C，Ey=+400 N/C','E_abs=√(300²+400²)=500 N/C','q=−2 nC：F_abs=1×10⁻⁶ N，方向与合场相反','场与力使用不同单位与比例，不能比箭长']],lines:['场线与模型边界',['电场线是假想线：切线示场强方向，不是粒子轨迹','正源向外，负源向内；仅同图疏密比较强弱','本示意线数固定，不能跨 Q 图用线数定量比较','匀强电场处处大小、方向同，示意为平行等距线','平行板：板内且远离边缘时近似匀强','球对称分布保持时，球外等效中心点源','不能推广球内或相邻极化导体；本模型不求极化']]};
 function arrow(p,x,y,xx,yy,color){const dx=xx-x,dy=yy-y,n=Math.hypot(dx,dy);if(!n)return;const ux=dx/n,uy=dy/n;line(p,x,y,xx,yy,color,{'stroke-width':3});svg('path',{d:'M'+xx+','+yy+' L'+(xx-10*ux-5*uy)+','+(yy-10*uy+5*ux)+' L'+(xx-10*ux+5*uy)+','+(yy-10*uy-5*ux)+' Z',fill:color},p);}
 function showExample(key){if(state.view&&state.view.p)state.view.p.remove();const [title,rows]=examples[key],p=staticStage(title,rows),g=svg('g',{'data-role':'static-'+key},p);if(key==='midpoint'){line(g,220,610,850,610);[260,800].forEach(x=>{svg('circle',{cx:x,cy:610,r:18,fill:'#fff',stroke:C.green,'stroke-width':2},g);txt(g,x-7,617,'+',22,C.green);});svg('circle',{cx:530,cy:610,r:6,fill:C.ink},g);arrow(g,530,580,680,580,C.field);arrow(g,530,640,380,640,C.field);txt(g,220,690,'−0.3m',18);txt(g,495,690,'P=0',18);txt(g,765,690,'+0.3m',18);txt(g,255,745,'同一点的两场分行示意；合场为零，无合场方向。',19,C.green);}if(key==='components'){const x=320,y=680;arrow(g,x,y,x+150,y,C.field);arrow(g,x,y,x,y-200,C.field);arrow(g,x,y,x+150,y-200,C.green);line(g,x+150,y,x+150,y-200,C.dim,{'stroke-dasharray':'5 5'});txt(g,385,716,'Ex=300 N/C',18,C.field);txt(g,110,485,'Ey=400 N/C',18,C.field);txt(g,490,500,'合 E=500 N/C',20,C.green);arrow(g,820,610,730,730,C.force);txt(g,650,540,'负电荷的力：反向',21,C.force);txt(g,650,575,'1×10⁻⁶ N（独立示意比例）',18,C.force);}if(key==='lines'){[635,690,745].forEach(y=>arrow(g,170,y,770,y,C.field));txt(g,670,805,'匀强场平行等距示意',19,C.field);}log('static-example',{key});return p;}
 const mediaRows={intro:['电荷周围客观存在电场','先写预测和理由，再改变唯一条件','五组完整静态设置，保留重复记录','用证据重构，再做新条件迁移与同节纸笔'],field:['理想很小试探电荷：忽略对原场的扰动','q≠0：带符号 Ex=Fx/q；大小 E_abs=|Fx|/|q|','q=0：比值未定义；外源电场并不因此消失','正电荷受力同向，负电荷反向；Fx=qEx'],point:['真空点源，r>0：大小 E_abs=k|Q|/r²','P 在源右：Ex=kQ/r²；Q 符号决定左右','正源向外、负源向内；零场无方向','假想场线：切线示方向，同图疏密比强弱','不是粒子轨迹；球外等效须分布保持球对称'],q1:['某点放入 +2×10⁻⁶ C 的试探电荷','受到大小 4×10⁻³ N 的电场力','请独立求场强大小，保留单位'],direction:['原场由外部场源与位置决定','负试探电荷的电场力与场强反向','分清场强方向和负电荷受力方向','试探电荷应很小，原场扰动忽略'],q2:['给定：试探电荷为负','问题：电场力方向与场强方向有什么关系？','先独立作答，再看反馈'],superposition:['每个场源在同一点产生一个场强矢量','先分别求场，再按平行四边形法则叠加','反向时取矢量和；垂直才用勾股定理','右侧三张静态卡：中点、分量、场线与边界'],review:['① 用五组记录检验 q 变号与 Fx/q','② A q=0：比值未定义，原场仍在','③ B Q=0：场力为0，非零 q 的比值有定义','④ 点源大小取 |Q|；叠加按矢量；回看纸笔'],wrap:['① 非零 q：Ex=Fx/q，定义比与决定因素分开','② 场由外源与位置决定；负试探电荷受力反向','③ 点源 E_abs=k|Q|/r²，方向另判，r>0','④ 矢量叠加；场线非轨迹；同节纸笔20分钟'],final1:['五道原有完整练习','独立计算方向、大小与单位','p-3 到题时另示局部大小式条件'],finish:['保存预测、五组与重复记录、两问重构、迁移','同节完成纸笔 A 10分钟 + B 10分钟','下载或记下任务不代表完成','解释质量与离屏完成由教师核验']};
 const mediaTitles={intro:'电场 电场强度 · 先预测',field:'定义比与决定因素',point:'点源电场 · 大小与方向',q1:'快速检查一',direction:'场强与负电荷受力',q2:'快速检查二',superposition:'场强的矢量叠加',methodcard:'例题精讲',review:'回看证据与原预测',wrap:'四点带走',final1:'原有五道练习',finish:'屏幕探究结束'};
 const markKeys={intro:['title','title','title','title'],field:['go','go','force','force'],point:['go','go','combine','combine','combine'],direction:['go','force','force','force'],superposition:['go','components','combine','combine'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
 function media(id,m){staticStage(mediaTitles[id],id==='methodcard'?LESSON23.workedExample:mediaRows[id],(markKeys[id]||[]).map(key=>m(key)));if(!['q1','q2','final1','finish'].includes(id)){const b=box(id==='superposition'?'静态补充卡':'本节记录与教师控制');if(id==='superposition'){para(b,'独立静态说明，不扩展公共数值模型。','ch40-small');[['midpoint','同正源中点'],['components','300/400分量与负电荷力'],['lines','场线与球对称边界']].forEach(([key,label])=>button(b,label,()=>showExample(key),'ch40-example-'+key));button(b,'回到叠加卡',()=>{if(state.view&&state.view.p)state.view.p.remove();staticStage(mediaTitles.superposition,mediaRows.superposition);},'ch40-example-back');}exports(b);}}
 function practiceBoundary(){const condition='p-3 局部大小式约定：E 指场强大小 E_abs=k|Q|/r²，Q 取绝对值；同一非零点源、r>0。不把负 Q 写成负大小。';const apply=()=>document.querySelectorAll('.card').forEach(card=>{if(!card.textContent.includes('点电荷 Q 在距离 r 处的场强为 E。距离变为 2r')||card.querySelector('[data-ch40-p3-condition]'))return;const e=el('p','ch40-p3-condition',condition);set(e,'data-ch40-p3-condition','true');card.insertBefore(e,card.firstChild);});const watcher=new MutationObserver(apply);watcher.observe(document.getElementById('ui'),{childList:true,subtree:true});P.cleanup.push(()=>watcher.disconnect());apply();}
 root.Ch40UI={state,stage,staticStage,runGate,askGate,guardStep,media,paperTasks,practiceBoundary,exportCSV:()=>K.toCSV(state.trials,JSON.stringify(state.learning)),exportLog,setTeacher(enabled){state.teacher=!!enabled;log('teacher-toggle',{enabled:state.teacher,source:'api'});}};
})(typeof window==='object'?window:globalThis);
