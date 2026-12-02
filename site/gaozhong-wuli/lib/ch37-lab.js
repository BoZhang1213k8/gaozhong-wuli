(function (root) {
  'use strict';
  const T = .4, Ttrue = .02, m = .2, g = 10, H = 3;
  const limits = Object.freeze({origin:Object.freeze({min:0,max:200,step:25,default:100}),clock:Object.freeze({min:10,max:40,step:2.5,default:20})});
  const estimateFields = Object.freeze(['v_est','v_A_est','gDy','deltaK_est_perkg','naiveK_perkg','residual','naive_residual']);
  const fields = Object.freeze(['t','tau','y_down','y_record0','dy_record','h','u','vx','vy','ax','ay','K','Ep','E','K_record0','E0','WG_record','Wnet_record','deltaK_record','deltaE']);
  const axes = Object.freeze({time:Object.freeze([0,.4]),trueSpeed:Object.freeze([0,6]),velocity:Object.freeze([0,10]),gDy:Object.freeze([0,15]),analysisEnergy:Object.freeze([0,48]),position:Object.freeze([0,1.8]),physicalEnergy:Object.freeze([0,6])});
  const dotTimes = Object.freeze(Array.from({length:21},(_,i)=>i/50));
  const times = Object.freeze(Array.from({length:81},(_,i)=>i/200));
  function blank(keys) { return Object.fromEntries(keys.map(k=>[k,null])); }
  function validTime(t) { return typeof t==='number' && Number.isFinite(t) && t>=0 && t<=T; }
  function createModel(mode, control) {
    if (typeof mode!=='string' || (mode!=='origin' && mode!=='clock')) throw new RangeError('Expected string mode origin/clock');
    const spec = limits[mode];
    if (typeof control!=='number' || !Number.isFinite(control) || control<spec.min || control>spec.max || control!==spec.min+Math.round((control-spec.min)/spec.step)*spec.step) throw new RangeError('Expected mode origin/clock and a finite numeric control on its millisecond grid');
    const delta = mode==='origin'?control/1000:.1, assumedPeriod = mode==='clock'?control/1000:Ttrue;
    const positions = Object.freeze(dotTimes.map(t=>5*(delta+t)*(delta+t)));
    const events = Object.freeze(dotTimes.map((t,i)=>Object.freeze({t,i,type:'acquisition',types:Object.freeze(i===0?['initial','acquisition']:i===20?['final','acquisition']:['acquisition']),id:'dot-'+i,boundary:i===0?'initial':i===20?'final':'internal'})));
    function analysis(i, at=T) {
      if (typeof i!=='number' || !Number.isInteger(i) || i<0 || i>20 || !validTime(at)) return {valid:false,raw_valid:false,analysis_valid:false,reason:'invalid-index-or-time',i:null,t:null,p:null,availableAt:null,...blank(estimateFields)};
      const t=dotTimes[i], raw_valid=at>=t, availableAt=i>0&&i<20?dotTimes[i+1]:null;
      const row={valid:false,raw_valid,analysis_valid:false,reason:!raw_valid?'not-acquired':availableAt===null?'needs-neighbours':at<availableAt?'awaiting-neighbours':'ok',i,t,p:raw_valid?positions[i]:null,availableAt,...blank(estimateFields)};
      if (!raw_valid || availableAt===null || at<availableAt) return row;
      // Both estimated speeds come ONLY from the recorded positions, never truth velocity.
      const v_est=(positions[i+1]-positions[i-1])/(2*assumedPeriod);
      const v_A_est=(positions[2]-positions[0])/(2*assumedPeriod);
      const gDy=g*(positions[i]-positions[1]);
      const deltaK_est_perkg=.5*(v_est*v_est-v_A_est*v_A_est), naiveK_perkg=.5*v_est*v_est;
      return {...row,valid:true,analysis_valid:true,reason:'ok',v_est,v_A_est,gDy,deltaK_est_perkg,naiveK_perkg,residual:gDy-deltaK_est_perkg,naive_residual:gDy-naiveK_perkg};
    }
    function sample(t) {
      if (!validTime(t)) return {valid:false,mode,control,event:null,acquisitionIndex:null,raw_valid:false,analysis_valid:false,reason:'invalid-time',availableAt:null,p:null,G:null,Fnet:null,...blank(fields),...blank(estimateFields)};
      const tau=delta+t, y_down=5*tau*tau, y_record0=5*delta*delta, dy_record=y_down-y_record0, h=H-y_down, u=g*tau, K=.5*m*u*u, Ep=m*g*h, K_record0=10*delta*delta;
      const i=dotTimes.indexOf(t), a=i<0?{raw_valid:false,analysis_valid:false,reason:'not-acquisition',availableAt:null,p:null,...blank(estimateFields)}:analysis(i,t);
      return {...a,valid:true,mode,control,t,tau,y_down,y_record0,dy_record,h,u,vx:0,vy:-u,ax:0,ay:-g,K,Ep,E:K+Ep,K_record0,E0:6,WG_record:m*g*dy_record,Wnet_record:m*g*dy_record,deltaK_record:K-K_record0,deltaE:K+Ep-6,G:Object.freeze({x:0,y:-m*g}),Fnet:Object.freeze({x:0,y:-m*g}),event:i<0?null:events[i],acquisitionIndex:i<0?null:i};
    }
    function availableRows(at) { return dotTimes.map((_,i)=>analysis(i,at)).filter(r=>r.analysis_valid); }
    const rows=Object.freeze(dotTimes.map((_,i)=>Object.freeze(analysis(i))));
    return Object.freeze({mode,control,value:control,m,g,H,T,end:T,Ttrue,assumedPeriod,delta,delta_ms:delta*1000,times,dotTimes,positions,events,rows,sample,analysis,availableRows});
  }
  function uiModel(mode,control) { return createModel(mode,control); }
  function quote(value) {
    if(value==null) return '';
    if(typeof value!=='string') return value;
    const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;
    return '"'+safe.replace(/"/g,'""')+'"';
  }
  const csvHeaders=Object.freeze(['trial','mode','control_value','dot_index','t_s','raw_position_m','raw_valid','analysis_valid','analysis_reason','available_at_s','true_period_s','assumed_period_s','delay_s','v_est_m_s','v_ref_est_m_s','gh_J_kg','delta_K_est_J_kg','naive_K_est_J_kg','residual_J_kg','naive_residual_J_kg','truth_m_kg','truth_g_m_s2','truth_observation_T_s','truth_speed_m_s','truth_K_J','truth_Ep_J','truth_E_J','truth_deltaK_record_J','truth_WG_record_J','prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace','session_action','summary_policy']);
  function csv(trials,mode,entries=[]) {
    const output=[], last=entries[entries.length-1]||{};
    trials.forEach((trial,n)=>{
      if(!trial || trial.complete!==true || !trial.model || trial.model.mode!==mode) throw new RangeError('CSV requires completed trials {model, complete:true} of the selected mode');
      const model=trial.model;
      model.rows.forEach(a=>{
        const s=model.sample(a.t);
        output.push([n+1,mode,model.control,a.i,a.t,a.p,a.raw_valid,a.analysis_valid,a.reason,a.availableAt,Ttrue,model.assumedPeriod,model.delta,...estimateFields.map(k=>a[k]),m,g,T,s.u,s.K,s.Ep,s.E,s.deltaK_record,s.WG_record,last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries),last.action||'','latest-session-summary; not contemporaneous per acquisition']);
      });
    });
    return {headers:csvHeaders,rows:output.map(row=>row.map(quote))};
  }
  const api=Object.freeze({T,Ttrue,m,g,H,limits,fields,estimateFields,axes,csvHeaders,createModel,uiModel,csv,quote,C3:'abs(err)<=max(1e-8,.01*abs(expected)); SI units'});
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  root.Ch37Lab=api;
})(typeof globalThis!=='undefined'?globalThis:this);
// Numerical model ends here.

