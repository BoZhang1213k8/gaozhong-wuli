/* CH42_NUMERIC_KERNEL_BEGIN */
(function(root){
 'use strict';
 const made=new WeakSet();
 const summaryPolicy='latest-session-summary; not contemporaneous per trial';
 const scope='ideal prescribed external electrostatic field; small test charge does not disturb source; path is an externally guided parameterized route, not free motion or scientific time; charge mode is static at fixed P; no velocity, acceleration or kinetic energy inferred';
 const configs=Object.freeze({
  path:Object.freeze({control:'h_m',unit:'m',min:-.4,max:.4,step:.05,default:.2,values:Object.freeze(Array.from({length:17},(_,i)=>(i-8)/20)),required:Object.freeze([-.4,-.2,0,.2,.4]),repeat:.2,sample_count:81}),
  charge:Object.freeze({control:'q_nC',unit:'nC',min:-4,max:4,step:.5,default:2,values:Object.freeze(Array.from({length:17},(_,i)=>(i-8)/2)),required:Object.freeze([-4,-2,0,2,4]),repeat:2,sample_count:1})
 });
 const modelFields=Object.freeze(['mode','control','control_name','control_unit','h_m','q_nC','q_C','E_x_N_per_C','E_y_N_per_C','A_x_m','A_y_m','B_x_m','B_y_m','M_x_m','M_y_m','P_x_m','P_y_m','x_ref_m','phi_A_V','phi_B_V','phi_P_V','Ep_A_J','Ep_B_J','Ep_P_J','W_AB_J','delta_Ep_AB_J','segment_length_m','S_m']);
 const sampleFields=Object.freeze(['u','s_m','x_m','y_m','t_s','vx_mps','vy_mps','ax_mps2','ay_mps2','K_J','phi_V','Ep_J','W_A_to_u_J','delta_Ep_J','Ep_over_q_V','F_x_N','F_y_N','E_direction','F_direction','at_end','phase']);
 const columns=Object.freeze(['trial',...modelFields,...sampleFields,'model_scope','summary_policy','learning_summary']);
 function settings(mode){
  if(arguments.length!==1||typeof mode!=='string'||!Object.prototype.hasOwnProperty.call(configs,mode))throw new TypeError('settings requires exactly one primitive mode: path or charge');
  return configs[mode];
 }
 function model(mode,control){
  if(arguments.length!==2)throw new TypeError('model requires exactly mode and control');
  const cfg=settings(mode);
  if(typeof control!=='number'||!Number.isFinite(control)||!cfg.values.includes(control))throw new RangeError('control must be a primitive finite number in the exact 17-value domain');
  const c=control===0?0:control,a=mode==='path',q=a?2:c,qC=q===0?0:q*1e-9,ell=a?Math.sqrt(.3*.3+c*c):null;
  const w=q===0?0:6e-7*q;
  const m=Object.freeze({mode,control:c,control_name:cfg.control,control_unit:cfg.unit,h_m:a?c:null,q_nC:q,q_C:qC,E_x_N_per_C:1000,E_y_N_per_C:0,A_x_m:0,A_y_m:0,B_x_m:.6,B_y_m:0,M_x_m:a?.3:null,M_y_m:a?c:null,P_x_m:a?null:.2,P_y_m:a?null:0,x_ref_m:.6,phi_A_V:600,phi_B_V:0,phi_P_V:a?null:400,Ep_A_J:w,Ep_B_J:0,Ep_P_J:a?null:q===0?0:4e-7*q,W_AB_J:w,delta_Ep_AB_J:w===0?0:-w,segment_length_m:ell,S_m:a?2*ell:null,model_scope:scope});
  made.add(m);return m;
 }
 function sample(m,u){
  if(arguments.length!==2||!made.has(m))throw new TypeError('sample requires exactly a kernel model and path progress (or null for static charge)');
  const f=m.q_nC===0?0:m.q_nC*1e-6,fd=f===0?'none':f>0?'positive-x':'negative-x';
  const common={t_s:null,vx_mps:null,vy_mps:null,ax_mps2:null,ay_mps2:null,K_J:null,F_x_N:f,F_y_N:0,E_direction:'positive-x',F_direction:fd};
  if(m.mode==='charge'){
   if(u!==null)throw new TypeError('static charge accepts only null path progress');
   return Object.freeze(Object.assign({u:null,s_m:null,x_m:null,y_m:null,phi_V:400,Ep_J:m.Ep_P_J,W_A_to_u_J:null,delta_Ep_J:null,Ep_over_q_V:m.q_C===0?null:400,at_end:true,phase:'static-at-P'},common));
  }
  if(typeof u!=='number'||!Number.isFinite(u)||u<0||u>1)throw new RangeError('path progress must be finite and within [0,1]');
  const v=u===0?0:u,x=.6*v,y=m.h_m===0||v===0||v===1?0:v<=.5?2*m.h_m*v:2*m.h_m*(1-v),phi=1000*(.6-x),work=v===0?0:m.q_C*1000*x;
  return Object.freeze(Object.assign({u:v,s_m:m.S_m*v,x_m:x,y_m:y,phi_V:phi,Ep_J:m.q_C*phi,W_A_to_u_J:work,delta_Ep_J:work===0?0:-work,Ep_over_q_V:phi,at_end:v===1,phase:v===0?'at-A':v===.5?'at-M':v===1?'at-B':v<.5?'A-to-M':'M-to-B'},common));
 }
 function samples(m){
  if(arguments.length!==1||!made.has(m))throw new TypeError('samples requires exactly one kernel model');
  return Object.freeze(m.mode==='path'?Array.from({length:81},(_,i)=>sample(m,i/80)):[sample(m,null)]);
 }
 function csvCell(v){
  if(v===null||v===undefined)return '';
  let s=String(v);
  if(typeof v==='string'&&/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-−@]/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 }
 function toCSV(trials,summary){
  if(arguments.length!==2||!Array.isArray(trials)||typeof summary!=='string')throw new TypeError('toCSV requires exactly a trials array and primitive summary string; stringify JSON first');
  const rows=[columns.join(',')];let n=0;
  trials.forEach(trial=>{
   if(!trial||trial.complete!==true)return;
   const m=trial.model,ss=samples(m);n++;
   ss.forEach(s=>{const row=Object.assign({trial:n},m,s,{summary_policy:summaryPolicy,learning_summary:summary});rows.push(columns.map(k=>csvCell(row[k])).join(','));});
  });
  return '\uFEFF'+rows.join('\r\n')+'\r\n';
 }
 const kernel=Object.freeze({model,settings,sample,samples,toCSV,columns,modelFields,sampleFields,summaryPolicy,scope});
 root.Ch42Lab=kernel;
 if(typeof module==='object'&&module.exports)module.exports=kernel;
})(typeof window==='object'?window:globalThis);
/* CH42_NUMERIC_KERNEL_END */
/* UI appended after the frozen numeric prefix. */
(function(root){
 'use strict';
 if(typeof document==='undefined')return;
 const K=root.Ch42Lab,C={ink:'#1f2427',dim:'#59615d',field:'#2f6fd0',force:'#c8402f',green:'#1f8a5f',energy:'#d1741a'};
 const state={teacher:false,locked:false,hideExplanations:false,showField:true,showForce:true,complete:{},learning:{},log:[],trials:[],running:false,paused:false,gate:null,view:null};
 function log(action,detail){state.log.push({sequence:state.log.length+1,wallClockISO:new Date().toISOString(),action,detail});}
 function svg(tag,attrs,parent,value){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(value!==undefined)e.textContent=value;if(parent)parent.appendChild(e);return e;}
 function set(e,k,v){e.setAttribute(k,v);}
 function txt(p,x,y,value,size=21,color=C.ink){return svg('text',{x,y,'font-size':size,'font-family':'PingFang SC, sans-serif',fill:color},p,value);}
 function line(p,x1,y1,x2,y2,color=C.dim,attrs={}){return svg('line',Object.assign({x1,y1,x2,y2,stroke:color,'stroke-width':2},attrs),p);}
 function explain(e){set(e,'data-ch42-explanation','true');return e;}
 function clearPanels(){document.querySelectorAll('.ch42-control').forEach(e=>e.remove());}
 function base(title,sub){clearPanels();const p=panel(0);set(p,'data-ch42-panel','true');txt(p,85,65,title,32);txt(p,85,105,sub,17,C.dim);return p;}
 function staticStage(title,rows,marks){const p=base(title,'先预测 → 完整观察 → 证据重构 → 迁移 → 同节纸笔A10+B10分钟');rows.forEach((s,i)=>{const e=txt(p,110,185+i*58,s,21,i===0?C.field:C.ink);if(marks&&marks[i]!==undefined){put(e,{o:0});show(e,marks[i],.3);}});state.view={p,g:null,model:null,sample:null,vectors:[],plots:[],energyBars:[]};applyTeacher();return p;}
 function fmt(v){if(v===null)return '不适用';if(v===0)return '0';if(Math.abs(v)<.001)return v.toExponential(5);return String(Number(v.toPrecision(7)));}
 function vector(p,kind,quantity,unit,x,y,scale,label,color){
  const a=svg('g',{'data-ch42-vector':kind,'data-quantity':quantity,'data-unit':unit,'data-scale-px-per-unit':scale,'data-origin-x':x,'data-origin-y':y,'data-axis':'x'},p);
  const shaft=line(a,x,y,x,y,color,{'stroke-width':4,'data-role':'shaft'}),head=svg('path',{'data-role':'head',fill:color},a),labelEl=txt(a,760,y-28,label,17,color);set(labelEl,'data-role','vector-label');
  function update(value){const xx=x+value*scale,n=Math.abs(xx-x),dir=value===0?0:value>0?1:-1,h=Math.min(9,n*.4);set(a,'data-value',value);set(a,'data-end-x',xx);set(a,'data-end-y',y);set(a,'data-direction',value===0?'none':value>0?'positive-x':'negative-x');set(shaft,'x2',xx);set(shaft,'y2',y);set(head,'d',n===0?'':'M'+xx+','+y+' L'+(xx-h*dir)+','+(y-h*.55)+' L'+(xx-h*dir)+','+(y+h*.55)+' Z');labelEl.textContent=label+' = '+fmt(value)+' '+unit;}
  return {a,shaft,head,label:labelEl,update,quantity,unit,scale,x,y,axis:'x'};
 }
 function plot(p,key,unit,xMin,xMax,yMin,yMax,left,right,top,bottom,xUnit,title){
  const pg=svg('g',{'data-ch42-plot':key,'data-unit':unit,'data-x-min':xMin,'data-x-max':xMax,'data-y-min':yMin,'data-y-max':yMax,'data-x-left':left,'data-x-right':right,'data-y-top':top,'data-y-bottom':bottom},p);
  const x=v=>left+(v-xMin)/(xMax-xMin)*(right-left),y=v=>bottom-(v-yMin)/(yMax-yMin)*(bottom-top);
  [...new Set([yMin,0,yMax])].forEach(v=>{line(pg,left,y(v),right,y(v),'#d9d5c9',{'stroke-width':1,'data-role':v===0?'zero-axis':'grid'});const t=txt(pg,left-10,y(v)+5,fmt(v),14,C.dim);set(t,'text-anchor','end');});
  line(pg,left,top,left,bottom);line(pg,left,bottom,right,bottom);[xMin,(xMin+xMax)/2,xMax].forEach(v=>{line(pg,x(v),bottom,x(v),bottom+6);const t=txt(pg,x(v),bottom+25,String(v),15,C.dim);set(t,'text-anchor','middle');});
  txt(pg,left,top-22,title+' / '+unit,18);txt(pg,(left+right)/2-35,bottom+50,xUnit,17);
  return {pg,key,x,y,xMin,xMax,yMin,yMax,left,right,top,bottom,lines:[]};
 }
 function plotLine(t,quantity,color){const path=svg('path',{'data-role':'plot-line','data-quantity':quantity,fill:'none',stroke:color,'stroke-width':2.5},t.pg),marker=svg('circle',{'data-role':'plot-marker','data-quantity':quantity,r:5,fill:color,stroke:'#fff','stroke-width':1.5},t.pg);return {quantity,path,marker};}
 function latestModel(mode){for(let i=state.trials.length-1;i>=0;i--)if(state.trials[i].complete&&state.trials[i].model.mode===mode)return state.trials[i].model;return K.model(mode,K.settings(mode).default);}
 function stage(mode,m=latestModel(mode),u=mode==='path'?0:null,formula=false){
  const a=mode==='path',p=base(a?'A · 外部导引的两段路径':'B · 同一P更换试探电荷 · 静态',a?'固定 E_x=+1000 N/C，q=+2 nC；B处为电势零点。u是路径进度。':'固定 E_x=+1000 N/C，P=(0.2,0) m；参考B=(0.6,0) m。');
  const g=svg('g',{'data-ch42-stage':mode,'data-mode':mode,'data-x-origin':160,'data-y-origin':300,'data-x-px-per-m':900,'data-y-px-per-m':250},p),vectors=[],plots=[],energyBars=[];
  const X=x=>160+900*x,Y=y=>300-250*y;
  const geom=svg('g',{'data-role':'geometry'},g);
  line(geom,160,300,700,300,'#c9c6bb',{'stroke-dasharray':'5 6'});line(geom,160,185,160,405,'#c9c6bb');txt(geom,600,325,'+x / m',17,C.dim);txt(geom,100,180,'+y / m',17,C.dim);
  [0,.2,.3,.6].forEach(x=>{line(geom,X(x),296,X(x),304);txt(geom,X(x)-8,346,String(x),15,C.dim);});
  [-.4,0,.4].forEach(y=>{line(geom,155,Y(y),165,Y(y));const t=txt(geom,148,Y(y)+5,String(y),15,C.dim);set(t,'text-anchor','end');});
  let route=null,trail=null,middle=null;
  if(a){route=svg('path',{'data-role':'route',fill:'none',stroke:'#b1bcae','stroke-width':3},geom);trail=svg('path',{'data-role':'trail',fill:'none',stroke:C.green,'stroke-width':4},geom);middle=txt(geom,430,230,'M',20,C.green);}
  else{for(const x of [0,.2,.6])line(geom,X(x),190,X(x),400,'#b1bcae',{'stroke-dasharray':'5 7','data-role':'equipotential-guide'});txt(geom,375,260,'P固定',22,C.green);}
  [['A',0],['B',.6]].forEach(([name,x])=>{svg('circle',{cx:X(x),cy:300,r:4,fill:C.ink},geom);txt(geom,X(x)-10,280,name,23);});
  const body=svg('circle',{'data-role':'particle-body',cx:X(a?0:.2),cy:Y(0),r:8,fill:C.energy,stroke:C.ink,'stroke-width':1.5},geom);
  txt(g,760,155,'独立矢量示意 · 非第二位置',17,C.dim);
  vectors.push(vector(g,'field','E_x_N_per_C','N/C',790,220,.12,'E_x',C.field),vector(g,'force','F_x_N','N',875,340,2e7,'F_x',C.force));
  txt(g,760,254,'E：0.12 px/(N/C)',15,C.dim);txt(g,760,375,'F：2×10⁷ px/N',15,C.dim);txt(g,760,400,'单位不同，不比较两种箭长',16,C.dim);
  txt(g,110,419,a?'图示比例：x 900 px/m；y 250 px/m':'虚线仅标本匀强模型的同x点',15,C.dim);
  [['Ep_J','Ep',440,C.energy],['W_A_to_u_J','W累计',487,C.force],['delta_Ep_J','ΔEp',534,C.green]].forEach(([quantity,label,y,color])=>{
   const group=svg('g',{'data-ch42-energy':quantity,'data-unit':'J','data-min':-2e-6,'data-max':2e-6,'data-zero-x':550,'data-x-left':390,'data-x-right':710,'data-scale-px-per-J':8e7},g);
   txt(group,270,y+5,label,18,color);line(group,390,y,710,y,'#ddd8c9',{'stroke-width':14});line(group,550,y-15,550,y+15,C.ink,{'data-role':'zero-axis'});txt(group,540,y+29,'0',13,C.dim);
   const bar=svg('rect',{x:550,y:y-8,width:0,height:14,fill:color,'data-role':'energy-bar','data-quantity':quantity},group),labelEl=txt(group,740,y+5,'',16,color);set(labelEl,'data-role','energy-readout');energyBars.push({group,bar,label:labelEl,quantity,zero:550,scale:8e7,y:y-8});
  });
  txt(g,110,465,'能量 / J',16,C.dim);txt(g,110,491,'统一±2×10⁻⁶',15,C.dim);txt(g,110,517,'带符号刻度',15,C.dim);
  const readout=txt(g,110,584,'',17);set(readout,'data-role','science-readout');const secondRead=txt(g,110,609,'',16,C.dim);set(secondRead,'data-role','secondary-readout');
  if(a){const t=plot(p,'path-energy','J',0,1,-1.3e-6,1.3e-6,160,950,650,790,'u / 1','蓝Ep · 红W · 绿ΔEp（累计）');t.lines=[plotLine(t,'Ep_J',C.field),plotLine(t,'W_A_to_u_J',C.force),plotLine(t,'delta_Ep_J',C.green)];plots.push(t);}
  else{const ep=plot(p,'charge-energy','J',-4,4,-1.8e-6,1.8e-6,160,500,650,790,'q / nC','Ep(P)');ep.lines=[plotLine(ep,'Ep_J',C.energy)];const phi=plot(p,'charge-potential','V',-4,4,0,500,620,960,650,790,'q / nC','φ(P)');phi.lines=[plotLine(phi,'phi_V',C.field)];plots.push(ep,phi);const ss=K.settings(mode).values.map(c=>({c,s:K.sample(K.model(mode,c),null)}));plots.forEach(t=>t.lines.forEach(l=>set(l.path,'d',ss.map(({c,s},i)=>(i?'L':'M')+t.x(c)+','+t.y(s[l.quantity])).join(' '))));}
  const equation=explain(txt(p,110,875,a?'W=qEΔx；W=EpA−Ep；Ep=qφ；导引力可能做功，不由电功单独推总ΔK':'Ep=qφ；q≠0时Ep/q=φ；这里是静态端点推算，没有发生A到B的运动',17,C.green));set(equation,'data-ch42-formula','true');set(equation,'data-enabled',formula);
  let current=m,currentSample=null;
  function update(mm,progress){
   if(mm.mode!==mode)throw new TypeError('view mode is fixed');
   const s=K.sample(mm,progress);current=mm;currentSample=s;
   Object.entries(s).forEach(([k,v])=>{g.dataset[k]=String(v);});g.dataset.control=String(mm.control);g.dataset.model=JSON.stringify(mm);g.dataset.sample=JSON.stringify(s);
   vectors[0].update(mm.E_x_N_per_C);vectors[1].update(s.F_x_N);
   set(body,'cx',X(a?s.x_m:.2));set(body,'cy',Y(a?s.y_m:0));set(body,'data-x-m',a?s.x_m:.2);set(body,'data-y-m',a?s.y_m:0);
   if(a){const d='M160,300 L430,'+Y(mm.h_m)+' L700,300';set(route,'d',d);set(middle,'x',445);set(middle,'y',Y(mm.h_m)-12);set(trail,'d',progress<=.5?'M160,300 L'+X(s.x_m)+','+Y(s.y_m):'M160,300 L430,'+Y(mm.h_m)+' L'+X(s.x_m)+','+Y(s.y_m));const ss=Array.from({length:81},(_,i)=>K.sample(mm,progress*i/80));plots[0].lines.forEach(l=>{set(l.path,'d',ss.map((v,i)=>(i?'L':'M')+plots[0].x(v.u)+','+plots[0].y(v[l.quantity])).join(' '));set(l.marker,'cx',plots[0].x(progress));set(l.marker,'cy',plots[0].y(s[l.quantity]));set(l.marker,'data-value',s[l.quantity]);set(l.marker,'data-u',progress);});readout.textContent='h='+fmt(mm.h_m)+' m；u='+fmt(progress)+'；s='+fmt(s.s_m)+' m；全长S='+fmt(mm.S_m)+' m';secondRead.textContent='x='+fmt(s.x_m)+' m，y='+fmt(s.y_m)+' m；4秒只扫路线，不能从图读取v、a或动能。';}
   else{plots.forEach(t=>t.lines.forEach(l=>{set(l.marker,'cx',t.x(mm.control));set(l.marker,'cy',t.y(s[l.quantity]));set(l.marker,'data-value',s[l.quantity]);set(l.marker,'data-control',mm.control);}));readout.textContent='q='+fmt(mm.control)+' nC；P=(0.2,0) m；φ(P)='+fmt(s.phi_V)+' V；Ep(P)='+fmt(s.Ep_J)+' J';secondRead.textContent='Ep/q='+ (s.Ep_over_q_V===null?'未定义（q=0，不能作0/0）':fmt(s.Ep_over_q_V)+' V')+'；静态确认，不是运动或达到平衡的时长。';}
   energyBars.forEach(e=>{const v=s[e.quantity],end=v===null?550:550+v*e.scale;set(e.group,'data-value',v===null?'null':v);set(e.group,'data-end-x',end);set(e.bar,'x',Math.min(550,end));set(e.bar,'width',v===null?0:Math.abs(v)*e.scale);set(e.bar,'data-value',v===null?'null':v);set(e.bar,'display',v===null?'none':'inline');e.label.textContent=v===null?'本段不适用':fmt(v)+' J';});
   set(readout,'data-sample',JSON.stringify(s));applyTeacher();return s;
  }
  const view={p,g,vectors,plots,energyBars,body,route,trail,middle,readout,secondRead,equation,update,get model(){return current;},get sample(){return currentSample;}};state.view=view;update(m,u);return view;
 }
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
 function box(title){clearPanels();const b=el('section','ch42-control');b.setAttribute('aria-label',title);b.appendChild(el('h2','',title));document.getElementById('ui').appendChild(b);return b;}
 function para(b,value,cls=''){const e=el('p',cls,value);b.appendChild(e);return e;}
 function button(b,label,fn,id){const e=el('button','ch42-button',label);e.type='button';if(id)e.id='ch42-'+id;e.addEventListener('click',fn);b.appendChild(e);return e;}
 function field(b,label,value,id,tag='textarea'){const l=el('label','',label),e=el(tag);if(tag==='textarea')e.rows=2;else{e.type='text';e.inputMode='decimal';}e.value=value||'';e.id='ch42-'+id;e.setAttribute('aria-label',label);l.appendChild(e);b.appendChild(l);return e;}
 function applyTeacher(){
  document.querySelectorAll('[data-ch42-explanation]').forEach(e=>{e.style.display=state.hideExplanations?'none':'';});
  document.querySelectorAll('[data-ch42-formula]').forEach(e=>{e.style.display=state.hideExplanations||e.getAttribute('data-enabled')!=='true'?'none':'';});
  document.querySelectorAll('[data-ch42-vector]').forEach(e=>{set(e,'display',state[e.getAttribute('data-ch42-vector')==='field'?'showField':'showForce']&&Number(e.getAttribute('data-value'))!==0?'inline':'none');});
  const c=document.getElementById('ch42-control');if(c)c.disabled=state.locked||state.running;
 }
 function teacher(b){[['showField','显示电场 E 矢量','show-field'],['showForce','显示电场力 F 矢量','show-force'],['teacher','教师模式：允许跳转，不代答','teacher'],['locked','教师锁定唯一参数','locked'],['hideExplanations','教师隐藏解释与方程','hide-explanations']].forEach(([key,label,id])=>{const l=el('label','ch42-teacher'),c=el('input');c.type='checkbox';c.checked=state[key];c.id='ch42-'+id;c.dataset.role=key;l.appendChild(c);l.appendChild(document.createTextNode(label));b.appendChild(l);c.addEventListener('change',()=>{state[key]=c.checked;log('display-or-teacher-control',{key,enabled:c.checked});applyTeacher();});});applyTeacher();}
 function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function exportCSV(){return K.toCSV(state.trials,JSON.stringify(state.learning));}
 function exportLog(){return JSON.stringify({scope:'session only; wallClockISO is log metadata, not scientific time',summary_policy:K.summaryPolicy,completionVerified:false,learning:state.learning,trials:state.trials,log:state.log},null,2);}
 function exports(b){const csv=button(b,'导出完整试次 CSV',()=>{download('ch42-complete-trials.csv','text/csv;charset=utf-8',exportCSV());log('export-csv',{trials:state.trials.length,summary_policy:K.summaryPolicy});},'export-csv');csv.disabled=!state.trials.length;button(b,'导出学习日志 JSON',()=>download('ch42-learning-log.json','application/json',exportLog()),'export-log');para(b,'A每次81条路径进度，B每次1条静态记录；导出附最新会话摘要。','ch42-small');teacher(b);return csv;}
 function modeOf(id){return id.startsWith('a-')?'path':'charge';}
 function finishGate(id,done){state.complete[id]=true;log('gate-complete',{id,causalExplanationVerified:false});done();}
 function records(b,mode){const wrap=el('div','ch42-table-scroll'),table=el('table','ch42-records');table.dataset.role='records';table.appendChild(el('caption','','本段完整试次（全部保留，含重复）'));const header=el('tr');(mode==='path'?['#','h/m','S/m','W末/J','Ep末/J','ΔEp/J']:['#','q/nC','φP/V','EpP/J','Ep/q /V','Fx/N']).forEach(s=>header.appendChild(el('th','',s)));table.appendChild(header);state.trials.forEach((trial,i)=>{if(!trial.complete||trial.model.mode!==mode)return;const m=trial.model,s=K.sample(m,mode==='path'?1:null),row=el('tr');(mode==='path'?[i+1,m.control,fmt(m.S_m),fmt(s.W_A_to_u_J),fmt(s.Ep_J),fmt(s.delta_Ep_J)]:[i+1,m.control,fmt(s.phi_V),fmt(s.Ep_J),s.Ep_over_q_V===null?'未定义':fmt(s.Ep_over_q_V),fmt(s.F_x_N)]).forEach(v=>row.appendChild(el('td','',String(v))));table.appendChild(row);});wrap.appendChild(table);b.appendChild(wrap);return wrap;}
 function predict(id,done){const a=modeOf(id)==='path',b=box(a?'A · 先独立预测':'B · 先独立预测');para(b,a?'起终点相同，绕得更远，电场力总功一定更多吗？':'同一P把正电荷换成负电荷，φ和Ep是否一起反号？');const choice=el('select');choice.id='ch42-prediction';choice.setAttribute('aria-label','预测选择');['请选择',...(a?['一定更多，因为路更长','不一定，需比较做功的依据','暂不能判断']:['φ与Ep都会反号','只有Ep反号','只有φ反号','都不反号','暂不能判断'])].forEach((s,i)=>{const o=el('option','',s);o.value=String(i);choice.appendChild(o);});b.appendChild(choice);const old=state.learning[id];if(old)choice.value=String(old.option);const reason=field(b,'写下原理由，保留最初想法',old?old.reason:'','predict-reason'),msg=para(b,'教师请至少留30秒独立思考；错误预测也可以进入观察。理由由教师判读。','ch42-small');button(b,'保存预测并继续',()=>{const attempt={option:Number(choice.value),prediction:choice.options[choice.selectedIndex].textContent,reason:reason.value,causalExplanationVerified:false};log('prediction-attempt',{id,...attempt});if(choice.value==='0'||!reason.value.trim()){msg.textContent='请选择并写下原理由。';return;}if(!state.learning[id])state.learning[id]=attempt;log('prediction',{id,...attempt,originalRetained:true});finishGate(id,done);},'predict-save');exports(b);}
 const fixedRows={path:['给定匀强静电场沿+x：E_x=+1000 N/C','固定q=+2 nC；A=(0,0)、B=(0.6,0) m','唯一变量h：−0.4至+0.4 m，步长0.05 m','M=(0.3,h) m；两段路线由外部导引预设','参考：x=0.6 m处电势为零；两段等长','u是无量纲进度；4秒扫描不代表自由运动'],charge:['同一给定外静电场，E_x=+1000 N/C不变','P=(0.2,0) m固定，图中的电荷不移动','参考仍在B=(0.6,0) m；场源不被试探电荷扰动','唯一变量q：−4至+4 nC，步长0.5 nC','每次约2秒只作静态观察确认','静态端点推算与已经发生的运动要分清']};
 function fixed(id,done){const mode=modeOf(id),b=box('确认本段唯一变量');fixedRows[mode].forEach(s=>para(b,s,'ch42-small'));button(b,'确认固定条件，进入观察',()=>{state.learning[id]={mode,conditions:fixedRows[mode].slice()};log('fixed-conditions',{id,mode});finishGate(id,done);},'fixed-next');exports(b);}
 function observe(id,done){
  const mode=modeOf(id),a=mode==='path',cfg=K.settings(mode);let m=latestModel(mode),currentU=a?0:null,view=state.view&&state.view.model?state.view:stage(mode,m,currentU);
  const b=box(a?'A · 改h，完整扫描路线':'B · 改q，确认静态设置');para(b,a?'必测h=−0.4、−0.2、0、+0.2、+0.4 m，并额外重复+0.2 m；每次完整扫描4秒。':'必测q=−4、−2、0、+2、+4 nC，并额外重复+2 nC；每次静态确认约2秒。');
  const label=el('label','',a?'唯一路线参数 h / m':'唯一带符号电荷量 q / nC'),control=el('input');control.type='range';control.min=cfg.min;control.max=cfg.max;control.step=cfg.step;control.value=m.control;control.id='ch42-control';control.setAttribute('aria-label',a?'路线中点高度h，单位米':'试探电荷量q，单位纳库仑');label.appendChild(control);b.appendChild(label);
  const controlRead=para(b,'','ch42-small'),status=para(b,'未运行；调整或拖动进度不会生成完整记录。','ch42-small');status.id='ch42-status';status.setAttribute('aria-live','polite');const requirements=para(b,'','ch42-small');requirements.id='ch42-requirements';let table=records(b,mode),raf=0,last=null,elapsed=0,trialModel=null;
  const seekLabel=el('label','',a?'只读回看进度u（不记录试次）':'静态P，不适用路径进度'),seek=el('input');seek.type='range';seek.min=0;seek.max=1;seek.step=.0125;seek.value=0;seek.id='ch42-seek';seek.setAttribute('aria-label','路径进度u回看');seekLabel.appendChild(seek);b.appendChild(seekLabel);
  function counts(){const c=new Map();state.trials.forEach(t=>{if(t.complete&&t.model.mode===mode)c.set(t.model.control,(c.get(t.model.control)||0)+1);});return c;}
  function fulfilled(){const c=counts();return cfg.required.every(v=>(c.get(v)||0)>=1)&&(c.get(cfg.repeat)||0)>=2;}
  function cancel(reason){if(raf)cancelAnimationFrame(raf);raf=0;if(state.running)log('trial-cancelled',{mode,control:trialModel.control,reason});state.running=false;state.paused=false;last=null;trialModel=null;elapsed=0;}
  function refresh(){const c=counts();controlRead.textContent=cfg.control+' = '+m.control+' '+cfg.unit;requirements.textContent=cfg.required.map(v=>String(v)+':'+(c.get(v)||0)+'次').join('；')+'；重复'+cfg.repeat+'需≥2次';run.disabled=state.running;pause.disabled=!state.running;pause.textContent=state.paused?'继续观察':'暂停观察';seek.disabled=!a||state.running;next.disabled=state.running||!fulfilled();csv.disabled=!state.trials.length;applyTeacher();}
  control.addEventListener('input',()=>{m=K.model(mode,Number(control.value));currentU=a?0:null;seek.value=0;view.update(m,currentU);status.textContent='设置已调整，尚未新增完整试次。';log('control-change',{mode,control:m.control});refresh();});
  seek.addEventListener('input',()=>{if(!a||state.running)return;currentU=Number(seek.value);view.update(m,currentU);log('seek',{mode,u:currentU,scientificTrialAdded:false});});
  const run=button(b,a?'开始完整路线扫描（4秒）':'确认静态设置（约2秒）',()=>{
   if(state.running)return;trialModel=m;elapsed=0;last=null;state.running=true;state.paused=document.hidden;currentU=a?0:null;seek.value=0;view.update(trialModel,currentU);status.textContent=a?'扫描中；u不是科学时间。':'固定P静态确认中；电荷没有运动。';log('trial-start',{mode,control:trialModel.control});refresh();
   function frame(now){
    if(!state.running)return;
    if(state.paused||document.hidden){last=null;raf=requestAnimationFrame(frame);return;}
    if(last!==null)elapsed+=Math.max(0,now-last);last=now;
    const fraction=Math.min(1,elapsed/(a?4000:2000));currentU=a?fraction:null;seek.value=a?fraction:0;view.update(trialModel,currentU);
    if(fraction<1){raf=requestAnimationFrame(frame);return;}
    raf=0;state.running=false;state.paused=false;const ss=K.samples(trialModel);state.trials.push(Object.freeze({model:trialModel,complete:true,samples:ss}));log('trial-complete',{mode,control:trialModel.control,rows:ss.length,phase:ss[ss.length-1].phase});status.textContent=a?'完整记录81条路径进度；可继续改h或重复本设置。':'完整记录1条静态数据；可继续改q或重复本设置。';table.remove();table=records(b,mode);refresh();
   }
   raf=requestAnimationFrame(frame);
  },'run');
  const pause=button(b,'暂停观察',()=>{if(!state.running)return;state.paused=!state.paused;last=null;log('trial-pause',{mode,paused:state.paused});refresh();},'pause');
  button(b,'重置 / 取消当前观察',()=>{cancel('reset');currentU=a?0:null;seek.value=0;view.update(m,currentU);status.textContent='已取消未完成观察；已完成记录仍保留。';log('observation-reset',{mode,control:m.control});refresh();},'reset');
  const next=button(b,'完整指定设置与重复齐备，继续',()=>{if(state.running||!fulfilled())return;state.learning[id]={required:cfg.required.slice(),repeat:cfg.repeat,completeCounts:Object.fromEntries(counts())};finishGate(id,done);},'observe-next');
  const csv=exports(b);
  function visibility(){if(document.hidden&&state.running){state.paused=true;last=null;status.textContent='页面在后台，观察已暂停；回到前台后点继续。';log('trial-background-pause',{mode});refresh();}}
  document.addEventListener('visibilitychange',visibility);P.cleanup.push(()=>{cancel('leave-or-replay');document.removeEventListener('visibilitychange',visibility);});refresh();view.update(m,currentU);
 }
 const rebuilds={
  'a-rebuild1':['比较五条路线及重复记录的全长S和终点W。两段各自Δx是多少？','绕路加长，为何总功没有随路线长成比例增加？用记录和投影解释。'],
  'a-rebuild2':['分清位移沿场与垂直场分量的做功，并用W与ΔEp解释系统势能变化。','路线受外部导引，为什么不能从扫描图直接读取v、科学t或总ΔK？'],
  'b-rebuild1':['比较正负及不同大小q的Ep和Ep/q。什么依赖试探电荷，什么依赖场与参考？','引用正、负、零设置与重复记录；区分电势标量和电场矢量。'],
  'b-rebuild2':['q=0时，Ep/q未定义，为何不能推出φ=0或没有场？','负电势能是否表示没有能量？说明系统量、代数值与共同参考。']
 };
 function rebuild(id,done){const mode=modeOf(id),b=box(id.endsWith('1')?'重构 · 第一追问':'重构 · 第二追问');para(b,rebuilds[id][0]);explain(para(b,rebuilds[id][1],'ch42-small'));const old=state.learning[id.startsWith('a-')?'a-predict':'b-predict'];if(old)para(b,'原预测：'+old.prediction+'；原理由：'+old.reason,'ch42-original');records(b,mode);const reason=field(b,'引用完整记录，写出保留或修正的理由',state.learning[id]||'','rebuild-reason'),msg=para(b,'文字留痕后继续；因果解释仍由教师核验。','ch42-small');button(b,'保存重构理由并继续',()=>{log('reconstruction-attempt',{id,text:reason.value,causalExplanationVerified:false});if(!reason.value.trim()){msg.textContent='请写出记录依据和解释。';return;}state.learning[id]=reason.value;finishGate(id,done);},'rebuild-save');exports(b);}
 function transfer(id,done){const a=modeOf(id)==='path',b=box('新条件迁移 · 两个数值与理由');para(b,a?'仅纸笔新条件：q=−3 nC，E_x仍+1000 N/C；A=(0,0) m，B改为(0.4,0.3) m。比较任意两条同端点路线，求W_AB与ΔEp。':'仅纸笔新条件：某P的电势为−300 V，q=−3 nC。求Ep和Ep/q，说明共同参考与负号。');const old=state.learning[id],first=field(b,a?'W_AB / J':'Ep / J',old?old.raw[0]:'','transfer-first','input'),second=field(b,a?'ΔEp / J':'Ep/q / V',old?old.raw[1]:'','transfer-second','input'),reason=field(b,a?'说明电荷符号、x投影与同端点静电条件':'说明单位、参考与电荷负号',old?old.reason:'','transfer-reason'),msg=para(b,'新条件只用于纸笔，不修改主模型设置。错误与空理由尝试也保留。','ch42-small');button(b,'核对迁移并继续',()=>{const raw=[first.value,second.value],expected=a?[-1.2e-6,1.2e-6]:[9e-7,-300],pattern=/^[+\-−]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?$/,values=raw.map(v=>Number(v.trim().replace(/−/g,'-'))),numeric=raw.every(v=>pattern.test(v.trim()))&&values.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=Math.max(1e-14,1e-12*Math.abs(expected[i]))),attempt={id,raw,reason:reason.value,numericalCorrect:numeric,textRecorded:!!reason.value.trim(),causalExplanationVerified:false};state.learning[id]=attempt;log('transfer-attempt',attempt);if(!numeric||!reason.value.trim()){msg.textContent=a?'核对沿x投影、电荷符号、功与势能变化的单位；请补全理由。':'核对电荷量的SI单位、负号与参考；比值只对非零q使用，请补全理由。';return;}finishGate(id,done);},'transfer-check');exports(b);}
 function paperTasks(){return '10.1 电势能和电势｜同节纸笔A10+B10=20分钟\n姓名________ 班级________\nA（10分钟）\n0—2分钟：保留“同端点绕路越远，电功一定更多？”的原预测与原理由；画A—M—B两段路线、+x电场与导引说明。\n2—4分钟：抄h=−0.4、−0.2、0、+0.2、+0.4及重复+0.2 m的全长、终点W与ΔEp；比较各段Δx。\n4—6分钟：用已有记录画W、Ep、ΔEp随u的图，明确u无量纲；分清沿场与垂直分量的功，解释导引路线为什么不能直接给v、科学时间、总ΔK。\n6—8分钟：新条件q=−3 nC，E_x=+1000 N/C；A=(0,0)，B=(0.4,0.3) m。任选两条同端点路线，分别求W_AB与ΔEp，写符号、单位与依据。\n8—10分钟：订正原预测，用端点、投影与静电条件解释；说明势能属电荷及场的相互作用系统。\nB（10分钟）\n0—2分钟：保留“同P换负q，φ和Ep一起反号？”的原预测；写清固定场、P与参考B。\n2—4分钟：抄q=−4、−2、0、+2、+4及重复+2 nC的φP、EpP、Ep/q与Fx；q0比值记未定义。\n4—6分钟：分单位画Ep-q和φ-q图，用正负、大小及零值回答两追问，说明什么依赖电荷、什么依赖场和参考。\n6—8分钟：新条件φP=−300 V、q=−3 nC，求Ep与Ep/q，写单位、参考和负号解释。\n8—10分钟：固定q=−2 nC，比较参考整体+300 V前后A/B/P势能、ΔEp及功；解释参考平移不等于额外充入能量。\n每段填写：原预测与理由____ 完整及重复证据____ 重构解释____ 迁移推导____\n教师核验：模型边界____ 单位与符号____ 因果解释____ 纸笔完成____\n下载或点击只表示记下任务；纸笔完成和推理质量由教师核验。\n';}
 function paper(id,done){const b=box('同节离屏纸笔 · '+(modeOf(id)==='path'?'A':'B')+' 10分钟');para(b,'A+B同节合计20分钟；本段抄指定及重复记录，保留原预测，写两追问的证据解释与迁移推导。');para(b,'点击或下载只表示记下任务；纸笔完成与解释质量由教师核验。','ch42-small');button(b,'下载本节纸笔任务',()=>{download('ch42-paper-tasks.txt','text/plain;charset=utf-8',paperTasks());log('paper-download',{id,completionVerified:false});},'paper-download');button(b,'已记录任务，继续',()=>{state.learning[id]={minutes:10,taskRecorded:true,completionVerified:false};log('paper-task-recorded',{id,minutes:10,completionVerified:false});finishGate(id,done);},'paper-next');exports(b);}
 function runGate(id){state.gate=id;const mode=modeOf(id),a=mode==='path';if(id.endsWith('predict'))return staticStage(a?'A · 先预测再观察':'B · 先预测再观察',a?['给定外静电场；起终点相同，预设两段导引路线','绕路更远，电场力总功一定更多吗？','先写原理由；教师留30秒，不先给结论']:['同一外静电场；P固定，参考点不变','把正q换成负q，φ和Ep是否一起反号？','先写原理由；教师留30秒，不先给结论']);if(id.endsWith('fixed'))return staticStage('固定条件与唯一变量',fixedRows[mode]);if(id.endsWith('transfer'))return staticStage('迁移 · 只在纸笔改变新条件',a?['新q=−3 nC，E_x仍+1000 N/C','A=(0,0)，B改为(0.4,0.3) m','选两条同端点路线，求W_AB与ΔEp','保留单位、符号与投影解释']:['新φP=−300 V，q=−3 nC','求Ep与Ep/q，写清SI单位','说明参考条件和负号，不修改主模型']);if(id.endsWith('paper'))return staticStage('同节纸笔 · 本段10分钟',['保留原预测和理由，抄指定及重复记录','两追问用证据重构，再写迁移推导','A+B同节20分钟；教师核验解释与纸笔','点击或下载只表示记下任务']);const m=latestModel(mode);return stage(mode,m,a?(id.includes('rebuild')?1:0):null,id.includes('rebuild'));}
 function askGate(id,done){state.gate=id;if(id.endsWith('predict'))predict(id,done);else if(id.endsWith('fixed'))fixed(id,done);else if(id.endsWith('observe'))observe(id,done);else if(id.includes('rebuild'))rebuild(id,done);else if(id.endsWith('transfer'))transfer(id,done);else paper(id,done);}
 function guardStep(target){if(state.teacher)return target;for(let i=0;i<target;i++){const beat=root.CH42_BEATS&&root.CH42_BEATS[i];if(beat&&beat.gate&&!state.complete[beat.id])return i;}return target;}
 const mediaTitles={intro:'电势能和电势 · 两个待检验的问题',path:'用路径记录解释静电力功',potential:'同一P的电势与电势能',sign:'带符号的电势与系统势能',q1:'快速检查一',q2:'快速检查二',zero:'参考点与变化量',methodcard:'例题精讲',review:'回看证据与原理由',wrap:'四点带走',final1:'课后练习 · 先独立作答',finish:'屏幕探究结束 · 纸笔待教师核验'};
 const mediaRows={intro:['端点相同，绕路更远，电场力总功一定更多吗？','同一P，正q换负q，φ与Ep会一起反号吗？','先写预测与原理由，再完成两段指定观察','随后用证据重构、迁移，同节纸笔A10+B10分钟'],path:['比较S与W末值：每段沿x投影均为+0.3 m','W=qEΔx，垂直分量不做电功；同端点静电功相同','W=EpA−EpB；电势能属于电荷及场的系统','导引路线不是自由运动轨迹；电功不单定总ΔK'],potential:['q≠0时：φ=Ep/q，带符号代入，单位V=J/C','φ由给定外场与参考决定，不由试探q决定','Ep=qφ；势能属于电荷及场的相互作用系统','q=0时比值未定义，不能因此判φ=0或E=0'],sign:['同一参考：正q的Ep随φ增大而增大，负q相反','Ep可负：这是相对零点的代数值，不是没有能量','φ与Ep均为标量，没有方向','沿电场线φ降低；任意高低电势连线未必是场线'],q1:['辨认带符号电荷与两个端点的条件','先独立选择，再阅读题目反馈'],q2:['辨认电荷符号，比较同一参考下的初末状态','先独立选择，再阅读题目反馈'],zero:['静电力功只确定ΔEp，不能单定Ep的绝对值','参考可选，但同一道题必须保持一致','全场φ统一平移，E、F、两点电势的差与功不变','下一节系统学习电势差；这里的联系只作补充'],review:['① 比较路径长度与电功，u不是科学时间','② 同点比较Ep与Ep/q，q0不作比值','③ 电势能是系统量，比较前统一参考','④ 参考整体平移不改电场、力和电功'],wrap:['① 同端点静电力总功与路径无关；ΔEp=−W','② 非零q：φ=Ep/q；Ep=qφ，代数符号参与运算','③ φ是标量；Ep还看电荷与参考，负不等于无','④ 零点整体平移不改两点电势的差与电场力功'],final1:['辨认研究对象、端点、单位与参考条件','独立作答，再用题目反馈核对','补充的两点电势差关系，下一节将系统学习'],finish:['保存预测、完整与重复记录、重构和迁移尝试','A与B各10分钟纸笔，同节共20分钟','点击或下载只表示记下任务','因果解释与纸笔完成，仍待教师核验']};
 const markKeys={intro:['title','title','title','title'],path:['go','go','combine','combine'],potential:['go','force','force','force'],sign:['go','combine','combine','combine'],zero:['go','go','force','force'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
 function media(id,m){state.gate=null;
  if(['path','potential','sign'].includes(id)){const mode=id==='path'?'path':'charge',model=latestModel(mode);stage(mode,model,mode==='path'?1:null,true);const b=box(mediaTitles[id]);mediaRows[id].forEach(s=>explain(para(b,s,'ch42-small')));records(b,mode);exports(b);applyTeacher();return;}
  const p=staticStage(mediaTitles[id],id==='methodcard'?LESSON23.workedExample:mediaRows[id],(markKeys[id]||[]).map(key=>m(key)));
  if(!['intro','q1','q2','final1','finish'].includes(id))p.querySelectorAll('text').forEach(e=>{if(Number(e.getAttribute('y'))>=185)explain(e);});applyTeacher();
  if(!['q1','q2','final1','finish'].includes(id)){const b=box('会话记录与教师控制');exports(b);}
 }
 function supplementBeat(id){
  if(id==='reference'){
   const p=staticStage('只读例子 · 全场电势统一+300 V',['同一场不变，固定q=−2 nC；本卡不改变主设置','参考从x=0.6 m改为0.9 m；不是额外充入能量','两点电势的差、W与ΔEp不变，力也不变']);
   const g=svg('g',{'data-role':'reference-worked-example','data-scientific-record':'false','data-q-nC':-2,'data-shift-V':300},p);
   const xs=[125,310,570,840],ys=[405,460,515,570];['点','φ原→新 / V','Ep原→新 / J'].forEach((v,i)=>txt(g,xs[i],350,v,20,C.field));
   [['A','600 → 900','−1.2e−6 → −1.8e−6'],['B','0 → 300','0 → −0.6e−6'],['P','400 → 700','−0.8e−6 → −1.4e−6']].forEach((row,i)=>row.forEach((v,j)=>txt(g,xs[j],ys[i],v,20)));
   txt(g,125,610,'W_AB：−1.2e−6 J → −1.2e−6 J',21,C.force);txt(g,125,660,'ΔEp_AB：+1.2e−6 J → +1.2e−6 J',21,C.green);txt(g,125,710,'E_x仍+1000 N/C；F_x仍−2e−6 N',21);txt(g,125,760,'这只换了电势与能量的参考，力与功未变。',18,C.dim);
  }else{
   const p=staticStage('模型条件 · 等势点与场线',['理想给定外静电场；试探电荷小，不扰动场源','电势能是电荷及场相互作用系统的量','本匀强模型：同x点等势；沿+x场线电势降低','电势零不推出电场零；Ep零可因q零或φ零','A由外部导引走预设路线；B在同P静态比较','不模拟装置，不由扫描推速度、加速度或动能']);
   const g=svg('g',{'data-role':'equipotential-static'},p);[160,360,560].forEach((x,i)=>{line(g,x,585,x,730,C.field,{'stroke-dasharray':'5 6'});txt(g,x-28,765,[600,400,200][i]+' V',18,C.field);});[620,680].forEach(y=>{line(g,130,y,660,y,C.green);svg('path',{d:'M660,'+y+' l-12,-6 v12 Z',fill:C.green},g);});txt(g,700,655,'E沿+x',21,C.green);txt(g,700,700,'沿线φ降低',19,C.field);
  }
  state.view.p.querySelectorAll('text').forEach(e=>{if(Number(e.getAttribute('y'))>=185)explain(e);});const b=box('只读补充 · 不改变实验设置');para(b,'本卡用于概念与纸笔对照；不会新增完整试次。','ch42-small');exports(b);applyTeacher();
 }
 function askSupplement(id,done){const b=document.querySelector('.ch42-control');button(b,'已阅读本卡，继续',()=>{log('supplement-read',{id,scientificTrialAdded:false,completionVerified:false});done();},'supplement-next');}
 function setTeacher(enabled){if(typeof enabled!=='boolean')throw new TypeError('teacher requires boolean');state.teacher=enabled;log('teacher-toggle',{enabled,source:'api'});const c=document.getElementById('ch42-teacher');if(c)c.checked=enabled;applyTeacher();}
 root.Ch42UI={state,stage,staticStage,runGate,askGate,guardStep,media,supplementBeat,askSupplement,paperTasks,exportCSV,exportLog,setTeacher};
})(typeof window==='object'?window:globalThis);
