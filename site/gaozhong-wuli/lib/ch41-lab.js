/* CH41_NUMERIC_KERNEL_BEGIN */
(function(root){
 'use strict';
 const made=new WeakSet();
 const summaryPolicy='latest-session-summary; not contemporaneous per trial';
 const scope='shield: ideal closed neutral conductor, charge-free cavity, electrostatic equilibrium, same P superposition; particle: horizontal smooth supported plane, top view, uniform prescribed field, no friction/drag/space-charge, stop immediately before first plate contact or at exit; not industrial efficiency';
 const configs=Object.freeze({
  shield:Object.freeze({control:'E0_N_per_C',unit:'N/C',min:-4000,max:4000,step:500,default:2000,values:Object.freeze(Array.from({length:17},(_,i)=>-4000+500*i)),required:Object.freeze([-4000,-2000,0,2000,4000]),repeat:2000,sample_count:1}),
  particle:Object.freeze({control:'q_nC',unit:'nC',min:-4,max:4,step:.5,default:-2,values:Object.freeze(Array.from({length:17},(_,i)=>-4+.5*i)),required:Object.freeze([-2,-1,-.5,0,.5,1,2]),repeat:-1,sample_count:81})
 });
 const sampleFields=Object.freeze(['t_s','x_m','y_m','vx_mps','vy_mps','E_applied_x_N_per_C','E_induced_x_N_per_C','E_net_x_N_per_C','E_metal_N_per_C','E_cavity_N_per_C','E_y_N_per_C','Fy_N','ay_mps2','K0_J','K_J','delta_K_J','W_electric_J','E_applied_direction','E_induced_direction','E_net_direction','E_direction','F_direction','at_end','phase','end_reason','plate','target_collected']);
 const columns=Object.freeze(['trial','mode','control','control_unit','E0_N_per_C','q_nC','q_C','m_kg','Ey_N_per_C','vx0_mps','L_m','h_m','t_exit_s','t_hit_s','t_end_s',...sampleFields,'model_scope','summary_policy','learning_summary']);
 function settings(mode){
  if(arguments.length!==1||typeof mode!=='string'||!Object.prototype.hasOwnProperty.call(configs,mode))throw new TypeError('settings requires exactly one primitive mode: shield or particle');
  return configs[mode];
 }
 function model(mode,control){
  if(arguments.length!==2)throw new TypeError('model requires exactly mode and control');
  const cfg=settings(mode);
  if(typeof control!=='number'||!Number.isFinite(control)||!cfg.values.includes(control))throw new RangeError('control must be a primitive finite number in the exact 17-value domain');
  const c=control===0?0:control,a=mode==='shield',abs=Math.abs(c);
  const hit=a||c===0?null:Math.sqrt(.36/abs),end=a?null:abs>1?hit:.6;
  const reason=a?'static-equilibrium':abs>1?'plate-contact':abs===1?'exit-plate-edge':'exit';
  const plate=a||abs<1?null:c<0?'upper-positive':'lower-negative';
  const m=Object.freeze({mode,control:c,control_unit:cfg.unit,E0_N_per_C:a?c:null,q_nC:a?null:c,q_C:a?null:c*1e-9,m_kg:a?null:1e-6,Ey_N_per_C:a?null:-1000,vx0_mps:a?null:1,L_m:a?null:.6,h_m:a?null:.18,t_exit_s:a?null:.6,t_hit_s:hit,t_end_s:end,end_reason:reason,plate,model_scope:scope});
  made.add(m);return m;
 }
 function direction(v,positive,negative){return v===0?'none':v>0?positive:negative;}
 function sample(m,t){
  if(arguments.length!==2||!made.has(m))throw new TypeError('sample requires exactly a kernel model and scientific time');
  if(m.mode==='shield'){
   if(t!==null)throw new TypeError('shield accepts only null scientific time');
   const c=m.control,induced=c===0?0:-c;
   return Object.freeze({t_s:null,x_m:null,y_m:null,vx_mps:null,vy_mps:null,E_applied_x_N_per_C:c,E_induced_x_N_per_C:induced,E_net_x_N_per_C:0,E_metal_N_per_C:0,E_cavity_N_per_C:0,E_y_N_per_C:null,Fy_N:null,ay_mps2:null,K0_J:null,K_J:null,delta_K_J:null,W_electric_J:null,E_applied_direction:direction(c,'right','left'),E_induced_direction:direction(induced,'right','left'),E_net_direction:'none',E_direction:null,F_direction:null,at_end:true,phase:'static-equilibrium',end_reason:m.end_reason,plate:null,target_collected:null});
  }
  if(typeof t!=='number'||!Number.isFinite(t)||t<0||t>m.t_end_s)throw new RangeError('particle time must be finite and within [0,t_end_s]');
  const time=t===0?0:t,q=m.q_nC,a=q===0?0:-q,force=q===0?0:-q*1e-6,vy=a===0||time===0?0:a*time,atEnd=time===m.t_end_s;
  const y=a===0||time===0?0:atEnd&&m.plate!==null?(q<0?.18:-.18):.5*a*time*time;
  const delta=.5*1e-6*vy*vy,work=force===0||y===0?0:force*y;
  return Object.freeze({t_s:time,x_m:time,y_m:y,vx_mps:1,vy_mps:vy,E_applied_x_N_per_C:null,E_induced_x_N_per_C:null,E_net_x_N_per_C:null,E_metal_N_per_C:null,E_cavity_N_per_C:null,E_y_N_per_C:-1000,Fy_N:force,ay_mps2:a,K0_J:.5e-6,K_J:.5e-6+delta,delta_K_J:delta,W_electric_J:work,E_applied_direction:null,E_induced_direction:null,E_net_direction:null,E_direction:'negative-y',F_direction:direction(force,'positive-y','negative-y'),at_end:atEnd,phase:atEnd?(m.plate===null?'at-exit':'immediately-before-contact'):'in-flight',end_reason:m.end_reason,plate:atEnd?m.plate:null,target_collected:atEnd?m.plate==='upper-positive':false});
 }
 function samples(m){
  if(arguments.length!==1||!made.has(m))throw new TypeError('samples requires exactly one kernel model');
  return Object.freeze(m.mode==='shield'?[sample(m,null)]:Array.from({length:81},(_,i)=>sample(m,i===80?m.t_end_s:m.t_end_s*i/80)));
 }
 function csvCell(v){
  if(v===null||v===undefined)return '';
  let s=String(v);
  if(typeof v==='string'&&/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-−@]/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 }
 function toCSV(trials,summary){
  if(arguments.length!==2||!Array.isArray(trials)||typeof summary!=='string')throw new TypeError('toCSV requires exactly trials array and primitive summary string; stringify JSON first');
  const rows=[columns.join(',')];let n=0;
  trials.forEach(trial=>{
   if(!trial||trial.complete!==true)return;
   const m=trial.model,ss=samples(m);n++;
   ss.forEach(s=>{const row=Object.assign({trial:n},m,s,{summary_policy:summaryPolicy,learning_summary:summary});rows.push(columns.map(k=>csvCell(row[k])).join(','));});
  });
  return '\uFEFF'+rows.join('\r\n')+'\r\n';
 }
 const kernel=Object.freeze({model,settings,sample,samples,toCSV,columns,sampleFields,summaryPolicy,scope});
 root.Ch41Lab=kernel;
 if(typeof module==='object'&&module.exports)module.exports=kernel;
})(typeof window==='object'?window:globalThis);
/* CH41_NUMERIC_KERNEL_END */
/* UI is appended after the frozen numeric prefix. */
(function(root){
 'use strict';
 if(typeof document==='undefined')return;
 const K=root.Ch41Lab,C={ink:'#1f2427',dim:'#59615d',field:'#2f6fd0',force:'#c8402f',green:'#1f8a5f',energy:'#d1741a'};
 const state={teacher:false,locked:false,hideExplanations:false,showApplied:true,showInduced:true,showNet:true,showField:true,showForce:true,complete:{},learning:{},log:[],trials:[],running:false,paused:false,gate:null,view:null};
 function log(action,detail){state.log.push({sequence:state.log.length+1,wallClockISO:new Date().toISOString(),action,detail});}
 function svg(tag,attrs,parent,value){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(value!==undefined)e.textContent=value;if(parent)parent.appendChild(e);return e;}
 function set(e,k,v){e.setAttribute(k,v);}
 function txt(p,x,y,value,size=21,color=C.ink){return svg('text',{x,y,'font-size':size,'font-family':'PingFang SC, sans-serif',fill:color},p,value);}
 function line(p,x1,y1,x2,y2,color=C.dim,attrs={}){return svg('line',Object.assign({x1,y1,x2,y2,stroke:color,'stroke-width':2},attrs),p);}
 function explain(e){set(e,'data-ch41-explanation','true');return e;}
 function clearPanels(){document.querySelectorAll('.ch41-control').forEach(e=>e.remove());}
 function base(title,sub){clearPanels();const p=panel(0);set(p,'data-ch41-panel','true');txt(p,85,65,title,32);txt(p,85,105,sub,17,C.dim);return p;}
 function staticStage(title,rows,marks){const p=base(title,'屏幕探究计划15—20分钟 · 同节纸笔A 10分钟+B 10分钟=20分钟');rows.forEach((s,i)=>{const e=txt(p,110,185+i*58,s,21,i===0?C.field:C.ink);if(marks&&marks[i]!==undefined){put(e,{o:0});show(e,marks[i],.3);}});state.view={p,g:null,plots:[],model:null,sample:null};applyTeacher();return p;}
 function fmt(v){if(v===null)return '不适用';if(v===0)return '0';if(Math.abs(v)<.001)return v.toExponential(5);return String(Number(v.toPrecision(7)));}
 function vector(p,kind,quantity,unit,x,y,scale,axis,label,color){
  const a=svg('g',{'data-ch41-vector':kind,'data-quantity':quantity,'data-unit':unit,'data-scale-px-per-unit':scale,'data-origin-x':x,'data-origin-y':y,'data-axis':axis},p);
  const shaft=line(a,x,y,x,y,color,{'stroke-width':4,'data-role':'shaft'}),head=svg('path',{'data-role':'head',fill:color},a),labelEl=txt(a,axis==='x'?x-185:x-50,axis==='x'?y-15:y-25,label,17,color);set(labelEl,'data-role','vector-label');
  function update(value){const xx=x+(axis==='x'?value*scale:0),yy=y-(axis==='y'?value*scale:0),dx=xx-x,dy=yy-y,n=Math.hypot(dx,dy);set(a,'data-value',value);set(a,'data-end-x',xx);set(a,'data-end-y',yy);set(a,'data-direction',value===0?'none':axis==='x'?(value>0?'right':'left'):(value>0?'positive-y':'negative-y'));set(shaft,'x2',xx);set(shaft,'y2',yy);if(n===0)set(head,'d','');else{const ux=dx/n,uy=dy/n,h=Math.min(9,n*.4);set(head,'d','M'+xx+','+yy+' L'+(xx-h*ux-h*.55*uy)+','+(yy-h*uy+h*.55*ux)+' L'+(xx-h*ux+h*.55*uy)+','+(yy-h*uy-h*.55*ux)+' Z');}labelEl.textContent=label+' = '+fmt(value)+' '+unit;}
  return {a,shaft,head,label:labelEl,update,quantity,unit,scale,x,y,axis};
 }
 function plot(p,key,unit,xMin,xMax,yMin,yMax,left,right,top,bottom,xUnit){
  const pg=svg('g',{'data-ch41-plot':key,'data-unit':unit,'data-x-min':xMin,'data-x-max':xMax,'data-y-min':yMin,'data-y-max':yMax,'data-x-left':left,'data-x-right':right,'data-y-top':top,'data-y-bottom':bottom},p);
  const x=v=>left+(v-xMin)/(xMax-xMin)*(right-left),y=v=>bottom-(v-yMin)/(yMax-yMin)*(bottom-top);
  [yMin,0,yMax].forEach(v=>{line(pg,left,y(v),right,y(v),'#d9d5c9',{'stroke-width':1});const label=txt(pg,left-10,y(v)+5,String(v),15,C.dim);set(label,'text-anchor','end');});
  line(pg,left,top,left,bottom);line(pg,left,bottom,right,bottom);[xMin,(xMin+xMax)/2,xMax].forEach(v=>{line(pg,x(v),bottom,x(v),bottom+6);const t=txt(pg,x(v),bottom+25,String(v),15,C.dim);set(t,'text-anchor','middle');});
  txt(pg,left,top-22,key+' / '+unit,18);txt(pg,(left+right)/2-25,bottom+49,xUnit,17);
  return {pg,key,x,y,xMin,xMax,yMin,yMax,left,right,top,bottom};
 }
 function plotLine(t,quantity,color){const path=svg('path',{'data-role':'plot-line','data-quantity':quantity,fill:'none',stroke:color,'stroke-width':2.5},t.pg),marker=svg('circle',{'data-role':'plot-marker','data-quantity':quantity,r:5,fill:color,stroke:'#fff','stroke-width':1.5},t.pg);return {quantity,path,marker};}
 function latestModel(mode){for(let i=state.trials.length-1;i>=0;i--)if(state.trials[i].complete&&state.trials[i].model.mode===mode)return state.trials[i].model;return K.model(mode,K.settings(mode).default);}
 function stage(mode,m=latestModel(mode),time=mode==='shield'?null:0,formula=false){
  const a=mode==='shield',p=base(a?'A · 同一P：外施场与感应场':'B · 水平光滑支承平面上的示踪颗粒',a?'闭合连续中性导体 · 腔内无电荷 · 已达静电平衡 · 外源保持':'俯视：x、y均为水平坐标；重力与支持力在画面外平衡；接触前/出口截断');
  const g=svg('g',{'data-ch41-stage':mode,'data-mode':mode,'data-position-px-per-m':a?'not-applicable':900},p),vectors=[],plots=[],energyBars=[];
  let body=null,trajectory=null,signs=[],energyNote=null;
  const readout=txt(g,110,a?485:550,'',19);set(readout,'data-role','science-readout');
  const secondRead=txt(g,110,a?520:580,'',17,C.dim);set(secondRead,'data-role','secondary-readout');
  if(a){
   svg('rect',{x:130,y:175,width:290,height:265,rx:55,fill:'#d9d9d3',stroke:C.ink,'stroke-width':3,'data-role':'metal-wall'},g);
   svg('rect',{x:165,y:210,width:220,height:195,rx:30,fill:'#fffef9',stroke:'#92978d','stroke-width':2,'data-role':'charge-free-cavity'},g);
   svg('circle',{cx:275,cy:305,r:5,fill:C.ink,'data-role':'point-P'},g);txt(g,290,310,'P',22);txt(g,185,355,'空腔：无内部电荷',17);txt(g,145,465,'灰色为金属壁；尺寸不作数值量',16,C.dim);
   [[145,265],[145,365],[405,265],[405,365]].forEach(([x,y])=>signs.push(txt(g,x-6,y,'',23,C.force)));
   txt(g,505,150,'以下三行均对应同一个P，非壳外总场',18,C.dim);
   vectors.push(vector(g,'applied','E_applied_x_N_per_C','N/C',735,230,.05,'x','外施贡献',C.field),vector(g,'induced','E_induced_x_N_per_C','N/C',735,315,.05,'x','感应贡献',C.force),vector(g,'net','E_net_x_N_per_C','N/C',735,400,.05,'x','合场',C.green));
   txt(g,505,440,'固定比例：0.05 px/(N/C)；向右为+x',17,C.dim);
   const t=plot(p,'same-P-fields','N/C',-4000,4000,-4500,4500,180,945,590,755,'E0 / (N/C)');
   t.lines=[plotLine(t,'E_applied_x_N_per_C',C.field),plotLine(t,'E_induced_x_N_per_C',C.force),plotLine(t,'E_net_x_N_per_C',C.green)];
   const ss=K.settings('shield').values.map(c=>({c,s:K.sample(K.model('shield',c),null)}));
   t.lines.forEach(l=>set(l.path,'d',ss.map(({c,s},i)=>(i?'L':'M')+t.x(c)+','+t.y(s[l.quantity])).join(' ')));plots.push(t);
   txt(p,180,845,'蓝：外施；红：感应；绿：合场。横轴为设置，不是时间。',18,C.dim);
  }else{
   line(g,220,175,760,175,C.force,{'stroke-width':5,'data-role':'upper-positive-plate'});line(g,220,499,760,499,C.field,{'stroke-width':5,'data-role':'lower-negative-plate'});
   txt(g,225,152,'上侧正收集板  y=+0.18 m',19,C.force);txt(g,225,526,'下侧负对侧板  y=−0.18 m',17,C.field);
   line(g,220,337,760,337,'#aaa99f',{'stroke-dasharray':'5 5'});line(g,220,190,220,490,'#c9c6bb',{'stroke-dasharray':'4 5'});line(g,760,190,760,490,'#c9c6bb',{'stroke-dasharray':'4 5'});
   txt(g,120,330,'入口 x=0',16,C.dim);txt(g,650,365,'+x 向右',16,C.dim);txt(g,120,210,'+y 向上',16,C.dim);txt(g,655,475,'出口 x=0.6 m',16,C.dim);
   trajectory=svg('path',{'data-role':'trajectory',fill:'none',stroke:C.green,'stroke-width':3},g);body=svg('circle',{'data-role':'particle-body',cx:220,cy:337,r:7,fill:C.energy,stroke:C.ink,'stroke-width':1.5},g);
   txt(g,805,155,'独立矢量示意',18);txt(g,805,182,'不是第二位置',16,C.dim);
   vectors.push(vector(g,'field','E_y_N_per_C','N/C',855,245,.08,'y','E_y',C.field),vector(g,'force','Fy_N','N',950,405,2e7,'y','F_y',C.force));
   set(vectors[1].label,'x',800);set(vectors[1].label,'y',525);set(vectors[1].label,'font-size',16);
   txt(g,800,350,'E: 0.08 px/(N/C)',15,C.dim);txt(g,800,500,'F: 2×10⁷ px/N',15,C.dim);
   const t=plot(p,'y_m','m',0,.6,-.2,.2,160,500,625,775,'t / s');t.lines=[plotLine(t,'y_m',C.green)];plots.push(t);
   txt(p,620,603,'能量 / J；统一0…1.3×10⁻⁶ J刻度',17,C.energy);
   [['K_J','K',650,C.energy],['delta_K_J','ΔK',710,C.green],['W_electric_J','W电',770,C.force]].forEach(([quantity,label,y,color])=>{
    const group=svg('g',{'data-ch41-energy':quantity,'data-unit':'J','data-min':0,'data-max':1.3e-6,'data-x-left':650,'data-x-right':950,'data-scale-px-per-J':300/1.3e-6},p);
    txt(group,570,y+5,label,18,color);svg('rect',{x:650,y:y-12,width:300,height:18,fill:'#e5e1d5','data-role':'bar-track'},group);
    const bar=svg('rect',{x:650,y:y-12,width:0,height:18,fill:color,'data-role':'energy-bar','data-quantity':quantity},group),labelEl=txt(group,650,y+31,'',16,color);set(labelEl,'data-role','energy-readout');energyBars.push({group,bar,label:labelEl,quantity,x:650,y:y-12,scale:300/1.3e-6});
   });
   energyNote=txt(p,600,845,'',16,C.dim);set(energyNote,'data-role','energy-note');
  }
  const equation=explain(txt(p,110,875,a?'同P叠加：E外施,x+E感应,x=0；金属与空腔零场条件分别核对':'F_y=qE_y；a_y=F_y/m；x=t；y=½a_y t²；W电=F_y y=ΔK',17,C.green));set(equation,'data-ch41-formula','true');set(equation,'data-enabled',formula);
  let current=m,currentSample=null;
  function update(mm,t){
   if(mm.mode!==mode)throw new TypeError('view mode is fixed');
   const s=K.sample(mm,t);current=mm;currentSample=s;Object.entries(s).forEach(([k,v])=>{g.dataset[k]=String(v);});g.dataset.control=String(mm.control);set(g,'data-t-s',s.t_s===null?'null':s.t_s);
   vectors.forEach(v=>v.update(s[v.quantity]));
   if(a){signs.forEach((e,i)=>{e.textContent=mm.control===0?'':((i<2)===(mm.control>0)?'−':'+');set(e,'data-role','qualitative-surface-sign');});
    readout.textContent='P：E外施,x='+fmt(s.E_applied_x_N_per_C)+'；E感应,x='+fmt(s.E_induced_x_N_per_C)+'；合场=0 N/C';secondRead.textContent='金属材料内部 E=0；空腔 E=0（本模型条件）。表面符号成对示意，不计量密度。';
    plots[0].lines.forEach(l=>{set(l.marker,'cx',plots[0].x(mm.control));set(l.marker,'cy',plots[0].y(s[l.quantity]));set(l.marker,'data-value',s[l.quantity]);set(l.marker,'data-control',mm.control);});
   }else{
    set(body,'cx',220+900*s.x_m);set(body,'cy',337-900*s.y_m);set(body,'data-x-m',s.x_m);set(body,'data-y-m',s.y_m);
    const ss=Array.from({length:81},(_,i)=>K.sample(mm,i===80?t:t*i/80));
    set(trajectory,'d',ss.map((v,i)=>(i?'L':'M')+(220+900*v.x_m)+','+(337-900*v.y_m)).join(' '));
    const l=plots[0].lines[0];set(l.path,'d',ss.map((v,i)=>(i?'L':'M')+plots[0].x(v.t_s)+','+plots[0].y(v.y_m)).join(' '));set(l.marker,'cx',plots[0].x(t));set(l.marker,'cy',plots[0].y(s.y_m));set(l.marker,'data-value',s.y_m);set(l.marker,'data-t-s',t);
    energyBars.forEach(e=>{set(e.bar,'width',s[e.quantity]*e.scale);set(e.bar,'data-value',s[e.quantity]);set(e.group,'data-value',s[e.quantity]);e.label.textContent=fmt(s[e.quantity])+' J';});
    readout.textContent='科学 t='+fmt(t)+' s；x='+fmt(s.x_m)+' m；y='+fmt(s.y_m)+' m；q='+mm.control+' nC';
    secondRead.textContent='v_x=1 m/s；v_y='+fmt(s.vy_mps)+' m/s；a_y='+fmt(s.ay_mps2)+' m/s²；E_y=−1000 N/C';
    energyNote.textContent='K0=5×10⁻⁷ J；'+(s.at_end?(s.plate===null?'出口未接触板':s.end_reason==='exit-plate-edge'?'恰到出口板缘（接触前）':'首次到板前瞬间'):'飞行中，未模拟碰撞');
   }
   set(readout,'data-sample',JSON.stringify(s));applyTeacher();return s;
  }
  const view={p,g,vectors,plots,energyBars,body,trajectory,readout,secondRead,equation,update,get model(){return current;},get sample(){return currentSample;}};state.view=view;update(m,time);return view;
 }
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
 function box(title){clearPanels();const b=el('section','ch41-control');b.setAttribute('aria-label',title);b.appendChild(el('h2','',title));document.getElementById('ui').appendChild(b);return b;}
 function para(b,value,cls=''){const e=el('p',cls,value);b.appendChild(e);return e;}
 function button(b,label,fn,id){const e=el('button','ch41-button',label);e.type='button';if(id)e.id='ch41-'+id;e.addEventListener('click',fn);b.appendChild(e);return e;}
 function field(b,label,value,id,tag='textarea'){const l=el('label','',label),e=el(tag);if(tag==='textarea')e.rows=2;else{e.type='text';e.inputMode='decimal';}e.value=value||'';e.id='ch41-'+id;e.setAttribute('aria-label',label);l.appendChild(e);b.appendChild(l);return e;}
 function applyTeacher(){
  document.querySelectorAll('[data-ch41-explanation]').forEach(e=>{e.style.display=state.hideExplanations?'none':'';});
  document.querySelectorAll('[data-ch41-formula]').forEach(e=>{e.style.display=state.hideExplanations||e.getAttribute('data-enabled')!=='true'?'none':'';});
  const switches={applied:'showApplied',induced:'showInduced',net:'showNet',field:'showField',force:'showForce'};
  document.querySelectorAll('[data-ch41-vector]').forEach(e=>{set(e,'display',state[switches[e.getAttribute('data-ch41-vector')]]&&Number(e.getAttribute('data-value'))!==0?'inline':'none');});
  const c=document.getElementById('ch41-control');if(c)c.disabled=state.locked||state.running;
 }
 function teacher(b){
  const a=state.view&&state.view.model&&state.view.model.mode==='shield';
  const toggles=a?[['showApplied','显示外施贡献矢量','show-applied'],['showInduced','显示感应贡献矢量','show-induced'],['showNet','显示合场矢量（零时隐藏）','show-net']]:[['showField','显示电场 E 矢量','show-field'],['showForce','显示电场力 F 矢量','show-force']];
  [...toggles,['teacher','教师模式：允许跳转，不代答','teacher'],['locked','教师锁定唯一参数','locked'],['hideExplanations','教师隐藏解释与方程','hide-explanations']].forEach(([key,label,id])=>{const l=el('label','ch41-teacher'),c=el('input');c.type='checkbox';c.checked=state[key];c.id='ch41-'+id;c.dataset.role=key;l.appendChild(c);l.appendChild(document.createTextNode(label));b.appendChild(l);c.addEventListener('change',()=>{state[key]=c.checked;log('display-or-teacher-control',{key,enabled:c.checked});applyTeacher();});});applyTeacher();
 }
 function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function exportCSV(){return K.toCSV(state.trials,JSON.stringify(state.learning));}
 function exportLog(){return JSON.stringify({scope:'session only; wallClockISO is log metadata, not scientific time',summary_policy:K.summaryPolicy,completionVerified:false,learning:state.learning,trials:state.trials,log:state.log},null,2);}
 function exports(b){const csv=button(b,'导出完整试次 CSV',()=>{download('ch41-complete-trials.csv','text/csv;charset=utf-8',exportCSV());log('export-csv',{trials:state.trials.length,summary_policy:K.summaryPolicy});},'export-csv');csv.disabled=!state.trials.length;button(b,'导出学习日志 JSON',()=>download('ch41-learning-log.json','application/json',exportLog()),'export-log');para(b,'A每完整设置1行，B每完整试次81条科学时间；最新会话摘要不是当时作答。','ch41-small');teacher(b);return csv;}
 function modeOf(id){return id.startsWith('a-')?'shield':'particle';}
 function finishGate(id,done){state.complete[id]=true;log('gate-complete',{id,causalExplanationVerified:false});done();}
 function records(b,mode){const wrap=el('div','ch41-table-scroll'),table=el('table','ch41-records');table.dataset.role='records';table.appendChild(el('caption','','本段完整试次末态（全部保留，含重复）'));const header=el('tr');(mode==='shield'?['#','E0/N/C','外施/N/C','感应/N/C','合场/N/C']:['#','q/nC','t_end/s','x/m','y/m','v_y/m/s','终止事件']).forEach(s=>header.appendChild(el('th','',s)));table.appendChild(header);state.trials.forEach((trial,i)=>{if(!trial.complete||trial.model.mode!==mode)return;const m=trial.model,s=K.sample(m,mode==='shield'?null:m.t_end_s),row=el('tr');(mode==='shield'?[i+1,m.control,s.E_applied_x_N_per_C,s.E_induced_x_N_per_C,s.E_net_x_N_per_C]:[i+1,m.control,fmt(s.t_s),fmt(s.x_m),fmt(s.y_m),fmt(s.vy_mps),s.end_reason+(s.plate?' / '+s.plate:'')]).forEach(v=>row.appendChild(el('td','',String(v))));table.appendChild(row);});wrap.appendChild(table);b.appendChild(wrap);return wrap;}
 function predict(id,done){const a=modeOf(id)==='shield',b=box(a?'A · 先独立预测':'B · 先独立预测');para(b,a?'外施场加倍，闭合无内部电荷空腔的合场是否也加倍？是否必须接地才能屏蔽？':'带负电的颗粒是否一定能到达正收集板？先判断，再用七种设置检验。');const choice=el('select');choice.id='ch41-prediction';choice.setAttribute('aria-label','预测选择');['请选择',...(a?['腔内合场加倍，必须接地','腔内合场加倍，不必接地','腔内合场不加倍，必须接地','腔内合场不加倍，不必接地','暂不能判断']:['一定到达正收集板','不一定，要看来得及到板吗','负电荷不受电场力','暂不能判断'])].forEach((s,i)=>{const o=el('option','',s);o.value=String(i);choice.appendChild(o);});b.appendChild(choice);const old=state.learning[id];if(old)choice.value=String(old.option);const reason=field(b,'写出原理由（保留原想法）',old?old.reason:'','predict-reason'),msg=para(b,'教师请至少留30秒独立思考。非空不等于因果解释通过。','ch41-small');button(b,'保存预测并继续',()=>{if(choice.value==='0'||!reason.value.trim()){msg.textContent='请选择并写下原理由。';return;}const attempt={option:Number(choice.value),prediction:choice.options[choice.selectedIndex].textContent,reason:reason.value,causalExplanationVerified:false};if(!state.learning[id])state.learning[id]=attempt;log('prediction',{id,...attempt,originalRetained:true});finishGate(id,done);},'predict-save');exports(b);}
 const fixedRows={
  shield:['唯一变量 E0：−4000…4000 N/C，步长500，共17值','闭合连续中性导体；空腔无电荷；已静态平衡','P固定在空腔；外部源保持；不计算壳外邻近总场','约2秒是界面观察确认；静态观察不定义运动的科学时间'],
  particle:['唯一变量 q：−4…4 nC，步长0.5，共17值','m=1×10⁻⁶ kg；E_y=−1000 N/C；v_x0=1 m/s','入口(0,0)，出口L=0.6 m；上下板y=±0.18 m','忽略摩擦、空气阻力、边缘场与空间电荷扰场','首次板接触前或出口截断；不模拟吸附碰撞','4秒为慢放；科学t到各设置的真实终止时刻']
 };
 function fixed(id,done){const mode=modeOf(id),b=box('固定条件与唯一变量');fixedRows[mode].forEach(s=>para(b,s));if(mode==='particle')para(b,'水平光滑支承平面俯视，画面+y不是竖直高度。重力与支持力在画面外平衡；这是课堂定量类比，不是工业效率模型。','ch41-small');button(b,'确认固定条件，进入观察',()=>finishGate(id,done),'fixed-next');exports(b);}
 function observe(id,done){
  const mode=modeOf(id),a=mode==='shield',cfg=K.settings(mode),b=box(a?'五种设置与一次重复 · 静态观察':'七种设置与一次重复 · 科学时间运动');
  const label=el('label','',a?'外施场 E0 / (N/C)':'带符号电荷量 q / nC'),control=el('input');Object.assign(control,{id:'ch41-control',type:'range',min:String(cfg.min),max:String(cfg.max),step:String(cfg.step),value:String(latestModel(mode).control)});control.setAttribute('aria-label',label.textContent);control.dataset.role='control';label.appendChild(control);b.appendChild(label);
  const info=para(b,''),status=para(b,'选好唯一变量后运行。'),need=para(b,'');status.dataset.role='observation-status';status.setAttribute('aria-live','polite');
  let table=records(b,mode),m=K.model(mode,Number(control.value)),raf=0,token=0,currentT=a?null:0,maxSeen=0,last=null,elapsed=0;const view=state.view;
  const seekControl=el('input');Object.assign(seekControl,{id:'ch41-seek',type:'range',min:'0',max:a?'0':String(m.t_end_s),step:'any',value:'0'});seekControl.setAttribute('aria-label',a?'静态设置无科学时间回看':'回看已观察的科学时间 / s');b.appendChild(seekControl);
  function counts(){const items=state.trials.filter(t=>t.complete&&t.model.mode===mode),have=new Set(items.map(t=>t.model.control)),repeat=items.filter(t=>t.model.control===cfg.repeat).length;return {have,repeat,ready:cfg.required.every(v=>have.has(v))&&repeat>=2};}
  function refresh(){const c=counts();info.textContent=cfg.control+' = '+m.control+' '+cfg.unit;need.textContent='必测：'+cfg.required.map(v=>(c.have.has(v)?'✓ ':'□ ')+v).join(' / ')+'；重复 '+cfg.repeat+'：'+c.repeat+'/2';table.remove();table=records(b,mode);next.disabled=!c.ready;run.disabled=state.running;pause.disabled=!state.running;pause.textContent=state.paused?'继续慢放 / 观察':'暂停慢放 / 观察';replay.disabled=state.running||!state.trials.some(t=>t.complete&&t.model.mode===mode);seekControl.disabled=a||state.running||maxSeen===0;csv.disabled=!state.trials.length;applyTeacher();}
  function cancel(){if(state.running)log('trial-cancel',{mode,control:m.control,t_s:currentT,complete:false});token++;if(raf)cancelAnimationFrame(raf);raf=0;state.running=false;state.paused=false;last=null;}
  function reset(){cancel();currentT=a?null:0;maxSeen=0;seekControl.max=a?'0':String(m.t_end_s);seekControl.value='0';view.update(m,currentT);}
  const run=button(b,a?'观察并确认此设置（约2秒）':'运行完整试次（约4秒慢放）',()=>{
   if(state.running)return;reset();state.running=true;const mine=++token,gen=P.gen,trialModel=m;elapsed=0;last=null;log('trial-start',{mode,control:m.control});refresh();
   function frame(now){
    if(mine!==token||P.gen!==gen)return;
    if(last===null)last=now;
    const dt=now-last;last=now;
    if(!document.hidden&&!state.paused)elapsed+=dt;
    const u=Math.min(1,elapsed/(a?2000:4000));currentT=a?null:u===1?trialModel.t_end_s:trialModel.t_end_s*u;maxSeen=a?0:Math.max(maxSeen,currentT);
    view.update(trialModel,currentT);seekControl.value=String(a?0:currentT);status.textContent=a?'静态观察确认中；不是科学时间。':'科学t='+fmt(currentT)+' s；界面约4秒慢放，与科学时间分开。';
    if(u<1){raf=requestAnimationFrame(frame);return;}
    raf=0;state.running=false;state.paused=false;const ss=K.samples(trialModel);state.trials.push(Object.freeze({model:trialModel,complete:true,samples:ss}));log('trial-complete',{mode,control:trialModel.control,rows:ss.length,end_reason:trialModel.end_reason});status.textContent=a?'已记录1行静态设置。':'已记录81条科学时间样本；终止事件：'+trialModel.end_reason+(trialModel.plate?' / '+trialModel.plate:'');refresh();
   }
   raf=requestAnimationFrame(frame);
  },'run');
  const pause=button(b,'暂停慢放 / 观察',()=>{if(!state.running)return;state.paused=!state.paused;last=null;log('trial-pause',{mode,paused:state.paused});refresh();},'pause');
  button(b,'重置 / 取消当前观察',()=>{reset();status.textContent='未完成试次已取消，已完成记录保留。';log('observation-reset',{mode,control:m.control});refresh();},'reset');
  const replay=button(b,'回看最近完整试次',()=>{if(state.running)return;m=latestModel(mode);control.value=String(m.control);currentT=a?null:m.t_end_s;maxSeen=a?0:m.t_end_s;seekControl.max=a?'0':String(m.t_end_s);seekControl.value=String(a?0:currentT);view.update(m,currentT);status.textContent='回看最近完整试次，不追加行。';log('trial-replay',{mode,control:m.control});refresh();},'replay');
  const next=button(b,'指定设置与重复齐备，进入重构',()=>{if(counts().ready)finishGate(id,done);},'observe-next'),csv=exports(b);
  para(b,a?'5种必测设置，再完整重复+2000；共6次。':'7种必测设置，再完整重复−1；共8次，每次81行。','ch41-small');para(b,'取消、离拍、回看、seek均不追加；切后台自动暂停。E与F复选框只控制可见性。','ch41-small');
  control.addEventListener('input',()=>{if(state.locked||state.running){control.value=String(m.control);return;}m=K.model(mode,Number(control.value));reset();log('parameter-change',{mode,control:m.control});status.textContent='参数已改变，尚未完成观察。';refresh();});
  seekControl.addEventListener('input',()=>{if(a||state.running)return;currentT=Math.max(0,Math.min(maxSeen,Number(seekControl.value)));seekControl.value=String(currentT);view.update(m,currentT);status.textContent='回看科学t='+fmt(currentT)+' s；不追加试次。';log('trial-seek',{mode,control:m.control,t_s:currentT});});
  const visibility=()=>{last=null;if(state.running){log('visibility-pause',{hidden:document.hidden});status.textContent=document.hidden?'后台暂停；不推进科学时间。':'已回前台，继续当前慢放。';}};document.addEventListener('visibilitychange',visibility);
  P.cleanup.push(()=>{cancel();document.removeEventListener('visibilitychange',visibility);});refresh();view.update(m,currentT);
 }
 const rebuilds={
  'a-rebuild1':['比较五种设置三种场的方向、大小和代数和。外源消失，还是同P叠加抵消？','引用至少正、负和零设置；分清移走导体时外源贡献与壳外邻近总场。'],
  'a-rebuild2':['空腔合场零，能推出没有外源、没有电子重分布吗？断开大地仍保持闭合条件又如何？','解释何时不能套空腔零场：带内部电荷、开口/网孔、尚未达静态平衡。'],
  'b-rebuild1':['用−2、−1、−0.5三组：受力方向正确，是否必定来得及到正收集板？','引用横向位移、停留时间、终止事件；区分先到板、出口板缘、出口未接触。'],
  'b-rebuild2':['q变正或为零时，去向、E的方向、W电与ΔK如何？你怎样修正原预测？','比较两板与中性出口；电场方向保持。用能量记录核对，不把中性未收集当无场。']
 };
 function rebuild(id,done){const mode=modeOf(id),b=box(id.endsWith('1')?'重构 · 第一追问':'重构 · 第二追问');para(b,rebuilds[id][0]);explain(para(b,rebuilds[id][1],'ch41-small'));const old=state.learning[id.startsWith('a-')?'a-predict':'b-predict'];if(old)para(b,'原预测：'+old.prediction+'；原理由：'+old.reason,'ch41-original');records(b,mode);const reason=field(b,'引用完整记录，说明保留或修正的理由',state.learning[id]||'','rebuild-reason'),msg=para(b,'文字非空只表示留痕，因果解释由教师核验。','ch41-small');button(b,'保存重构理由并继续',()=>{if(!reason.value.trim()){msg.textContent='请写出记录依据和解释。';return;}state.learning[id]=reason.value;log('reconstruction',{id,text:reason.value,causalExplanationVerified:false});finishGate(id,done);},'rebuild-save');exports(b);}
 function transfer(id,done){const a=modeOf(id)==='shield',b=box('新条件迁移 · 两个数值与理由');para(b,a?'仅纸笔新条件：E0=+6000 N/C，仍是闭合、腔内无电荷、已静态平衡。在同一P求感应场x分量与合场。':'仅纸笔新条件：v_x0改成2 m/s，其余条件同B。求恰在正收集板出口角到板的q临界/nC，以及q=−2 nC的出口y/m。');const old=state.learning[id],first=field(b,a?'E感应,x / (N/C)':'临界 q / nC',old?old.raw[0]:'','transfer-first','input'),second=field(b,a?'E合,x / (N/C)':'q=−2 nC 时出口 y / m',old?old.raw[1]:'','transfer-second','input'),reason=field(b,a?'说明同P叠加以及空腔零场的条件':'用F_y=qE_y、a_y=F_y/m与停留时间写推导',old?old.reason:'','transfer-reason'),msg=para(b,'新条件不扩大公共模型变量或参数域。错误尝试与空理由保留。','ch41-small');button(b,'核对迁移并继续',()=>{const raw=[first.value,second.value],expected=a?[-6000,0]:[-4,.09],pattern=/^[+\-−]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?$/,values=raw.map(v=>Number(v.trim().replace(/−/g,'-'))),numeric=raw.every(v=>pattern.test(v.trim()))&&values.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=Math.max(1e-14,1e-12*Math.abs(expected[i]))),attempt={id,raw,reason:reason.value,numericalCorrect:numeric,textRecorded:!!reason.value.trim(),causalExplanationVerified:false};state.learning[id]=attempt;log('transfer-attempt',attempt);if(!numeric||!reason.value.trim()){msg.textContent=a?'核对同P的矢量和、方向、单位与模型条件；请补理由。':'先由L/v_x求停留时间，再算y=½a_y t²，核对电荷符号并补理由。';return;}finishGate(id,done);},'transfer-check');exports(b);}
 function paperTasks(){return '9.4 静电的防止与利用｜同节纸笔A10+B10=20分钟\n姓名________ 班级________\nA（10分钟）：保留外施加倍与是否必须接地的原预测和理由。抄E0=−4000、−2000、0、2000、4000与重复2000的同P外施/感应/合场记录，画三条E-E0曲线。用两问解释叠加抵消、电子重分布、闭合无内部电荷静态边界及泄放与屏蔽。纸笔新条件E0=+6000N/C，求感应场x分量与合场，写条件与理由。\nB（10分钟）：保留“负电荷一定到正板？”的原预测。抄q=−2、−1、−.5、0、.5、1、2及重复−1的末态。画俯视轨迹与y-t曲线，写Fy=qEy、ay=Fy/m、x=t、y=½ayt²。用−2/−1/−.5区分方向正确与时间足够，比较正q去对侧及q0直行。列K0、K、ΔK、W电，解释碰撞前W电=ΔK。纸笔新条件vx0=2m/s，求恰到正板出口角的临界q/nC和q−2的出口y/m，写停留时间推导。\n解释尖端与光滑表面、避雷导电路径、喷漆/复印的定性应用；不提供现实工业操作。\n每段写：原预测与理由____ 完整证据____ 重构理由____ 迁移计算____\n教师核验：模型边界____ 方向与量纲____ 因果解释____ 纸笔完成____\n下载或点击仅记录任务，completionVerified=false；不代表纸笔完成。\n';}
 function paper(id,done){const b=box('同节离屏纸笔 · '+(modeOf(id)==='shield'?'A':'B')+' 10分钟');para(b,'A+B同节合计20分钟；本段抄完整指定与重复记录，保留原预测，写两追问证据解释和迁移推导。');para(b,'下载/点击仅表示记录任务；纸笔完成与解释质量由教师核验。','ch41-small');button(b,'下载本节纸笔任务',()=>{download('ch41-paper-tasks.txt','text/plain;charset=utf-8',paperTasks());log('paper-download',{id,completionVerified:false});},'paper-download');button(b,'已记录任务，继续',()=>{state.learning[id]={minutes:10,taskRecorded:true,completionVerified:false};log('paper-task-recorded',{id,minutes:10,completionVerified:false});finishGate(id,done);},'paper-next');exports(b);}
 function runGate(id){state.gate=id;const mode=modeOf(id),a=mode==='shield';if(id.endsWith('predict'))return staticStage(a?'A · 先预测再检验':'B · 先预测再检验',a?['闭合连续中性导体；腔内无电荷；静态平衡','外部源保持，观察点P固定在空腔','外施场加倍，腔内合场也加倍吗？必须接地吗？','保留原想法；教师先留至少30秒']:['水平光滑支承平面，俯视x/y均水平','电场固定向−y，颗粒水平入射','带负电就一定到达正收集板吗？','先写原理由，再做指定观察']);if(id.endsWith('fixed'))return staticStage('固定条件与唯一变量',fixedRows[mode]);if(id.endsWith('transfer'))return staticStage('迁移 · 只在纸笔改变新条件',a?['新E0=+6000 N/C；公共模型域不变','同一P：求感应场x分量及合场','写出叠加关系；核对空腔条件']:['新v_x0=2 m/s；其余同B；公共控制仍只有q','求恰到正收集板出口角的临界q/nC','再求q=−2 nC的出口y/m','写出停留时间、加速度与位移关系']);if(id.endsWith('paper'))return staticStage('同节纸笔 · 本段10分钟',['保留原预测和理由，抄完整及重复记录','两追问用证据重构，再做迁移计算','A+B同节20分钟，离屏完成','记录任务不代表完成；教师核验']);const m=latestModel(mode);return stage(mode,m,a?null:id.includes('rebuild')?m.t_end_s:0,id.includes('rebuild'));}
 function askGate(id,done){state.gate=id;if(id.endsWith('predict'))predict(id,done);else if(id.endsWith('fixed'))fixed(id,done);else if(id.endsWith('observe'))observe(id,done);else if(id.includes('rebuild'))rebuild(id,done);else if(id.endsWith('transfer'))transfer(id,done);else paper(id,done);}
 function guardStep(target){if(state.teacher)return target;for(let i=0;i<target;i++){const beat=root.CH41_BEATS&&root.CH41_BEATS[i];if(beat&&beat.gate&&!state.complete[beat.id])return i;}return target;}
 const mediaTitles={intro:'静电的防止与利用 · 先预测',balance:'金属材料内部与空腔条件',shield:'同P叠加抵消，外源仍在',q1:'快速检查一',prevent:'泄放与屏蔽分清',q2:'快速检查二',use:'静电应用 · 定量课堂类比',methodcard:'例题精讲',review:'回看证据与原理由',wrap:'四点带走',final1:'课后巩固 · 用条件和方程说明判断',finish:'屏幕探究结束'};
 const mediaRows={
  intro:['静电既可造成危害，也用于除尘、喷漆和复印','先保留预测与理由，再只改变一个变量','A观察静态场；B观察真实科学时间运动','用记录重构，做迁移，再回到同节纸笔'],
  balance:['中性导体：自由电子重新分布，不创造±电荷','静电平衡：金属材料内部合场为零','表面附近场方向垂直表面','空腔另需：闭合、腔内无电荷、已达静态平衡'],
  shield:['固定空腔内同一点P：分清外施与感应贡献','外施：若移走导体，外源在P的给定贡献','感应：导体电荷在同P贡献反向场','两贡献叠加抵消；外部源没有被消灭','不以接地为必要条件；开口网孔不能套理想零场'],
  q1:['对象：静电平衡的导体','此题“内部”局部约定为金属材料内部','先独立选择，再阅读反馈'],
  prevent:['泄放：给积累电荷提供通路；屏蔽：改变区域合场','教材金属链只作泄放概念，不是充分工程措施','等电位连接与对地接地不能混称','现实加油由专业人员依适用规程实施','尖端局部场与光滑表面不同，见后面的静态卡'],
  q2:['教材金属链的概念性问题','先区分静电防护与运动、质量、磁性','一条链不能当作现实油气设施充分措施'],
  use:['静电除尘、喷漆、复印：带电微粒受电场作用','这里是水平光滑支承平面的俯视课堂类比','重力和支持力在画面外平衡；x/y都水平','固定向−y的E，只改变带符号q','到板前或出口截断；不算吸附、碰撞和工业效率'],
  review:['① 金属内部零场，空腔另核条件','② 同P两场抵消，不是消灭外源','③ 方向正确还要看来得及；q0不代表无场','④ 接触前/出口W电=ΔK；保留全部尝试'],
  wrap:['① 静态平衡：自由电子重分布，金属内部合场零','② 闭合且腔内无电荷：屏蔽外静电场有条件','③ 泄放与屏蔽分清；尖端局部场较强','④ 微粒受力、运动还看时间与位移'],
  final1:['先独立辨认研究对象和模型条件','逐题作答，局部条件只在相关题出现','把关键条件、示意图和方程写在纸上'],
  finish:['保存预测、完整试次与重复记录、重构及迁移尝试','同节纸笔A 10分钟+B 10分钟，共20分钟','下载或记下任务不等于完成','解释质量与离屏完成仍由教师核验']
 };
 const markKeys={intro:['title','title','title','title'],balance:['go','go','force','force'],shield:['go','go','force','force','force'],prevent:['go','go','combine','combine','combine'],use:['go','go','go','force','force'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
 function media(id,m){const p=staticStage(mediaTitles[id],id==='methodcard'?LESSON23.workedExample:mediaRows[id],(markKeys[id]||[]).map(key=>m(key)));if(!['q1','q2','final1','finish'].includes(id))p.querySelectorAll('text').forEach(e=>{if(Number(e.getAttribute('y'))>=185)explain(e);});applyTeacher();if(!['q1','q2','final1','finish'].includes(id)){const b=box('会话记录与教师控制');exports(b);}}
 const supplement={
  tips:['尖端、光滑表面与防雷概念',['同一带电导体：尖端附近局部电场通常更强','强局部场可使附近空气电离，出现尖端放电','光滑球头与尖端对照：高压设备常避免尖锐突起','这里只作定性比较，不编放电阈值','防雷系统截受雷击并提供导电通路','不能说“中和云层，所以不会落雷”；不提供DIY步骤']],
  boundaries:['屏蔽、泄放与模型边界',['泄放：电荷有通路迁移；屏蔽：电荷重新分布改变合场','闭合空腔无内部电荷且静态平衡：本模型空腔E=0','完整闭合导体屏蔽外静电场，不以接地为必要条件','金属材料内部E=0，不能推出带内电荷空腔处处E=0','网孔、开口不套理想零场；本课不算衰减系数','不能推广成“屏蔽所有频率电磁波”']],
  applications:['静电应用 · 定性联系',['静电除尘：使粉尘带电，在电场中偏转沉积','静电喷漆：带电漆雾在电场作用下趋向工件','静电复印：利用静电图样吸附、转移墨粉','课堂B只用F=qE作运动类比，不计算工业效率','真实装置还受流场、颗粒性质、边缘场等影响','电荷方向正确不等于有限停留时间内必然收集']]
 };
 function supplementBeat(id){const [title,rows]=supplement[id];staticStage(title,rows);if(id==='tips'){
   const p=state.view.p,g=svg('g',{'data-role':'tip-vs-sphere'},p);svg('circle',{cx:270,cy:655,r:50,fill:'#d9d9d3',stroke:C.ink,'stroke-width':2},g);svg('path',{d:'M570,705 L570,650 L700,620 L570,590 L570,555',fill:'#d9d9d3',stroke:C.ink,'stroke-width':2},g);txt(g,205,750,'光滑球头',20);txt(g,590,750,'尖端局部场较强',20,C.force);txt(g,125,800,'形状与符号仅作定性示意；没有定量场线或放电阈值。',18,C.dim);
  }state.view.p.querySelectorAll('text').forEach(e=>{if(Number(e.getAttribute('y'))>=185)explain(e);});const b=box('静态补充 · 课堂概念');para(b,'不新增数值控制，不给现实工业或防雷操作步骤。','ch41-small');exports(b);}
 function askSupplement(id,done){const b=document.querySelector('.ch41-control');button(b,'已阅读本卡，继续',()=>{log('supplement-read',{id,completionVerified:false});done();},'supplement-next');}
 function practiceBoundary(){
  const conditions={
   'p-1':'局部对象：完整导体壳，空腔内无电荷，已达静电平衡；“内部”指金属材料内部。',
   'p-2':'局部模型：闭合连续导体壳，腔内无电荷，已达静电平衡；区分金属材料与空腔，不作高频推广。',
   'p-5':'局部范围：只讨论静态外电场。空腔零场须闭合、腔内无电荷、已静态平衡；网孔或开口不能套理想零场。'
  };
  const apply=()=>document.querySelectorAll('.card').forEach(card=>{const source=root.CH41_SOURCE;if(!source)return;const q=source.practice.find(q=>card.textContent.includes(q.prompt));if(!q||!conditions[q.id]||card.querySelector('[data-ch41-local-condition]'))return;const e=el('p','ch41-local-condition',conditions[q.id]);set(e,'data-ch41-local-condition',q.id);card.insertBefore(e,card.firstChild);});
  const watcher=new MutationObserver(apply);watcher.observe(document.getElementById('ui'),{childList:true,subtree:true});P.cleanup.push(()=>watcher.disconnect());apply();
 }
 function setTeacher(enabled){if(typeof enabled!=='boolean')throw new TypeError('teacher requires boolean');state.teacher=enabled;log('teacher-toggle',{enabled,source:'api'});const c=document.getElementById('ch41-teacher');if(c)c.checked=enabled;applyTeacher();}
 root.Ch41UI={state,stage,staticStage,runGate,askGate,guardStep,media,supplementBeat,askSupplement,practiceBoundary,paperTasks,exportCSV,exportLog,setTeacher};
})(typeof window==='object'?window:globalThis);
