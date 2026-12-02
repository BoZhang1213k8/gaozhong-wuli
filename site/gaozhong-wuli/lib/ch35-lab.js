/* ch35: numerical kernel. SI units; numbers only, no coercion or rounding. */
(function (root) {
  'use strict';
  const T = 4;
  const fields = ['t','x','vx','speed','ax','G','N','F_pull','f','Fnet','K0','K','deltaK','Wpull','Wbrake','Wg','WN','Wnet','distance'];
  function createModel(mode, control) {
    if (mode !== 'speed' && mode !== 'force') throw new RangeError('mode must be speed or force');
    if (typeof control !== 'number' || !Number.isFinite(control)) throw new TypeError('control must be a finite number');
    const min = mode === 'speed' ? 0 : -4;
    const max = 4;
    const step = mode === 'speed' ? .25 : .5;
    if (control < min || control > max || !Number.isInteger(control/step)) throw new RangeError('control outside discrete grid');
    const v0 = mode === 'speed' ? control : 2;
    const F = mode === 'force' ? control : 0;
    const stopTime = mode === 'speed' ? v0 : null;
    const zeroTime = mode === 'speed' ? stopTime : F < 0 ? -4/F : null;
    const turnTime = mode === 'force' && zeroTime > 0 && zeroTime < T ? zeroTime : null;
    const events = [];
    if (mode === 'speed') events.push(Object.freeze({t:stopTime,type:'first-stop',boundary:stopTime===0?'initial':stopTime===T?'final':'internal'}));
    else if (zeroTime !== null && zeroTime <= T) events.push(Object.freeze({t:zeroTime,type:turnTime!==null?'turn':'zero-speed',boundary:zeroTime===T?'final':'internal'}));
    function sample(t) {
      if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > T) {
        const invalid = {valid:false,mode,control,event:null,isFirstStop:false,isTurn:false,zeroSpeed:false};
        fields.forEach(key => { invalid[key] = null; });
        return invalid;
      }
      let x, vx, ax, friction, distance;
      if (mode === 'speed') {
        const tau = Math.min(t,stopTime);
        x = v0*tau-tau*tau/2;
        vx = Math.max(v0-t,0);
        // Right-continuous post-stop branch; acceleration jumps at first stop.
        ax = t < stopTime ? -1 : 0;
        friction = t < stopTime ? -2 : 0;
        distance = x;
      } else {
        ax = F/2;
        vx = t === zeroTime ? 0 : F < 0 ? ax*(t-zeroTime) : 2+ax*t;
        x = 2*t+F*t*t/4;
        friction = 0;
        distance = turnTime !== null && t > turnTime ? 2*(-4/F)-x : x;
      }
      const K0 = v0*v0;
      const K = vx*vx;
      const Wpull = F*x;
      const Wbrake = mode === 'speed' ? -2*x : 0;
      const event = events.find(e=>e.t===t) || null;
      return {valid:true,mode,control,t,x,vx,speed:Math.abs(vx),ax,G:{x:0,y:-20},N:{x:0,y:20},F_pull:{x:F,y:0},f:{x:friction,y:0},Fnet:{x:F+friction,y:0},K0,K,deltaK:K-K0,Wpull,Wbrake,Wg:0,WN:0,Wnet:Wpull+Wbrake,distance,event,isFirstStop:!!event&&event.type==='first-stop',isTurn:!!event&&event.type==='turn',zeroSpeed:vx===0};
    }
    const times = Array.from({length:81},(_,i)=>i/20);
    events.forEach(e=>{if(!times.includes(e.t)) times.push(e.t);});
    times.sort((a,b)=>a-b);
    return Object.freeze({mode,control,m:2,g:10,T,v0,F,stopTime,stopDistance:mode==='speed'?v0*v0/2:null,zeroTime,turnTime,events:Object.freeze(events),times:Object.freeze(times),sample});
  }
  const api = Object.freeze({T,createModel,fields:Object.freeze(fields),axes:Object.freeze({position:[-8,24],velocity:[-6,10],kinetic:[0,100],energy:[-16,100],time:[0,4]}),C3:'abs(err)<=max(1e-8,.01*abs(expected)); SI units'});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Ch35Lab = api;
})(typeof window !== 'undefined' ? window : globalThis);
// Numerical model ends here.

