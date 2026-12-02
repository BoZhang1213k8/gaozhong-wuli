/* Chapter 33: all numerical quantities use SI units in the ground inertial frame. */
'use strict';
const C33LAB = (() => {
  const constants = Object.freeze({F:20,m:10,g:10,targetDistance:6,zeroSpeedWindow:3,fixedAngleSpeed:2,fixedSpeedAngle:0});
  function number(value){return (typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isFinite(Number(value))?Number(value):null;}
  function model(value,mode='angle'){
    const n=number(value),angleMode=mode==='angle',validMode=angleMode||mode==='speed';
    const valid=validMode&&n!==null&&n>=0&&n<=(angleMode?180:4)&&Number.isInteger(n/(angleMode?15:.5));
    const s={mode,value:n,valid,...constants,theta:null,v:null,Fx:null,Fy:null,drive:null,N:null,mg:null,Fnet:null,a:null,K:null,arrivalTime:null,targetReached:false,observationEnd:null,end:null};
    if(!valid)return s;
    s.theta=angleMode?n:0;s.v=angleMode?2:n;
    s.Fx=s.theta===90?0:s.theta===0?20:s.theta===180?-20:20*Math.cos(s.theta*Math.PI/180);
    s.Fy=s.theta===0||s.theta===180?0:s.theta===90?20:20*Math.sin(s.theta*Math.PI/180);
    s.drive=s.Fx===0?0:-s.Fx;s.mg=s.m*s.g;s.N=s.mg-s.Fy;s.Fnet=0;s.a=0;s.K=.5*s.m*s.v*s.v;
    s.arrivalTime=s.v>0?s.targetDistance/s.v:null;s.targetReached=s.v>0;
    s.observationEnd=s.arrivalTime===null?s.zeroSpeedWindow:s.arrivalTime;s.end=s.observationEnd;
    return s;
  }
  const sampleFields=['t','x','y','v','vx','vy','a','ax','ay','Fx','Fy','drive','N','mg','Fnet','FnetX','FnetY','W_F','W_D','W_g','W_N','W_net','K','deltaK','P_F','P_D','P_g','P_N','P_net','averageP_F','averageP_D','averageP_net','arrivalTime','targetReached','observationEnd'];
  function sample(s,t){
    const z=Object.fromEntries(sampleFields.map(k=>[k,null])),time=number(t);
    if(!s||!s.valid||time===null||time<0||time>s.end)return z;
    const x=time===s.end&&s.targetReached?s.targetDistance:s.v*time,w=s.Fx===0||x===0?0:s.Fx*x,p=s.Fx===0||s.v===0?0:s.Fx*s.v;
    return {t:time,x,y:0,v:s.v,vx:s.v,vy:0,a:0,ax:0,ay:0,Fx:s.Fx,Fy:s.Fy,drive:s.drive,N:s.N,mg:s.mg,Fnet:0,FnetX:0,FnetY:0,
      W_F:w,W_D:w===0?0:-w,W_g:0,W_N:0,W_net:0,K:s.K,deltaK:0,P_F:p,P_D:p===0?0:-p,P_g:0,P_N:0,P_net:0,
      averageP_F:time>0?w/time:null,averageP_D:time>0?(w===0?0:-w/time):null,averageP_net:time>0?0:null,
      arrivalTime:s.arrivalTime,targetReached:s.targetReached&&time===s.end,observationEnd:s.observationEnd};
  }
  function times(s){
    if(!s||!s.valid)return [{t:null,kind:'invalid'}];
    return Array.from({length:101},(_,i)=>({t:i===100?s.end:s.end*i/100,kind:i===0?'initial':i===100?'observation-end':'uniform'}));
  }
  function csv(trials){
    const headers=['trial','mode','control_value','valid','sample_kind','F_N','m_kg','g_m_s2','target_distance_m','zero_speed_window_s','fixed_angle_speed_m_s','fixed_speed_angle_deg','theta_deg',
      't_s','x_m','y_m','v_m_s','vx_m_s','vy_m_s','a_m_s2','ax_m_s2','ay_m_s2','Fx_N','Fy_N','drive_N','normal_N','mg_N','Fnet_N','Fnet_x_N','Fnet_y_N',
      'W_F_J','W_drive_J','W_gravity_J','W_normal_J','W_net_J','K_J','delta_K_J','P_F_W','P_drive_W','P_gravity_W','P_normal_W','P_net_W','average_P_F_W','average_P_drive_W','average_P_net_W','arrival_time_s','target_reached','observation_end_s'];
    const rows=[];
    trials.forEach((s,i)=>times(s).forEach(q=>{
      const z=sample(s,q.t),values=sampleFields.map(k=>z[k]);
      rows.push([i+1,s.mode,s.value,s.valid,q.kind,s.F,s.m,s.g,s.targetDistance,s.zeroSpeedWindow,s.fixedAngleSpeed,s.fixedSpeedAngle,s.theta,...values].map(v=>v===null||v===undefined||typeof v==='number'&&!Number.isFinite(v)?'':v));
    }));
    return {headers,rows};
  }
  // Numerical model ends here.
  const teacher={hidden:false,locked:false,vectors:true};
  const journal={angle:[],speed:[]};
  const fmt=n=>Number.isFinite(n)?String(Number(n.toPrecision(5))):'—';
  // Firefox serializes native range End to 15 digits; only restore this UI endpoint, not model samples.
  const displayTime=(s,t)=>Math.abs(t-s.end)<=32*Number.EPSILON*s.end?s.end:t;
  const fixed='地面惯性系x右/y上；水平光滑轨道、不转动质点小车。F=20 N、m=10 kg、g=10 m/s²。外置理想可逆匀速驱动器施水平力D=−Fx；D是外力，非摩擦。不模拟启动、反馈、效率和功率上限。文字仅留痕，不自动判理。';
  function drawStage(mode){
    const p=panel(0),angleMode=mode==='angle';
    Object.assign(p.dataset,{lab:'ch33',mode,geometricScale:100,forceScale:1.2,velocityScale:20,energyScale:.7});
    txt(p,angleMode?'探究一 · 改变施力方向':'探究二 · 改变匀速设定',95,85,undefined,{size:31,weight:650});
    txt(p,angleMode?'只调θ；固定v=2 m/s，目标位移6 m':'只调v；固定θ=0°，目标位移6 m',95,125,undefined,{size:21,fill:COL.dim});
    const status=txt(p,'',95,163,undefined,{size:19,fill:GRN});status.dataset.role='status';
    const vectors=G(p);vectors.dataset.role='vectors';
    const forceGlyphs=[['F',270,240,BLUE],['D',420,240,GRN],['mg',560,205,INK],['N',710,325,ORAN]].map(([key,x,y,color])=>{
      const shaft=path(vectors,'',{stroke:color,'stroke-width':2.5}),head=path(vectors,'',{fill:color,stroke:color});shaft.dataset.vector=key;head.dataset.vectorHead=key;
      const label=txt(vectors,'',key==='mg'?580:key==='N'?730:key==='F'?180:380,key==='mg'||key==='N'?265:285,undefined,{size:18,fill:color});label.dataset.vectorLabel=key;
      return {key,x,y,shaft,head,label};
    });
    txt(p,'分原点展示同一车的四个外力，非附加力；统一1.2舞台/N',95,190,undefined,{size:16,fill:COL.dim});
    const body=mk('rect',{x:130,y:308,width:30,height:24,rx:5,fill:BLUE},p);body.dataset.role='cart';
    mk('circle',{cx:145,cy:320,r:3,fill:INK},p).dataset.role='initial-position';
    line(p,'M120 337H790',2,COL.dim);arw(p,145,355,810,355,COL.dim,1.2);
    [0,2,4,6].forEach(v=>{line(p,`M${145+100*v} 350v10`,1,COL.dim);txt(p,String(v),145+100*v,380,undefined,{size:16,anchor:'middle',fill:COL.dim});});
    txt(p,'x / m',770,380,undefined,{size:17,fill:COL.dim});
    const motion=G(p),vel=path(motion,'',{stroke:ORAN,'stroke-width':2.5}),velHead=path(motion,'',{fill:ORAN,stroke:ORAN});vel.dataset.vector='v';velHead.dataset.vectorHead='v';
    const velocityRead=txt(p,'',95,418,undefined,{size:19,fill:ORAN}),balance=txt(p,'',95,450,undefined,{size:18,fill:COL.dim});
    const scales=txt(p,'位置100舞台/m；速度20舞台/(m/s)，另置原点(650,410)',95,480,undefined,{size:16,fill:COL.dim});
    const vp=path(p,'',{stroke:ORAN,'stroke-width':2.5});vp.dataset.plot='v-t';
    const fpArea=path(p,'',{fill:BLUE},{o:.18}),fp=path(p,'',{stroke:BLUE,'stroke-width':2.5});fpArea.dataset.plot='Fx-x-area';fp.dataset.plot='Fx-x';
    txt(p,'v / (m/s)',185,510,undefined,{size:20,fill:ORAN});txt(p,'Fx / N',570,510,undefined,{size:20,fill:BLUE});
    arw(p,145,640,440,640,COL.dim,1.2);arw(p,145,640,145,515,COL.dim,1.2);
    arw(p,530,580,820,580,COL.dim,1.2);arw(p,530,645,530,515,COL.dim,1.2);
    for(const v of [0,2,4])txt(p,String(v),132,645-30*v,undefined,{size:15,anchor:'end',fill:COL.dim});
    for(const v of [-20,0,20])txt(p,String(v),517,585-3*v,undefined,{size:15,anchor:'end',fill:COL.dim});
    const timeTicks=[0,.5,1].map(k=>txt(p,'—',145+280*k,663,undefined,{size:15,anchor:'middle',fill:COL.dim}));
    for(const x of [0,3,6])txt(p,String(x),530+280*x/6,663,undefined,{size:15,anchor:'middle',fill:COL.dim});
    txt(p,'t / s',410,687,undefined,{size:17,fill:COL.dim});txt(p,'x / m',780,687,undefined,{size:17,fill:COL.dim});
    txt(p,'功条0.7舞台/J；竖线为0；合功/ΔK选读',95,717,undefined,{size:19,fill:COL.dim});
    const bars=['W_F','W_D','W_g','W_N','W_net','deltaK'].map((key,i)=>{
      const x=i%2?650:300,y=742+Math.floor(i/2)*40;
      line(p,`M${x} ${y-11}v22`,1,COL.dim);
      const bar=mk('rect',{x,y:y-8,width:0,height:16,fill:i===0?BLUE:i===1?GRN:COL.dim},p);bar.dataset.energy=key;
      txt(p,({W_F:'F的功',W_D:'D的功',W_g:'重力功',W_N:'支持力功',W_net:'合功（选读）',deltaK:'ΔK（选读）'})[key],i%2?450:95,y+5,undefined,{size:17,fill:COL.dim});
      const read=txt(p,'—',i%2?810:427,y+5,undefined,{size:17,anchor:'end'});read.dataset.energyRead=key;
      return {key,x,bar,read};
    });
    const kinetic=txt(p,'',95,865,undefined,{size:17,fill:COL.dim});kinetic.dataset.role='kinetic';
    function render(s,t,launched,showVectors){
      const z=sample(s,displayTime(s,t)),visible=launched&&s.valid&&z.t!==null;
      body.setAttribute('x',130+(visible?100*z.x:0));Object.assign(body.dataset,{x:visible?z.x:0,y:0});
      vectors.style.display=visible&&showVectors?'':'none';motion.style.display=visible&&showVectors?'':'none';
      if(visible){
        forceGlyphs.forEach(c=>{const dx=c.key==='F'?s.Fx:c.key==='D'?s.drive:0,dy=c.key==='F'?s.Fy:c.key==='mg'?-s.mg:c.key==='N'?s.N:0;
          if(dx===0&&dy===0){c.shaft.setAttribute('d','');c.head.setAttribute('d','');}else setArw(c.shaft,c.head,c.x,c.y,c.x+1.2*dx,c.y-1.2*dy,.000001);
          c.label.textContent=c.key==='F'?`F=20 N；θ=${fmt(s.theta)}°`:`${c.key}=${fmt(c.key==='D'?s.drive:c.key==='mg'?s.mg:s.N)} N`;
        });
        if(s.v===0){vel.setAttribute('d','');velHead.setAttribute('d','');}else setArw(vel,velHead,650,410,650+20*s.v,410,.000001);
      }
      status.textContent=visible?`t=${fmt(z.t)} s；x=${fmt(z.x)} m；${z.targetReached?'已达目标':s.v===0?'观察窗中，未达目标':'运行记录中'}`:'先提交预测；运行后再显示测量数据';
      velocityRead.textContent=visible?`v=${fmt(z.v)} m/s；a=0 m/s²（零矢量无箭头）`:'静态初态，尚未采集速度和受力读数';
      balance.textContent=visible?`Fx=${fmt(z.Fx)} N；Fy=${fmt(z.Fy)} N；ΣFx=0，ΣFy=0；P_F=${fmt(z.P_F)} W`:'理想驱动器控制匀速；四个外力在运行时逐一展示';
      kinetic.textContent=visible?`选读核验：K=½mv²=${fmt(z.K)} J；ΔK=${fmt(z.deltaK)} J；本课不以动能定理推导为门槛`:'选读核验区在运行后显示；本课用力平衡及v-t解释运动';
      const px=visible?145+280*z.t/s.end:145,py=visible?640-30*z.v:640,fx=visible?530+280*z.x/6:530,fy=visible?580-3*z.Fx:580;
      vp.setAttribute('d',visible?`M145 ${py}H${px}`:'');fp.setAttribute('d',visible?`M530 ${fy}H${fx}`:'');
      fpArea.setAttribute('d',visible?`M530 580V${fy}H${fx}V580Z`:'');
      timeTicks.forEach((e,i)=>e.textContent=visible?fmt(s.end*i/2):'—');
      bars.forEach(c=>{const value=visible?z[c.key]:0;c.bar.setAttribute('x',c.x+Math.min(0,.7*value));c.bar.setAttribute('width',Math.abs(.7*value));c.read.textContent=visible?`${fmt(value)} J`:'—';});
      Object.assign(p.dataset,{time:visible?z.t:0,x:visible?z.x:0,v:visible?z.v:'',a:visible?z.a:'',theta:s.theta,fx:visible?z.Fx:'',fy:visible?z.Fy:'',drive:visible?z.drive:'',normal:visible?z.N:'',work:visible?z.W_F:'',power:visible?z.P_F:'',kinetic:visible?z.K:'',deltaK:visible?z.deltaK:'',targetReached:visible?z.targetReached:false,arrivalTime:visible?z.arrivalTime??'':'',observationEnd:s.end});
    }
    render(model(angleMode?60:2,mode),0,false,false);return {render};
  }
  function measuredCsv(trials,mode){
    const data=csv(trials),entries=journal[mode],last=entries[entries.length-1]||{};
    data.headers.push('prediction_choice','prediction_reason','written_evidence','written_reconstruction','transfer_inputs','learning_trace');
    data.rows.forEach(row=>row.push(last.prediction??'',last.reason||'',last.evidence||'',last.reconstruction||'',JSON.stringify(last.transfer||[]),JSON.stringify(entries)));
    data.rows=data.rows.map(row=>row.map(value=>{if(typeof value!=='string')return value;const safe=/^[\s\u0000-\u001f]*[=+\-\u2212@]/.test(value)?"'"+value:value;return '"'+safe.replace(/"/g,'""')+'"';}));
    return data;
  }
  function traceLab(lab,mode){
    const ask=lab.ask;
    lab.ask=done=>{
      journal[mode]=[];ask(()=>{capture('complete');done();});
      const c=document.querySelector('.inquiry-card'),one=s=>c.querySelector(s);
      one('[aria-label="回看时间"]').step='any';
      one('.iq-prediction legend').textContent='建议先用至少30秒思考，再写预测和理由（无强制倒计时）';
      function capture(action){journal[mode].push({action,at:new Date().toISOString(),prediction:one('input[type="radio"]:checked')?.value,
        reason:one('[aria-label="预测理由"]').value,evidence:one('[aria-label="实验证据"]').value,reconstruction:one('[aria-label="重构理由"]').value,
        transfer:Array.from(c.querySelectorAll('[data-role="transfer-inputs"] input')).map(e=>e.value),control:one('[aria-label="实验参数"]').value});}
      c.addEventListener('change',()=>capture('change'));c.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)capture(b.dataset.action);},true);
      c.addEventListener('keydown',e=>{if(e.target.matches('input[type="range"],input[type="number"]'))e.stopPropagation();});capture('initial');
    };return lab;
  }
  const common={teacher,rate:1,title:'第33课 功与功率',runLabel:'运行完整过程并记录',tableCaption:'只有完整运行进入证据；回看或中断不计。文字仅留痕，教师判断推理。',
    columns:['参数','实际x/m','到达t/s','W_F/J','P_F/W'],
    result:s=>{const z=sample(s,s.end);return [s.value,fmt(z.x),s.arrivalTime===null?'未达':fmt(s.arrivalTime),fmt(z.W_F),fmt(z.P_F)];},
    readout:(s,t)=>{const z=sample(s,displayTime(s,t));return `t=${fmt(z.t)} s，x=${fmt(z.x)} m；v=${fmt(z.v)} m/s；W_F=${fmt(z.W_F)} J，W_D=${fmt(z.W_D)} J；P_F=${fmt(z.P_F)} W；平均P_F=${fmt(z.averageP_F)} W${s.v===0?'；观察3 s，未达目标，到达时间未定义':''}`;}
  };
  const angleLab=traceLab(INQUIRY.create({...common,id:'ch33-angle',step:1,stage:()=>drawStage('angle'),model:v=>model(v,'angle'),csv:ss=>measuredCsv(ss,'angle'),
    control:{label:'θ（唯一自变量）',unit:'°',min:0,max:180,step:15,value:60,digits:0},fixed:fixed+' 固定v=2 m/s，目标位移6 m。只改变θ=0—180°、步长15°。',
    question:'小车按同一匀速设定运动，只改变F的方向，F的功如何变化？先写预测与理由。',
    options:['我认为各方向读数相同','我认为方向变化会改变读数','我认为只看力的大小即可','暂不能确定，先收集测量证据'],
    trialHint:'完整运行θ=0°/60°/90°/120°/180°；可补测其它15°刻度。回看不算实测。',ready:ss=>[0,60,90,120,180].every(v=>ss.some(s=>s.value===v)),
    questions:['列出至少三个角度的Fx、x、W_F原始读数，指出哪个记录需要修正原预测。','用沿位移的分力解释各记录，并用D、N、mg的平衡及v-t解释为何速度不变。'],
    explanation:'F的功由沿位移方向的分力决定：θ<90°为正、90°为零、>90°为负。D是驱动器施加的另一外力，W_D=−W_F；重力和支持力功均为0，各力功代数和为0。合力为0、a为0，速度保持设定值。K与ΔK仅作选读核验。',
    equations:'W_F=F x cosθ；P_F=Fv cosθ；D=−Fx，N=mg−Fy；ΣF=0，a=0；W_F+W_D+W_g+W_N=0。选读：K=½mv²，ΔK=0。',
    transfer:{question:'迁移：改用F=30 N、位移4 m、θ=120°，匀速v=2 m/s。分别计算F的功和功率。',fields:[{label:'F的功 / J',answer:-60},{label:'F的功率 / W',answer:-30}],hint:'重新取沿位移分力；核查符号、单位和新参数。'},
    predictionPaper:['单独先预测条（不计纸笔固化20分钟）：画小车与已知的F方向、位移，标参考系；写预测与理由，运行前不填测量值。'],
    paper:['0—2分钟（离屏纸笔）：对照已留存的最初预测，独立画受力与位移图，标地面参考系及外置驱动器约束。','2—4分钟：从已完成的0°/60°/90°/120°/180°观测记录抄写Fx、x、W_F和D的功，注明单位，独立画Fx-x图。','4—6分钟：依据已采集证据写Fx-x代数面积、逐力功代数和及θ90临界判据，用力平衡与v-t解释匀速，不要求动能定理。','6—8分钟：新F=30 N、s=4 m、θ=120°、v=2 m/s，独立写W_F和P_F方程、计算、单位及理由。','8—10分钟：对照旧预测说明改变了什么；区分F的功与合功。K=½mv²及ΔK条仅为选读核验。教师判断推理。']
  }),'angle');
  const speedLab=traceLab(INQUIRY.create({...common,id:'ch33-speed',step:2,stage:()=>drawStage('speed'),model:v=>model(v,'speed'),csv:ss=>measuredCsv(ss,'speed'),
    control:{label:'v（唯一自变量）',unit:'m/s',min:0,max:4,step:.5,value:2,digits:1},fixed:fixed+' 固定θ=0°、目标位移6 m。只改变v=0—4 m/s、步长0.5。零速只观察3 s并核查任务是否完成。',
    question:'目标位置相同，只改变匀速设定，各次F的功、功率和到达时间怎样比较？v=0时怎样记录？',
    options:['我认为功、功率都会随设定改变','我认为功与功率的变化未必相同','我认为功与功率都不变','暂不能确定，先核查位移与用时'],
    trialHint:'完整运行v=0/1/2/4 m/s；记录零速是否到达，禁止把观察窗当到达时间。',ready:ss=>[0,1,2,4].every(v=>ss.some(s=>s.value===v)),
    questions:['比较v=1/2/4的实际位移、功、功率和时间；再列v=0的记录及是否到达。','用Fx-x面积和v-t解释两个量的区别；为什么零速不能填到达时间或按目标位移填已做功？'],
    explanation:'到达6 m的各次W_F=120 J，功率P_F=20v W；速度越大，到达时间越短。v=0时只观察3 s，实际位移、功和功率均为0，目标未达，到达时间未定义。驱动器平衡F；不同匀速设定是独立试次，不模拟启动。',
    equations:'完成目标且v>0：t=6/v，W_F=20×6=120 J，P_F=20v；平均P=ΔW/Δt（Δt>0），瞬时P=F·v。v=0：x=W_F=P_F=0，到达时间未定义；t=0的区间平均功率未定义。',
    transfer:{question:'迁移：改用F=15 N、目标位移9 m、θ=0°、匀速v=3 m/s；计算F的功和功率，纸上另求到达时间。',fields:[{label:'F的功 / J',answer:135},{label:'F的功率 / W',answer:45}],hint:'使用新力、新位移与新速度；区分功和功率的单位。'},
    predictionPaper:['单独先预测条（不计纸笔固化20分钟）：按本段已知目标位移与速度，写对功、功率、时间及零速任务的预测，先不填结果。'],
    paper:['10—12分钟（离屏纸笔）：对照已有的功、功率、时间及v=0预测，独立画图并说明驱动器约束。','12—14分钟：从已完成的0/1/2/4 m/s观测记录抄写实际x、W_F、P_F和到达时间；依据数据独立画图，零速写未达。','14—16分钟：比较Fx-x面积及v-t，用数据重构功和功率的区别；解释观察3 s不等于到达时间。','16—18分钟：新F=15 N、目标9 m、v=3 m/s，独立算W_F、P_F及到达t，写方程、单位和适用条件。','18—20分钟：核查平均/瞬时功率、额定/实际功率；说明零速和驱动器边界。文字只留痕，教师判断推理。']
  }),'speed');
  function guardStep(i){const n=[angleLab,speedLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function intro(m,D){const p=panel(0);txt(p,'第33课 · 功与功率',105,155,m('title'),{size:43,weight:650});
    [LESSON23.subtitle,'改变施力方向，记录沿程数据','改变速度设定，核查位移与用时','先预测 → 完整实验 → 证据 → 重构 → 迁移','两段纸笔各10分钟；先保留自己的判断'].forEach((s,i)=>txt(p,s,125,305+i*105,undefined,{size:i===0?33:28,fill:[INK,BLUE,ORAN,GRN,COL.dim][i]}));}
  function notes(p,rows){rows.forEach((s,i)=>txt(p,s,890,185+i*50,undefined,{size:20,fill:i===0?BLUE:COL.dim}));}
  function demo(mode,value,D,rows){const view=drawStage(mode),s=model(value,mode);notes(S.panel,rows);clockRun(t=>view.render(s,Math.min(s.end,t/Math.max(D,.001)*s.end),true,teacher.vectors),D);}
  function work(m,D){demo('angle',60,D,['恒力且位移在同一地面参考系','只计F：W_F=Fx x=F x cosθ','本例F=20 N，θ=60°，v=2 m/s','到达6 m时W_F=60 J','D是另一外力，W_D=−60 J','重力、支持力垂直于位移','两者功均为0，逐力功代数和0','ΣF=0，所以a=0、v不变','K与ΔK条仅供选读核验']);}
  function graph(m,D){demo('angle',120,D,['纵轴是沿x的分力Fx，单位N','横轴是实际位移x，单位m','轴下的代数面积为负','本例Fx=−10 N，x=6 m','F的功为−60 J；不是合功','不能拿F的大小代替Fx','D的功为+60 J，功代数和0','平均功率=ΔW/Δt，Δt>0','瞬时P_F=F·v=Fx v','本例P_F=−20 W']);}
  function angle(m,D){demo('angle',90,D,['功的符号来自沿程分力','θ<90°：Fx与位移同向','θ=90°：本例Fx精确为0','θ>90°：Fx与位移反向','本例F竖直；W_F=P_F=0','重力和支持力也不做功','N=mg−Fy=80 N，保持接触','水平D=0，零力不画箭头','速度仍由独立匀速设定保持']);}
  function power(m,D){demo('speed',4,D,['功率区分区间平均和瞬时','平均P=ΔW/Δt，Δt须大于0','瞬时P=F·v；同向为Fv','额定功率是设备标定能力','实际输出由工况决定','只有实际输出恒定才可比Fv','真实传动、牵引力有有限范围','低速不外推无限F=P/v','本实验是理想匀速约束','不模拟功率上限、传动和效率']);}
  function conditions(){const p=panel(0);txt(p,'本课速查 · 先说明对象和条件',95,120,undefined,{size:36,weight:650});
    ['① 恒力功W_F=F s cosθ；F和位移在同一参考系','② Fx-x图的代数面积对应F的功；逐力求功再代数相加','③ 平均P=ΔW/Δt（Δt>0）；瞬时P=F·v','④ 额定不等于实际；零速未达目标，不套6/v','匀速来自驱动器与其它外力平衡：ΣF=0、a=0','选读核验：K=½mv²、ΔK条；动能定理在第35课正式学习','本课不模拟启动、反馈、效率、功率上限或无限牵引力'].forEach((s,i)=>txt(p,s,100,240+i*90,undefined,{size:i>3?24:28,fill:i>3?COL.dim:[BLUE,GRN,ORAN,RED][i]}));}
  return {model,sample,times,csv,angleLab,speedLab,guardStep,intro,work,graph,angle,power,conditions,journal};
})();
