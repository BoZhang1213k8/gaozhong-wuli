/* Chapter 34. SI; one ground inertial frame; Z is only a mathematical energy datum. */
'use strict';
const C34LAB = (() => {
  const constants=Object.freeze({m:2,g:10,T:4,x0:0,y0:4,xf:4,yf:1,vx0:1,vy0:0,vxf:1,vyf:0,fixedA:1,fixedZ:0});
  function number(v){return (typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):null;}
  function model(value,mode='path'){
    const n=number(value),pathMode=mode==='path';
    const valid=(pathMode||mode==='reference')&&n!==null&&n>=0&&n<=(pathMode?2:6)&&Number.isInteger(n/(pathMode?1/16:1));
    const s={mode,value:n,valid,...constants,A:null,Z:null,turnTime:null,end:null};
    if(!valid)return s;
    s.A=pathMode?n:s.fixedA;s.Z=pathMode?s.fixedZ:n;s.end=s.T;
    s.turnTime=s.A>9/16?s.T*(1-18/(32*s.A))/2:null;
    return s;
  }
  const sampleFields=['t','u','x','y','vx','vy','v','ax','ay','a','Gx','Gy','Dx','Dy','FnetX','FnetY','Ep0','Ep','deltaEp','Wg','WD','Wnet','K','deltaK'];
  function sample(s,t){
    const z=Object.fromEntries(sampleFields.map(k=>[k,null])),time=number(t);
    if(!s||!s.valid||time===null||time<0||time>s.T)return {...z,samplekind:'invalid'};
    const u=time/s.T,A=s.A,initial=time===0,final=time===s.T,turning=s.turnTime!==null&&time===s.turnTime;
    const x=final?s.xf:s.vx0*time,y=initial?s.y0:final?s.yf:4-3*(3*u*u-2*u*u*u)+A*16*u*u*(1-u)*(1-u);
    // These exact identities are physical events, never an epsilon clamp of scientific samples.
    const vy=initial||final||turning?0:((-18+32*A)*u+(18-96*A)*u*u+64*A*u*u*u)/4;
    const ay=((-18+32*A)+2*(18-96*A)*u+192*A*u*u)/16;
    const Ep0=20*(s.y0-s.Z),Ep=20*(y-s.Z),Wg=20*(s.y0-y),deltaK=vy*vy;
    return {t:time,u,x,y,vx:1,vy,v:Math.hypot(1,vy),ax:0,ay,a:Math.abs(ay),Gx:0,Gy:-20,Dx:0,Dy:20+2*ay,FnetX:0,FnetY:2*ay,
      Ep0,Ep,deltaEp:-Wg,Wg,WD:deltaK-Wg,Wnet:deltaK,K:1+deltaK,deltaK,
      samplekind:initial?'initial':final?'final':turning?'turning':'uniform'};
  }
  function times(s){
    if(!s||!s.valid)return [{t:null,kind:'invalid'}];
    // Remove the nearby scheduler grid point before inserting the exact physical turning event.
    const event=s.turnTime,ts=Array.from({length:101},(_,i)=>i===100?s.T:s.T*i/100)
      .filter(t=>event===null||Math.abs(t-event)>32*Number.EPSILON*s.T);
    if(event!==null)ts.push(event);
    return ts.sort((a,b)=>a-b).map(t=>({t,kind:sample(s,t).samplekind}));
  }
  function csv(trials){
    const headers=['trial','mode','control_value','valid','sample_kind','m_kg','g_m_s2','T_s','A_m','Z_m','x0_m','y0_m','xf_m','yf_m','vx0_m_s','vy0_m_s','vxf_m_s','vyf_m_s','fixed_A_m','fixed_Z_m','turn_time_s',
      't_s','u','x_m','y_m','vx_m_s','vy_m_s','v_m_s','ax_m_s2','ay_m_s2','a_m_s2','G_x_N','G_y_N','D_x_N','D_y_N','Fnet_x_N','Fnet_y_N','Ep0_J','Ep_J','delta_Ep_J','W_gravity_J','W_drive_J','W_net_J','K_J','delta_K_J'];
    const rows=[];
    trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t);
      rows.push([i+1,s?.mode,s?.value,s?.valid,q.kind,s?.m,s?.g,s?.T,s?.A,s?.Z,s?.x0,s?.y0,s?.xf,s?.yf,s?.vx0,s?.vy0,s?.vxf,s?.vyf,s?.fixedA,s?.fixedZ,s?.turnTime,...sampleFields.map(k=>z[k])]
        .map(v=>v===null||v===undefined||typeof v==='number'&&!Number.isFinite(v)?'':v));
    }));
    return {headers,rows};
  }
  // Numerical model ends here.
  const teacher={hidden:false,locked:false,vectors:true};
  const journal={path:[],reference:[]};
  const fmt=n=>Number.isFinite(n)?String(Number(n.toPrecision(6))):'—';
  // Only UI: Firefox range End has 15-digit serialization. Restore explicit endpoints/events within 32 EPS.
  // Scientific sample() and CSV never use this function or a near-zero velocity threshold.
  function displayTime(s,t){for(const event of [0,s.T,s.turnTime])if(event!==null&&Math.abs(t-event)<=32*Number.EPSILON*s.T)return event;return t;}
  const fixed='地面惯性系，x向右、y向上；m=2 kg，均匀重力g=10 m/s²。质点无空气阻力、不转动、不与轨道或地面碰撞。外置理想可逆竖直驱动器施D_y，强制给定平滑路径；不是只受重力的自由落体。水平无外力，vx=1 m/s；各次初末vy=0，T=4 s，从(0,4)到(4,1) m。Z只是数学零势能面，不是地板；不模拟控制、效率和功率限额。文字仅留痕，教师判断推理。';
  function drawStage(mode){
    const p=panel(0),pathMode=mode==='path';
    Object.assign(p.dataset,{lab:'ch34',mode,geometricScale:40,forceScale:2,velocityScale:18,accelerationScale:18,energyScale:.4});
    txt(p,pathMode?'探究一 · 改变路径参数':'探究二 · 移动数学零面',95,80,undefined,{size:30,weight:650});
    txt(p,pathMode?'只调A；Z=0 m；相同初末位置与速度':'只调Z；A=1 m；同一物理运动与参考系',95,119,undefined,{size:20,fill:COL.dim});
    const status=txt(p,'',95,158,undefined,{size:18,fill:GRN});status.dataset.role='status';
    arw(p,125,445,345,445,COL.dim,1.2);arw(p,125,445,125,185,COL.dim,1.2);
    for(const x of [0,2,4]){line(p,`M${125+40*x} 440v10`,1,COL.dim);txt(p,String(x),125+40*x,468,undefined,{size:15,anchor:'middle',fill:COL.dim});}
    for(const y of [0,1,2,4,6]){line(p,`M120 ${445-40*y}h10`,1,COL.dim);txt(p,String(y),112,450-40*y,undefined,{size:15,anchor:'end',fill:COL.dim});}
    txt(p,'x / m',350,450,undefined,{size:16,fill:COL.dim});txt(p,'y / m',95,183,undefined,{size:16,fill:COL.dim});
    const zero=path(p,'',{stroke:GRN,'stroke-width':1.5,'stroke-dasharray':'6 5'});zero.dataset.role='zero-plane';
    const track=path(p,'',{fill:'none',stroke:BLUE,'stroke-width':2.5});track.dataset.plot='trajectory';
    const body=mk('circle',{cx:125,cy:285,r:7,fill:BLUE,stroke:INK,'stroke-width':1.5},p);body.dataset.role='particle';
    const pos=txt(p,'',410,210,undefined,{size:18,fill:BLUE});pos.dataset.role='position-readout';
    const refRead=txt(p,'',410,242,undefined,{size:18,fill:GRN});refRead.dataset.role='reference-readout';
    const eventRead=txt(p,'',410,274,undefined,{size:18,fill:ORAN});eventRead.dataset.role='event-readout';
    const dynamic=txt(p,'',410,306,undefined,{size:17});dynamic.dataset.role='dynamics-readout';
    txt(p,'路径比例：x、y均40舞台/m',410,342,undefined,{size:17,fill:COL.dim});
    txt(p,'下方矢量分原点：力2舞台/N',410,371,undefined,{size:17,fill:COL.dim});
    txt(p,'速度18舞台/(m/s)，a为18舞台/(m/s²)',410,400,undefined,{size:16,fill:COL.dim});
    txt(p,'Fnet为G+D摘要；a不是附加力',410,429,undefined,{size:17,fill:COL.dim});
    const vectors=G(p);vectors.dataset.role='vectors';
    const glyphs=[['G',120,535,INK],['D',260,535,GRN],['Fnet',400,535,RED],['v',540,535,ORAN],['a',680,535,RED]].map(([key,x,y,color])=>{
      txt(vectors,key,x-18,510,undefined,{size:19,fill:color,anchor:'end'});
      mk('circle',{cx:x,cy:y,r:2,fill:color},vectors);
      const shaft=path(vectors,'',{fill:'none',stroke:color,'stroke-width':2.3}),head=path(vectors,'',{fill:color,stroke:color});
      Object.assign(shaft.dataset,{vector:key,originX:x,originY:y,scale:key==='v'||key==='a'?18:2});head.dataset.vectorHead=key;
      const read=txt(vectors,'',x,595,undefined,{size:15,fill:color,anchor:'middle'});read.dataset.vectorLabel=key;
      return {key,x,y,shaft,head,read};
    });
    txt(p,'vy / (m/s)',135,630,undefined,{size:17,fill:ORAN});
    arw(p,120,670,395,670,COL.dim,1);arw(p,120,732,120,636,COL.dim,1);
    for(const v of [-2,-1,0,1])txt(p,String(v),109,675-28*v,undefined,{size:14,anchor:'end',fill:COL.dim});
    for(const t of [0,2,4])txt(p,String(t),120+65*t,753,undefined,{size:14,anchor:'middle',fill:COL.dim});
    txt(p,'t / s',397,690,undefined,{size:16,fill:COL.dim});
    const vyFull=path(p,'',{fill:'none',stroke:ORAN,'stroke-width':1.5},{o:.25});vyFull.dataset.plot='vy-t';
    const vyProgress=path(p,'',{fill:'none',stroke:ORAN,'stroke-width':3});vyProgress.dataset.plot='vy-t-progress';
    const vyDot=mk('circle',{cx:120,cy:670,r:4,fill:ORAN},p);vyDot.dataset.role='vy-point';
    txt(p,'Ep / J（系统）',540,620,undefined,{size:17,fill:BLUE});
    arw(p,500,680,772,680,COL.dim,1);arw(p,500,737,500,622,COL.dim,1);
    for(const E of [-120,0,120])txt(p,String(E),488,685-.45*E,undefined,{size:14,anchor:'end',fill:COL.dim});
    for(const y of [0,3,6])txt(p,String(y),500+42*y,753,undefined,{size:14,anchor:'middle',fill:COL.dim});
    txt(p,'y / m',777,685,undefined,{size:16,fill:COL.dim});
    const epLine=path(p,'',{fill:'none',stroke:BLUE,'stroke-width':1.6},{o:.3});epLine.dataset.plot='Ep-y';
    const epProgress=path(p,'',{fill:'none',stroke:BLUE,'stroke-width':3});epProgress.dataset.plot='Ep-y-progress';
    const epDot=mk('circle',{cx:500,cy:680,r:4,fill:BLUE},p);epDot.dataset.role='ep-point';
    txt(p,'带符号能量条：0.4舞台/J，竖线为0；Ep属于物体—地球系统',95,781,undefined,{size:17,fill:COL.dim});
    const bars=[['Ep0',285,807,'Ep初',BLUE],['Ep',285,852,'Ep当前',BLUE],['deltaEp',655,807,'ΔEp',RED],['Wg',655,852,'重力功Wg',GRN]].map(([key,x,y,label,color])=>{
      line(p,`M${x} ${y-12}v24`,1,COL.dim);txt(p,label,x===285?95:460,y+5,undefined,{size:18,fill:color});
      const bar=mk('rect',{x,y:y-8,width:0,height:16,fill:color},p);bar.dataset.energy=key;
      const read=txt(p,'—',x===285?430:820,y+5,undefined,{size:17,anchor:'end'});read.dataset.energyRead=key;
      return {key,x,bar,read};
    });
    const optional=txt(p,'',95,883,undefined,{size:15,fill:COL.dim});optional.dataset.role='optional-energy';
    function cubic(s,t){const a=sample(s,0),b=sample(s,t),c1=a.vy+t*a.ay/3,c2=b.vy-t*b.ay/3;
      return `M120 ${670-28*a.vy}C${120+65*t/3} ${670-28*c1} ${120+130*t/3} ${670-28*c2} ${120+65*t} ${670-28*b.vy}`;}
    let lastPath='';
    function render(s,t,launched,showVectors){
      const z=sample(s,displayTime(s,t)),visible=launched&&s.valid&&z.t!==null,initial=sample(s,0);
      body.setAttribute('cx',125+40*(visible?z.x:0));body.setAttribute('cy',445-40*(visible?z.y:4));
      Object.assign(body.dataset,{x:visible?z.x:0,y:visible?z.y:4});
      zero.setAttribute('d',`M135 ${445-40*s.Z}H375`);zero.dataset.z=s.Z;
      if(visible&&lastPath!==String(s.A)){
        const points=Array.from({length:801},(_,i)=>sample(s,4*i/800));if(s.turnTime!==null)points.push(sample(s,s.turnTime));points.sort((a,b)=>a.t-b.t);
        track.setAttribute('d',points.map((q,i)=>`${i?'L':'M'}${125+40*q.x} ${445-40*q.y}`).join(''));lastPath=String(s.A);
      }
      track.style.display=visible?'':'none';vectors.style.display=visible&&showVectors?'':'none';
      if(visible)glyphs.forEach(c=>{
        const dx=c.key==='v'?z.vx:0,dy=({G:z.Gy,D:z.Dy,Fnet:z.FnetY,v:z.vy,a:z.ay})[c.key],scale=+c.shaft.dataset.scale;
        Object.assign(c.shaft.dataset,{dx,dy});
        if(dx===0&&dy===0){c.shaft.setAttribute('d','');c.head.setAttribute('d','');}else setArw(c.shaft,c.head,c.x,c.y,c.x+scale*dx,c.y-scale*dy,.000001);
        c.read.textContent=c.key==='v'?`(1, ${fmt(dy)}) m/s`:`${fmt(dy)} ${c.key==='a'?'m/s²':'N'}`;
      });
      status.textContent=visible?`t=${fmt(z.t)} s；A=${fmt(s.A)} m；Z=${fmt(s.Z)} m；${z.samplekind}`:'先独立预测；运行后显示测量值与图像';
      pos.textContent=visible?`(x,y)=(${fmt(z.x)}, ${fmt(z.y)}) m`:'初态(0,4) m；末态(4,1) m';
      refRead.textContent=`Z=${fmt(s.Z)} m：数学零面，非地板`;
      eventRead.textContent=visible?`vy=${fmt(z.vy)} m/s；总速=${fmt(z.v)} m/s`:'平滑路径由竖直驱动器约束';
      dynamic.textContent=visible?`ay=${fmt(z.ay)} m/s²；D_y=${fmt(z.Dy)} N`:'没有轨道支持力或摩擦力';
      vyFull.setAttribute('d',visible?cubic(s,4):'');vyProgress.setAttribute('d',visible?cubic(s,z.t):'');
      epLine.setAttribute('d',visible?`M500 ${680-.45*20*(0-s.Z)}L752 ${680-.45*20*(6-s.Z)}`:'');
      epProgress.setAttribute('d',visible?`M668 ${680-.45*initial.Ep}L${500+42*z.y} ${680-.45*z.Ep}`:'');
      vyDot.style.display=epDot.style.display=visible?'':'none';
      if(visible){vyDot.setAttribute('cx',120+65*z.t);vyDot.setAttribute('cy',670-28*z.vy);epDot.setAttribute('cx',500+42*z.y);epDot.setAttribute('cy',680-.45*z.Ep);}
      bars.forEach(c=>{const n=visible?z[c.key]:0;c.bar.setAttribute('x',c.x+Math.min(0,.4*n));c.bar.setAttribute('width',Math.abs(.4*n));c.bar.dataset.value=visible?n:'';c.read.textContent=visible?`${fmt(n)} J`:'—';});
      optional.textContent=visible?`选读：K=${fmt(z.K)} J；ΔK=${fmt(z.deltaK)} J；WD=${fmt(z.WD)} J；Wnet=${fmt(z.Wnet)} J`:'合功、驱动功与动能仅供选读核验；第35课正式学习动能定理';
      Object.assign(p.dataset,{time:visible?z.t:0,amplitude:s.A,z:s.Z,samplekind:visible?z.samplekind:'unmeasured',measured:visible});
      const fields={x:'x',y:'y',vx:'vx',vy:'vy',speed:'v',ax:'ax',ay:'ay',gx:'Gx',gy:'Gy',dx:'Dx',dy:'Dy',fnetX:'FnetX',fnetY:'FnetY',ep0:'Ep0',ep:'Ep',deltaEp:'deltaEp',wg:'Wg',wd:'WD',wnet:'Wnet',kinetic:'K',deltaK:'deltaK'};
      Object.entries(fields).forEach(([key,field])=>p.dataset[key]=visible?z[field]:'');
    }
    render(model(pathMode?1:0,mode),0,false,false);return {render};
  }
  function measuredCsv(trials,mode){
    const data=csv(trials),entries=journal[mode],last=entries[entries.length-1]||{};
    data.headers.push('prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace');
    data.rows.forEach(row=>row.push(last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries)));
    // EXPLORE.download joins cells as supplied: pre-escape EVERY string, preserving original text inside JSON.
    data.rows=data.rows.map(row=>row.map(value=>{if(typeof value!=='string')return value;const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;return '"'+safe.replace(/"/g,'""')+'"';}));
    return data;
  }
  function traceLab(lab,mode){const ask=lab.ask;
    lab.ask=done=>{
      journal[mode]=[];ask(()=>{capture('complete');done();});
      const c=document.querySelector('.inquiry-card'),one=s=>c.querySelector(s);
      one('[aria-label="回看时间"]').step='any';
      one('.iq-prediction legend').textContent='建议先思考至少30秒，再写预测与理由（无强制倒计时）';
      function capture(action){journal[mode].push({action,at:new Date().toISOString(),prediction:one('input[type="radio"]:checked')?.value,
        reason:one('[aria-label="预测理由"]').value,evidence:one('[aria-label="实验证据"]').value,reconstruction:one('[aria-label="重构理由"]').value,
        transfer:Array.from(c.querySelectorAll('[data-role="transfer-inputs"] input')).map(e=>e.value),control:one('[aria-label="实验参数"]').value});}
      c.addEventListener('change',()=>capture('change'));c.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)capture(b.dataset.action);},true);
      c.addEventListener('keydown',e=>{if(e.target.matches('input[type="range"],input[type="number"]'))e.stopPropagation();});capture('initial');
    };return lab;
  }
  const common={teacher,rate:1,title:'第34课 重力势能',runLabel:'运行完整4秒并记录',tableCaption:'完整运行才进入证据；回看/中断不计。文字仅记录表达，教师判断推理。',
    columns:['参数/m','Ep初/J','Ep末/J','ΔEp/J','Wg/J'],
    result:s=>{const z=sample(s,s.T);return [s.value,fmt(z.Ep0),fmt(z.Ep),fmt(z.deltaEp),fmt(z.Wg)];},
    readout:(s,t)=>{const z=sample(s,displayTime(s,t));return `t=${fmt(z.t)} s；y=${fmt(z.y)} m；vy=${fmt(z.vy)} m/s；Ep初=${fmt(z.Ep0)} J，Ep=${fmt(z.Ep)} J，ΔEp=${fmt(z.deltaEp)} J；Wg=${fmt(z.Wg)} J；D_y=${fmt(z.Dy)} N`;} };
  const pathLab=traceLab(INQUIRY.create({...common,id:'ch34-path',step:1,stage:()=>drawStage('path'),model:v=>model(v,'path'),csv:ss=>measuredCsv(ss,'path'),
    control:{label:'A（唯一自变量）',unit:'m',min:0,max:2,step:1/16,value:1,digits:4},fixed:fixed+' 本段固定Z=0 m；只调A=0—2 m，步长0.0625 m。',
    question:'初末位置和速度相同，只改变给定路径参数A，各次重力功与势能变化怎样比较？途中竖直运动方向会怎样？',
    options:['我预测记录相同','我预测记录不同','我认为需分清途中和全程','暂不能确定，先测量'],
    trialHint:'完整实测A=0/0.5/0.5625/0.625/1/2 m后再重构；屏幕探究共15—20分钟另计。',ready:ss=>[0,.5,.5625,.625,1,2].every(v=>ss.some(s=>s.value===v)),
    questions:['抄写至少三条全程Ep初、Ep末、ΔEp、Wg；再比较0.5/0.5625/0.625的起段vy与转折记录。','用已测初末高度说明全程功与变化量；解释途中上升段和下降段的符号，并指出D做功为何不能遗漏。'],
    explanation:'同一地面参考系、均匀重力及相同初末位置下，各路径全程Wg=60 J、ΔEp=−60 J。A≤0.5625时单调下降；A>0.5625先升后降，精确转折vy=0而总速仍1 m/s。这是方向改变边界，不是脱轨或机械失稳。驱动器可供能或吸能，重力功不是合功。',
    equations:'Ep=mg(y−Z)；Wg=mg(y初−y末)=Ep初−Ep末=−ΔEp。A>9/16时u*=(1−18/(32A))/2，t*=4u*。G_y=−20 N，D_y=20+2ay，Fnet_y=2ay。选读：K=1+vy²，WD=ΔK−Wg，Wnet=ΔK。',
    transfer:{question:'新情境：m=3 kg，g=10 m/s²，从y初=5 m到y末=2 m，均匀重力中沿任一路径。求全程重力功和势能变化；纸上写路径条件。',fields:[{label:'重力功 / J',answer:90},{label:'势能变化 / J',answer:-90}],hint:'重新使用新质量和初末高度，检查符号及单位。'},
    predictionPaper:['本段中性预测条（不计离屏20分钟）：标地面参考系、初末位置与驱动器；只写改变A后的预测和理由，暂不填写测量结论。'],
    paper:['0—2分钟（离屏纸笔）：对照先前预测，独立画运动路径和G、D，标地面参考系、坐标与固定零面。','2—4分钟（离屏）：从已采集的六个指定A记录中抄写Ep初、Ep末、ΔEp、Wg和单位，依据数据作Ep-y图；此时不再运行实验。','4—6分钟（离屏）：写Wg=mg(y初−y末)、ΔEp=−Wg，说明0.5625边界、转折事件与上升/下降符号；写均匀重力及同一参考系条件。','6—8分钟（离屏）：新m=3 kg、y初=5 m、y末=2 m，独立写重力功与势能变化的方程、计算和单位，说明任一路径的条件。','8—10分钟（离屏）：订正原预测，区分重力功与合功、驱动供/吸能；动能仅选读，不以第35课定理推导为门槛。']
  }),'path');
  const referenceLab=traceLab(INQUIRY.create({...common,id:'ch34-reference',step:2,stage:()=>drawStage('reference'),model:v=>model(v,'reference'),csv:ss=>measuredCsv(ss,'reference'),
    control:{label:'Z（唯一自变量）',unit:'m',min:0,max:6,step:1,value:0,digits:0},fixed:fixed+' 本段固定A=1 m，只调数学零面Z=0—6 m，步长1 m；物理运动与地面参考系相同。',
    question:'同一运动，只移动计算势能的零面Z：初末Ep、差值和重力功各怎样？出现负值或穿过零面时怎样记录？',
    options:['我预测所有读数相同','我预测所有读数改变','我预测数值与差值需分别比较','暂不能确定，保留带符号记录'],
    trialHint:'完整实测Z=0/1/4/6 m后再重构；不要自动修正负Ep或过零记录。',ready:ss=>[0,1,4,6].every(v=>ss.some(s=>s.value===v)),
    questions:['列Z=0/1/4/6的Ep初、Ep末、ΔEp、Wg，保留零与负号，并对照同一时刻的y与受力。','用同一地面参考系中的高度说明零面平移如何进入两次Ep计算；解释这为何没有换物理参考系。'],
    explanation:'只改变同一地面参考系里的数学零面Z。Ep初和Ep末各减20Z J，差值仍−60 J，重力功仍60 J。Z=4 m时Ep初为0、Ep末为−60 J；Z=6 m时二者均负。这不是能量计算错误，也不是穿过实体地板。不能把本课结论夸大为跨参考系的绝对性。',
    equations:'Ep初=20(4−Z)，Ep末=20(1−Z)，ΔEp=20[(1−Z)−(4−Z)]=−60 J；Wg=60 J。零面换Z′时Ep′=Ep−mg(Z′−Z)，同一运动与参考系内差值不变。',
    transfer:{question:'新情境：m=3 kg、g=10 m/s²，y初=5 m、y末=2 m，数学零面Z=3 m。求初末重力势能；纸上另求ΔEp和Wg。',fields:[{label:'初态重力势能 / J',answer:60},{label:'末态重力势能 / J',answer:-30}],hint:'两次都使用同一零面Z=3 m，并保留负号与J。'},
    predictionPaper:['本段中性预测条（不计离屏20分钟）：标同一地面参考系与数学零面Z；分别预测Ep数值、差值、重力功，不先写实验结果。'],
    paper:['10—12分钟（离屏纸笔）：画同一条A=1路径和Z=0/1/4/6数学零面，标y与相对高度y−Z，说明没有换参考系。','12—14分钟（离屏）：从已采集的四个指定Z记录抄写带符号初末Ep、ΔEp、Wg，依据数据画Ep-y直线；此时不再运行实验。','14—16分钟（离屏）：写零面平移的两次Ep方程，消去Z得到差值，说明负Ep、过零、同一运动与参考系的适用边界。','16—18分钟（离屏）：新m=3 kg、y初=5 m、y末=2 m、Z=3 m，独立计算Ep初、Ep末、ΔEp、Wg，写方程、单位。','18—20分钟（离屏）：订正原预测，核查系统、参考面与参考系的区别，并说明驱动器及均匀重力条件；教师判读纸上推理。']
  }),'reference');
  function guardStep(i){const n=[pathLab,referenceLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function intro(m,D){const p=panel(0);txt(p,'第34课 · 重力势能',105,155,m('title'),{size:43,weight:650});
    [LESSON23.subtitle,'第一段改变平滑路径参数A','第二段移动数学零面Z','先预测 → 完整实测 → 证据 → 重构 → 新迁移','屏幕探究15—20分钟；另有离屏纸笔20分钟'].forEach((s,i)=>txt(p,s,115,300+i*100,undefined,{size:i===0?32:27,fill:[INK,BLUE,GRN,ORAN,COL.dim][i]}));}
  function demo(mode,value,D,rows){const view=drawStage(mode),s=model(value,mode);rows.forEach((r,i)=>txt(S.panel,r,890,178+i*53,undefined,{size:20,fill:i===0?BLUE:COL.dim}));
    clockRun(t=>view.render(s,s.T*Math.min(1,t/Math.max(.001,D)),true,teacher.vectors),D);}
  function formula(m,D){demo('path',1,D,['同一地面惯性系，均匀g','物体—地球系统的势能','Ep=mg(y−Z)，h=y−Z','本例m=2 kg，g=10 m/s²','固定Z=0，Ep=20y J','高度相对数学零面计算','数学零面没有碰撞作用','图中直线斜率mg=20 N','每次比较使用统一零面']);}
  function change(m,D){demo('path',2,D,['初末位置相同，路径可不同','本例先升后降，非自由落体','上升段Wg负，Ep增加','下降段Wg正，Ep减少','全程Wg=20(4−1)=60 J','ΔEp=Ep末−Ep初=−60 J','重力功Wg=−ΔEp','驱动器做功不可遗漏','选读：WD=ΔK−Wg','重力功不等于合功']);}
  function reference(m,D){demo('reference',4,D,['同一运动，同一地面参考系','只移动数学零势能面Z','此例Z=4 m，Ep初=0 J','运动中可过零并出现负Ep','末态Ep=20(1−4)=−60 J','初末均使用相同的Z','差值ΔEp仍为−60 J','重力功仍为60 J','不要说跨参考系绝对不变']);}
  function system(m,D){demo('path',1,D,['势能属于物体—地球系统','G对应重力相互作用','D是外置驱动器施加的外力','D可供能，也可吸能','能量变化不全是重力转动能','不画不存在的N或摩擦力','合力Fnet=G+D，a=Fnet/m','Fnet为合力摘要，不是第三力','本课不模拟驱动控制与限额','动能定理在第35课正式学习']);}
  function conditions(m,D){demo('reference',6,D,['速查：先定对象与条件','均匀重力、同一地面惯性系','Ep=mg(y−Z)，势能属于系统','Wg=mg(y初−y末)=−ΔEp','同一路径、同一运动改零面','数值变，初末差值不变','Z=6 m时Ep初末都为负','A=9/16是起段方向边界','不是脱轨或机械失稳','模型与正式适用性由验收组判']);}
  return {model,sample,times,csv,pathLab,referenceLab,guardStep,intro,formula,change,reference,system,conditions,journal};
})();