if (typeof document!=='undefined') window.C37LAB = (()=>{
  'use strict';
  const teacher={locked:false,hidden:false,vectors:true}, journal={origin:[],clock:[]};
  const fmt=n=>n==null?'—':Number(n.toPrecision(4)).toString();
  const fmtResidual=n=>n!=null&&Math.abs(n)<1e-10?'≈0':fmt(n);
  const fixed='地面惯性系；重物质点不转动；忽略空气、纸带与计时器阻力。m=0.2 kg，g=10 m/s²；释放点高H=3 m，h=0零面固定。系统为重物+地球；重物受力只有G，G是该系统内力。释放时静止；t=0为首记录时刻。';
  const neutralEquations='可随时查：v估_i=(p后−p前)/(2P)；gΔy=g(p_i−p_A)；ΔK估/m=(v估_i²−v估_A²)/2；漏初速算法=v估_i²/2（假设错误候选）；残差=gΔy−ΔK估/m。物理E=K+Ep以J计，分析量以J/kg计。';
  function drawStage(mode) {
    const p=panel(0);Object.assign(p.dataset,{lab:'ch37',mode,positionScale:55,velocityScale:12,forceScale:28,accelerationScale:7,energyScale:45});
    txt(p,mode==='origin'?'探究A · 清晰参考点就是静止点吗？':'探究B · 分析周期错了会怎样？',55,48,undefined,{size:27,weight:650});
    txt(p,'0.4s物理过程，5倍慢放约2s｜21次采集，81状态调度',55,81,undefined,{size:17,fill:COL.dim});
    const status=txt(p,'',55,111,undefined,{size:17,fill:GRN});status.dataset.role='status';
    const read=txt(p,'',55,142,undefined,{size:16});read.dataset.role='motion-readout';
    txt(p,'真实下落',70,178,undefined,{size:17,fill:BLUE});
    path(p,'M110 195V360M85 360H180',{stroke:COL.dim,'stroke-width':1.5});
    txt(p,'H=3m',125,207,undefined,{size:14,fill:COL.dim});txt(p,'h=0',125,381,undefined,{size:14,fill:COL.dim});
    const body=mk('circle',{cx:110,cy:195,r:7,fill:BLUE},p);body.dataset.role='particle';
    txt(p,'原始纸带 y↓',215,178,undefined,{size:17,fill:BLUE});
    path(p,'M250 195V340',{stroke:COL.faint,'stroke-width':12});
    const dots=Array.from({length:21},(_,i)=>{const el=mk('circle',{r:2.5,fill:i===1?GRN:i===19?RED:BLUE},p);el.dataset.dotIndex=i;el.dataset.role='raw-dot';return el;});
    const rawRead=txt(p,'',285,225,undefined,{size:15});rawRead.dataset.role='raw-readout';
    txt(p,'A=i1 / t=.02s',285,259,undefined,{size:15,fill:GRN});txt(p,'B=i19 / t=.38s',285,288,undefined,{size:15,fill:RED});
    txt(p,'p自释放点向下量',215,355,undefined,{size:15,fill:COL.dim});
    const vectorGroup=G(p);vectorGroup.dataset.role='vectors';
    const vectors=[['G',510,INK,28],['v',630,ORAN,12],['a',750,RED,7]].map(([key,x,color,scale])=>{
      txt(vectorGroup,key,x,184,undefined,{size:18,anchor:'middle',fill:color});
      const shaft=path(vectorGroup,'',{stroke:color,'stroke-width':2.5}),head=path(vectorGroup,'',{fill:color});
      Object.assign(shaft.dataset,{vector:key,originX:x,originY:214,scale});head.dataset.vectorHead=key;
      const label=txt(vectorGroup,'',x,329,undefined,{size:15,anchor:'middle',fill:color});label.dataset.vectorLabel=key;
      return {key,x,scale,shaft,head,label};
    });
    txt(p,'重物受力：仅G；v、a不是力',480,355,undefined,{size:16});
    txt(p,'Fnet=G为合力摘要；世界y向上',480,381,undefined,{size:15,fill:COL.dim});
    txt(p,'速率 u真 / v估 (m/s)',65,424,undefined,{size:18,fill:ORAN});
    txt(p,'ΔK估/m 与 漏初速量 (J/kg)',455,424,undefined,{size:18,fill:BLUE});
    const Xv=t=>100+700*t, Yv=v=>665-20*v, Xe=x=>490+20*x, Ye=y=>665-200*y/48;
    path(p,'M100 465V665H380M490 465V665H790',{stroke:COL.dim,'stroke-width':1.4});
    for(const y of [0,2,4,6,8,10]){path(p,`M96 ${Yv(y)}H100`,{stroke:COL.dim});txt(p,String(y),88,Yv(y)+5,undefined,{size:14,anchor:'end'});}
    for(const x of [0,.1,.2,.3,.4]){path(p,`M${Xv(x)} 665v5`,{stroke:COL.dim});txt(p,String(x),Xv(x),689,undefined,{size:14,anchor:'middle'});}
    for(const y of [0,12,24,36,48]){path(p,`M486 ${Ye(y)}H490`,{stroke:COL.dim});txt(p,String(y),478,Ye(y)+5,undefined,{size:14,anchor:'end'});}
    for(const x of [0,5,10,15]){path(p,`M${Xe(x)} 665v5`,{stroke:COL.dim});txt(p,String(x),Xe(x),689,undefined,{size:14,anchor:'middle'});}
    txt(p,'t / s',325,715,undefined,{size:15});txt(p,'gΔy / (J/kg)',680,715,undefined,{size:15});
    const truthPath=path(p,'',{stroke:ORAN,'stroke-width':2.4});truthPath.dataset.plot='v-true-t';
    const estimatePath=path(p,'',{stroke:GRN,'stroke-width':1.5,'stroke-dasharray':'4 4'});estimatePath.dataset.plot='v-est-t';
    const correctPath=path(p,'',{stroke:BLUE,'stroke-width':1.7});correctPath.dataset.plot='deltaK-est-gh';
    const naivePath=path(p,'',{stroke:RED,'stroke-width':1.7,'stroke-dasharray':'5 4'});naivePath.dataset.plot='naiveK-gh';
    const plots=[['v-est',GRN],['deltaK-est',BLUE],['naiveK',RED]].map(([key,color])=>({key,els:Array.from({length:19},(_,j)=>{const el=mk('circle',{r:key==='v-est'?3:2.7,fill:color},p);Object.assign(el.dataset,{estimatePoint:key,dotIndex:j+1});return el;})}));
    txt(p,'橙线：真速率；绿点：差分估计（需后一点）',65,741,undefined,{size:14,fill:COL.dim});
    txt(p,'蓝：动能差；红：漏初速算法；点间线仅导视',455,741,undefined,{size:14,fill:COL.dim});
    const analysisRead=txt(p,'',55,769,undefined,{size:15,fill:GRN});analysisRead.dataset.role='analysis-readout';
    const bars=[['K',800,BLUE],['Ep',828,GRN],['E',856,ORAN]].map(([key,y,color])=>{
      txt(p,key,65,y+5,undefined,{size:16,fill:color});const rect=mk('rect',{x:110,y:y-7,width:0,height:14,fill:color},p);Object.assign(rect.dataset,{energy:key,scale:45,origin:110});
      const label=txt(p,'—',430,y+5,undefined,{size:16,anchor:'end'});label.dataset.energyRead=key;return {key,rect,label};
    });
    txt(p,'物理能量 / J：0—6，45px/J',450,805,undefined,{size:15,fill:COL.dim});
    txt(p,'系统：重物+地球；同一h=0零面',450,834,undefined,{size:15,fill:COL.dim});
    txt(p,'确定性理想位置记录；不是装置实测',450,863,undefined,{size:15,fill:COL.dim});
    function poly(rows,x,y){return rows.map((r,i)=>(i?'L':'M')+x(r)+' '+y(r)).join('');}
    function render(model,t,launched,showVectors) {
      const visible=!!launched&&model.sample(t).valid,s=model.sample(t),available=visible?model.availableRows(t):[],latest=available[available.length-1];
      Object.assign(p.dataset,{measured:String(visible),control: model.control,time:visible?t:'',samplekind:visible?(s.event?.id||'continuous'):'unmeasured',availableCount:available.length,latestEstimateIndex:latest?.i??'',truePeriod:model.Ttrue,assumedPeriod:model.assumedPeriod,delay:model.delta});
      for(const key of Ch37Lab.fields)p.dataset[key]=visible?s[key]:'';
      body.setAttribute('cy',visible?195+55*s.y_down:195);Object.assign(body.dataset,{yDown:visible?s.y_down:'',h:visible?s.h:''});body.style.display=visible?'':'none';
      status.textContent=visible?`t=${fmt(t)}s；已采集${model.dotTimes.filter(x=>x<=t).length}/21；可估计${available.length}/19`:'教师留至少30秒独立预测；先写判断与理由再操作';
      read.textContent=visible?`y↓=${fmt(s.y_down)}m；h=${fmt(s.h)}m；真速率u=${fmt(s.u)}m/s（方向↓）`:'请先标明研究对象、A点与记录时间定义';
      dots.forEach((dot,i)=>{const on=visible&&model.dotTimes[i]<=t;dot.style.display=on?'':'none';if(on){dot.setAttribute('cx',250);dot.setAttribute('cy',195+80*model.positions[i]);Object.assign(dot.dataset,{time:model.dotTimes[i],position:model.positions[i]});}else{dot.dataset.time='';dot.dataset.position='';}});
      rawRead.textContent=visible?`最新p=${fmt(model.positions[model.dotTimes.filter(x=>x<=t).length-1])}m`:'尚未采集';
      vectorGroup.style.display=visible&&showVectors?'':'none';
      vectors.forEach(q=>{const value=visible?(q.key==='v'?s.u:q.key==='G'?2:10):0,dy=value*q.scale;Object.assign(q.shaft.dataset,{dx:0,dy:visible?-value:'',magnitude:visible?value:''});if(value===0){q.shaft.setAttribute('d','');q.head.setAttribute('d','');}else{const y=214+dy,head=Math.min(7,dy*.4),half=Math.min(3,dy*.2);q.shaft.setAttribute('d',`M${q.x} 214V${y}`);q.head.setAttribute('d',`M${q.x} ${y}L${q.x-half} ${y-head}L${q.x+half} ${y-head}Z`);}q.label.textContent=visible?`${fmt(value)} ${q.key==='v'?'m/s':q.key==='a'?'m/s²':'N'}${value?' ↓':''}`:'';});
      truthPath.setAttribute('d',visible?`M${Xv(0)} ${Yv(model.sample(0).u)}L${Xv(t)} ${Yv(s.u)}`:'');
      estimatePath.setAttribute('d',poly(available,r=>Xv(r.t),r=>Yv(r.v_est)));
      correctPath.setAttribute('d',poly(available,r=>Xe(r.gDy),r=>Ye(r.deltaK_est_perkg)));
      naivePath.setAttribute('d',poly(available,r=>Xe(r.gDy),r=>Ye(r.naiveK_perkg)));
      for(const el of [truthPath,estimatePath,correctPath,naivePath])Object.assign(el.dataset,{tStart:visible?0:'',tEnd:visible?t:'',availableCount:available.length});
      plots.forEach(group=>group.els.forEach((el,j)=>{const a=available.find(r=>r.i===j+1);el.style.display=a?'':'none';if(a){const x=group.key==='v-est'?a.t:a.gDy,y=group.key==='v-est'?a.v_est:group.key==='deltaK-est'?a.deltaK_est_perkg:a.naiveK_perkg;el.setAttribute('cx',group.key==='v-est'?Xv(x):Xe(x));el.setAttribute('cy',group.key==='v-est'?Yv(y):Ye(y));Object.assign(el.dataset,{xValue:x,yValue:y,availableAt:a.availableAt,acquisitionTime:a.t});}else Object.assign(el.dataset,{xValue:'',yValue:'',availableAt:'',acquisitionTime:''});}));
      analysisRead.textContent=latest?`最新可得i${latest.i}：v估=${fmt(latest.v_est)}m/s；gΔy=${fmt(latest.gDy)}，ΔK估/m=${fmt(latest.deltaK_est_perkg)} J/kg`:'估计未可得：A的v估也须等i2于t=.04s采集完成';
      bars.forEach(q=>{const value=visible?s[q.key]:0;q.rect.setAttribute('width',45*value);q.rect.dataset.value=visible?value:'';q.label.textContent=visible?`${fmt(value)} J`:'—';});
    }
    render(Ch37Lab.uiModel(mode,mode==='origin'?100:20),0,false,false);return {render};
  }
  function makeLab(cfg) {
    let picture,completed=false,selected=cfg.default;
    function stage(){picture=drawStage(cfg.mode);}
    function ask(done){
      completed=false;journal[cfg.mode]=[];
      const c=card({x:850,y:40,w:690,maxH:820,cls:'side'},'explore-card inquiry-card');c.dataset.mode=cfg.mode;
      c.innerHTML=`<p class="ex-kicker">预测 → 五组完整记录 → 两追问重构 → 迁移</p><p class="ex-fixed"></p><p class="ex-q"></p>
      <fieldset class="iq-prediction"><legend>教师时控至少30秒；先判断并写理由</legend><div class="iq-options"></div><textarea aria-label="预测理由" rows="2"></textarea><button type="button" class="btn quiet" data-action="predict">提交预测，开始记录</button></fieldset>
      <p data-role="feedback" aria-live="polite"></p><p data-role="distribution"></p>
      <div class="ex-controls" hidden><label class="iq-field"><span data-role="parameter-label"></span><input type="range" aria-label="实验参数"><output></output></label>
      <p class="ex-hint">0.4s物理过程，5倍慢放约2s；真实周期始终20ms。固定条件跨段不同，不能作跨段单变量对照。</p><p class="ex-hint">残差的≈0仅为浮点舍入显示（|r|&lt;1e-10 J/kg）；原CSV保留原值。</p>
      <div class="ex-actions"><button type="button" class="btn go" data-action="run">完整采集21点（慢放约2s）</button><button type="button" class="btn quiet" data-action="reset">回到未采集</button></div>
      <label class="iq-field">回看物理t / s<input type="range" min="0" max="0.4" step="any" value="0" aria-label="回看时间" disabled></label>
      <details data-role="events"><summary>回看采集事件（只可到已采集时刻）</summary><div class="ex-actions" data-role="event-buttons"></div></details>
      <div class="ex-readout" aria-live="polite"></div><p data-role="trial-hint"></p><table class="iq-table"><caption>每组完整21点；表中B=i19的估计须等i20采集完。</caption><thead><tr></tr></thead><tbody></tbody></table></div>
      <fieldset data-role="rebuild" hidden><legend>两条追问：留下原判断，再用证据重构</legend><label><span data-role="evidence-question"></span><textarea aria-label="实验证据" rows="3"></textarea></label><label><span data-role="reason-question"></span><textarea aria-label="重构理由" rows="3"></textarea></label><button type="button" class="btn quiet" data-action="rebuild">提交证据重构</button></fieldset>
      <section class="iq-answer" hidden><p data-role="explanation"></p><p data-role="transfer-question"></p><div data-role="transfer-inputs"></div><button type="button" class="btn quiet" data-action="transfer">检查迁移数值</button><p data-role="transfer-feedback" aria-live="polite"></p></section>
      <label><input type="checkbox" data-action="equations">显示方程（随时可开）</label><p data-role="equations" hidden></p>
      <div class="ex-actions"><button type="button" class="btn quiet" data-action="csv" disabled>导出21行/试次原始CSV</button><button type="button" class="btn quiet" data-action="log">导出学习日志JSON</button><button type="button" class="btn quiet" data-action="paper">打印离屏纸笔任务</button><button type="button" class="btn go" data-action="finish" disabled>完成本段，继续</button></div>
      <details class="ex-task"><summary>教师开关与离屏任务</summary><label><input type="checkbox" data-action="lock">锁定参数</label><label><input type="checkbox" data-action="hide">隐藏解释与方程</label><label><input type="checkbox" data-action="vectors">显示重物G/v/a方向箭头</label><p>只有本机本次选择分布，无云统计或教师鉴权。文字非空仅留痕，教师判断因果；迁移数值通过不能代替纸笔。CSV学习摘要用最新会话统一附各行，不是采集当时作答。屏幕15—20分钟；离屏A/B各10分钟，合计20分钟。</p><ol></ol></details>`;
      const one=q=>c.querySelector(q),act=n=>one(`[data-action="${n}"]`),role=n=>one(`[data-role="${n}"]`);
      one('.ex-fixed').textContent=fixed+' '+cfg.fixed;one('.ex-q').textContent=cfg.question;
      cfg.options.forEach((text,i)=>{const label=h('label'),input=h('input');Object.assign(input,{type:'radio',name:'ch37-'+cfg.mode,value:String(i)});label.append(input,document.createTextNode(text));one('.iq-options').append(label);});
      role('trial-hint').textContent=cfg.trialHint;cfg.columns.forEach(s=>one('thead tr').append(h('th','',s)));
      role('evidence-question').textContent=cfg.questions[0];role('reason-question').textContent=cfg.questions[1];role('explanation').textContent=cfg.explanation;role('transfer-question').textContent=cfg.transfer.question;
      const ti=cfg.transfer.fields.map(f=>{const label=h('label'),input=h('input');Object.assign(input,{type:'number',step:'any'});input.setAttribute('aria-label',f.label);label.append(document.createTextNode(f.label+' '),input);role('transfer-inputs').append(label);return input;});
      const control=one('[aria-label="实验参数"]'),time=one('[aria-label="回看时间"]');Object.assign(control,{min:cfg.min,max:cfg.max,step:cfg.step,value:selected});role('parameter-label').textContent=cfg.parameter;
      act('lock').checked=teacher.locked;act('hide').checked=teacher.hidden;act('vectors').checked=teacher.vectors;
      let model=Ch37Lab.uiModel(cfg.mode,selected),elapsed=0,maxObserved=0,launched=false,running=false,committed=false,reconstructed=false,passed=false,frame=0,disposed=false;
      const measured=[],trials=[],generation=P.gen,view=picture;
      function capture(action){journal[cfg.mode].push({action,at:new Date().toISOString(),control:+control.value,t:elapsed,prediction:one('input[type="radio"]:checked')?.value??null,reason:one('[aria-label="预测理由"]').value,evidence:one('[aria-label="实验证据"]').value,reconstruction:one('[aria-label="重构理由"]').value,transfer:ti.map(e=>e.value)});}
      function transferValid(){return ti.every((e,i)=>e.value.trim()!==''&&Number.isFinite(+e.value)&&Math.abs(+e.value-cfg.transfer.fields[i].answer)<=.0001);}
      function locks(){control.disabled=!committed||running||teacher.locked;act('run').disabled=!committed||running;act('finish').disabled=!passed||!transferValid()||teacher.hidden;time.disabled=!launched||running;}
      function answers(){one('.iq-answer').hidden=!reconstructed||teacher.hidden;role('equations').hidden=!act('equations').checked||teacher.hidden;role('equations').textContent=neutralEquations+(reconstructed?' '+cfg.equations:'');one('.ex-task ol').replaceChildren();(reconstructed&&!teacher.hidden?cfg.paper:['独立预测至少30秒，写本段唯一自变量与固定条件；预测条不计离屏20分钟。']).forEach(s=>one('.ex-task ol').append(h('li','',s)));locks();}
      function paint(){view.render(model,elapsed,launched,teacher.vectors);time.max=maxObserved;time.value=elapsed;c.dataset.running=String(running);c.dataset.time=launched?elapsed:'';c.dataset.observedUntil=maxObserved;
        role('events').hidden=!launched;role('event-buttons').querySelectorAll('button').forEach(b=>b.disabled=!launched||+b.dataset.eventTime>maxObserved||running);
        const a=launched?model.availableRows(elapsed).at(-1):null;one('.ex-readout').textContent=!launched?'未采集，结果不揭示。':a?`最新可得i${a.i}（采集t=${fmt(a.t)}s，可得t=${fmt(a.availableAt)}s）：v估=${fmt(a.v_est)}m/s；残差=${fmtResidual(a.residual)}J/kg；漏初速残差=${fmtResidual(a.naive_residual)}J/kg。`:'尚无差分估计；参考A须等t=.04s，端点0/20始终缺对称邻点。';
      }
      function stop(){cancelAnimationFrame(frame);running=false;locks();}
      function initial(){stop();selected=+control.value;model=Ch37Lab.uiModel(cfg.mode,selected);elapsed=0;maxObserved=0;launched=false;time.disabled=true;one('output').textContent=fmt(selected)+' ms';role('event-buttons').replaceChildren();model.events.forEach(e=>{const label=e.i===1?'A采集':e.i===2?'A估计可得':e.i===19?'B采集':e.i===20?'B估计可得/末点':'采集';const b=h('button','btn quiet',`i${e.i} ${fmt(e.t)}s · ${label}`);b.type='button';Object.assign(b.dataset,{eventTime:e.t,dotIndex:e.i,eventId:e.id});b.onclick=()=>{if(!launched||running||e.t>maxObserved)return;elapsed=e.t;paint();capture('event-review');};role('event-buttons').append(b);});paint();}
      act('predict').onclick=()=>{if(!one('input[type="radio"]:checked')||!one('[aria-label="预测理由"]').value.trim()){role('feedback').textContent='请选择判断并留下理由；内容不按字数判正确。';return;}committed=true;one('.iq-prediction').disabled=true;one('.ex-controls').hidden=false;role('feedback').textContent='原判断已留痕，暂不判对错。请完成五组指定记录。';capture('predict');role('distribution').textContent='本机本次预测：选项'+(+one('input[type="radio"]:checked').value+1)+'，1次；不代表全班。';locks();};
      function record(){measured.push({model,complete:true});if(!trials.some(s=>s.control===model.control))trials.push(model);one('tbody').replaceChildren();trials.forEach(m=>{const tr=h('tr');cfg.result(m).forEach(s=>tr.append(h('td','',String(s))));one('tbody').append(tr);});const ready=cfg.required.every(value=>trials.some(s=>s.control===value));role('rebuild').hidden=!ready;c.dataset.trials=trials.length;c.dataset.completeRuns=measured.length;role('feedback').textContent=ready?'五组指定记录齐备；回答两追问，保留原判断并重构。':cfg.trialHint;act('csv').disabled=false;capture('complete-run');}
      act('run').onclick=()=>{if(!committed||running)return;elapsed=0;maxObserved=0;launched=true;running=true;locks();capture('run');paint();const began=performance.now();function step(now){if(disposed||P.gen!==generation)return;elapsed=Math.max(0,Math.min(.4,(now-began)/5000));maxObserved=elapsed;paint();if(elapsed===.4){stop();record();paint();}else frame=requestAnimationFrame(step);}frame=requestAnimationFrame(step);};
      control.oninput=()=>{initial();capture('parameter');};time.oninput=()=>{if(running||!launched)return;elapsed=Math.max(0,Math.min(maxObserved,+time.value));paint();capture('review');};act('reset').onclick=()=>{initial();capture('reset');};
      act('rebuild').onclick=()=>{if(role('rebuild').hidden)return;if(!one('[aria-label="实验证据"]').value.trim()||!one('[aria-label="重构理由"]').value.trim()){role('feedback').textContent='请分别写两条追问的证据与重构，教师判断因果。';return;}reconstructed=true;answers();capture('rebuild');role('feedback').textContent='重构已留痕；对照解释并完成新条件迁移，不自动判推理正确。';};
      ti.forEach(e=>e.oninput=()=>{passed=false;answers();capture('transfer-edit');});act('transfer').onclick=()=>{if(!reconstructed||teacher.hidden)return;passed=transferValid();role('transfer-feedback').textContent=passed?'数值一致；纸上补齐原始差分、初末动能差、单位与订正，教师判推理。':cfg.transfer.hint;answers();capture('transfer');};
      act('finish').onclick=()=>{if(!passed||!transferValid()||teacher.hidden)return;completed=true;capture('finish');done();};
      act('lock').onchange=()=>{teacher.locked=act('lock').checked;locks();capture('lock');};act('hide').onchange=()=>{teacher.hidden=act('hide').checked;answers();capture('hide');};act('vectors').onchange=()=>{teacher.vectors=act('vectors').checked;paint();capture('vectors');};act('equations').onchange=()=>{answers();capture('equations');};
      act('csv').onclick=()=>{capture('csv');const data=Ch37Lab.csv(measured,cfg.mode,journal[cfg.mode]);EXPLORE.download(data.headers,data.rows,`ch37-${cfg.mode}-raw.csv`);};
      act('log').onclick=()=>{capture('log');const blob=new Blob([JSON.stringify({mode:cfg.mode,summaryPolicy:'latest session entry applies uniformly; not contemporaneous per acquisition',entries:journal[cfg.mode]},null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=`ch37-${cfg.mode}-learning.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
      act('paper').onclick=()=>EXPLORE.printTasks('第37课 '+cfg.paperTitle,fixed+' '+cfg.fixed,reconstructed&&!teacher.hidden?cfg.paper:['独立预测至少30秒，写唯一自变量与固定条件；这不是离屏20分钟任务。']);
      c.addEventListener('keydown',e=>{if(e.target.matches('textarea,input,select'))e.stopPropagation();});c.addEventListener('change',()=>capture('change'));P.keys=e=>!c.contains(e.target)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key);P.cleanup.push(()=>{disposed=true;cancelAnimationFrame(frame);});initial();answers();capture('initial');
    }
    return {stage,ask,isComplete:()=>completed};
  }
  const originLab=makeLab({mode:'origin',default:100,min:0,max:200,step:25,required:[0,50,100,150,200],parameter:'释放到首点延迟 d / ms（唯一自变量）',
    fixed:'A段只改d；真实与分析周期均20ms，A固定i1。',
    question:'任意清晰点A都能当成“从静止开始”，直接比较gΔy与v估_B²/2吗？先判断并写理由。',
    options:['我预测清晰点A都可当静止点','我预测必须先估计A点速度','我预测不相等就说明能量产生或守恒失败','暂不能确定，先保留判断'],
    trialHint:'必测d=0/50/100/150/200ms，每组完整21点，物理0.4s；五组齐备才开放两追问。',columns:['d/ms','v估_A/m·s⁻¹','gΔy_B/J·kg⁻¹','ΔK估_B/m (J/kg)','漏初速残差 (J/kg)'],
    result:m=>{const a=m.analysis(1),b=m.analysis(19);return [m.control,a.v_est,b.gDy,b.deltaK_est_perkg].map(fmt).concat(fmtResidual(b.naive_residual));},
    questions:['从A前后的两个原始位置写出v估_A的计算；五组v估_A各多少？首点0和末点20为什么没有对称差分估计？A在哪一刻才可估计？','逐组比较漏初速残差的截距和正确初末动能差。能据漏初速算法不相等就说能量产生/守恒失效吗？保留原判断，用初末状态、单位和数据重构解释。'],
    explanation:'五组v_A估为0.2/0.7/1.2/1.7/2.2m/s，漏项v_A²/2为0.02/0.245/0.72/1.445/2.42J/kg。正确ΔK估/m与gΔy各组一致；漏初速算法高估动能变化，残差为负截距。即使d=0，A在首点之后20ms，也不是释放点。首末点缺对称邻点；A要等t=.04s才可得。本模型没有能量产生，也没有模拟阻力。',
    equations:'真实周期20ms，分析周期20ms；δ=d/1000；p_i=5(δ+i/50)²仅用于生成原始记录，学生估计速度必须用位置差分。',
    transfer:{question:'新条件：m=.3kg，T=.02s，五个等间隔原始y=[.020,.032,.048,.068,.092]m；A=i1，B=i3，g=10。由位置差分求v_A与A到B的ΔK（J）；纸上写两点差分和初末动能差。',fields:[{label:'迁移A：v_A / (m/s)',answer:.7},{label:'迁移A：ΔK / J',answer:.108}],hint:'用A的前后原始位置除2T；B同样差分；ΔK要减初动能并乘新质量。'},paperTitle:'A · 离屏10分钟（基础/提高）',
    paper:['0—2分钟【基础】：只用已下载的五组21点纸带，抄单位、A/B及两侧邻点，注明确定性理想仿真；此后离屏不操作。','2—4分钟【基础】：写每组A、B的两点差分、初末动能与gΔy；解释端点空值及availableAt，不以真值字段代测量。','4—6分钟【提高】：用纸笔画gΔy—ΔK估/m及漏初速量，保留截距，比较五组残差；不能强制拟合经过零点或斜率为1。','6—8分钟【迁移】：对新m=.3kg、五点原始位置算v_A、v_B和ΔK；写完整初末式与J/J·kg⁻¹区别。','8—10分钟【订正】：保留原判断，写证据支持的修正与适用条件；教师判因果，不以文字非空或数值通过代替。']});
  const clockLab=makeLab({mode:'clock',default:20,min:10,max:40,step:2.5,required:[10,15,20,25,40],parameter:'分析采用周期 P / ms（唯一自变量）',
    fixed:'B段δ固定100ms；真实计时器周期始终20ms；P仅分析假设，不改变运动或原始位置。',
    question:'同一原始纸带算出ΔK估/m与gΔy不等，就一定有阻力或守恒失败吗？先判断并说明依据。',
    options:['我预测不相等必然有阻力','我预测分析周期也可能造成差异','我预测可改原始位置直到相等','暂不能确定，先保留判断'],
    trialHint:'必测P=10/15/20/25/40ms，每组完整21点；保持原始纸带和真实20ms不变。',columns:['P/ms','v估_B/m·s⁻¹','gΔy_B/J·kg⁻¹','ΔK估_B/m (J/kg)','残差/J·kg⁻¹'],
    result:m=>{const b=m.analysis(19);return [m.control,b.v_est,b.gDy,b.deltaK_est_perkg].map(fmt).concat(fmtResidual(b.residual));},
    questions:['五组原始21位置是否改变？比较P与独立真实周期20ms，速度估计放大几倍，动能差估计放大几倍？从原始位置验证，不用真值速度代替。','残差正负能否都解释成阻力？写出如何独立核查仪器计时设置。保留原判断，说明为何不能据期望守恒反凑P、改raw数据或凭斜率唯一归因。'],
    explanation:'P=10/15/20/25/40ms时，B的gΔy始终10.8J/kg，ΔK估/m为43.2/19.2/10.8/6.912/2.7，残差−32.4/−8.4/0/3.888/8.1J/kg。速度估计乘r=20/P，动能差乘r²；自由拟合斜率相应为4、16/9、1、.64、.25。原始位置完全相同。斜率或残差不能唯一归因；必须独立核查周期，不能由守恒反推仪器时间。',
    equations:'分析比例r=T真实/P；ΔK估/m对gΔy的自由拟合斜率为r²（本理想模型解释）；不是仪器校时依据。',
    transfer:{question:'新条件：仪器真实周期已独立标为.04s，误用.02s；原始y=[0,.028,.072,.132,.208]m，A=i1/B=i3。误用周期把ΔK估/m放大几倍？按独立真实周期修正ΔK/m为多少J/kg？不改raw。',fields:[{label:'迁移B：放大倍数',answer:4},{label:'迁移B：修正ΔK/m / (J/kg)',answer:1.04}],hint:'分别以两个周期作对称差分，能量差含速度平方；先从仪器标定取真实周期，不从守恒反推。'},paperTitle:'B · 离屏10分钟（基础/提高）',
    paper:['0—2分钟【基础】：只用已下载五组21点CSV，核对同一raw_position_m及真实20ms；离屏阶段不操作。','2—4分钟【基础】：用各P计算A/B速度与动能差，列r及r²和正负残差，明确单位J/kg。','4—6分钟【提高】：在纸上用全19内部点画散点并自由拟合ΔK估/m对gΔy；记录斜率与截距，不强迫1或0；解释线段仅导视。','6—8分钟【迁移】：用独立已知.04s和五个新位置重算v_A、v_B、ΔK/m，对比误用.02s；不能改原始记录。','8—10分钟【订正】：写独立核对仪器设置的方法，说明不能凭残差唯一归因；区分理想仿真、真实阻力与长度噪声，教师判推理。']});
  function guardStep(i){const n=[originLab,clockLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function staticRows(title,rows,m,marks){const p=panel(0);txt(p,title,95,135,undefined,{size:38,weight:650});rows.forEach((text,i)=>txt(p,text,105,275+i*125,marks?m(marks[i]):undefined,{size:28,fill:[BLUE,RED,ORAN,GRN][i%4]}));}
  function intro(m,D){const p=panel(0);txt(p,'第37课 · 验证机械能守恒',90,125,m('title'),{size:40,weight:650});[LESSON23.subtitle,'A只改记录延迟；B只改分析采用的周期','预测30秒 → 五组完整记录 → 两追问重构 → 迁移','屏幕15—20分钟；另有离屏纸笔10+10分钟','系统：重物+地球；真实受力对象：重物','确定性理想仿真，不能冒充装置或自然班测量'].forEach((text,i)=>txt(p,text,105,260+i*94,undefined,{size:27,fill:[BLUE,GRN,ORAN,INK,COL.dim,COL.dim][i]}));}
  function principle(m,D){staticRows('任意两点比较初末动能差',['系统：重物+地球；地面惯性系；h=0零面固定','mg(p_B−p_A) 与 ½m(v_B²−v_A²) 比较（p向下）','只有A确实静止，才能省去初动能','真值由物理状态得；估计速度只由raw差分得'],m,['go','combine','combine','combine']);}
  function speed(m,D){const view=drawStage('origin'),model=Ch37Lab.createModel('origin',100);txt(S.panel,'从21原始位置求v估；两侧邻点齐备才可得',875,145,m('go'),{size:25,fill:BLUE});txt(S.panel,'端点0/20：缺对称邻点，估计null',875,240,m('force'),{size:23,fill:RED});txt(S.panel,'理想匀加速对称差分恰好精确',875,335,m('force'),{size:23});txt(S.panel,'真实读数误差可能被小分母放大',875,430,m('force'),{size:23});clockRun(t=>view.render(model,Math.min(.4,Math.max(0,(t-m('go'))/5)),t>=m('go'),teacher.vectors),D);}
  function compare(m,D){const view=drawStage('clock'),model=Ch37Lab.createModel('clock',25);['本图P=25ms；真实周期20ms不变','蓝点：初末动能差估计；红点：漏初速量','每千克分析量：J/kg；物理能量条：J','仅连接已经可得的19个内部离散点','拟合不强迫1；不能反改P或raw位置'].forEach((text,i)=>txt(S.panel,text,865,150+i*92,i===0?m('go'):m('combine'),{size:22,fill:i===0?BLUE:COL.dim}));clockRun(t=>view.render(model,Math.min(.4,Math.max(0,(t-m('go'))/5)),t>=m('go'),teacher.vectors),D);}
  function error(m,D){staticRows('异常残差：先核查，再解释',['本模拟只改变记录延迟与分析周期','阻力、长度噪声：静态说明，没有模拟随机性','气垫、光电门：仅拓展，不冒称已模拟','独立核查周期；残差不能唯一归因，更不能凑数据'],m,['go','go','force','force']);}
  function questionStage(id){const p=panel(0);p.dataset.questionNeutral='true';txt(p,'快速检查 · 独立作答',80,150,undefined,{size:34,weight:650});txt(p,id==='q1'?'按给定纸带条件列出自己的计算':'阅读题目条件，写出自己的判断依据',80,280,undefined,{size:25,fill:BLUE});txt(p,'提交后再核对解释。',80,380,undefined,{size:23,fill:COL.dim});}
  function method(m,D){staticRows('例题精讲',LESSON23.workedExample,m,['s1','s2','s3','s4']);}
  return Object.freeze({...Ch37Lab,teacher,journal,drawStage,originLab,clockLab,guardStep,intro,principle,speed,compare,error,questionStage,staticRows,method,fmt});
})();