/* Chapter-local presentation and learning sequence; numerical prefix frozen. */
const C35LAB = (() => {
  'use strict';
  const teacher={hidden:false,locked:false,vectors:true};
  const journal={speed:[],force:[]};
  const fmt=n=>Number.isFinite(n)?String(Number(n.toPrecision(7))):'—';
  const commonFixed='滑块质点、不转动、无空气阻力；地面惯性系x向右，水平面高度不变。m=2 kg，g=10 m/s²；G=(0,−20) N、N=(0,20) N，二者功均为0。x初=0，初速度作为给定初始条件，不模拟启动。统一观察T=4 s。';
  function uiModel(mode,value){return {...Ch35Lab.createModel(mode,Number(value)),value:Number(value),end:4};}
  function displayTime(model,t){for(const e of [0,4,...model.events.map(e=>e.t)])if(Math.abs(t-e)<=32*Number.EPSILON*4)return e;return t;}
  function drawStage(mode){
    const p=panel(0);
    Object.assign(p.dataset,{lab:'ch35',mode,forceScale:2,velocityScale:8,accelerationScale:12,energyScale:4.9});
    txt(p,mode==='speed'?'探究一 · 无动力摩擦制动':'探究二 · 光滑面固定方向恒力',80,72,undefined,{size:29,weight:650});
    txt(p,mode==='speed'?'只调v初；运动中f=−2 N，首停后保持静止':'只调F；v初=+2 m/s，恒向力在零速时仍存在',80,112,undefined,{size:20,fill:COL.dim});
    const status=txt(p,'',80,149,undefined,{size:18,fill:GRN});status.dataset.role='status';
    const read=txt(p,'',80,181,undefined,{size:18});read.dataset.role='motion-readout';
    const event=txt(p,'',80,213,undefined,{size:17,fill:RED});event.dataset.role='event-readout';
    // Position x=-8..24 m maps to X=100..780. Ground is schematic, no vertical motion.
    path(p,'M100 258H795',{stroke:COL.dim,'stroke-width':1.5});
    for(const x of [-8,0,8,16,24]){const X=100+(x+8)*21.25;path(p,`M${X} 253v10`,{stroke:COL.dim});txt(p,String(x),X,285,undefined,{size:15,anchor:'middle'});}
    txt(p,'x / m →',735,310,undefined,{size:16,fill:BLUE});
    const body=mk('rect',{x:262,y:235,width:16,height:20,rx:3,fill:BLUE},p);body.dataset.role='particle';
    txt(p,'全外力（G、N、F、f）｜Fnet仅为合力摘要｜v、a不是力',80,335,undefined,{size:17,fill:COL.dim});
    const vg=G(p);vg.dataset.role='vectors';
    const glyphs=[['G',140,INK],['N',245,INK],['F_pull',350,GRN],['f',455,RED],['Fnet',560,RED],['v',665,ORAN],['a',770,RED]].map(([key,x,color])=>{
      txt(vg,key==='F_pull'?'F':key,key==='N'?x+24:x,361,undefined,{size:18,anchor:'middle',fill:color});
      mk('circle',{cx:x,cy:403,r:2,fill:color},vg);
      const shaft=path(vg,'',{stroke:color,'stroke-width':2.3,fill:'none'}),head=path(vg,'',{fill:color});
      const scale=key==='v'?8:key==='a'?12:2;
      Object.assign(shaft.dataset,{vector:key,originX:x,originY:403,scale});head.dataset.vectorHead=key;
      const label=txt(vg,'',x,466,undefined,{size:15,anchor:'middle',fill:color});label.dataset.vectorLabel=key;
      return {key,x,shaft,head,label,scale};
    });
    txt(p,'vx / (m/s)',93,500,undefined,{size:17,fill:ORAN});
    txt(p,'K / J：淡线为数学全曲线；粗线为观测进度',480,500,undefined,{size:16,fill:BLUE});
    path(p,'M130 520V680H425M130 620H420',{stroke:COL.dim,'stroke-width':1,fill:'none'});
    path(p,'M510 520V680H805M618.75 520V680',{stroke:COL.dim,'stroke-width':1,fill:'none'});
    for(const v of [-6,0,10])txt(p,String(v),117,685-(v+6)*10,undefined,{size:14,anchor:'end'});
    for(const t of [0,2,4])txt(p,String(t),130+72.5*t,702,undefined,{size:14,anchor:'middle'});
    txt(p,'t / s',427,674,undefined,{size:15});
    for(const k of [0,50,100])txt(p,String(k),492,685-1.6*k,undefined,{size:14,anchor:'end'});
    for(const v of [-6,0,10])txt(p,String(v),510+(v+6)*18.125,702,undefined,{size:14,anchor:'middle'});
    txt(p,'vx / (m/s)',690,721,undefined,{size:15});
    const vt=path(p,'',{stroke:ORAN,'stroke-width':1.5,fill:'none'},{o:.3});vt.dataset.plot='v-t';
    const vtp=path(p,'',{stroke:ORAN,'stroke-width':3,fill:'none'});vtp.dataset.plot='v-t-progress';
    const kv=path(p,'',{stroke:BLUE,'stroke-width':1.5,fill:'none'},{o:.25});kv.dataset.plot='K-v';
    const kvp=path(p,'',{stroke:BLUE,'stroke-width':3,fill:'none'});kvp.dataset.plot='K-v-progress';
    const vd=mk('circle',{r:4,fill:ORAN},p);vd.dataset.role='v-point';
    const kd=mk('circle',{r:4,fill:BLUE},p);kd.dataset.role='K-point';
    const bars=[['K0',748,BLUE],['K',788,BLUE],['deltaK',828,RED],['Wnet',868,GRN]].map(([key,y,color])=>{
      txt(p,({K0:'K初',K:'K当前',deltaK:'ΔK',Wnet:'W合'})[key],80,y+5,undefined,{size:18,fill:color});
      path(p,`M250 ${y-12}v24`,{stroke:COL.dim});
      const rect=mk('rect',{x:250,y:y-9,height:18,width:0,fill:color},p);rect.dataset.energy=key;
      const label=txt(p,'—',820,y+5,undefined,{size:17,anchor:'end'});label.dataset.energyRead=key;
      return {key,rect,label};
    });
    function vtPath(model,t){const ts=[0];if(mode==='speed'&&model.stopTime>0&&model.stopTime<t)ts.push(model.stopTime);if(t>0)ts.push(t);return ts.map((q,i)=>`${i?'L':'M'}${130+72.5*q} ${680-(model.sample(q).vx+6)*10}`).join('');}
    function quadratic(u,v){if(u===v)return `M${510+(u+6)*18.125} ${680-u*u*1.6}`;return `M${510+(u+6)*18.125} ${680-u*u*1.6}Q${510+((u+v)/2+6)*18.125} ${680-u*v*1.6} ${510+(v+6)*18.125} ${680-v*v*1.6}`;}
    function render(model,time,launched,vectors){
      const t=displayTime(model,time),z=model.sample(t),visible=launched&&z.valid;
      p.dataset.measured=String(visible);p.dataset.time=visible?t:'';
      Object.assign(p.dataset,{control:model.control,samplekind:visible?(z.event?.type||'uniform'):'unmeasured'});
      const fields={x:z.x,vx:z.vx,speed:z.speed,ax:z.ax,k0:z.K0,k:z.K,deltaK:z.deltaK,wnet:z.Wnet,wbrake:z.Wbrake,wpull:z.Wpull,distance:z.distance,fx:z.F_pull.x,friction:z.f.x,fnet:z.Fnet.x,stopTime:model.stopTime,turnTime:model.turnTime,zeroTime:model.zeroTime};
      Object.entries(fields).forEach(([k,v])=>p.dataset[k]=visible?(v??''):'');
      body.setAttribute('x',100+((visible?z.x:0)+8)*21.25-8);
      body.dataset.x=visible?z.x:0;
      status.textContent=visible?`t=${fmt(t)} s；T=4 s（观察窗）；${mode==='speed'?`首停t=${fmt(model.stopTime)} s`:`零速候选t=${fmt(model.zeroTime)} s`}`:'先独立预测30秒；运行后显示图像、数据和力学读数';
      read.textContent=visible?`x=${fmt(z.x)} m；路程=${fmt(z.distance)} m；vx=${fmt(z.vx)} m/s；ax=${fmt(z.ax)} m/s²`:'给定初态；重力和支持力功均为0；图像尚未揭示';
      event.textContent=visible?(mode==='speed'?(t>=model.stopTime?'停后支（右连续）：f=0、a=0；累计W保留；首停处a/f跳变':'正在摩擦制动；无水平动力，初次停下后不反向'):(z.zeroSpeed?'此刻vx=0；恒向力仍施加，不能据此断言a=0':model.zeroTime>4?'零速候选在4秒观察窗外，当前未发生转折':'固定方向恒力；负vx与非负K可以同时出现')):'两个模型分段研究，跨段差异不作为单变量实测';
      vg.style.display=visible&&vectors?'':'none';
      if(visible)glyphs.forEach(c=>{
        const v=c.key==='v'?{x:z.vx,y:0}:c.key==='a'?{x:z.ax,y:0}:z[c.key];
        Object.assign(c.shaft.dataset,{dx:v.x,dy:v.y});
        if(v.x===0&&v.y===0){c.shaft.setAttribute('d','');c.head.setAttribute('d','');}
        else {const dx=c.scale*v.x,dy=-c.scale*v.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,X=c.x+dx,Y=403+dy,h=Math.min(8,len*.4);c.shaft.setAttribute('d',`M${c.x} 403L${X} ${Y}`);c.head.setAttribute('d',`M${X} ${Y}L${X-h*ux+3*uy} ${Y-h*uy-3*ux}L${X-h*ux-3*uy} ${Y-h*uy+3*ux}Z`);}
        c.label.textContent=`${fmt(v.y||v.x)} ${c.key==='v'?'m/s':c.key==='a'?'m/s²':'N'}`;
      });
      vt.setAttribute('d',visible?vtPath(model,4):'');vtp.setAttribute('d',visible?vtPath(model,t):'');
      kv.setAttribute('d',visible?quadratic(-6,10):'');kvp.setAttribute('d',visible?quadratic(model.v0,z.vx):'');
      vd.style.display=kd.style.display=visible?'':'none';
      if(visible){vd.setAttribute('cx',130+72.5*t);vd.setAttribute('cy',680-(z.vx+6)*10);kd.setAttribute('cx',510+(z.vx+6)*18.125);kd.setAttribute('cy',680-z.K*1.6);}
      kvp.dataset.degenerate=String(visible&&model.v0===z.vx);kvp.dataset.vStart=visible?model.v0:'';kvp.dataset.vEnd=visible?z.vx:'';
      bars.forEach(c=>{const n=visible?z[c.key]:0;c.rect.setAttribute('x',250+Math.min(0,n*4.9));c.rect.setAttribute('width',Math.abs(n*4.9));c.rect.dataset.value=visible?n:'';c.label.textContent=visible?`${fmt(n)} J`:'—';});
    }
    render(uiModel(mode,mode==='speed'?2:-2),0,false,false);return {render};
  }
  const csvFields=[['t_s','t'],['x_m','x'],['vx_m_s','vx'],['speed_m_s','speed'],['ax_m_s2','ax'],['K0_J','K0'],['K_J','K'],['delta_K_J','deltaK'],['W_pull_J','Wpull'],['W_brake_J','Wbrake'],['W_g_J','Wg'],['W_N_J','WN'],['W_net_J','Wnet'],['distance_m','distance']];
  function csv(trials,mode){
    const headers=['trial','mode','control_value','m_kg','g_m_s2','T_s','v0_m_s','F_pull_x_N','stop_time_s','stop_distance_m','zero_time_s','turn_time_s','sample_kind',...csvFields.map(q=>q[0]),'G_x_N','G_y_N','N_x_N','N_y_N','f_x_N','f_y_N','Fnet_x_N','Fnet_y_N','prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace'];
    const rows=[],entries=journal[mode],last=entries[entries.length-1]||{};
    trials.forEach((m,i)=>m.times.forEach(t=>{const s=m.sample(t);rows.push([i+1,mode,m.control,2,10,4,m.v0,m.F,m.stopTime,m.stopDistance,m.zeroTime,m.turnTime,s.event?.type||(t===0?'initial':t===4?'final':'uniform'),...csvFields.map(q=>s[q[1]]),s.G.x,s.G.y,s.N.x,s.N.y,s.f.x,s.f.y,s.Fnet.x,s.Fnet.y,last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries)]);}));
    const quote=value=>{if(value===null||value===undefined)return '';if(typeof value!=='string')return value;const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;return '"'+safe.replace(/"/g,'""')+'"';};
    return {headers,rows:rows.map(row=>row.map(quote))};
  }
  const neutralEquations='随时可查：K=½m·vx²（标量），ΔK=K末−K初；W合=ΣWi；恒力功Wi=Fi,x·Δx，分段功相加。重力与支持力垂直于水平位移。首停前后应按各段力律求功，不能用末态力代替全过程。';
  function createLab(cfg){
    let picture,completed=false,selected=cfg.default;
    function stage(){picture=drawStage(cfg.mode);}
    function ask(done){
      completed=false;journal[cfg.mode]=[];
      const c=card({x:870,y:65,w:660,maxH:770,cls:'side'},'explore-card inquiry-card');c.dataset.mode=cfg.mode;
      c.innerHTML=`<p class="ex-kicker">预测 → 完整实测 → 两追问与重构 → 新条件迁移</p><p class="ex-fixed"></p><p class="ex-q"></p>
      <fieldset class="iq-prediction"><legend>先独立思考至少30秒，再提交预测与理由</legend><div class="iq-options"></div><textarea aria-label="预测理由" rows="2"></textarea><button type="button" class="btn quiet" data-action="predict">提交预测，开始实验</button></fieldset>
      <p data-role="feedback" aria-live="polite"></p><div class="ex-controls" hidden><label class="iq-field"><span data-role="parameter-label"></span><input type="range" aria-label="实验参数"><output></output></label>
      <div class="ex-actions"><button type="button" class="btn go" data-action="run">运行完整4秒并记录</button><button type="button" class="btn quiet" data-action="reset">回到初态</button></div>
      <label class="iq-field">回看t / s<input type="range" min="0" max="4" step="any" value="0" aria-label="回看时间" disabled></label><div class="ex-actions" data-role="event-buttons"></div><div class="ex-readout" aria-live="polite"></div><p data-role="trial-hint"></p>
      <table class="iq-table"><caption>仅完整4秒运行计入证据；T不是每组首停时间。</caption><thead><tr></tr></thead><tbody></tbody></table></div>
      <fieldset data-role="rebuild" hidden><legend>用数据回答两条追问，再重构解释</legend><label><span data-role="evidence-question"></span><textarea aria-label="实验证据" rows="2"></textarea></label><label><span data-role="reason-question"></span><textarea aria-label="重构理由" rows="2"></textarea></label><button type="button" class="btn quiet" data-action="rebuild">提交重构并核对</button></fieldset>
      <section class="iq-answer" hidden><p data-role="explanation"></p><p data-role="transfer-question"></p><div data-role="transfer-inputs"></div><button type="button" class="btn quiet" data-action="transfer">检查迁移结果</button><p data-role="transfer-feedback" aria-live="polite"></p></section>
      <label><input type="checkbox" data-action="equations">显示方程与判据（随时可开）</label><p data-role="equations" hidden></p>
      <div class="ex-actions"><button type="button" class="btn quiet" data-action="csv" disabled>导出原始 CSV</button><button type="button" class="btn quiet" data-action="log">导出学习日志 JSON</button><button type="button" class="btn quiet" data-action="paper">打印纸笔任务</button><button type="button" class="btn go" data-action="finish" disabled>完成本段，继续</button></div>
      <details class="ex-task"><summary>教师开关与纸笔任务</summary><label><input type="checkbox" data-action="lock">锁定参数</label><label><input type="checkbox" data-action="hide">隐藏解释与方程</label><label><input type="checkbox" data-action="vectors">显示矢量</label><p>字数仅留痕，教师判断因果推理；数值通过不代表推理正确。仅本机本次会话，无教师鉴权、无全班云统计。CSV学习摘要用最新会话条目统一附全部行，不代表逐行采样时作答。</p><ol></ol></details>`;
      const one=q=>c.querySelector(q),act=n=>one(`[data-action="${n}"]`),role=n=>one(`[data-role="${n}"]`);
      one('.ex-fixed').textContent=commonFixed+' '+cfg.fixed;one('.ex-q').textContent=cfg.question;
      cfg.options.forEach((text,i)=>{const l=h('label'),r=h('input');Object.assign(r,{type:'radio',name:'ch35-'+cfg.mode,value:String(i)});l.append(r,document.createTextNode(text));one('.iq-options').append(l);});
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
        if(launched){const s=model.sample(elapsed);one('.ex-readout').textContent=`t=${fmt(elapsed)} s；vx=${fmt(s.vx)} m/s；a=${fmt(s.ax)} m/s²；K初=${fmt(s.K0)} J；K=${fmt(s.K)} J；ΔK=${fmt(s.deltaK)} J；W合=${fmt(s.Wnet)} J；W摩擦=${fmt(s.Wbrake)} J；W牵引=${fmt(s.Wpull)} J。`;}
        else one('.ex-readout').textContent='尚未运行，图表与测量值不揭示。';}
      function stop(){cancelAnimationFrame(frame);running=false;locks();}
      function initial(){stop();selected=+control.value;model=uiModel(cfg.mode,selected);elapsed=0;launched=false;time.disabled=true;one('output').textContent=`${fmt(selected)} ${cfg.unit}`;role('event-buttons').replaceChildren();model.events.forEach(e=>{const b=h('button','btn quiet',`${e.type==='first-stop'?'精确首停':e.type==='turn'?'精确转折':'末端零速'} ${fmt(e.t)} s`);b.type='button';b.dataset.eventTime=e.t;b.onclick=()=>{if(!launched)return;stop();elapsed=e.t;paint();capture('event-review');};role('event-buttons').append(b);});paint();}
      act('predict').onclick=()=>{if(!one('input[type="radio"]:checked')||!one('[aria-label="预测理由"]').value.trim()){role('feedback').textContent='请选择预测并留下理由；内容不按字数判正确。';return;}committed=true;one('.iq-prediction').disabled=true;one('.ex-controls').hidden=false;role('feedback').textContent='预测已留痕，暂不判对错。请完成指定试次。';capture('predict');locks();};
      function record(){measured.push(model);if(!trials.some(s=>s.value===model.value))trials.push(model);one('tbody').replaceChildren();trials.forEach(m=>{const tr=h('tr');cfg.result(m).forEach(s=>tr.append(h('td','',String(s))));one('tbody').append(tr);});const ready=cfg.required.every(v=>trials.some(s=>s.value===v));role('rebuild').hidden=!ready;c.dataset.trials=trials.length;role('feedback').textContent=ready?'指定试次齐备：请先回答两追问，再重构。':cfg.trialHint;act('csv').disabled=false;capture('complete-run');}
      act('run').onclick=()=>{if(!committed||running)return;elapsed=0;launched=true;running=true;time.disabled=false;locks();capture('run');const began=performance.now();function step(now){if(disposed||P.gen!==generation)return;elapsed=Math.max(0,Math.min(4,(now-began)/1000));paint();if(elapsed===4){stop();record();}else frame=requestAnimationFrame(step);}frame=requestAnimationFrame(step);};
      control.oninput=()=>{initial();capture('parameter');};time.oninput=()=>{stop();elapsed=+time.value;paint();capture('review');};act('reset').onclick=()=>{initial();capture('reset');};
      act('rebuild').onclick=()=>{if(role('rebuild').hidden)return;if(!one('[aria-label="实验证据"]').value.trim()||!one('[aria-label="重构理由"]').value.trim()){role('feedback').textContent='请分别留下两条追问的证据和解释，教师判读因果。';return;}reconstructed=true;answers();capture('rebuild');role('feedback').textContent='重构已记录。对照规律核查，继续新条件迁移；此处没有自动判推理正确。';};
      ti.forEach(e=>e.oninput=()=>{passed=false;answers();capture('transfer-edit');});
      act('transfer').onclick=()=>{if(!reconstructed||teacher.hidden)return;passed=transferValid();role('transfer-feedback').textContent=passed?'数值一致。纸上补全方程、条件、方向与单位；教师判读推理。':cfg.transfer.hint;answers();capture('transfer');};
      act('finish').onclick=()=>{if(!passed||!transferValid()||teacher.hidden)return;completed=true;capture('finish');done();};
      act('lock').onchange=()=>{teacher.locked=act('lock').checked;locks();capture('lock');};
      act('hide').onchange=()=>{teacher.hidden=act('hide').checked;answers();capture('hide');};
      act('vectors').onchange=()=>{teacher.vectors=act('vectors').checked;paint();capture('vectors');};act('equations').onchange=()=>{answers();capture('equations');};
      act('csv').onclick=()=>{capture('csv');const data=csv(measured,cfg.mode);EXPLORE.download(data.headers,data.rows,`ch35-${cfg.mode}-raw.csv`);};
      act('log').onclick=()=>{capture('log');const b=new Blob([JSON.stringify({mode:cfg.mode,summaryPolicy:'latest session entry applied uniformly to all CSV rows',entries:journal[cfg.mode]},null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(b);a.href=url;a.download=`ch35-${cfg.mode}-learning.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
      act('paper').onclick=()=>EXPLORE.printTasks('第35课 '+cfg.paperTitle,commonFixed+' '+cfg.fixed,reconstructed&&!teacher.hidden?cfg.paper:['请独立预测至少30秒，写本段唯一自变量与固定条件；预测条不计离屏20分钟。']);
      c.addEventListener('keydown',e=>{if(e.target.matches('textarea,input,select'))e.stopPropagation();});c.addEventListener('change',()=>capture('change'));
      P.keys=e=>!c.contains(e.target)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key);P.cleanup.push(()=>{disposed=true;cancelAnimationFrame(frame);});initial();answers();capture('initial');
    }
    return {stage,ask,isComplete:()=>completed};
  }
  const speedLab=createLab({mode:'speed',default:2,min:0,max:4,step:.25,unit:'m/s',parameter:'v初（唯一自变量） / (m/s)',required:[0,1,2,3,4],
    fixed:'第一段：μk=0.1；运动中摩擦f=−2 N，无其他水平外力。初次停下后f=0、a=0，保持静止。真实汽车的反应时间、制动系统和路面未建模，不作道路安全距离承诺。',
    question:'只改变初速度：动能初值、首停距离和首停时间怎样比较？停后当前力与累计功分别怎样记录？',options:['我预测初速度成倍，两个结果都成倍','我预测初速度成倍，两个结果都平方倍','我预测动能和首停距离需分别判断','暂不能确定，先保留完整记录'],trialHint:'完整实测v初=0/1/2/3/4 m/s各一次；每次统一运行4秒，首停事件另记。',columns:['v初/m·s⁻¹','首停t/s','首停d/m','K初/J','K末/J','W合/J'],
    result:m=>{const s=m.sample(4);return [m.v0,m.stopTime,m.stopDistance,s.K0,s.K,s.Wnet].map(fmt);},
    questions:['用v初=0/1/2/3/4的记录说明：初速度成倍时，初动能与首停距离各变几倍？给出带单位的证据。','首停后当前f=0，为何此前累计W摩擦不归零？按停前/停后两段重构W合=ΔK，说明4秒观察窗与实际首停时刻的区别。'],
    explanation:'同一摩擦制动模型内，K初=v初²，首停距离=v初²/2；初速度加倍，两者均变四倍。首停时间=v初，不是每次都用4秒。停后摩擦与加速度取右连续的停后支0，速度连续而a/f理想跳变。累计W摩擦=−2x仍保留，不能拿当前f=0乘全过程位移。',
    equations:'τ=min(t,v初)；x=v初τ−τ²/2；vx=max(v初−t,0)；t首停=v初；d首停=v初²/2；W摩擦=−2x=K−K初。切换点不声称左右加速度相同。',
    transfer:{question:'新条件：m=3 kg、v初=4 m/s、恒制动力大小3 N，首停后保持静止。求初动能和首停距离；纸上写W=−f·d=0−K初。',fields:[{label:'初动能 / J',answer:24},{label:'首停距离 / m',answer:8}],hint:'先求½mv初²，再按首停过程列−f·d=−K初，保留单位。'},paperTitle:'探究一 · 离屏10分钟',
    paper:['0—2分钟（离屏纸笔）：画滑块全外力和坐标轴，列m、μk、g与唯一自变量；注明无水平动力及首停后保持静止。','2—4分钟（离屏）：用已采集的五组数据列K初、首停t、首停d、W，画K初-v初²与d-v初²图，标单位；不再运行实验。','4—6分钟（离屏）：写停前与停后分段方程；解释当前f=0为何不消除此前累计负功，区分4秒窗与首停事件。','6—8分钟（离屏）：完成新m=3 kg、v初=4 m/s、f=3 N迁移，规范写W=−f·d=0−K初、计算与单位。','8—10分钟（离屏）：订正原预测，说明平方关系的条件及非真实汽车模型；由教师判读因果。']});
  const forceLab=createLab({mode:'force',default:-2,min:-4,max:4,step:.5,unit:'N',parameter:'F（唯一自变量） / N',required:[-4,-2,-1,0,2,4],
    fixed:'第二段：光滑无摩擦，v初固定+2 m/s，F始终固定方向与大小。负F在零速后仍向左施加，可以反向；此模型不是摩擦制动。两段的假设和力律不同，跨段差异不作为单变量实测结论。',
    question:'只改变固定方向恒力F：零速之后、全程合功为零时，以及负速度时，动能过程怎样记录？',options:['我预测向左的力在全程一直做负功','我预测零速时力与加速度也为零','我预测应按运动方向和过程分段判断','暂不能确定，先保留正负与零值'],trialHint:'完整实测F=−4/−2/−1/0/+2/+4 N；观察窗T=4秒，内部转折与末端零速分开记录。',columns:['F/N','x末/m','vx末/m·s⁻¹','路程/m','K末/J','W合/J'],
    result:m=>{const s=m.sample(4);return [m.F,s.x,s.vx,s.distance,s.K,s.Wnet].map(fmt);},
    questions:['F=−2 N全程x=0、W合=0：中途K是否恒定？请引用首态、转折与末态的记录，写证据。','F=−4 N全程合功为何为正？末vx为负为何K仍为正？分转折前后按位移判断功，再重构W合=ΔK；另核F=−1末端零速时a。'],
    explanation:'F=−2 N时t=2秒转折，K先由4 J降为0，再升回4 J；全程x=0、W合=0只比较初末。F=−4 N时末x=−8 m、vx=−6 m/s，W合=(−4)×(−8)=+32 J，K=36 J。负速度不意味着负动能。F=−1 N末vx=0，但a=−0.5 m/s²，恒向力仍在；不叫稳定停住。',
    equations:'a=F/2，vx=2+at，x=2t+Ft²/4；K=vx²，K初=4 J；W牵引=F·x=W合=ΔK。F<0有零速候选t=−4/F；仅0<t<4为内部转折。F=0无有限零速事件。位移不是路程。',
    transfer:{question:'新条件：m=3 kg、v初=+2 m/s、光滑面固定F=−6 N，观察3秒。求全程合功和末动能；纸上另求a、vx、x、路程并写W=F·x。',fields:[{label:'全程合功 / J',answer:18},{label:'末动能 / J',answer:24}],hint:'先求a=F/m，再求带符号位移与末速度。功用位移，动能用速率平方。'},paperTitle:'探究二 · 离屏10分钟',
    paper:['10—12分钟（离屏纸笔）：画光滑滑块全外力，写初态和恒向力律；说明与摩擦制动是不同模型，不能跨段作单变量比较。','12—14分钟（离屏）：用已采集F=−4/−2/−1/0/+2/+4数据作v-t图与K-v图，标精确转折、末端零速、坐标单位；不再运行实验。','14—16分钟（离屏）：分段写F=−2和−4的位移与功，解释全程W=0不保证中途K恒定；用F=−1说明v=0不等于a=0。','16—18分钟（离屏）：新m=3 kg、v初=+2 m/s、F=−6 N、t=3 s，独立求a、vx、x、路程、全程合功与末动能，列方程、代入与单位。','18—20分钟（离屏）：订正预测，区分位移/路程、负速度/非负K、状态/过程，说明全部外力与参考系条件；教师判读推理。']});
  function guardStep(i){const n=[speedLab,forceLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function intro(m,D){const p=panel(0);txt(p,'第35课 · 动能和动能定理',100,155,m('title'),{size:42,weight:650});[LESSON23.subtitle,'第一段：无动力摩擦制动，只调初速','第二段：光滑面固定方向恒力，只调F','两个模型分段研究，跨段差异不作单变量结论','每段：30秒预测 → 完整实测 → 重构 → 新迁移','屏幕15—20分钟；另有离屏纸笔10+10分钟'].forEach((s,i)=>txt(p,s,110,285+i*105,undefined,{size:27,fill:[BLUE,GRN,INK,ORAN,COL.dim,COL.dim][i]}));}
  function demo(mode,value,D,rows){const v=drawStage(mode),model=uiModel(mode,value);rows.forEach((s,i)=>txt(S.panel,s,885,175+i*64,undefined,{size:21,fill:i===0?BLUE:COL.dim}));clockRun(t=>v.render(model,4*Math.min(1,t/Math.max(.001,D)),true,teacher.vectors),D);}
  function formula(m,D){demo('force',-2,D,['同一地面惯性系，滑块质点','不转动、无空气阻力','动能K=½m·vx² ≥ 0','本例m=2 kg，所以K=vx²','vx<0仍有K≥0','淡线：数学关系K=vx²','粗线：本次已观测的速度区间','速度恒定时进度退化为点','ΔK有正负，K没有方向']);}
  function theorem(m,D){demo('force',-2,D,['W合=K末−K初，逐力功相加','t=0：K=4 J','t=2 s：K=0','t=4 s：K=4 J','全程W合=0、x=0','只保证初末K相同','途中K先减少再增加','恒向负力在反向后做正功','力与位移的符号共同决定功']);}
  function brake(m,D){demo('speed',2,D,['理想无动力摩擦制动','运动时f=−2 N、a=−1 m/s²','首停t=2 s，距离2 m','首停后f=0、a=0，不反向','首停处vx连续，a/f理想跳变','读数取右连续停后支','累计W摩擦=−4 J仍保留','T=4 s仅为统一观察窗','真实汽车系统与反应时间未建模']);}
  function process(m,D){demo('force',-1,D,['先定对象、参考系与过程','全外力G、N、F；本段无摩擦','G与N做功0，受力图仍画','Fnet是摘要，不是额外力','恒向F=−1 N在零速时仍施加','末t=4 s时vx=0','此时a=−0.5 m/s²','不能称稳定停住','用带符号位移求功，核对单位']);}
  return {teacher,journal,speedLab,forceLab,guardStep,intro,formula,theorem,brake,process,drawStage,displayTime,csv,csvFields};
})();
