/* Measurement model: SI seconds/metres; no force, acceleration or energy model. */
'use strict';
const C32LAB = (() => {
  const C=299792458, TAU0=2e-9, H=C*TAU0/2, L0=1, H0=.3, WINDOW=2e-9, RATE=5e-10;
  function model(beta,mode='clock'){
    const value=Number(beta),valid=Number.isFinite(value)&&value>=0&&value<1&&(mode==='clock'||mode==='ruler');
    const s={mode,value,beta:value,valid,c:C,tau0:TAU0,H,L0,H0,window:WINDOW,rate:RATE,
      gamma:null,v:null,L:null,epsilon:null,end:0,period:null,reflectionTime:null};
    if(valid){
      const inverseGamma=Math.sqrt(1-value*value);
      Object.assign(s,{gamma:1/inverseGamma,v:value*C,L:L0*inverseGamma,epsilon:1-inverseGamma});
      s.end=mode==='clock'?s.gamma*TAU0:WINDOW;
      if(mode==='clock'){s.period=s.end;s.reflectionTime=s.end/2;}
    }
    return s;
  }
  function sample(s,time){
    const empty={t:null,x:null,y:null,vx:null,vy:null,speed:null,tau:null,L:null,rearX:null,frontX:null,
      tPrimeRear:null,tPrimeFront:null,xPrimeRear:null,xPrimeFront:null,deltaTPrime:null,
      badRearT:null,badRearX:null,badFrontT:null,badFrontX:null,badDeltaT:null,badDeltaX:null,
      vyBefore:null,vyAfter:null,event:'invalid-rest-frame',phase:'invalid',valid:false};
    if(!s.valid)return empty;
    const t=Math.max(0,Math.min(s.end,Number(time))),tau=t/s.gamma,x=s.v*t;
    if(s.mode==='clock'){
      const up=t<s.reflectionTime,reflection=t===s.reflectionTime;
      const phase=t===0?'emission':t===s.end?'return':reflection?'reflection':up?'outbound':'inbound';
      return {...empty,t,x,y:up?C*t/s.gamma:C*(s.end-t)/s.gamma,vx:s.v,vy:reflection?null:(up?1:-1)*C/s.gamma,
        vyBefore:reflection?C/s.gamma:null,vyAfter:reflection?-C/s.gamma:null,speed:C,tau,
        event:phase==='emission'?'E0-lower':phase==='reflection'?'E1-upper':phase==='return'?'E2-lower':'photon',phase,valid:true};
    }
    return {...empty,t,x,y:0,vx:s.v,vy:0,speed:s.v,tau,L:s.L,rearX:x,frontX:x+s.L,
      tPrimeRear:tau,tPrimeFront:tau-s.beta*L0/C,xPrimeRear:0,xPrimeFront:L0,deltaTPrime:-s.beta*L0/C,
      badRearT:t,badRearX:x,badFrontT:t+s.gamma*s.beta*L0/C,badFrontX:x+s.gamma*L0,
      badDeltaT:s.gamma*s.beta*L0/C,badDeltaX:s.gamma*L0,
      event:'rear-A/front-B-same-S-t;bad-A/B-same-Sprime-T',phase:'same-S-time',valid:true};
  }
  function times(s){
    if(!s.valid)return [{t:0,kind:'invalid-initial-geometry-only'}];
    const rows=Array.from({length:101},(_,i)=>({t:i===100?s.end:s.end*i/100,kind:i===0?'initial':i===100?(s.mode==='clock'?'return':'window-end'):'equal-time'}));
    if(s.mode==='clock')rows[50]={t:s.reflectionTime,kind:'reflection-one-sided-velocity'};
    return rows;
  }
  function csv(trials){
    const headers=['trial','mode','control_value','beta_v_over_c','valid','sample_kind','event_identity','phase',
      'c_m_s','initial_tau0_s','initial_clock_H_m','initial_ruler_L0_m','initial_ruler_H0_m','fixed_ruler_window_s',
      'initial_S_t_s','initial_S_x_m','initial_S_y_m','v_m_s','gamma','observation_end_s','clock_period_s','epsilon','tolerance',
      't_s','x_m','y_m','vx_m_s','vy_m_s','speed_m_s','tau_s','L_m','rear_S_t_s','rear_S_x_m','front_S_t_s','front_S_x_m',
      'rear_Sprime_t_s','rear_Sprime_x_m','front_Sprime_t_s','front_Sprime_x_m','delta_tprime_front_minus_rear_s',
      'bad_A_S_t_s','bad_A_S_x_m','bad_B_S_t_s','bad_B_S_x_m','bad_A_Sprime_t_s','bad_A_Sprime_x_m',
      'bad_B_Sprime_t_s','bad_B_Sprime_x_m','bad_delta_t_S_s','bad_delta_x_S_m','vy_before_m_s','vy_after_m_s'];
    const rows=[],f=n=>Number.isFinite(n)?n:'';
    trials.forEach((s,i)=>times(s).forEach(q=>{
      const z=sample(s,q.t),r=s.valid&&s.mode==='ruler',constants=[s.c,s.tau0,s.H,s.L0,s.H0,s.window];
      rows.push([i+1,s.mode,s.value,s.beta,s.valid?1:0,q.kind,z.event,z.phase,...constants,
        ...[s.valid?0:null,s.valid?0:null,s.valid?0:null,s.v,s.gamma,s.valid?s.end:null,s.period,s.epsilon,.01,
          z.t,z.x,z.y,z.vx,z.vy,z.speed,z.tau,z.L,r?z.t:null,z.rearX,r?z.t:null,z.frontX,
          z.tPrimeRear,z.xPrimeRear,z.tPrimeFront,z.xPrimeFront,z.deltaTPrime,
          z.badRearT,z.badRearX,z.badFrontT,z.badFrontX,r?z.tau:null,r?0:null,r?z.tau:null,r?L0:null,
          z.badDeltaT,z.badDeltaX,z.vyBefore,z.vyAfter].map(f)]);
    }));
    return {headers,rows};
  }
  // Numerical model ends here.
  const teacher={hidden:false,locked:false,vectors:true};
  const journal={clock:[],ruler:[]},fmt=n=>Number.isFinite(n)?(n===0?'0':n.toPrecision(5)):'—',ns=t=>fmt(t*1e9);
  const fixed='S地面惯性系，S′钟/尺沿+x匀速；无引力、无加速度。只调β=v/c，0—1步.1；c=299792458 m/s。S用同步时钟赋时，不是目视传播延迟或照片。本实验不建动力学/能量模型，不画无依据F/a/E；F/a不适用待验收组判定。文字留痕不自动评分，仅本机本次记录。';
  function displayTime(s,t){
    if(!s.valid)return t;
    const events=s.mode==='clock'?[0,s.reflectionTime,s.end]:[0,s.end];
    return events.find(e=>Math.abs(t-e)<=8*Number.EPSILON*s.end)??t;
  }
  function drawStage(mode){
    const clock=mode==='clock',p=panel(0),ox=125,oy=420,scale=300;
    Object.assign(p.dataset,{lab:'ch32',mode,geometricScale:scale});
    txt(p,clock?'光钟：跟踪同一束光的完整往返':'动尺：核查两端事件的测量条件',90,90,undefined,{size:29,weight:650});
    txt(p,clock?'固定τ₀=2 ns；H=cτ₀/2=.299792458 m':'固定L₀=1 m；H₀=.3 m；S观察窗2 ns',90,129,undefined,{size:20,fill:COL.dim});
    txt(p,'S′沿+x匀速；S惯性、无引力/加速度；只改β',90,163,undefined,{size:20,fill:COL.dim});
    txt(p,'S同步时钟赋时；非目视延迟/照片；x向右、y向上',90,195,undefined,{size:19,fill:COL.dim});
    const status=txt(p,'',90,233,undefined,{size:19,fill:GRN});status.dataset.role='status';
    const geometry=G(p),trail=path(geometry,'',{stroke:BLUE,'stroke-width':2.5});trail.dataset.role='trajectory';
    arw(geometry,ox,oy+22,800,oy+22,COL.dim,1.3);
    for(const x of [0,.5,1,1.5,2]){line(geometry,`M${ox+scale*x} ${oy+17}v10`,1,COL.dim);txt(geometry,String(x),ox+scale*x,oy+46,undefined,{size:16,anchor:'middle',fill:COL.dim});}
    txt(geometry,'x/m',765,oy+46,undefined,{size:17,fill:COL.dim});
    const body=clock?G(geometry):mk('rect',{x:ox,y:oy-H0*scale,width:L0*scale,height:H0*scale,fill:'#e8eff8',stroke:BLUE,'stroke-width':2},geometry);
    let mirrors=[];
    if(clock){
      mirrors=[oy,oy-H*scale].map(y=>mk('path',{d:`M${ox-20} ${y}h40`,stroke:BLUE,'stroke-width':5},body));
      txt(geometry,'初始下镜',90,oy-13,undefined,{size:17,fill:COL.dim});txt(geometry,'初始上镜',90,oy-H*scale-13,undefined,{size:17,fill:COL.dim});
    }
    body.dataset.role=clock?'clock-mirrors':'ruler-body';
    const photon=clock?mk('circle',{cx:ox,cy:oy,r:5,fill:ORAN},geometry):null;
    if(photon)photon.dataset.role='photon';
    const vectors=G(p),velocity=path(vectors,'',{stroke:ORAN,'stroke-width':2.5}),head=path(vectors,'',{stroke:ORAN,fill:ORAN});
    head.dataset.role='velocity';velocity.dataset.role='velocity-shaft';
    const compX=path(vectors,'',{stroke:BLUE,'stroke-width':2,'stroke-dasharray':'4 3'}),compY=path(vectors,'',{stroke:GRN,'stroke-width':2,'stroke-dasharray':'4 3'});
    txt(vectors,'速度分量',658,290,undefined,{size:17,fill:ORAN});
    const velocityRead=txt(p,'',90,492,undefined,{size:18,fill:ORAN});velocityRead.dataset.role='velocity-read';
    const eventGroup=G(p);
    if(!clock)line(eventGroup,'M90 545H817M90 612H817',1,COL.faint,{'stroke-dasharray':'4 5'});
    const event1=txt(eventGroup,'',90,534,undefined,{size:18,fill:BLUE}),event2=txt(eventGroup,'',90,568,undefined,{size:18,fill:GRN}),event3=txt(eventGroup,'',90,600,undefined,{size:17,fill:COL.dim});
    eventGroup.dataset.role='independent-events';
    const badA=mk('circle',{cx:0,cy:0,r:4,fill:BLUE},eventGroup),badB=mk('circle',{cx:0,cy:0,r:4,fill:GRN},eventGroup);
    const scaleText=txt(p,'几何x/y均300舞台/m；速度60舞台/c；图线由同一SI模型生成',90,635,undefined,{size:17,fill:COL.dim});
    txt(p,'本实验不建动力学/能量模型，不画无依据F/a/E',90,665,undefined,{size:18,fill:COL.dim});
    const plots=[{x:140,key:clock?'tau':'L',label:clock?'τ / ns':'记录I 坐标差 / m',max:clock?2:1,color:BLUE},{x:515,key:clock?'x':'tPrime',label:clock?'光/钟的 x / m':'端点 t′ / ns（选读）',max:clock?1.5:2,min:clock?0:-4,color:ORAN}];
    plots.forEach(c=>{
      c.min=c.min||0;c.py=v=>825-100*(v-c.min)/(c.max-c.min);
      arw(p,c.x,825,c.x+250,825,COL.dim,1.3);arw(p,c.x,825,c.x,715,COL.dim,1.3);
      txt(p,c.label,c.x-32,706,undefined,{size:19,fill:c.color});
      for(const v of [c.min,(c.min+c.max)/2,c.max])txt(p,fmt(v),c.x-10,c.py(v)+5,undefined,{size:15,anchor:'end',fill:COL.dim});
      c.ticks=[0,.5,1].map(k=>txt(p,'—',c.x+240*k,851,undefined,{size:15,anchor:'middle',fill:COL.dim}));txt(p,'t / ns',c.x+245,875,undefined,{size:17,fill:COL.dim});
      c.path=path(p,'',{stroke:c.color,'stroke-width':2});c.path.dataset.plot=c.key;
      if(c.key==='tPrime'){c.other=path(p,'',{stroke:GRN,'stroke-width':2});c.other.dataset.plot='tPrimeFront';}
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,displayTime(s,t)),visible=launched&&s.valid,x=ox+(s.valid?scale*s.v*(z.t||0):0);
      if(clock){
        mirrors.forEach((e,i)=>e.setAttribute('d',`M${x-20} ${oy-i*H*scale}h40`));
        photon.setAttribute('cx',visible?ox+scale*z.x:ox);photon.setAttribute('cy',visible?oy-scale*z.y:oy);
        const a=visible?[0,...(z.t>s.reflectionTime?[s.reflectionTime]:[]),z.t]:[];
        trail.setAttribute('d',a.map((time,i)=>{const q=sample(s,time);return `${i?'L':'M'}${ox+scale*q.x} ${oy-scale*q.y}`;}).join(''));
      }else{
        body.setAttribute('x',x);body.setAttribute('width',s.valid?scale*(launched?s.L:L0):scale*L0);
        body.setAttribute('height',H0*scale);body.setAttribute('stroke-dasharray',visible?'':'5 4');
      }
      const reflection=clock&&z.phase==='reflection',arrows=visible&&showVectors&&!reflection;
      vectors.style.visibility=arrows?'visible':'hidden';head.style.visibility=velocity.style.visibility=arrows?'visible':'hidden';
      if(arrows){const vx=z.vx/C*60,vy=z.vy/C*60;setArw(velocity,head,690,370,690+vx,370-vy,.0000001);compX.setAttribute('d',`M690 370h${vx}`);compY.setAttribute('d',`M${690+vx} 370v${-vy}`);}
      status.textContent=!s.valid?'β=1：有质量钟/尺的惯性静止系不存在；仅示初态几何':visible?`S t=${ns(z.t)} ns；${clock?{emission:'下镜发出',outbound:'去程',reflection:'上镜反射（分量跳变）',inbound:'回程',return:'回到下镜：一整滴答'}[z.phase]:'两端S同时事件'}`:'先在右侧提交预测；此处不预报测量结果';
      velocityRead.textContent=!visible?'固定初态；运行后显示读数、路径、速度和图线':clock?reflection?`反射瞬间不画单一速度箭头；vᵧ⁻=+${fmt(C/s.gamma)}，vᵧ⁺=−${fmt(C/s.gamma)} m/s`:`光vₓ=${fmt(z.vx)}，vᵧ=${fmt(z.vy)} m/s；|v光|=c（不是c+v）`:`尺vₓ=${fmt(s.v)} m/s；S同时L=${fmt(z.L)} m；真实尺高=.3 m`;
      if(clock){
        event1.textContent=visible?`E₀下镜发出 → E₁上镜反射 → E₂回下镜；τ=${ns(z.tau)} ns`:'一个滴答：下镜发出、上镜反射、回下镜；非半个往返';
        event2.textContent=visible?`E₀/E₂在S′同地x′=0；S的不同地点用同步钟测时`:'两镜水平同随vt移动；镜距垂直于运动方向，不作水平收缩';
        event3.textContent='固有时限定同一钟的两次事件；不作双生子/加速度/引力实验';
      }else{
        event1.textContent=visible?`有效端点：S同时t=${ns(z.t)} ns；x后=${fmt(z.rearX)}，x前=${fmt(z.frontX)} m`:'同步时钟分别给端点事件赋时；先写选择记录的规则';
        event2.textContent=visible?`独立事件栏A：S t=${ns(z.badRearT)} ns，x=${fmt(z.badRearX)} m`:'独立事件栏A/B：比较同S′时两事件，不作为真实尺的形状';
        event3.textContent=visible?`独立事件栏B：S t=${ns(z.badFrontT)} ns，x=${fmt(z.badFrontX)} m；非S测长`:'虚线比较仅表示事件，非尺照片；行距不代表时间';
      }
      scaleText.textContent=!clock&&!visible?'虚线为S′静止参考尺寸，非S实测尺；运行后x/y同尺300舞台/m':'几何x/y均300舞台/m；速度60舞台/c；图线由同一SI模型生成';
      // Separate event rows are not a snapshot or a second ruler; no connecting body is drawn.
      badA.style.visibility=badB.style.visibility=!clock&&visible?'visible':'hidden';
      if(!clock&&visible){badA.setAttribute('cx',800);badA.setAttribute('cy',562);badB.setAttribute('cx',800);badB.setAttribute('cy',596);}
      plots.forEach(c=>{
        const qs=visible?times(s).filter(q=>q.t<z.t).map(q=>sample(s,q.t)).concat(z):[];
        const value=q=>c.key==='tau'?q.tau*1e9:c.key==='tPrime'?q.tPrimeRear*1e9:q[c.key];
        const d=fn=>qs.map((q,i)=>`${i?'L':'M'}${c.x+240*q.t/s.end} ${c.py(fn(q))}`).join('');
        c.path.setAttribute('d',d(value));if(c.other)c.other.setAttribute('d',d(q=>q.tPrimeFront*1e9));
        c.ticks.forEach((e,i)=>e.textContent=visible?ns(s.end*i/2):'—');
      });
      Object.assign(p.dataset,{time:visible?z.t:0,valid:s.valid,beta:s.beta,gamma:s.gamma??'',phase:z.phase,tau:visible?z.tau??'':'',length:visible?z.L??'':'',vx:visible?z.vx??'':'',vy:visible?z.vy??'':'',frontX:visible?z.frontX??'':'',rearX:visible?z.rearX??'':'',deltaTPrime:visible?z.deltaTPrime??'':'',badDeltaT:visible?z.badDeltaT??'':'',badDeltaX:visible?z.badDeltaX??'':'',forceAcceleration:'not-modelled-pending-acceptance'});
    }
    render(model(.3,mode),0,false,false);return {render};
  }
  function measuredCsv(trials,mode){
    const data=csv(trials),entries=journal[mode],last=entries[entries.length-1]||{};
    data.headers.push('prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace');
    data.rows.forEach(row=>row.push(last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries)));
    // EXPLORE.download joins cells verbatim. Escape here; the numerical csv() stays unchanged.
    // Spreadsheet-safe display cells may gain an apostrophe; learning_trace retains the original text.
    data.rows=data.rows.map(row=>row.map(value=>{
      if(typeof value!=='string')return value;
      const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;
      return '"'+safe.replace(/"/g,'""')+'"';
    }));
    return data;
  }
  function traceLab(lab,mode){
    const ask=lab.ask;
    lab.ask=done=>{
      journal[mode]=[];ask(()=>{capture('complete');done();});
      const c=document.querySelector('.inquiry-card'),one=s=>c.querySelector(s);
      // The shared default .001 s cannot represent nanoseconds. Keep SI time and native keyboard access.
      one('[aria-label="回看时间"]').step='any';
      function capture(action){journal[mode].push({action,at:new Date().toISOString(),prediction:one('input[type="radio"]:checked')?.value,
        reason:one('[aria-label="预测理由"]').value,evidence:one('[aria-label="实验证据"]').value,reconstruction:one('[aria-label="重构理由"]').value,
        transfer:Array.from(c.querySelectorAll('[data-role="transfer-inputs"] input')).map(e=>e.value),beta:one('[aria-label="实验参数"]').value});}
      c.addEventListener('change',()=>capture('change'));c.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)capture(b.dataset.action);},true);
      c.addEventListener('keydown',e=>{if(e.target.matches('input[type="range"],input[type="number"]'))e.stopPropagation();});
      capture('initial');
    };
    return lab;
  }
  const common={teacher,title:'第32课 测量任务',rate:RATE,control:{label:'β=v/c（唯一自变量）',unit:'1',min:0,max:1,step:.1,value:.3,digits:1},
    ready:trials=>[0,.1,.6,.8,1].every(v=>trials.some(s=>s.value===v)),
    columns:['β','有效','整滴答/ns','S同时L/m','ε/%'],tableCaption:'仅完整运行计入证据；β=1保留参数、未定义量留空；回看不算完整实测。',
    result:s=>[s.beta,s.valid?'是':'否',s.period===null?'—':ns(s.period),s.mode==='ruler'&&s.valid?fmt(s.L):'—',s.valid?fmt(100*s.epsilon):'—'],
    readout:(s,t)=>{const z=sample(s,displayTime(s,t));return s.valid?`S t=${ns(z.t)} ns；τ=${ns(z.tau)} ns；x=${fmt(z.x)} m；${s.mode==='clock'?'光速大小=c，τ₀=2 ns固定':'S同时两端：x后='+fmt(z.rearX)+'、x前='+fmt(z.frontX)+' m'}；ε=${fmt(s.epsilon*100)}%（1%判据只用于这两项测量）`:'β=1：不存在有质量钟/尺的惯性静止系；不输出周期、零长度或无穷；保持初态几何。';}
  };
  const clockLab=traceLab(INQUIRY.create({...common,id:'ch32-clock',step:1,stage:()=>drawStage('clock'),model:b=>model(b),csv:ss=>measuredCsv(ss,'clock'),runLabel:'跟踪一次完整往返并记录',
    fixed:fixed+' 固定τ₀=2 ns，H=cτ₀/2=.299792458 m；下镜(t,x,y)=(0,0,0)发光，上镜反射，再回下镜才一滴答。两镜垂直间距固定；速度不作为额外可调量。慢放：每墙钟秒推进.5 ns。',
    question:'只改变钟的β，S记录一整滴答的时间会怎样？用什么事件才能比较两只时钟的读数？',
    options:['整滴答时间随β增加','整滴答时间随β减小','整滴答时间保持不变','尚不能确定，需完整事件记录'],
    trialHint:'必须完整测β=0/.1/.6/.8/1；.9及其它刻度可补测。回看上镜反射和返回下镜，记录事件身份、时间与光路径。',
    questions:['① 抄必测组整滴答/ns及τ₀，引用τ—t、x—t与路径数据支持或修正预测；β=1记录什么？','② 为什么要下镜发出至回到下镜，而非半程？区分同钟两事件、S同步计时与目视延迟；说明低速近似的精度。'],
    explanation:'β<1时有效：S′下镜处两次事件的固有时为τ₀，S测Δt=γτ₀。β=.6/.8时整滴答分别2.5/3.3333 ns；光的水平分量v、竖直分量±c/γ，合速率仍为c；反射瞬间分量跳变。两镜沿水平方向同速平移，垂直镜距不变。固有时不泛称任意事件“最短”。β=1没有有质量钟的惯性静止系，不能造无限周期。ε=(Δt−τ₀)/Δt=1−√(1−β²)，.1约.501%在1%内、.2约2.02%在外；仅此测量精度判断。',
    equations:'选读：γ=1/√(1−β²)，end=γτ₀，τ=t/γ，x=vt；y去程=ct/γ，回程=c(end−t)/γ。|v光|=√(v²+c²/γ²)=c。E₀/E₂在S′同地。Lorentz推导不作为高中通过必经。',
    transfer:{question:'换一只固有整滴答τ₀=3 ns的光钟，β=.6。求S整滴答/ns与γ；纸上标明同一钟的两个端点事件及单位。',fields:[{label:'S整滴答 / ns',answer:3.75,tolerance:.001},{label:'γ',answer:1.25,tolerance:.001}],hint:'从完整滴答比值或Δt=γτ₀求γ；勿把半程当一滴答。'},
    predictionPaper:['0—2分钟（本段共10分钟）：画上下镜和三个事件；写预测、理由及测量方式，暂不预填结果。'],
    paper:['0—2分钟：保留预测；画E₀下镜发出、E₁反射、E₂回下镜，注明完整往返。','2—4分钟：完整测0/.1/.6/.8/1，抄整滴答、τ₀与有效性，补.9可选；记录β=1而不填写伪物理量。','4—6分钟：用τ—t、x—t和路径重构证据；说明光速分量、S同步计时与固有时事件条件，保留修改前后理由。','6—8分钟：ε固定1%标准，比较.1与.2；新τ₀=3 ns、β=.6计算S整滴答和γ，写算式/单位/条件。','8—10分钟：说明本模型不测F/a/E、不模拟双生子/加速度/引力；低速两测量近似不保证牛顿全部规律适用。文字仅留痕，教师判断推理。']
  }),'clock');
  const rulerLab=traceLab(INQUIRY.create({...common,id:'ch32-ruler',step:2,stage:()=>drawStage('ruler'),model:b=>model(b,'ruler'),csv:ss=>measuredCsv(ss,'ruler'),runLabel:'观测固定S时间窗2 ns并记录',
    fixed:fixed+' 固定L₀=1 m、H₀=.3 m，初始后端x=0，尺沿+x；S窗2 ns。同步时钟分别给端点事件赋时；运行后列两种记录供比较，先写选择规则。非照片或真实尺形状。每墙钟秒推进.5 ns。',
    question:'怎样在S测运动尺的长度？两个端点事件若在S不同时，坐标差还能直接作为长度吗？',
    options:['任意两端事件的坐标差都可以','须核查S同时，再比较端点坐标','只要在S′同时便一定是S长度','照片中的距离即可直接当S长度'],
    trialHint:'必须完整测β=0/.1/.6/.8/1，补.9可选。比较两种端点记录与独立事件栏A/B，记录其S时间；回看不算完整实测。',
    questions:['① 抄β及同S时L、真实尺高、端点S时间；引用L—t与端点t′—t图检查预测，β=1怎样处理？','② 独立事件栏A/B的ΔtS是否为0？为什么它们的Δx不是有效S测长？与β=1静止系边界是两类不同条件。'],
    explanation:'β<1时，同S时端点x后=vt、x前=vt+L₀/γ，L=L₀/γ，垂直尺高H₀=.3 m不变。β=.6/.8时L=.8/.6 m。两端S同时不代表S′同时；选读t′前−t′后=−βL₀/c。独立事件栏在同一S′时T′=t/γ取两事件，S中Δx_bad=γL₀而Δt_bad=γβL₀/c；β>0时不同时，不能当S长度（β=0时两同时性重合）。β=1静止系边界与非S同时事件测长失效是不同条件，不把两段β=1重复计类。ε=(L₀−L)/L₀，1%仅此观测精度；量子与强引力还会限制牛顿描述，本页只定性说明。',
    equations:'选读Lorentz：同S时后端(t,vt)、前端(t,vt+L₀/γ)，对应t′后=t/γ、t′前=t/γ−βL₀/c。另同S′时T′事件：A(t,vt)，B(t+γβL₀/c,vt+γL₀)。不能把该事件对画成S某时刻真实尺。通过不要求推导Lorentz式。',
    transfer:{question:'换L₀=2 m、H₀=.4 m的尺，以β=.8沿长度方向运动。求S同时测长/m与垂直尺高/m；写明端点同时性。',fields:[{label:'S同时测长 / m',answer:1.2,tolerance:.001},{label:'垂直尺高 / m',answer:.4,tolerance:.001}],hint:'只在运动方向比较L与L₀；先核查两个端点事件在S同时。'},
    predictionPaper:['10—12分钟（本段共10分钟）：写预测并画两端事件；先说明选用哪一参考系的同时，不预填长度答案。'],
    paper:['10—12分钟：保留预测，画尺及两端事件；写S同时与同S′时的区别。','12—14分钟：完整测0/.1/.6/.8/1，抄同S时L、尺高及独立事件栏A/B的S时刻；可补.9。','14—16分钟：用L—t与端点t′—t图重构；举β>0的非S同时事件对，说明Δx不能当长度，与β=1边界区分。','16—18分钟：新L₀=2 m/H₀=.4 m/β=.8，求S同时长度与垂直高度；写条件、算式、单位及修改预测的证据。','18—20分钟：按ε=1−√(1−β²)比较.1/.2与1%；仅两观测精度，不推出牛顿全规律充分条件。量子与强引力边界只定性，不模拟；不构造F/a/E。']
  }),'ruler');
  function guardStep(i){const n=[clockLab,rulerLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function intro(m,D){
    const p=panel(0);txt(p,'第32课 · 相对论时空观',105,150,m('title'),{size:43,weight:650});
    txt(p,'只改速度：一个完整滴答怎样比较？',125,320,undefined,{size:34,fill:BLUE});
    txt(p,'只改速度：尺的两端怎样选取事件？',125,435,undefined,{size:34,fill:ORAN});
    txt(p,'先预测、写理由，再做两段静音探究。',125,580,undefined,{size:29,fill:GRN});
    txt(p,'完整实测 → 证据与重构留痕 → 新情境迁移',125,660,undefined,{size:27,fill:COL.dim});
    txt(p,'纸笔两段各10分钟；本页先不公布测量结果。',125,735,undefined,{size:25,fill:COL.dim});
  }
  function notes(p,rows){rows.forEach((row,i)=>txt(p,row,895,215+52*i,undefined,{size:21,fill:COL.dim}));}
  function time(m,D){
    const view=drawStage('clock'),s=model(.6);notes(S.panel,['同一只钟的两次事件','E₀发出与E₂返回在S′同地','Δτ=τ₀=2 ns（整往返）','S不同地点用同步钟赋时','Δt=γΔτ；β=.6时γ=1.25','本例S整滴答=2.5 ns','不是目视光传播的延迟','固有时不泛称任意事件最短','反射时分量不连续','无双生子/引力实验']);
    clockRun(t=>view.render(s,Math.min(s.end,t*RATE),true,true),D);
  }
  function length(m,D){
    const view=drawStage('ruler'),s=model(.8,'ruler');notes(S.panel,['S同一时刻记录两端位置','L=L₀/γ；β=.8时L=.6 m','真实尺高H₀=.3 m不变','同S时不等于同S′时','独立事件栏A/B不作尺形状','Δt_bad≠0时不能测S长度','β=0时同时性重合','β=1无质量尺惯性静止系','选读Lorentz不作通过门槛']);
    clockRun(t=>view.render(s,Math.min(s.end,t*RATE),true,true),D);
  }
  function limit(){
    const p=panel(0);txt(p,'近似的精度与理论的边界',95,110,undefined,{size:37,weight:650});
    const rows=['本课两项观测：ε=(Δt−τ₀)/Δt=(L₀−L)/L₀','固定ε≤1%：β=.1约.501%在内；β=.2约2.02%在外','只针对整滴答与同S时测长；不是牛顿全部规律的充分条件','高速：相对论修正；微观量子现象：量子理论；强引力：广义相对论','后两者只作定性边界，不在本实验中模拟','β=1质量钟/尺无惯性静止系；不同S时端点不能当S长度','本实验不建动力学/能量模型，不画无依据F/a/E'];
    rows.forEach((r,i)=>txt(p,r,100,245+78*i,undefined,{size:i===0?27:24,fill:i===1?RED:i===6?COL.dim:INK}));
  }
  function postulate(m,D){
    const view=drawStage('clock'),s=model(.6);notes(S.panel,['物理规律在惯性系形式相同','真空光速在各惯性系相同','本图每段光速大小均为c','不把c与钟速直接相加','S的同步钟给不同位置赋时','S′与钟一起匀速平移','固定镜距垂直运动方向','模型不含引力和加速度']);
    clockRun(t=>view.render(s,Math.min(s.end,t*RATE),true,true),D);
  }
  function conditions(){
    const p=panel(0);txt(p,'四点速查：结论须带测量条件',95,110,undefined,{size:37,weight:650});
    const rows=[['① 真空光速c对惯性系相同','光速矢量分量可变，合速率仍为c；不是c+v'],['② 同一钟两次事件：Δt=γΔτ','两事件在钟静止系同地；S同步计时，非目视延迟'],['③ 同S时端点长度L=L₀/γ','只沿运动方向；横向高度不变；不同S时事件不可代用'],['④ 本课两项观测的低速近似','ε≤1%仅给定观测精度；量子/强引力需另核查']];
    rows.forEach(([a,b],i)=>{txt(p,a,110,250+145*i,undefined,{size:30,fill:[BLUE,ORAN,GRN,RED][i]});txt(p,b,110,300+145*i,undefined,{size:25,fill:COL.dim});});
    txt(p,'β=1无有质量钟/尺惯性静止系；本课不建动力学/能量模型，不画F/a/E',110,855,undefined,{size:22,fill:COL.dim});
  }
  return {model,sample,times,csv,clockLab,rulerLab,guardStep,intro,postulate,time,length,limit,conditions,journal};
})();
