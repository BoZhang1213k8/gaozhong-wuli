/* ch38 numerical prefix v2: immutable after kernel-ready. */
(function (root) {
  'use strict';
  const E = 1.6e-19;
  const SCIENCE = ['departed','arrived','carrierCount','carrierPosition','carrierCharge_e','carrierCharge_C','NA','NB','NC','Ntotal','QA_e','QB_e','QC_e','Qt_e','Qpair_e','Qt0_e','QA_C','QB_C','QC_C','Qt_C','Qpair_C','Qt0_C'];
  const CSV_COLUMNS = ['trial','mode','control','n','QA0_e','QB0_e','NA0','NB0','progress','sampleKind','eventId',...SCIENCE,'learningSummary','summaryPolicy'];
  function model(mode, control) {
    if (typeof mode !== 'string' || !['transfer','total'].includes(mode)) throw new RangeError('mode must be transfer or total');
    if (typeof control !== 'number' || !Number.isFinite(control) || !Number.isInteger(control) || control < -8 || control > 8) throw new RangeError('control must be an integer in [-8,8]');
    const a = mode === 'total' ? control : 0;
    const b = mode === 'total' ? -2 : 0;
    const n = mode === 'transfer' ? control : 4;
    return Object.freeze({mode,control,n,dir:Math.sign(n),k:Math.abs(n),QA0_e:a,QB0_e:b,NA0:16-a,NB0:16-b,Qt0_e:a+b});
  }
  function checked(m) {
    if (!m || typeof m !== 'object') throw new RangeError('model required');
    return model(m.mode,m.control);
  }
  function events(m) {
    m = checked(m);
    const out = [{progress:0,eventId:'initial',sampleKind:'initial'}];
    for(let j=1;j<=m.k;j++) {
      out.push({progress:(2*j-1)/17,eventId:'depart-'+j,sampleKind:'depart'});
      out.push({progress:2*j/17,eventId:'arrive-'+j,sampleKind:'arrive'});
    }
    out.push({progress:1,eventId:'final',sampleKind:'final'});
    return out;
  }
  function sample(m, progress) {
    m = checked(m);
    const base = {mode:m.mode,control:m.control,n:m.n,QA0_e:m.QA0_e,QB0_e:m.QB0_e,NA0:m.NA0,NB0:m.NB0,progress,valid:false,eventId:null,sampleKind:null};
    if(typeof progress !== 'number' || !Number.isFinite(progress) || progress<0 || progress>1) {
      SCIENCE.forEach(key=>{base[key]=null;});
      return base;
    }
    let D=0,R=0;
    for(let j=1;j<=m.k;j++) {
      if((2*j-1)/17<=progress) D++;
      if(2*j/17<=progress) R++;
    }
    const NC=D-R;
    const NA=m.NA0+(m.dir>0 ? -D : m.dir<0 ? R : 0);
    const NB=m.NB0+(m.dir>0 ? R : m.dir<0 ? -D : 0);
    const QA_e=16-NA,QB_e=16-NB,QC_e=-NC || 0;
    const state = Object.assign(base,{valid:true,departed:D,arrived:R,carrierCount:NC,
      carrierPosition:NC ? (progress-(2*D-1)/17)/(2*D/17-(2*D-1)/17) : null,
      carrierCharge_e:NC ? -1 : null,carrierCharge_C:NC ? -E : null,
      NA,NB,NC,Ntotal:NA+NB+NC,QA_e,QB_e,QC_e,Qt_e:QA_e+QB_e+QC_e,Qpair_e:QA_e+QB_e,Qt0_e:m.Qt0_e});
    ['QA','QB','QC','Qt','Qpair','Qt0'].forEach(key=>{state[key+'_C']=state[key+'_e']*E;});
    const hit=events(m).find(ev=>ev.progress===progress);
    state.eventId=hit ? hit.eventId : null;
    state.sampleKind=hit ? hit.sampleKind : 'uniform';
    return state;
  }
  function samples(m, through=1) {
    m=checked(m);
    if(typeof through!=='number' || !Number.isFinite(through) || through<0 || through>1) throw new RangeError('through must be in [0,1]');
    const grid = Array.from({length:81},(_,i)=>i/80).concat(events(m).map(ev=>ev.progress));
    return [...new Set(grid)].filter(p=>p<=through).sort((a,b)=>a-b).map(p=>sample(m,p));
  }
  function csvCell(v) {
    const safe = typeof v === 'string' && /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-−@]/.test(v) ? "'"+v : v;
    return '"'+String(safe==null ? '' : safe).replace(/"/g,'""')+'"';
  }
  function toCSV(trials, learningSummary='') {
    const lines=[CSV_COLUMNS.join(',')];
    trials.forEach((trial,i)=>{
      const m=checked(trial.model);
      if(trial.complete!==true || trial.progress!==1) throw new RangeError('CSV requires a completed trial at progress 1');
      samples(m).forEach(s=>{
        const row=Object.assign({trial:i+1,summaryPolicy:'latest-session-summary; not contemporaneous per progress',learningSummary:typeof learningSummary==='string' ? learningSummary : JSON.stringify(learningSummary)},s);
        lines.push(CSV_COLUMNS.map(key=>csvCell(row[key])).join(','));
      });
    });
    return '\ufeff'+lines.join('\r\n');
  }
  function formatCharge(q) {
    return q===0 ? '0 C' : Number.isFinite(q) ? q.toExponential(3)+' C' : '—';
  }
  const api=Object.freeze({model,sample,events,samples,toCSV,formatCharge,E,SCIENCE:Object.freeze(SCIENCE),CSV_COLUMNS:Object.freeze(CSV_COLUMNS)});
  root.Ch38Lab=api;
  if(typeof module==='object' && module.exports) module.exports=api;
})(typeof window==='object' ? window : globalThis);
/* CH38_KERNEL_END */
/* UI appendix: numerical prefix above remains byte-for-byte frozen. */
(function(root){
 'use strict';
 const K=root.Ch38Lab;
 if(typeof document==='undefined') return;
 const colors={A:'#2f6fd0',B:'#c8402f',C:'#8555a4',total:'#1f8a5f',ink:'#1f2427',dim:'#68706f'};
 const required={transfer:[-8,-4,0,4,8],total:[-8,0,2,4,8]};
 const state={teacher:false,locked:false,hideExplanations:false,complete:{},trials:[],log:[],learning:{},view:null,gate:null};
 function log(action,detail){state.log.push({sequence:state.log.length+1,wallClockISO:new Date().toISOString(),action,detail});}
 function svg(tag,attrs,parent,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(text!==undefined)e.textContent=text;if(parent)parent.appendChild(e);return e;}
 function set(e,k,v){if(e.getAttribute(k)!==String(v))e.setAttribute(k,v);}
 function text(p,x,y,s,size=24,fill=colors.ink){return svg('text',{x,y,'font-size':size,'font-family':'PingFang SC, sans-serif',fill},p,s);}
 function line(p,x1,y1,x2,y2,stroke=colors.dim,extra={}){return svg('line',Object.assign({x1,y1,x2,y2,stroke,'stroke-width':2},extra),p);}
 function base(title,sub){const p=panel(0);text(p,90,65,title,34);text(p,90,101,sub,19,colors.dim);return p;}
 function signed(v){return v>0?'+'+v:String(v);}
 function stage(mode,progress=0){
  const m=K.model(mode,mode==='transfer'?4:0);
  const p=base(mode==='transfer'?'A · 电子转移与净电荷':'B · 封闭边界与非零初值','固定示意储区；每区正背景 +16e 不移动。图标是归属记账，不是真实轨迹。');
  const g=svg('g',{'data-ch38-stage':'charges'},p);
  svg('rect',{x:90,y:125,width:925,height:330,rx:16,fill:'none',stroke:colors.total,'stroke-width':2,'stroke-dasharray':'10 6'},g);
  text(g,108,151,'完整系统边界 A + B + C',19,colors.total);
  const dots={};
  ['A','B'].forEach((key,i)=>{
   const x=i?720:115;svg('rect',{x,y:175,width:265,height:202,rx:12,fill:'#f1efe5',stroke:colors[key]},g);
   text(g,x+12,201,key+' · 固定正背景 +16e',19,colors[key]);
   for(let j=0;j<16;j++) text(g,x+18+(j%8)*29,229+Math.floor(j/8)*25,'+',20,colors.B);
   dots[key]=Array.from({length:26},(_,j)=>svg('circle',{cx:x+20+(j%8)*30,cy:294+Math.floor(j/8)*21,r:7,fill:colors.A},g));
  });
  svg('rect',{x:394,y:183,width:310,height:190,rx:12,fill:'none',stroke:colors.C,'stroke-dasharray':'5 5'},g);
  text(g,419,211,'C · 转移区（非接地）',20,colors.C);
  const direction=text(g,411,246,'',18,colors.dim);
  line(g,409,286,688,286,colors.dim,{'stroke-dasharray':'6 5'});
  const carrier=svg('g',{'data-role':'carrier'},g);svg('circle',{cx:0,cy:0,r:12,fill:colors.A},carrier);text(carrier,-7,7,'−',22,'#fff');
  const carrierLabel=text(g,416,337,'',18,colors.C);
  const counts=text(g,115,403,'',22);
  const readouts=['QA','QB','QC','Qt'].map((key,i)=>({e:text(g,115+i*222,434,'',23,[colors.A,colors.B,colors.C,colors.total][i]),c:text(p,115+i*222,478,'',18,colors.dim)}));
  text(p,115,513,'电荷 / e（阶梯；每次只跳整枚）',19);
  const x=p=>120+p*850,y=q=>742-(q+12)/26*190;
  [-12,-8,-4,0,4,8,12,14].forEach(q=>{line(p,120,y(q),970,y(q),'#d7d5cd',{'stroke-width':1});text(p,77,y(q)+5,String(q),17,colors.dim);});
  line(p,120,552,120,742);line(p,120,742,970,742);
  [0,.25,.5,.75,1].forEach(v=>{line(p,x(v),742,x(v),748);text(p,x(v)-12,770,String(v),17,colors.dim);});
  text(p,610,800,'演示进度 τ（无量纲）',20);
  const curves=['QA_e','QB_e','QC_e','Qt_e'].map((key,i)=>svg('path',{'data-quantity':key,fill:'none',stroke:[colors.A,colors.B,colors.C,colors.total][i],'stroke-width':3,'stroke-dasharray':['','9 4','3 4','12 3 3 3'][i]},p));
  const marker=line(p,120,552,120,742,colors.dim,{'stroke-dasharray':'3 4'});
  const footer=text(p,115,835,'',18,colors.dim);
  text(p,1120,836,'屏幕探究 15—20 分钟；另纸笔 20 分钟',16,colors.dim);
  let current=m;
  function update(mm,pp){
   // This is the UI's progress clamp only. Scientific sample() rejects invalid domains.
   const progress=Math.max(0,Math.min(1,pp));current=mm;const s=K.sample(mm,progress);
   Object.keys(s).forEach(key=>{g.dataset[key]=s[key]===null?'null':String(s[key]);});
   ['A','B'].forEach(key=>dots[key].forEach((d,i)=>set(d,'display',i<s['N'+key]?'inline':'none')));
   direction.textContent=mm.n===0?'n = 0；无转移':mm.n>0?'A → B（电子路径，非力）':'B → A（电子路径，非力）';
   set(carrier,'display',s.NC?'inline':'none');
   if(s.NC){const local=s.carrierPosition;set(carrier,'data-local-progress',local);set(carrier,'data-direction',mm.dir);const cx=mm.dir>0?409+279*local:688-279*local;set(carrier,'transform','translate('+cx+',286)');}
   carrierLabel.textContent=s.NC?'途中载体：−e；归属 C':'C 当前无电子；载体位置为空';
   counts.textContent='电子枚数：A '+s.NA+'  /  B '+s.NB+'  /  C '+s.NC+'  /  总数 '+s.Ntotal;
   ['QA','QB','QC','Qt'].forEach((key,i)=>{readouts[i].e.textContent=key+' = '+signed(s[key+'_e'])+'e';readouts[i].c.textContent=K.formatCharge(s[key+'_C']);});
   const evs=K.events(mm).filter(ev=>ev.progress>0&&ev.progress<1&&ev.progress<=progress);
   const initial=K.sample(mm,0);
   ['QA_e','QB_e','QC_e','Qt_e'].forEach((key,i)=>{
    let val=initial[key],d='M'+x(0)+','+y(val);
    evs.forEach(ev=>{d+='H'+x(ev.progress);val=K.sample(mm,ev.progress)[key];d+='V'+y(val);});
    d+='H'+x(progress);set(curves[i],'d',d);
   });
   set(marker,'x1',x(progress));set(marker,'x2',x(progress));
   footer.textContent='τ='+progress.toFixed(4)+'；Q(A+B)='+signed(s.Qpair_e)+'e；完整 Qt 初值='+signed(s.Qt0_e)+'e；e≈1.6×10⁻¹⁹ C';
   return s;
  }
  update(m,progress);state.view={p,g,update,get model(){return current;}};return state.view;
 }
 function staticStage(title,lines,marks){const p=base(title,'静态说明 / 纸笔思考；不作力、真实时间或场分布的动态求解。');lines.forEach((s,i)=>{const e=text(p,125,190+i*78,s,27,i===0?colors.A:colors.ink);e.setAttribute('data-ch38-explanation','true');if(/Δ|q =|q=/.test(s))e.setAttribute('data-ch38-formula','true');if(marks&&marks[i]){put(e,{o:0});show(e,marks[i],.4);}});state.view={p};applyTeacher();return p;}
 function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
 function box(title){const b=el('section','ch38-control inquiry-card');b.setAttribute('aria-label',title);b.appendChild(el('h2','',title));document.getElementById('ui').appendChild(b);return b;}
 function para(b,s,cls=''){const e=el('p',cls,s);if(cls==='ch38-small'||cls==='ch38-original')e.setAttribute('data-ch38-explanation','true');b.appendChild(e);return e;}
 function button(b,label,fn,id){const e=el('button','ch38-button',label);e.type='button';if(id){e.id=id;e.dataset.action=id.replace('ch38-','');}e.addEventListener('click',fn);b.appendChild(e);return e;}
 function textarea(b,label,key){const l=el('label','',label),a=el('textarea');a.rows=2;a.value=state.learning[key]||'';a.setAttribute('aria-label',label);l.appendChild(a);b.appendChild(l);return a;}
 function records(b,mode){
  const table=el('table','ch38-records'),cap=el('caption','','完整试次末态 / e（最新每个设置）');table.appendChild(cap);
  const tr=el('tr');['设置','QA/e','QB/e','QC/e','Qt/e'].forEach(label=>tr.appendChild(el('th','',label)));table.appendChild(tr);
  const latest=new Map();state.trials.filter(t=>t.model.mode===mode).forEach(t=>latest.set(t.model.control,t));
  [...latest.keys()].sort((a,b)=>a-b).forEach(control=>{const t=latest.get(control),s=K.sample(t.model,1),row=el('tr');[control,s.QA_e,s.QB_e,s.QC_e,s.Qt_e].forEach(value=>row.appendChild(el('td','',String(value))));table.appendChild(row);});
  b.appendChild(table);return table;
 }
 function input(b,label){const l=el('label','',label),a=el('input');a.type='text';a.inputMode='numeric';a.setAttribute('aria-label',label);l.appendChild(a);b.appendChild(l);return a;}
 function finishGate(id,done){state.complete[id]=true;log('gate-complete',{id});done();}
 function applyTeacher(){
  document.querySelectorAll('[data-ch38-explanation],[data-ch38-formula]').forEach(e=>{e.style.display=state.hideExplanations?'none':'';});
  const control=document.getElementById('ch38-control');if(control)control.disabled=state.locked||!!state.running;
 }
 function teacher(b){
  [['teacher','教师模式：允许跳转；不代作答'],['locked','教师锁定唯一参数'],['hideExplanations','教师隐藏解释 / 方程']].forEach(([key,label])=>{
   const l=el('label','ch38-teacher'),c=el('input');c.type='checkbox';c.checked=state[key];c.dataset.role='teacher-'+key;l.appendChild(c);l.appendChild(document.createTextNode(label));b.appendChild(l);
   c.addEventListener('change',()=>{state[key]=c.checked;log('teacher-control',{key,enabled:c.checked});applyTeacher();});
  });applyTeacher();
 }
 function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
 function exports(b){
  const csv=button(b,'导出完整试次 CSV',()=>{download('ch38-complete-trials.csv','text/csv;charset=utf-8',K.toCSV(state.trials,JSON.stringify(state.learning)));log('export-csv',{trials:state.trials.length,summaryPolicy:'latest-session-summary; not contemporaneous per progress'});},'ch38-export-csv');csv.disabled=!state.trials.length;
  button(b,'导出学习日志 JSON',()=>download('ch38-learning-log.json','application/json',JSON.stringify({scope:'session only; wallClockISO is logging metadata, not physical time',learning:state.learning,trials:state.trials,log:state.log},null,2)),'ch38-export-log');
  para(b,'CSV 每一进度行附的是本次会话最新学习摘要，不是当时作答。JSON 保留原始文字。','ch38-small');teacher(b);
 }
 function modeOf(id){return id.startsWith('a-')?'transfer':'total';}
 function predict(id,done){const mode=modeOf(id),b=box(mode==='transfer'?'A · 先独立预测':'B · 再作一次预测');
  para(b,mode==='transfer'?'初始 A、B 都中性。若 4 枚电子从 A 移到 B，完成后 B 的净电荷如何变化？':'固定 B 初始 −2e、4 枚电子 A→B。只改变 A 的初始净电荷 a，总电荷一定为零吗？');
  const choice=el('select');choice.setAttribute('aria-label','预测选择');['请选择',...(mode==='transfer'?['B 带正电','B 带负电','B 仍中性','暂不能判断']:['一定为零','可为非零且保持初值','每个物体电荷都不能变','暂不能判断'])].forEach((s,i)=>{const o=el('option','',s);o.value=String(i);choice.appendChild(o);});b.appendChild(choice);
  const reason=textarea(b,'写出你的理由（保留原想法）',id+'-reason');if(state.learning[id]){reason.value=state.learning[id].reason;Array.from(choice.options).forEach(o=>{if(o.textContent===state.learning[id].prediction)choice.value=o.value;});}const msg=para(b,'教师请至少留 30 秒供独立思考；软件不强制倒计时。','ch38-small');
  button(b,'保存预测并继续',()=>{if(choice.value==='0'||!reason.value.trim()){msg.textContent='请选择并写下理由；这只留痕，不自动判定因果解释。';return;}state.learning[id]={prediction:choice.options[choice.selectedIndex].textContent,reason:reason.value};log('prediction',{id,...state.learning[id]});finishGate(id,done);});exports(b);
 }
 function fixed(id,done){const mode=modeOf(id),b=box('固定条件与唯一变量');
  para(b,mode==='transfer'?'只调 n：−8…8，步长 1。正 n 表示 A→B，负 n 表示 B→A；A、B 初始均中性。':'只调 a：−8…8，步长 1，单位 e。B 初始固定 −2e，转移固定 4 枚 A→B。');
  para(b,'每区固定 +16e 正背景。每一电子只能归 A/B/C 之一区，C 为途中转移区。局部路径位置从发出区到接收区归一化。');
  para(b,'约 2 秒播放仅供观看；τ 是无量纲演示进度，不是飞行时间。图标排列不代表真实分布；本课不求力、电流、速度、能量或电场。');
  button(b,'确认唯一变量，进入观察',()=>finishGate(id,done));teacher(b);
 }
 function observe(id,done){
  const mode=modeOf(id),b=box('五组完整观察 · '+(mode==='transfer'?'调 n':'调 a'));
  const label=el('label','',mode==='transfer'?'有符号转移枚数 n':'A 初始净电荷 a / e'),control=el('input');control.type='range';control.min='-8';control.max='8';control.step='1';control.value=mode==='transfer'?'4':'0';control.id='ch38-control';control.dataset.role='control';label.appendChild(control);b.appendChild(label);
  const info=para(b,''),status=para(b,''),need=para(b,'');let recordsTable=records(b,mode);
  const eventBox=el('div','ch38-events');eventBox.dataset.role='observed-events';b.appendChild(eventBox);
  const track=el('input');track.type='range';track.min='0';track.max='1';track.step='any';track.value='0';track.dataset.role='progress';track.setAttribute('aria-label','回看当前已观测进度（无量纲）');track.disabled=true;b.appendChild(track);
  let m=K.model(mode,Number(control.value)),p=0,maxSeen=0,running=false,raf=0,token=0,recorded=false;
  const view=state.view;
  let eventSignature='';
  function refreshEvents(){
   const observed=K.events(m).filter(ev=>ev.progress<=maxSeen),signature=observed.map(ev=>ev.eventId).join(',');
   if(signature===eventSignature)return;eventSignature=signature;eventBox.replaceChildren();
   observed.forEach(ev=>{const btn=button(eventBox,ev.eventId+' τ='+ev.progress.toPrecision(5),()=>{
    if(running||ev.progress>maxSeen)return;p=ev.progress;track.value=String(p);view.update(m,p);status.textContent='精确回看 '+ev.eventId+'；τ='+String(p)+'；不追加试次。';log('event-replay',{mode,control:m.control,eventId:ev.eventId,progress:p});
   });btn.dataset.action='review-event';btn.dataset.eventId=ev.eventId;btn.dataset.progress=String(ev.progress);btn.disabled=running;});
  }
  function refresh(){
   info.textContent=mode==='transfer'?'n = '+m.control+'；初始 QA=QB=0':'a = '+m.control+'e；QB0=−2e；n=+4';
   const have=new Set(state.trials.filter(t=>t.model.mode===mode).map(t=>t.model.control));
   recordsTable.remove();recordsTable=records(b,mode);need.textContent='必测 '+required[mode].map(v=>(have.has(v)?'✓ ':'□ ')+v).join(' / ');
   refreshEvents();eventBox.querySelectorAll('button').forEach(btn=>{btn.disabled=running;});state.running=running;next.disabled=!required[mode].every(v=>have.has(v));csv.disabled=!state.trials.length;control.disabled=running||state.locked;run.disabled=running;track.disabled=running||maxSeen===0;
  }
  function resetObservation(){token++;eventSignature='';if(raf)cancelAnimationFrame(raf);running=false;p=0;maxSeen=0;recorded=false;track.value='0';view.update(m,0);status.textContent='当前观测已清空；已完成试次保留。';refresh();}
  const run=button(b,'运行并记录完整试次',()=>{
   if(running)return;token++;const mine=token,gen=P.gen,startTime=performance.now();p=0;maxSeen=0;recorded=false;running=true;view.update(m,0);refresh();
   log('trial-start',{mode,control:m.control});
   function step(now){if(mine!==token||P.gen!==gen)return;p=Math.max(0,Math.min(1,(now-startTime)/2000));maxSeen=Math.max(0,Math.min(1,p));refreshEvents();track.value=String(p);view.update(m,p);status.textContent='τ = '+p.toFixed(3)+'（无量纲）';
    if(p<1){raf=requestAnimationFrame(step);return;}
    running=false;if(!recorded){state.trials.push({model:m,progress:1,complete:true,samples:K.samples(m)});recorded=true;log('trial-complete',{mode,control:m.control,rows:K.samples(m).length});}refresh();status.textContent+='；完整试次已记录。';
   }raf=requestAnimationFrame(step);
  },'ch38-run');
  button(b,'重置当前观测',()=>{log('observation-reset',{mode,control:m.control});resetObservation();},'ch38-reset');
  const next=button(b,'五组齐备，进入重构',()=>finishGate(id,done),'ch38-observe-next');
  const csv=button(b,'导出完整试次 CSV',()=>download('ch38-complete-trials.csv','text/csv;charset=utf-8',K.toCSV(state.trials,JSON.stringify(state.learning))),'ch38-export-csv');
  button(b,'导出学习日志 JSON',()=>download('ch38-learning-log.json','application/json',JSON.stringify({learning:state.learning,trials:state.trials,log:state.log},null,2)));
  para(b,'回看只显示已观测范围，不追加试次。参数变动清当前观测；五组为确定性记账，不是真实测量。','ch38-small');teacher(b);
  control.addEventListener('input',()=>{if(state.locked||running){control.value=String(m.control);return;}m=K.model(mode,Number(control.value));log('parameter-change',{mode,control:m.control});resetObservation();});
  track.addEventListener('input',()=>{p=Math.min(maxSeen,Math.max(0,Number(track.value)));track.value=String(p);view.update(m,p);status.textContent='回看 τ='+p.toFixed(4)+'；不追加试次。';});
  P.cleanup.push(()=>{state.running=false;token++;if(raf)cancelAnimationFrame(raf);});refresh();view.update(m,0);
 }
 const reconstruction={
  'a-rebuild1':['比较 −8、−4、0、4、8 五组。得到电子的物体为何呈现这个净电荷符号？','用电子带 −e 和 ΔQ=−eΔN 说明；比较你的原预测。'],
  'a-rebuild2':['两初始中性体最后出现正、负净电荷，是否意味着创造电荷？','引用至少两组整数记录，并说明固定正背景与电子转移。'],
  'b-rebuild1':['初始总电荷不为零时，哪一个量保持与初值一致？','区分每个物体的 Q、初值为零和总电荷的代数和守恒。'],
  'b-rebuild2':['a=0，第三枚刚离开（τ=5/17）：A+B 的和为何与初值不同？','先写 QA、QB、QC，再说明为什么电子在 C 时不能把 C 漏算。']
 };
 function rebuild(id,done){const b=box('重构 · '+(id.endsWith('1')?'第一问':'第二问'));para(b,reconstruction[id][0]);para(b,reconstruction[id][1],'ch38-small');
  records(b,modeOf(id));const original=state.learning[id.startsWith('a-')?'a-predict':'b-predict'];if(original)para(b,'原预测：'+original.prediction+'；原理由：'+original.reason,'ch38-original');
  const a=textarea(b,'用记录作证，写出新的因果解释',id),msg=para(b,'文字非空仅表示已留痕；解释是否充分由教师判断。','ch38-small');
  button(b,'保存重构理由',()=>{if(!a.value.trim()){msg.textContent='先写下你的解释。';return;}state.learning[id]=a.value;log('reconstruction',{id,text:a.value,causalJudgement:'teacher required'});finishGate(id,done);});exports(b);
 }
 function transfer(id,done){const a=id.startsWith('a-'),b=box('迁移 · 新初值 / 新边界');
  para(b,a?'新情境：QA0=+3e、QB0=−5e，2 枚电子 B→A。求完成后 QA/e、QB/e。':'新情境：QA0=−2e、QB0=+5e，3 枚电子 A→B。第三枚刚离开、前两枚已到。求当刻 QC/e、完整 Qt/e。');
  const first=input(b,a?'QA / e':'QC / e'),second=input(b,a?'QB / e':'Qt / e'),reason=textarea(b,a?'纸上写 ΔQA=−eΔNA，并解释转移方向':'说明 C 内电子的归属与完整封闭边界',id+'-reason'),msg=para(b,'先独立完成，再提交。','ch38-small');let attempts=0;
  button(b,'核对迁移',()=>{attempts++;const raw=[first.value,second.value],expected=a?[1,-3]:[-1,3],valid=raw.every(s=>/^[+−-]?\d+$/.test(s.trim()));const vals=raw.map(s=>Number(s.trim().replace('−','-'))),ok=valid&&vals.every((v,i)=>v===expected[i]);log('transfer-attempt',{id,attempts,answers:raw,correct:ok,reason:reason.value});state.learning[id]={answers:raw,correct:ok,reason:reason.value,attempts};
   if(!ok){msg.textContent=a?'请用每得到一枚电子使净电荷减少 e 重新记账。':'请把途中载体列入 C，再核对总电荷的代数和。';return;}
   if(!reason.value.trim()){msg.textContent='数值已吻合，请补充纸笔关系和理由；因果由教师判。';return;}
   msg.textContent='数值吻合；因果理由待教师判断。';finishGate(id,done);
  },'ch38-transfer-check');exports(b);
 }
 function paperTasks(){return '第9.1节 电荷｜同节离屏 A10+B10=20分钟\n姓名：________ 班级：________ 日期：________\n\nA（10分钟）：初始 QA=+3e、QB=−5e，2枚电子B→A。画A/B/C初末及途中整数账本；写ΔQA=−eΔNA；解释转移方向、负号与普通转移不创造电子。\n预测与理由：________________\n观察证据：________________\n重构理由：________________\n\nB（10分钟）：初始QA=−2e、QB=+5e，3枚电子A→B。第三枚刚离开、前两枚已到；分别列QA、QB、QC与完整Qt。比较A+B及A+B+C边界，解释守恒为何不要求初值为零。\n预测与理由：________________\n观察证据：________________\n重构理由：________________\n\n教师核验：电子归属____ 负号____ 完整边界____ 因果解释____\n记下或下载任务不表示已经完成。\n';}
 function paper(id,done){const a=id.startsWith('a-'),b=box('离屏纸笔 · '+(a?'A':'B')+' · 10 分钟');
  para(b,a?'① 画出新初值 +3e、−5e 的整数账本。② 标清 2 枚电子 B→A 的初、末与途中归属。③ 写 ΔQA=−eΔNA，解释为何普通转移没有创造电子。':'① 对 −2e、+5e 的新初值画完整边界。② 列第三枚刚离开时 A/B/C 三账。③ 比较 A+B 与 A+B+C 的代数和，解释“守恒不必为零”。');
  para(b,'同节离屏完成：A 10 分钟 + B 10 分钟 = 20 分钟。先记录任务，再按本节课堂安排离屏书写；教师核验完成情况，软件不以记任务代替完成。');
  button(b,'下载本节纸笔任务',()=>download('ch38-paper-tasks.txt','text/plain;charset=utf-8',paperTasks()),'ch38-paper-download');
  button(b,'已记录纸笔任务，继续',()=>{state.learning[id]='task recorded; offscreen completion unverified';log('paper-task-recorded',{id,minutes:10,completionVerified:false});finishGate(id,done);});exports(b);
 }
 function runGate(id){const mode=modeOf(id);if(id.endsWith('predict')){
   staticStage(mode==='transfer'?'A · 先写预测':'B · 先写预测',mode==='transfer'?['初始：A、B 各有固定 +16e 背景和 16 枚电子','接下来：4 枚电子从 A 转移到 B','先判断 B 的末态，再写理由','此页仅给条件；提交后进入表征观察']:['条件：每区固定 +16e 背景','B 初始 −2e；固定 4 枚电子 A → B','唯一变量：A 的初始净电荷 a，范围 −8e 至 +8e','只给条件，请先预测与写理由']);return;
  }if(id.includes('transfer')){staticStage('迁移：先画新初值与边界',id.startsWith('a-')?['A 初始 +3e；B 初始 −5e','2 枚电子 B → A','分别列 A、B 的初态、变化、末态','在纸上写 ΔQA = −e ΔNA']:['A 初始 −2e；B 初始 +5e','3 枚电子 A → B','第三枚刚离开；前两枚已到','C 的电荷与完整系统总电荷各是多少？']);return;}
  if(id.includes('paper')){staticStage('把记录带回纸上',[id.startsWith('a-')?'A · 转移符号与整数账本':'B · 封闭边界与非零初值','离屏任务各 10 分钟；合计 20 分钟','保留原预测，用记录解释修改理由','软件只记录任务，不代替纸笔完成核验']);return;}
  stage(mode,id.includes('rebuild')?1:0);if(id==='b-rebuild2')state.view.update(K.model('total',0),5/17);
 }
 function askGate(id,done){state.gate=id;if(id.endsWith('predict'))predict(id,done);else if(id.endsWith('fixed'))fixed(id,done);else if(id.endsWith('observe'))observe(id,done);else if(id.includes('rebuild'))rebuild(id,done);else if(id.endsWith('transfer'))transfer(id,done);else paper(id,done);}
 function guardStep(target){if(state.teacher)return target;for(let i=1;i<target;i++){const beat=root.CH38_BEATS&&root.CH38_BEATS[i];if(beat&&beat.gate&&!state.complete[beat.id])return i;}return target;}
 function media(id,m){
  const lines={
   intro:['两个固定储区，一份逐枚记录','先写预测与理由，再选择唯一变量','观察完整五组，用证据重构解释','从初始状态出发，稍后比较你的想法'],
   two:['两种电荷：正、负','丝绸摩擦过的玻璃棒：正电','毛皮摩擦过的橡胶棒：负电','同种相斥；异种相吸（静态性质说明）'],
   conservation:['电子电荷 −e；ΔQ = −e ΔN','完整边界 A+B+C；Qt 与初值比较','守恒不要求初值为零，也不要求各物体 Q 不变','普通转移电子总数不变；粒子对过程仅作静态说明'],
   q1:['两个带同种电荷的小球','靠近而未接触','请独立判断相互作用，并说明理由'],
   quantum:['电子电荷 −e；质子电荷 +e','电荷量 q = ne；按元电荷整数记账','学校计算：e ≈ 1.6×10⁻¹⁹ C','精确值：e = 1.602176634×10⁻¹⁹ C'],
   q2:['物体正电荷 q = 3.2×10⁻¹⁹ C','计算近似取 e ≈ 1.6×10⁻¹⁹ C','求相当于多少个元电荷（请作答）'],
   electroscope:['接触：可发生电荷转移','靠近不接触：也可能感应，箔片张开','不接触时验电器净电荷不必改变','张角不能单独判符号、不能精确读电量','静态边界说明；未模拟场分布或定量张角'],
   methodcard:LESSON23.workedExample,
   review:['① 得到电子时，净电荷为什么改变？','② 单个 Q 与总电荷守恒有何区别？','③ 初始总电荷不为零，怎样核对？','④ 途中电子漏出边界，会造成什么假象？'],
   wrap:['① 同种相斥，异种相吸','② 普通转移记清负号与完整边界','③ 电荷按 e 计数；计算用近似值','④ 守恒保持初值；验电器无接触也可能张开'],
   final1:['五道原有练习','先独立作答，再查看反馈'],finish:['保留五组记录、预测与重构理由','纸笔 A 10 分钟 + B 10 分钟','课堂、实机与听审由主验收组完成']
  };
  const markNames={intro:['title'],two:['go','go','go','force'],conservation:['go','force','force','force'],quantum:['go','go','go','force'],electroscope:['go','go','go','force','force'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
  const marks=(markNames[id]||[]).map(key=>m(key));
  staticStage(id==='intro'?'电荷 · 先预测，再观察':id==='finish'?'本课完成':({two:'两种电荷',conservation:'电子转移与电荷守恒',quantum:'元电荷',electroscope:'静电感应与验电器',methodcard:'例题精讲',review:'回看预测',wrap:'四点带走',q1:'快速检查',q2:'快速检查',final1:'课后练习'})[id],id==='intro'?[LESSON23.subtitle,...lines[id].slice(1)]:lines[id],marks);
 }
 root.Ch38UI={state,stage,staticStage,runGate,askGate,guardStep,media,exportCSV:()=>K.toCSV(state.trials,JSON.stringify(state.learning)),exportLog:()=>JSON.stringify({learning:state.learning,trials:state.trials,log:state.log},null,2),setTeacher(enabled){state.teacher=!!enabled;log('teacher-toggle',{enabled:state.teacher,source:'api'});}};
})(typeof window==='object'?window:globalThis);
