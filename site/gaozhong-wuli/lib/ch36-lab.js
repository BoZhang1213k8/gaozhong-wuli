/* ch36 numerical kernel. SI; public discrete controls and sample times never coerced. */
(function(root){
  'use strict';
  const T=2;
  const fields=['t','s','x','h','v_s','speed','a_s','vx','vy','ax','ay','G','N','F_pull','Fnet','K0','Ep0','E0','K','Ep','E','deltaK','deltaE','WG','WN','WF','Wnet'];
  function createModel(mode,control){
    if(mode!=='force'&&mode!=='return')throw new RangeError('mode must be force or return');
    if(typeof control!=='number'||!Number.isFinite(control))throw new TypeError('control must be a finite number');
    const step=mode==='force'?1:.25,max=mode==='force'?20:4;
    if(control<0||control>max||!Number.isInteger(control/step))throw new RangeError('control outside discrete grid');
    const F=mode==='force'?control:16,v0=mode==='return'?control:2,a_s=(12-F)/2;
    const candidate=a_s===0?null:-v0/a_s;
    const zeroTime=candidate!==null&&candidate>=0?(candidate===0?0:candidate):null;
    const turnTime=zeroTime!==null&&zeroTime>0&&zeroTime<T?zeroTime:null;
    const rt=a_s===0?null:-2*v0/a_s;
    const returnTime=rt!==null&&rt>0?rt:null;
    const eventMap=new Map();
    function add(t,type){if(t===null||t<0||t>T)return;const e=eventMap.get(t)||{t,types:[]};e.types.push(type);eventMap.set(t,e);}
    add(0,'initial');add(T,'final');
    add(zeroTime,turnTime!==null?'turn':'zero-speed');add(returnTime,'return');
    const events=Object.freeze([...eventMap.values()].sort((a,b)=>a.t-b.t).map(e=>Object.freeze({t:e.t,types:Object.freeze(e.types),type:e.types.find(k=>!['initial','final'].includes(k))||e.types[0],boundary:e.t===0?'initial':e.t===T?'final':'internal',id:e.types.join('+')})));
    function sample(t){
      if(typeof t!=='number'||!Number.isFinite(t)||t<0||t>T){const q={valid:false,mode,control,event:null,isTurn:false,isReturn:false,zeroSpeed:false};fields.forEach(k=>q[k]=null);return q;}
      const s=t*(v0+.5*a_s*t);
      // Only exact event identity is zeroed. Adjacent IEEE numbers retain their sign.
      const v_s=t===0?v0:t===zeroTime?0:a_s!==0&&zeroTime!==null&&zeroTime!==0?a_s*(t-zeroTime):v0+a_s*t;
      const x=.8*s,h=12-.6*s,K0=v0*v0,Ep0=240,E0=Ep0+K0,K=v_s*v_s,Ep=20*h,E=K+Ep;
      const WG=12*s,WN=0,WF=-F*s,event=events.find(e=>e.t===t)||null;
      return {valid:true,mode,control,t,s,x,h,v_s,speed:Math.abs(v_s),a_s,vx:.8*v_s,vy:-.6*v_s,ax:.8*a_s,ay:-.6*a_s,G:{x:0,y:-20},N:{x:9.6,y:12.8},F_pull:{x:-.8*F,y:.6*F},Fnet:{x:.8*(12-F),y:-.6*(12-F)},K0,Ep0,E0,K,Ep,E,deltaK:K-K0,deltaE:E-E0,WG,WN,WF,Wnet:WG+WN+WF,event,isTurn:!!event&&event.types.includes('turn'),isReturn:!!event&&event.types.includes('return'),zeroSpeed:v_s===0};
    }
    const times=Array.from({length:81},(_,i)=>i/40);
    events.forEach(e=>{if(!times.includes(e.t))times.push(e.t);});times.sort((a,b)=>a-b);
    return Object.freeze({mode,control,value:control,m:2,g:10,T,end:T,F,v0,a_s,zeroTime,turnTime,returnTime,events,times:Object.freeze(times),sample});
  }
  function uiModel(mode,value){return createModel(mode,value);}
  const axes=Object.freeze({time:[0,2],velocity:[-6,14],energy:[160,340],position:[-4,16],K:[0,196],Ep:[0,288],E:[0,324],deltaE:[-64,80],WF:[-64,80]});
  const scalarColumns=[['t_s','t'],['s_m','s'],['x_m','x'],['h_m','h'],['v_s_m_s','v_s'],['speed_m_s','speed'],['a_s_m_s2','a_s'],['vx_m_s','vx'],['vy_m_s','vy'],['ax_m_s2','ax'],['ay_m_s2','ay'],['K0_J','K0'],['Ep0_J','Ep0'],['E0_J','E0'],['K_J','K'],['Ep_J','Ep'],['E_J','E'],['delta_K_J','deltaK'],['delta_E_J','deltaE'],['W_G_J','WG'],['W_N_J','WN'],['W_F_J','WF'],['W_net_J','Wnet']];
  const vectorKeys=['G','N','F_pull','Fnet'];
  function quote(value){if(value==null)return '';if(typeof value!=='string')return value;const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;return '"'+safe.replace(/"/g,'""')+'"';}
  function csv(trials,mode,entries=[]){
    const headers=['trial','mode','control_value','m_kg','g_m_s2','T_s','v0_m_s','F_N','zero_time_s','turn_time_s','return_time_s','sample_kind',...scalarColumns.map(q=>q[0]),...vectorKeys.flatMap(k=>[k+'_x_N',k+'_y_N']),'prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace','summary_policy'];
    const rows=[],last=entries[entries.length-1]||{};
    trials.forEach((m,i)=>m.times.forEach(t=>{const s=m.sample(t);rows.push([i+1,mode,m.control,m.m,m.g,m.T,m.v0,m.F,m.zeroTime,m.turnTime,m.returnTime,s.event?s.event.id:'uniform',...scalarColumns.map(q=>s[q[1]]),...vectorKeys.flatMap(k=>[s[k].x,s[k].y]),last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries),'latest-session-summary; not contemporaneous per sample']);}));
    return {headers,rows:rows.map(row=>row.map(quote))};
  }
  const api=Object.freeze({T,createModel,uiModel,fields:Object.freeze(fields),axes,csv,quote,C3:'abs(err)<=max(1e-8,.01*abs(expected)); SI units'});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.Ch36Lab=api;root.C36LAB=api;
})(typeof window!=='undefined'?window:globalThis);
// Numerical model ends here.

/* Chapter-local presentation; the numerical prefix above is frozen. */
if(typeof window!=='undefined')window.C36LAB=(()=>{
  'use strict';
  const teacher={hidden:false,locked:false,vectors:true};
  const journal={force:[],return:[]};
  const fmt=n=>Number.isFinite(n)?String(Number(n.toPrecision(7))):'—';
  const uiModel=Ch36Lab.uiModel;
  const displayTime=(model,t)=>t;
  const commonFixed='滑块质点、不转动、无空气阻力；地面惯性系；固定无限光滑直斜面，sinθ=3/5、cosθ=4/5；m=2 kg，g=10 m/s²。沿坡右下s为正，初始s=0、h=12 m，h=0为势能零面。系统：滑块+地球的机械能；施加器在系统外且其能量未模拟。T=2 s只是统一观察窗。';
  function drawStage(mode){
    const p=panel(0);
    Object.assign(p.dataset,{lab:'ch36',mode,forceScale:1.7,velocityScale:4,accelerationScale:6,energyScale:1});
    txt(p,mode==='force'?'探究A · 光滑就能守恒吗？':'探究B · 回原位就一直守恒吗？',65,52,undefined,{size:28,weight:650});
    txt(p,mode==='force'?'唯一自变量F；v初=+2 m/s':'唯一自变量v初；F=16 N恒向上坡',65,88,undefined,{size:20,fill:COL.dim});
    const status=txt(p,'',65,119,undefined,{size:17,fill:GRN});status.dataset.role='status';
    const read=txt(p,'',65,149,undefined,{size:17});read.dataset.role='motion-readout';
    const event=txt(p,'',65,177,undefined,{size:16,fill:RED});event.dataset.role='event-readout';
    // A point moves along a true 3:4 slope. World x=0.8s, h=12-0.6s; 8 px/m.
    path(p,'M198 186L338.8 291.6',{stroke:COL.dim,'stroke-width':2,fill:'none'});
    const body=mk('circle',{cx:230,cy:210,r:6,fill:BLUE},p);body.dataset.role='particle';
    txt(p,'s正向：沿坡右下 ↘',360,226,undefined,{size:17,fill:BLUE});
    txt(p,'θ≈36.87°；轨道覆盖全部观测范围',360,253,undefined,{size:16,fill:COL.dim});
    txt(p,'F始终向左上；不是摩擦，也不在零速时撤去',360,280,undefined,{size:16,fill:GRN});
    txt(p,'滑块受力G、N、F｜Fnet仅合力摘要｜v、a不是力',65,320,undefined,{size:17,fill:COL.dim});
    const vg=G(p);vg.dataset.role='vectors';
    const glyphs=[['G',125,INK],['N',245,INK],['F_pull',365,GRN],['Fnet',485,RED],['v',605,ORAN],['a',725,RED]].map(([key,x,color])=>{
      txt(vg,key==='F_pull'?'F':key,x,347,undefined,{size:17,anchor:'middle',fill:color});
      mk('circle',{cx:x,cy:396,r:2,fill:color},vg);
      const shaft=path(vg,'',{stroke:color,'stroke-width':2.2,fill:'none'}),head=path(vg,'',{fill:color});
      const scale=key==='v'?4:key==='a'?6:1.7;
      Object.assign(shaft.dataset,{vector:key,originX:x,originY:396,scale});head.dataset.vectorHead=key;
      const label=txt(vg,'',x,453,undefined,{size:13,anchor:'middle',fill:color});label.dataset.vectorLabel=key;
      return {key,x,shaft,head,label,scale};
    });
    txt(p,'v_s / (m/s)',92,487,undefined,{size:17,fill:ORAN});
    txt(p,'E / J · 滑块+地球机械能',490,487,undefined,{size:17,fill:BLUE});
    const X1=t=>130+145*t,Y1=v=>670-(v+6)*7.5,X2=t=>510+145*t,Y2=E=>670-(E-160)*150/180;
    path(p,'M130 520V670H420M130 625H420',{stroke:COL.dim,'stroke-width':1,fill:'none'});
    path(p,'M510 520V670H800',{stroke:COL.dim,'stroke-width':1,fill:'none'});
    for(const v of [-6,0,14])txt(p,String(v),117,Y1(v)+5,undefined,{size:14,anchor:'end'});
    for(const E of [160,240,340])txt(p,String(E),498,Y2(E)+5,undefined,{size:14,anchor:'end'});
    for(const t of [0,1,2]){txt(p,String(t),X1(t),695,undefined,{size:14,anchor:'middle'});txt(p,String(t),X2(t),695,undefined,{size:14,anchor:'middle'});}
    txt(p,'t / s',370,719,undefined,{size:15});txt(p,'t / s',750,719,undefined,{size:15});
    const vt=path(p,'',{stroke:ORAN,'stroke-width':1.4,fill:'none'},{o:.35});vt.dataset.plot='v-t';
    const vtp=path(p,'',{stroke:ORAN,'stroke-width':3,fill:'none'});vtp.dataset.plot='v-t-progress';
    const et=path(p,'',{stroke:BLUE,'stroke-width':1.4,fill:'none'},{o:.35});et.dataset.plot='E-t';
    const etp=path(p,'',{stroke:BLUE,'stroke-width':3,fill:'none'});etp.dataset.plot='E-t-progress';
    const vd=mk('circle',{r:4,fill:ORAN},p);vd.dataset.role='v-point';
    const ed=mk('circle',{r:4,fill:BLUE},p);ed.dataset.role='E-point';
    const bars=[['K',744,BLUE],['Ep',774,GRN],['E',804,BLUE],['deltaE',834,RED],['WF',864,GRN]].map(([key,y,color])=>{
      const signed=['deltaE','WF'].includes(key),scale=signed?2:1,origin=signed?400:250;
      txt(p,({K:'K',Ep:'Ep',E:'E',deltaE:'ΔE',WF:'WF'})[key],70,y+5,undefined,{size:17,fill:color});
      txt(p,signed?'2 px/J，−64…+80 J':'1 px/J，0…324 J',118,y+5,undefined,{size:12,fill:COL.dim});
      path(p,`M${origin} ${y-11}v22`,{stroke:COL.dim});
      const rect=mk('rect',{x:origin,y:y-8,height:16,width:0,fill:color},p);Object.assign(rect.dataset,{energy:key,scale,origin});
      const label=txt(p,'—',820,y+5,undefined,{size:16,anchor:'end'});label.dataset.energyRead=key;
      return {key,rect,label,origin,scale};
    });
    function velocityPath(model,t){return `M${X1(0)} ${Y1(model.v0)}L${X1(t)} ${Y1(model.sample(t).v_s)}`;}
    function energyPath(model,t){const E0=model.sample(0).E,Eend=model.sample(t).E,controlE=E0-model.F*model.v0*t/2;return `M${X2(0)} ${Y2(E0)}Q${X2(t/2)} ${Y2(controlE)} ${X2(t)} ${Y2(Eend)}`;}
    function render(model,t,launched,vectors){
      const z=model.sample(t),visible=!!launched&&z.valid;
      Object.assign(p.dataset,{measured:String(visible),control:model.control,time:visible?t:'',samplekind:visible?(z.event?.id||'uniform'):'unmeasured'});
      ['s','x','h','v_s','a_s','vx','vy','ax','ay','K0','Ep0','E0','K','Ep','E','deltaK','deltaE','WG','WN','WF','Wnet'].forEach(k=>p.dataset[k]=visible?z[k]:'');
      const pos=visible?z.s:0;body.setAttribute('cx',230+6.4*pos);body.setAttribute('cy',210+4.8*pos);Object.assign(body.dataset,{s:visible?z.s:'',x:visible?z.x:'',h:visible?z.h:''});
      status.textContent=visible?`t=${fmt(t)} s；T=2 s（观察窗）；${z.event?z.event.id:'常规采样'}`:'教师留至少30秒独立预测；运行前不揭示测量结果';
      read.textContent=visible?`s=${fmt(z.s)} m；h=${fmt(z.h)} m；v_s=${fmt(z.v_s)} m/s；a_s=${fmt(z.a_s)} m/s²`:'给定初态：s=0，h=12 m；各组使用相同势能零面';
      event.textContent=visible?(z.zeroSpeed?'此刻v_s=0；恒向上坡力仍存在，不能断言a=0':z.isReturn?'回原位：比较初末E，还须检查途中各子过程':'拉力固定朝左上；方向不随速度反向而变'):'本段只调一个量；两段固定条件不同，不作跨段单变量比较';
      vg.style.display=visible&&vectors?'':'none';
      glyphs.forEach(c=>{
        const v=visible?(c.key==='v'?{x:z.vx,y:z.vy}:c.key==='a'?{x:z.ax,y:z.ay}:z[c.key]):{x:0,y:0};
        Object.assign(c.shaft.dataset,{dx:visible?v.x:'',dy:visible?v.y:''});
        if(v.x===0&&v.y===0){c.shaft.setAttribute('d','');c.head.setAttribute('d','');}
        else {const dx=c.scale*v.x,dy=-c.scale*v.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,X=c.x+dx,Y=396+dy,h=Math.min(7,len*.4),w=Math.min(3,len*.2);c.shaft.setAttribute('d',`M${c.x} 396L${X} ${Y}`);c.head.setAttribute('d',`M${X} ${Y}L${X-h*ux+w*uy} ${Y-h*uy-w*ux}L${X-h*ux-w*uy} ${Y-h*uy+w*ux}Z`);}
        c.label.textContent=visible?(c.key==='v'?`|v|=${Number(Math.hypot(v.x,v.y).toPrecision(4))} m/s`:`(${fmt(v.x)},${fmt(v.y)})${c.key==='a'?'m/s²':'N'}`):'';
      });
      // No future branch is shown before its observed interval. Both paths describe real [0,t].
      vt.setAttribute('d',visible?velocityPath(model,t):'');vtp.setAttribute('d',visible?velocityPath(model,t):'');
      et.setAttribute('d',visible?energyPath(model,t):'');etp.setAttribute('d',visible?energyPath(model,t):'');
      [vt,vtp,et,etp].forEach(el=>Object.assign(el.dataset,{tStart:visible?0:'',tEnd:visible?t:''}));
      vd.style.display=ed.style.display=visible?'':'none';
      if(visible){vd.setAttribute('cx',X1(t));vd.setAttribute('cy',Y1(z.v_s));ed.setAttribute('cx',X2(t));ed.setAttribute('cy',Y2(z.E));}
      bars.forEach(c=>{const n=visible?z[c.key]:0;c.rect.setAttribute('x',c.origin+Math.min(0,n*c.scale));c.rect.setAttribute('width',Math.abs(n*c.scale));c.rect.dataset.value=visible?n:'';c.label.textContent=visible?`${fmt(n)} J`:'—';});
    }
    render(uiModel(mode,mode==='force'?12:2),0,false,false);return {render};
  }
  const csv=(trials,mode)=>Ch36Lab.csv(trials,mode,journal[mode]);
  const neutralEquations='随时可查：K=½mv²，Ep=mgh，E=K+Ep；ΔK=ΣWi，ΔE=W其他；Wi=Fi·Δr。支持力是否做功须检查约束；初末能量相等与全过程恒定分别判断。';
  function createLab(cfg){
    let picture,completed=false,selected=cfg.default;
    function stage(){picture=drawStage(cfg.mode);}
    function ask(done){
      completed=false;journal[cfg.mode]=[];
      const c=card({x:870,y:65,w:660,maxH:770,cls:'side'},'explore-card inquiry-card');c.dataset.mode=cfg.mode;
      c.innerHTML=`<p class="ex-kicker">预测 → 完整实测 → 两追问与重构 → 新条件迁移</p><p class="ex-fixed"></p><p class="ex-q"></p>
      <fieldset class="iq-prediction"><legend>教师时控至少30秒，再提交判断与理由</legend><div class="iq-options"></div><textarea aria-label="预测理由" rows="2"></textarea><button type="button" class="btn quiet" data-action="predict">提交预测，开始实验</button></fieldset>
      <p data-role="feedback" aria-live="polite"></p><p data-role="distribution"></p><div class="ex-controls" hidden><label class="iq-field"><span data-role="parameter-label"></span><input type="range" aria-label="实验参数"><output></output></label>
      <div class="ex-actions"><button type="button" class="btn go" data-action="run">运行完整2秒并记录</button><button type="button" class="btn quiet" data-action="reset">回到初态</button></div>
      <label class="iq-field">回看t / s<input type="range" min="0" max="2" step="any" value="0" aria-label="回看时间" disabled></label><div class="ex-actions" data-role="event-buttons"></div><div class="ex-readout" aria-live="polite"></div><p data-role="trial-hint"></p>
      <table class="iq-table"><caption>仅完整2秒运行计入证据；T不是停止时刻。</caption><thead><tr></tr></thead><tbody></tbody></table></div>
      <fieldset data-role="rebuild" hidden><legend>用数据回答两条追问，再重构解释</legend><label><span data-role="evidence-question"></span><textarea aria-label="实验证据" rows="2"></textarea></label><label><span data-role="reason-question"></span><textarea aria-label="重构理由" rows="2"></textarea></label><button type="button" class="btn quiet" data-action="rebuild">提交重构并核对</button></fieldset>
      <section class="iq-answer" hidden><p data-role="explanation"></p><p data-role="transfer-question"></p><div data-role="transfer-inputs"></div><button type="button" class="btn quiet" data-action="transfer">检查迁移结果</button><p data-role="transfer-feedback" aria-live="polite"></p></section>
      <label><input type="checkbox" data-action="equations">显示方程与判据（随时可开）</label><p data-role="equations" hidden></p>
      <div class="ex-actions"><button type="button" class="btn quiet" data-action="csv" disabled>导出原始 CSV</button><button type="button" class="btn quiet" data-action="log">导出学习日志 JSON</button><button type="button" class="btn quiet" data-action="paper">打印纸笔任务</button><button type="button" class="btn go" data-action="finish" disabled>完成本段，继续</button></div>
      <details class="ex-task"><summary>教师开关与纸笔任务</summary><label><input type="checkbox" data-action="lock">锁定参数</label><label><input type="checkbox" data-action="hide">隐藏解释与方程</label><label><input type="checkbox" data-action="vectors">显示矢量</label><p>字数仅留痕，教师判断因果推理；数值通过不代表推理正确。仅本机本次会话，无教师鉴权、无全班云统计。CSV学习摘要用最新会话条目统一附全部行，不代表逐行采样时作答。</p><ol></ol></details>`;
      const one=q=>c.querySelector(q),act=n=>one(`[data-action="${n}"]`),role=n=>one(`[data-role="${n}"]`);
      one('.ex-fixed').textContent=commonFixed+' '+cfg.fixed;one('.ex-q').textContent=cfg.question;
      cfg.options.forEach((text,i)=>{const l=h('label'),r=h('input');Object.assign(r,{type:'radio',name:'ch36-'+cfg.mode,value:String(i)});l.append(r,document.createTextNode(text));one('.iq-options').append(l);});
      role('trial-hint').textContent=cfg.trialHint;
      cfg.columns.forEach(s=>one('thead tr').append(h('th','',s)));
      role('evidence-question').textContent=cfg.questions[0];role('reason-question').textContent=cfg.questions[1];
      role('explanation').textContent=cfg.explanation;role('transfer-question').textContent=cfg.transfer.question;
      const ti=cfg.transfer.fields.map(f=>{const l=h('label'),e=h('input');Object.assign(e,{type:'number',step:'any'});e.setAttribute('aria-label',f.label);l.append(document.createTextNode(f.label+' '),e);role('transfer-inputs').append(l);return e;});
      const control=one('[aria-label="实验参数"]'),time=one('[aria-label="回看时间"]');Object.assign(control,{min:cfg.min,max:cfg.max,step:cfg.step,value:selected});
      role('parameter-label').textContent=cfg.parameter;
      act('lock').checked=teacher.locked;act('hide').checked=teacher.hidden;act('vectors').checked=teacher.vectors;
      let model=uiModel(cfg.mode,selected),elapsed=0,launched=false,running=false,committed=false,reconstructed=false,passed=false,frame=0,disposed=false;
      const trials=[],measured=[],generation=P.gen,view=picture;
      function capture(action){journal[cfg.mode].push({action,at:new Date().toISOString(),control:+control.value,t:elapsed,prediction:one('input[type="radio"]:checked')?.value??null,reason:one('[aria-label="预测理由"]').value,evidence:one('[aria-label="实验证据"]').value,reconstruction:one('[aria-label="重构理由"]').value,transfer:ti.map(e=>e.value)});}
      function transferValid(){return ti.every((e,i)=>e.value.trim()!==''&&Number.isFinite(+e.value)&&Math.abs(+e.value-cfg.transfer.fields[i].answer)<=.0001);}
      function locks(){control.disabled=!committed||running||teacher.locked;act('run').disabled=!committed||running;act('finish').disabled=!passed||!transferValid()||teacher.hidden;}
      function answers(){one('.iq-answer').hidden=!reconstructed||teacher.hidden;role('equations').hidden=!act('equations').checked||teacher.hidden;role('equations').textContent=neutralEquations+(reconstructed?' '+cfg.equations:'');one('.ex-task ol').replaceChildren();(reconstructed&&!teacher.hidden?cfg.paper:['预测条：先画初态，写本段唯一自变量与固定条件；独立预测至少30秒。本条不计离屏20分钟。']).forEach(s=>one('.ex-task ol').append(h('li','',s)));locks();}
      function paint(){elapsed=displayTime(model,elapsed);view.render(model,elapsed,launched,teacher.vectors);time.value=elapsed;
        role('event-buttons').hidden=!launched;if(launched){const s=model.sample(elapsed);one('.ex-readout').textContent=`t=${fmt(elapsed)} s；s=${fmt(s.s)} m；v_s=${fmt(s.v_s)} m/s；K=${fmt(s.K)} J；Ep=${fmt(s.Ep)} J；E=${fmt(s.E)} J；ΔE=${fmt(s.deltaE)} J；WF=${fmt(s.WF)} J。`;}
        else one('.ex-readout').textContent='尚未运行，图表与测量值不揭示。';}
      function stop(){cancelAnimationFrame(frame);running=false;locks();}
      function initial(){stop();selected=+control.value;model=uiModel(cfg.mode,selected);elapsed=0;launched=false;time.disabled=true;one('output').textContent=`${fmt(selected)} ${cfg.unit}`;role('event-buttons').replaceChildren();role('event-buttons').hidden=true;model.events.forEach(e=>{const b=h('button','btn quiet',`${e.id} ${fmt(e.t)} s`);b.type='button';b.dataset.eventTime=e.t;b.onclick=()=>{if(!launched)return;stop();elapsed=e.t;paint();capture('event-review');};role('event-buttons').append(b);});paint();}
      act('predict').onclick=()=>{if(!one('input[type="radio"]:checked')||!one('[aria-label="预测理由"]').value.trim()){role('feedback').textContent='请选择预测并留下理由；内容不按字数判正确。';return;}committed=true;one('.iq-prediction').disabled=true;one('.ex-controls').hidden=false;role('feedback').textContent='预测已留痕，暂不判对错。请完成指定试次。';capture('predict');role('distribution').textContent='本机本次预测分布：选项'+(Number(one('input[type="radio"]:checked').value)+1)+'，1次；不代表全班。';locks();};
      function record(){measured.push(model);if(!trials.some(s=>s.value===model.value))trials.push(model);one('tbody').replaceChildren();trials.forEach(m=>{const tr=h('tr');cfg.result(m).forEach(s=>tr.append(h('td','',String(s))));one('tbody').append(tr);});const ready=cfg.required.every(v=>trials.some(s=>s.value===v));role('rebuild').hidden=!ready;c.dataset.trials=trials.length;role('feedback').textContent=ready?'指定试次齐备：请先回答两追问，再重构。':cfg.trialHint;act('csv').disabled=false;capture('complete-run');}
      act('run').onclick=()=>{if(!committed||running)return;elapsed=0;launched=true;running=true;time.disabled=false;locks();capture('run');const began=performance.now();function step(now){if(disposed||P.gen!==generation)return;elapsed=Math.max(0,Math.min(2,(now-began)/1000));paint();if(elapsed===2){stop();record();}else frame=requestAnimationFrame(step);}frame=requestAnimationFrame(step);};
      control.oninput=()=>{initial();capture('parameter');};time.oninput=()=>{stop();elapsed=+time.value;paint();capture('review');};act('reset').onclick=()=>{initial();capture('reset');};
      act('rebuild').onclick=()=>{if(role('rebuild').hidden)return;if(!one('[aria-label="实验证据"]').value.trim()||!one('[aria-label="重构理由"]').value.trim()){role('feedback').textContent='请分别留下两条追问的证据和解释，教师判读因果。';return;}reconstructed=true;answers();capture('rebuild');role('feedback').textContent='重构已记录。对照规律核查，继续新条件迁移；此处没有自动判推理正确。';};
      ti.forEach(e=>e.oninput=()=>{passed=false;answers();capture('transfer-edit');});
      act('transfer').onclick=()=>{if(!reconstructed||teacher.hidden)return;passed=transferValid();role('transfer-feedback').textContent=passed?'数值一致。纸上补全方程、条件、方向与单位；教师判读推理。':cfg.transfer.hint;answers();capture('transfer');};
      act('finish').onclick=()=>{if(!passed||!transferValid()||teacher.hidden)return;completed=true;capture('finish');done();};
      act('lock').onchange=()=>{teacher.locked=act('lock').checked;locks();capture('lock');};
      act('hide').onchange=()=>{teacher.hidden=act('hide').checked;answers();capture('hide');};
      act('vectors').onchange=()=>{teacher.vectors=act('vectors').checked;paint();capture('vectors');};act('equations').onchange=()=>{answers();capture('equations');};
      act('csv').onclick=()=>{capture('csv');const data=csv(measured,cfg.mode);EXPLORE.download(data.headers,data.rows,`ch36-${cfg.mode}-raw.csv`);};
      act('log').onclick=()=>{capture('log');const b=new Blob([JSON.stringify({mode:cfg.mode,summaryPolicy:'latest session entry applied uniformly to all CSV rows',entries:journal[cfg.mode]},null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(b);a.href=url;a.download=`ch36-${cfg.mode}-learning.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
      act('paper').onclick=()=>EXPLORE.printTasks('第36课 '+cfg.paperTitle,commonFixed+' '+cfg.fixed,reconstructed&&!teacher.hidden?cfg.paper:['请独立预测至少30秒，写本段唯一自变量与固定条件；预测条不计离屏20分钟。']);
      c.addEventListener('keydown',e=>{if(e.target.matches('textarea,input,select'))e.stopPropagation();});c.addEventListener('change',()=>capture('change'));
      P.keys=e=>!c.contains(e.target)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key);P.cleanup.push(()=>{disposed=true;cancelAnimationFrame(frame);});initial();answers();capture('initial');
    }
    return {stage,ask,isComplete:()=>completed};
  }
  const forceLab=createLab({mode:'force',default:12,min:0,max:20,step:1,unit:'N',parameter:'恒向上坡F（唯一自变量）/ N',required:[0,12,14,16,20],
    fixed:'A段v初固定+2 m/s，只调F大小0—20 N，方向始终沿坡左上；支持力不做功。',
    question:'光滑斜面上，滑块+地球的机械能是否对所有F都守恒？请先选判断并写理由。',options:['我预测所有F都全过程守恒','我预测需根据拉力做功区分','我预测匀速或零速就能判守恒','暂不能确定，保留记录再比较'],
    trialHint:'必测F=0/12/14/16/20 N，每个设置完整运行2秒；所有必测试次齐备后才开两追问。',columns:['F/N','s末/m','v末/m·s⁻¹','E初/J','E末/J','WF/J'],
    result:m=>{const s=m.sample(2);return [m.F,s.s,s.v_s,s.E0,s.E,s.WF].map(fmt);},
    questions:['比较F=0与12 N：N做功各多少？用K、Ep、E与WF的数据解释为什么匀速不推出机械能恒定。','比较F=14 N末端零速与F=16 N内部转折：是否应停住或撤去F？用数据和方程重构“全过程机械能守恒”的条件，说明系统、零面与约束。'],
    explanation:'固定光滑轨道的N始终垂直位移，WN=0。F=0时E=244 J恒定；F=12 N时a=0、v=2 m/s，但h下降、K=4 J不变，E从244降到196 J，WF=−48 J。F=14时t=2 s末端零速，a=−1；F=16时t=1 s内部转折，a=−2。两者F均不撤去，瞬时v=0不代表稳定停住。本模型ΔE=−F·s；仅某段净功零不足以断言每个子过程都守恒。',
    equations:'本模型a_s=(12−F)/2；s=v初t+½a_st²；E=240+v初²−Fs。逐力WG=12s、WN=0、WF=−Fs，ΔK=WG+WF，ΔE=WF。',
    transfer:{question:'新条件迁移A：m=3 kg、g=10 m/s²，同斜面，h初=6 m、v初=+2 m/s，恒向上坡F=9 N，沿坡净位移+5 m，未反转。求末动能与机械能变化；零面不变。',fields:[{label:'K末 / J',answer:51},{label:'ΔE / J',answer:-45}],hint:'请分别用逐力合功和其他力功；检查质量、高度零面与符号。'},
    paperTitle:'A段离屏10分钟任务',paper:[
      '0—2分钟：画滑块受力图，并写明机械能系统为滑块+地球、地面惯性系、固定光滑约束、s正向与同一h=0零面。',
      '2—4分钟：用已采F=0、12 N数据列N的功与K/Ep/E；写mg sinθ−F=0，判断F=12 N为加速度正负分界，解释匀速与机械能的区别；不再运行。',
      '4—6分钟：用已有F=14、16、20 N数据；写v初+(mg sinθ−F)T/m=0，求F=14 N末零速边界；判断边界两侧末速度符号，并写零速时a与F。',
      '6—8分钟：独立解迁移A，纸写WG、WF、ΔK、E初、E末与单位；输入数值通过不等于推理正确。',
      '8—10分钟：订正原预测，用每个子过程的其他力功界定全过程守恒；教师检查因果推理。']});
  const returnLab=createLab({mode:'return',default:2,min:0,max:4,step:.25,unit:'m/s',parameter:'v初（唯一自变量）/ (m/s)',required:[0,1,2,3,4],
    fixed:'B段F固定16 N始终向上坡，a_s=−2 m/s²，只调v初0—4 m/s。与A段固定条件不同，不能跨段作单变量比较。',
    question:'固定F=16 N改变初速。若2秒回到原位、初末E相同，能否据此说明全过程机械能守恒？',options:['我预测能，初末相同就是一直恒定','我预测还需要检查中间状态与子过程','我预测反向后F自动变为反向阻力','暂不能确定，记录后再重构'],
    trialHint:'必测v初=0/1/2/3/4 m/s，每组完整运行2秒；v初=0是初态零速，不冒称已经发生反转。',columns:['v初/m·s⁻¹','转折t/s','s末/m','E初/J','E末/J','WF/J'],
    result:m=>{const s=m.sample(2);return [m.v0,m.turnTime,s.s,s.E0,s.E,s.WF].map(fmt);},
    questions:['用v初=2 m/s，列t=0/1/2 s的s、v_s、K、Ep、E与WF。比较初末相等与中途恒定，给出带单位的数据证据。','F始终朝上坡；反向后它为何可以做正功？用逐力投影与分段位移重构“全区间净功零”和“每个子过程净功零”的区别。'],
    explanation:'v初=2时t=0/1/2 s：s为0/1/0 m，v_s为+2/0/−2 m/s，K为4/0/4 J，Ep为240/228/240 J，E为244/228/244 J，累计WF为0/−16/0 J。初末E相同但途中不恒定。F始终上坡，回程位移也上坡，所以回程F做正功。初态零速不是内部反转；末端零速也不能推出以后稳定静止。',
    equations:'B段a_s=−2；s=v初t−t²，v_s=v初−2t，WF=−16s。正的zeroTime=v初/2；只有0<t<2时属于内部转折。回原位候选t=v初仅在t>0时成立，可在观察窗外。',
    transfer:{question:'新条件迁移B：m=1 kg、g=10 m/s²，同斜面，h初=8 m、v初=+3 m/s，恒向上坡F=9 N，观察2 s。求转折点机械能与2 s末机械能。',fields:[{label:'E转折 / J',answer:71},{label:'E末 / J',answer:84.5}],hint:'先用沿坡牛顿定律求a，再求转折和末态高度；保留同一零面。'},
    paperTitle:'B段离屏10分钟任务',paper:[
      '0—2分钟：离屏写B段唯一自变量与固定条件，画滑块受力图，解释为何不能把跨段差异作为单变量实测。',
      '2—4分钟：使用已有v初=2数据，列t=0/1/2 s的s、v、K、Ep、E、WF，画完整E-t形状；不再运行实验。',
      '4—6分钟：把下坡和回程分开，用F与位移投影判断功；区分全区间净功零与各子过程净功零。',
      '6—8分钟：独立解迁移B，纸写a、转折时刻/位置/高度/动能/机械能，以及末态与全程WF。',
      '8—10分钟：订正预测，比较机械能与总能量；粗糙情境只作静态说明，教师判读因果。']});
  function guardStep(i){const n=[forceLab,returnLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function intro(m,D){const p=panel(0);txt(p,'第36课 · 机械能守恒定律',95,135,m('title'),{size:41,weight:650});[
    LESSON23.subtitle,
    'A：v初固定，只调恒向上坡拉力F',
    'B：F固定，只调初速度v初',
    '预测30秒 → 五组完整实测 → 两追问重构 → 迁移',
    '屏幕15—20分钟；另有离屏纸笔10+10分钟',
    '系统、参考系、初末和势能零面，先写清楚'
  ].forEach((s,i)=>txt(p,s,105,265+i*91,undefined,{size:27,fill:[BLUE,GRN,INK,ORAN,COL.dim,INK][i]}));}
  function demo(mode,value,D,rows){const v=drawStage(mode),model=uiModel(mode,value);rows.forEach((s,i)=>txt(S.panel,s,885,130+i*59,undefined,{size:21,fill:i===0?BLUE:COL.dim}));clockRun(t=>v.render(model,2*Math.max(0,Math.min(1,t/Math.max(.001,D))),true,teacher.vectors),D);}
  function sum(m,D){demo('force',0,D,['系统：滑块+地球','机械能E=K+Ep，不是总能量','本例K=v_s²，Ep=20h','无弹簧数值字段','F=0：K和Ep相互转化','施加器在系统外','施加器能量未模拟','h=0零面固定','滑块不转动，不计转动能']);}
  function condition(m,D){demo('force',12,D,['F=12 N，光滑且匀速','N垂直位移，WN=0','K不变，Ep仍下降','E初244 J，E末196 J','WF=−48 J=ΔE','光滑不排除外力做功','v=0不推出a=0','恒向力在零速时继续','全过程须逐子过程检查']);}
  function method(m,D){demo('return',2,D,['先定系统、参考系与零面','t=0/1/2 s：','E=244/228/244 J','WF=0/−16/0 J','初末E相等，途中不恒定','ΣWi=ΔK；W其他=ΔE','功要由逐力投影求得','反向后F可做正功','全程净0不代表子过程净0']);}
  function applications(m,D){const p=panel(0);txt(p,'理想约束与模型边界',100,130,m('go'),{size:38,weight:650});[
    '固定支点、定长且张紧的理想绳：拉力垂直速度，不做功。',
    '静止光滑轨道：支持力垂直位移；还须排查其他做功的力。',
    '过山车：须忽略阻力且没有驱动力、制动力等额外功。',
    '粗糙面：机械能可转化为内能，总能量没有消失。',
    '理想弹簧系统可讨论弹性势能；本模拟没有弹簧数值字段。',
    '以上应用只作静态说明，不冒充已模拟。'
  ].forEach((s,i)=>txt(p,s,105,265+i*94,i===3?m('force'):undefined,{size:26,fill:i===3?GRN:INK}));}
  function staticRows(title,rows,m,prefix){const p=panel(0);txt(p,title,100,140,undefined,{size:38,weight:650});rows.forEach((s,i)=>txt(p,s,110,290+i*125,m(prefix+(i+1)),{size:30,fill:[BLUE,RED,ORAN,GRN][i]}));}
  function questionStage(index){const p=panel(0);p.dataset.questionNeutral='true';txt(p,'快速检查 · 先判断模型条件',85,160,undefined,{size:34,weight:650});txt(p,index===3?'自由下落：明确系统与初末状态':'粗糙斜面：画物体受力图与说明能量去向',85,290,undefined,{size:25,fill:BLUE});txt(p,'先独立作答，再看解释。',85,385,undefined,{size:23,fill:COL.dim});}
  return Object.freeze({...Ch36Lab,teacher,journal,uiModel,drawStage,forceLab,returnLab,guardStep,intro,sum,condition,method,applications,questionStage,staticRows,csv,fmt});
})();
