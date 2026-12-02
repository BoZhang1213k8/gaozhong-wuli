/* Chapter-local fixed-source two-body model. SI throughout; no dependency on ch28. */
'use strict';
const C31LAB = (() => {
  const MU=3.986004418e14,R=6.371e6,MASS=1000,TSPIN=86164.0905;
  const RS=Math.cbrt(MU*(TSPIN/(2*Math.PI))**2),WINDOW=6000;
  function stumpff(z){
    if(Math.abs(z)<.01){let C=.5,S=1/6,c=C,s=S;for(let n=1;n<12;n++){c*=-z/((2*n+1)*(2*n+2));s*=-z/((2*n+2)*(2*n+3));C+=c;S+=s;}return {C,S};}
    if(z>0){const w=Math.sqrt(z);return {C:2*Math.sin(w/2)**2/z,S:(w-Math.sin(w))/(w*w*w)};}
    const w=Math.sqrt(-z);return {C:2*Math.sinh(w/2)**2/(-z),S:(Math.sinh(w)-w)/(w*w*w)};
  }
  function model(value,mode='launch'){
    const v=Number(value),s={value:v,mode,mu:MU,mass:MASS,R,bodyRadius:R,r0:mode==='sync'?v*RS:1.1*R,v0:null,end:0,valid:true,noncontactValid:true,period:null,nominalPeriod:null,measuredPeriod:null,impactTime:null,Tspin:TSPIN,rs:RS};
    if(mode==='sync'){
      s.k=v;s.valid=s.r0>R;s.noncontactValid=s.valid;s.orbit=s.valid?'circular':s.r0===R?'initial-contact':'initial-overlap';
      if(s.valid){s.v0=Math.sqrt(MU/s.r0);s.omega=s.v0/s.r0;s.period=2*Math.PI/s.omega;s.nominalPeriod=s.period;s.end=s.period;}
      s.phase=s.orbit;return s;
    }
    s.q=v;s.tau=Math.sqrt(s.r0**3/MU);s.escapeSpeed=Math.sqrt(2*MU/s.r0);s.circularSpeed=s.escapeSpeed/Math.SQRT2;s.v0=v*s.escapeSpeed;
    s.alpha=v===1?0:2*(1-v*v);s.e=Math.abs(2*v*v-1);s.a=s.alpha>0?s.r0/s.alpha:null;
    s.orbit=v===0?'radial':v===1?'parabola':v>1?'hyperbola':Math.abs(v-Math.SQRT1_2)<1e-14?'circle':'ellipse';
    if(s.alpha>0&&v>0){s.period=2*Math.PI*Math.sqrt(s.a**3/MU);s.nominalPeriod=s.period;}
    const b=R/s.r0;
    if(v<=Math.sqrt(b/(1+b))){
      const a=1/s.alpha,e=s.e,E=2*Math.PI-Math.acos(Math.max(-1,Math.min(1,(1-b/a)/e)));
      s.impactTime=(E-e*Math.sin(E)-Math.PI)*Math.sqrt(a*a*a)*s.tau;
    }
    s.end=Math.min(WINDOW,s.impactTime===null?Infinity:s.impactTime,s.period===null?Infinity:s.period);
    s.phase=s.orbit;return s;
  }
  function sample(s,time){
    const t=Math.max(0,Math.min(s.end,Number(time)));
    if(!s.valid)return {t:0,x:s.r0,y:0,r:s.r0,vx:null,vy:null,speed:null,ax:null,ay:null,Fx:null,Fy:null,K:null,U:null,phase:s.orbit,relativeLongitude:null,measuredPeriod:null};
    let x,y,vx,vy;
    if(s.mode==='sync'){
      const a=s.omega*t;x=s.r0*Math.cos(a);y=s.r0*Math.sin(a);vx=-s.v0*Math.sin(a);vy=s.v0*Math.cos(a);
    }else{
      const tn=t/s.tau,fn=chi=>{const {S}=stumpff(s.alpha*chi*chi);return chi+(1-s.alpha)*chi**3*S-tn;};
      let lo=0,hi=Math.max(1,tn);while(fn(hi)<0)hi*=2;
      for(let n=0;n<64;n++){const mid=(lo+hi)/2;if(fn(mid)<0)lo=mid;else hi=mid;}
      const chi=t===0?0:(lo+hi)/2,{C,S}=stumpff(s.alpha*chi*chi),f=1-chi*chi*C,g=tn-chi**3*S;
      const xn=f,yn=g*Math.SQRT2*s.q,rn=Math.hypot(xn,yn),vu=Math.sqrt(MU/s.r0);
      x=xn*s.r0;y=yn*s.r0;vx=(s.alpha*chi**3*S-chi)/rn*vu;vy=(1-chi*chi*C/rn)*Math.SQRT2*s.q*vu;
    }
    const r=Math.hypot(x,y),speed=Math.hypot(vx,vy),ax=-MU*x/r**3,ay=-MU*y/r**3;
    const full=s.impactTime===null&&s.period!==null&&t>=s.period;
    const phase=s.impactTime!==null&&t>=s.impactTime?'pre-impact':full?'one-period':s.orbit;
    return {t,x,y,r,vx,vy,speed,ax,ay,Fx:s.mass*ax,Fy:s.mass*ay,K:.5*s.mass*speed*speed,U:-MU*s.mass/r,phase,relativeLongitude:s.mode==='sync'?(s.k===1?0:(s.omega-2*Math.PI/TSPIN)*t):null,measuredPeriod:full?s.period:null};
  }
  function times(s){return !s.valid?[{t:0,kind:s.orbit}]:Array.from({length:41},(_,i)=>({t:i===40?s.end:s.end*i/40,kind:i===40?(s.impactTime!==null?'pre-impact':s.end===s.period?'one-period':'window-end'):'equal-time'}));}
  function csv(trials){
    const headers=['trial','mode','control_value','t_s','sample_kind','phase','x_m','y_up_m','r_m','vx_m_s','vy_up_m_s','speed_m_s','ax_m_s2','ay_up_m_s2','Fnet_x_N','Fnet_y_up_N','K_J','U_J','mass_kg','mu_m3_s2','body_radius_m','initial_r_m','initial_v_m_s','nominal_period_s','measured_period_s','earth_rotation_period_s','relative_longitude_rad','noncontact_valid','escape_speed_at_r0_m_s','q_v0_over_escape','k_r_over_rs','geostationary_radius_m','observation_end_s','impact_time_s','trial_identity','fixed_source_approximation'];
    const rows=[],f=x=>Number.isFinite(x)?x:'';
    trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t);rows.push([i+1,s.mode,s.value,z.t,q.kind,z.phase,...[z.x,z.y,z.r,z.vx,z.vy,z.speed,z.ax,z.ay,z.Fx,z.Fy,z.K,z.U,s.mass,s.mu,s.R,s.r0,s.v0,s.nominalPeriod,z.measuredPeriod,s.mode==='sync'?s.Tspin:null,z.relativeLongitude].map(f),s.valid?1:0,...[s.escapeSpeed,s.q,s.k,s.rs,s.end,s.impactTime].map(f),`ch31-${s.mode}-${i+1}`,1]);}));
    return {headers,rows};
  }
  // Numerical model ends here.
  const teacher={hidden:false,locked:false,vectors:true},fmt=x=>Number.isFinite(x)?(x===0?'0':x.toPrecision(5)):'—';
  const names={radial:'径向下落（非公转椭圆）',circle:'严格圆轨道',ellipse:'有界椭圆参考',parabola:'逃逸临界（无有限周期）',hyperbola:'开放轨道（无有限周期）','one-period':'实际运行完整一周','pre-impact':'首次触面前停止','initial-contact':'初态触面：无接触模型无效','initial-overlap':'初态球内：无接触球外模型无效',circular:'赤道顺行圆轨道'};
  function drawStage(mode){
    const launch=mode==='launch',p=panel(0),ox=360,oy=440,scale=launch?2.8e-6:1.25e-6;
    Object.assign(p.dataset,{lab:'ch31',mode});
    txt(p,launch?'只改初速：轨迹与速度会怎样变？':'只改半径：怎样持续对准一条经线？',95,95,undefined,{size:29,weight:650});
    txt(p,'μ=3.986004418×10¹⁴ m³/s²；R=6.371×10⁶ m；m=1000 kg',95,135,undefined,{size:19,fill:COL.dim});
    txt(p,'固定球对称源；惯性x向右/y向上；t₀关推进；非发射/转轨',95,169,undefined,{size:19,fill:COL.dim});
    txt(p,launch?'r₀=1.1R；v₀沿+y；vₑ(r₀)=10.66556 km/s（非地表11.2）':'锁定赤道/顺行/圆；T自转=86164.0905 s；rₛ=42164.170 km',95,203,undefined,{size:19,fill:COL.dim});
    const status=txt(p,'',95,237,undefined,{size:18,fill:COL.dim});
    const trail=path(p,'',{stroke:BLUE,'stroke-width':2.5});trail.dataset.role='trajectory';
    mk('circle',{cx:ox,cy:oy,r:R*scale,fill:'#e3d4b8',stroke:COL.dim,'stroke-width':1.5},p);
    txt(p,'地球 O',200,440,undefined,{size:18,fill:COL.dim});
    const meridian=path(p,'',{stroke:GRN,'stroke-width':3}),marker=mk('circle',{cx:ox+R*scale,cy:oy,r:3,fill:GRN},p);
    meridian.dataset.role='earth-meridian';marker.dataset.role='meridian-marker';
    if(!launch)txt(p,'绿：表面经线随地球转动',95,295,undefined,{size:18,fill:GRN});
    const ball=mk('circle',{cx:ox,cy:oy,r:4,fill:BLUE},p);ball.dataset.role='ball';
    const label=txt(p,'卫星',ox+30,oy-30,undefined,{size:18,fill:BLUE});label.dataset.role='label-ball';
    const vectors=G(p);function vec(color,role){const a=path(vectors,'',{stroke:color,'stroke-width':3}),b=path(vectors,'',{stroke:color,fill:color});a.dataset.role=role+'-shaft';b.dataset.role=role;return [a,b];}
    const velocity=vec(ORAN,'velocity'),force=vec(RED,'force'),accel=vec(RED,'acceleration');
    mk('circle',{cx:740,cy:430,r:2,fill:COL.dim},vectors);txt(vectors,'a平移；非附加力',600,340,undefined,{size:18,fill:RED});
    const read1=txt(p,'',95,555,undefined,{size:18,fill:COL.dim}),read2=txt(p,'',95,585,undefined,{size:18,fill:COL.dim});
    read1.dataset.role='position-read';read2.dataset.role='force-read';
    txt(p,`几何x/y同尺${launch?'2.8':'1.25'}舞台/(10⁶ m)；v×.004；F×.006；a×6另原点`,95,615,undefined,{size:17,fill:COL.dim});
    const energy=G(p);txt(energy,'选读K/U：10¹⁰ J；U∞=0；条长18舞台/10¹⁰ J',95,649,undefined,{size:18,fill:COL.dim});
    const energyRead=txt(energy,'',95,680,undefined,{size:17,fill:COL.dim});
    line(energy,'M650 633V697',1,COL.dim);txt(energy,'0',650,628,undefined,{size:15,anchor:'middle',fill:COL.dim});txt(energy,'K',510,649,undefined,{size:17,fill:ORAN});txt(energy,'U',510,680,undefined,{size:17,fill:BLUE});
    const kbar=mk('rect',{x:650,y:638,width:0,height:12,fill:ORAN},energy),ubar=mk('rect',{x:650,y:669,width:0,height:12,fill:BLUE},energy);kbar.dataset.role='K-bar';ubar.dataset.role='U-bar';
    const plots=[{x:140,key:'vx',unit:1e3,max:14,label:'vₓ / (km/s)，右正',color:ORAN},{x:505,key:launch?'r':'relativeLongitude',unit:launch?1e6:1,max:launch?60:7,label:launch?'r / (10⁶ m)':'未折返 Δλ / rad，东正',color:BLUE}];
    plots.forEach(c=>{
      c.py=v=>795-40*v/(c.unit*c.max);arw(p,c.x,841,c.x+252,841,COL.dim,1.5);arw(p,c.x,841,c.x,746,COL.dim,1.5);
      txt(p,c.label,c.x-24,721,undefined,{size:19,fill:c.color});
      for(const v of [-c.max,0,c.max])txt(p,String(v),c.x-10,c.py(v*c.unit)+5,undefined,{size:15,anchor:'end',fill:COL.dim});
      line(p,`M${c.x} 795H${c.x+240}`,1,COL.faint,{'stroke-dasharray':'4 5'});
      c.ticks=[0,.5,1].map(q=>txt(p,'',c.x+240*q,869,undefined,{size:15,anchor:'middle',fill:COL.dim}));txt(p,'t/s',c.x+300,869,undefined,{size:16,fill:COL.dim});c.path=path(p,'',{stroke:c.color,'stroke-width':2});c.path.dataset.plot=c.key;
    });
    let cached=null,all=[];
    function hermite(qs,px,py,dx,dy){
      if(!qs.length)return '';let d=`M${px(qs[0])} ${py(qs[0])}`;
      for(let i=1;i<qs.length;i++){const a=qs[i-1],b=qs[i],h=(b.t-a.t)/3;d+=`C${px(a)+h*dx(a)} ${py(a)+h*dy(a)} ${px(b)-h*dx(b)} ${py(b)-h*dy(b)} ${px(b)} ${py(b)}`;}return d;
    }
    function render(s,t,launched,showVectors){
      const z=sample(s,t),x=ox+scale*z.x,y=oy-scale*z.y;
      ball.setAttribute('cx',x);ball.setAttribute('cy',y);put(label,{x:x+25,y:Math.max(275,Math.min(520,y+22))});
      if(cached!==s){cached=s;all=s.valid?Array.from({length:401},(_,i)=>sample(s,i===400?s.end:s.end*i/400)):[];}
      const qs=launched&&s.valid?all.filter(q=>q.t<z.t).concat([z]):[];
      trail.setAttribute('d',hermite(qs,q=>ox+scale*q.x,q=>oy-scale*q.y,q=>scale*q.vx,q=>-scale*q.vy));
      if(!launch){const a=2*Math.PI*z.t/TSPIN,mx=ox+R*scale*Math.cos(a),my=oy-R*scale*Math.sin(a);meridian.setAttribute('d',`M${ox} ${oy}L${mx} ${my}`);marker.setAttribute('cx',mx);marker.setAttribute('cy',my);}
      meridian.style.visibility=marker.style.visibility=!launch?'visible':'hidden';
      vectors.style.visibility=launched&&s.valid&&showVectors?'visible':'hidden';energy.style.visibility=launched&&s.valid?'visible':'hidden';
      if(s.valid){setArw(...velocity,x,y,x+.004*z.vx,y-.004*z.vy,.0001);setArw(...force,x,y,x+.006*z.Fx,y-.006*z.Fy,.0001);setArw(...accel,740,430,740+6*z.ax,430-6*z.ay,.0001);energyRead.textContent=`K=${fmt(z.K/1e10)}；U=${fmt(z.U/1e10)}；E=${fmt((z.K+z.U)/1e10)}`;kbar.setAttribute('width',z.K*1.8e-9);ubar.setAttribute('x',650+z.U*1.8e-9);ubar.setAttribute('width',Math.abs(z.U)*1.8e-9);}
      status.textContent=launched?`t=${fmt(z.t)} s；${names[z.phase]}${launch&&s.q===.7?'（近圆的椭圆）':''}`:`先预测；${launch?'时间加速1000倍':'时间加速20000倍'}；回看不新增测量`;
      read1.textContent=!launched?'只有初始几何；运行后看位置/速度/力与两张图':!s.valid?'r≤R：仅几何；速度、力、能量、周期均未定义':launch?`r=${fmt(z.r)} m；v=(${fmt(z.vx)}, ${fmt(z.vy)}) m/s`:`T/T自转=${fmt(s.period/TSPIN)}；Δλ=${fmt(z.relativeLongitude)} rad（不折返）`;
      read2.textContent=launched&&s.valid?`|F|=${fmt(Math.hypot(z.Fx,z.Fy))} N；|a|=${fmt(Math.hypot(z.ax,z.ay))} m/s²`:'惯性坐标；同一物理模型提供运动、矢量与读数';
      plots.forEach(c=>{
        const deriv=q=>c.key==='vx'?q.ax:c.key==='r'?(q.x*q.vx+q.y*q.vy)/q.r:s.k===1?0:s.omega-2*Math.PI/TSPIN;
        c.path.setAttribute('d',hermite(qs,q=>c.x+240*q.t/s.end,q=>c.py(q[c.key]),()=>240/s.end,q=>-40*deriv(q)/(c.unit*c.max)));
        c.ticks.forEach((e,i)=>e.textContent=launched&&s.valid?fmt(s.end*i/2):'—');
      });
      Object.assign(p.dataset,{time:z.t,phase:z.phase,valid:s.valid,r:z.r,vx:z.vx??'',vy:z.vy??'',energyK:z.K??'',energyU:z.U??'',nominalPeriod:s.nominalPeriod??'',measuredPeriod:z.measuredPeriod??'',relativeLongitude:z.relativeLongitude??'',geometricScale:scale});
    }
    render(model(launch?.7:.8,mode),0,false,false);return {render};
  }
  const fixed='地球理想球对称、源固定；μ=3.986004418×10¹⁴ m³/s²，R=6.371×10⁶ m，1000 kg试探质点。惯性系x右/y上；忽略大气、地球自转对引力的影响、其他天体及卫星反作用；t₀关推进。非实际发射或转轨模拟。文字仅留痕，不自动评分；未提供云端全班统计。';
  const common={teacher,title:'第31课 宇宙航行',csv,readout:(s,t)=>{const z=sample(s,t);return !s.valid?'初态在实体内/触面，无接触球外初态无效；t=0，仅保留几何，T/v/F/a/K/U留空。':`t=${fmt(z.t)} s；x=${fmt(z.x)}、y=${fmt(z.y)} m；v=(${fmt(z.vx)},${fmt(z.vy)}) m/s；F=(${fmt(z.Fx)},${fmt(z.Fy)}) N；${s.mode==='launch'?'观察不等于到达无穷远':'Δλ='+fmt(z.relativeLongitude)+' rad（连续未折返）'}`;}};
  const launchLab=INQUIRY.create({...common,id:'ch31-launch',step:1,rate:1000,stage:()=>drawStage('launch'),model:q=>model(q),runLabel:'释放并记录（触面/一周/6000 s止）',
    control:{label:'q=v₀/vₑ(r₀)',unit:'1',min:0,max:1.2,step:.1,value:.7,digits:1},ready:trials=>[.5,.8,1,1.1].every(v=>trials.some(s=>s.value===v)),
    fixed:fixed+' 固定r₀=1.1R，初位(r₀,0)，初速度沿+y，仅改q。vₑ(r₀)=√(2μ/r₀)≈10.66556 km/s，是此高度门槛。固定观测窗6000 s；安全轨道先完整一周可止，首次触面即止；时间加速1000倍。',
    question:'提高初速，是否总能保持绕地球运动？短时间的弯曲轨迹，足以证明它是闭合轨道吗？',
    options:['初速越大越容易保持环绕','短轨迹弯曲就能说明它会闭合','需同时检查初态、接触和理想模型条件','达到某速度后地球引力就消失'],
    trialHint:'必须完整测q=.5/.8/1/1.1，可补0/.6/.7/.9/1.2。每次记录到终止条件；拖动回看不算完整测量。',
    columns:['q','v₀/(km/s)','结束t/s','结束事件','实测一周T/s'],tableCaption:'分类来自理想模型判据，不凭有限轨迹猜无穷远；表中一周值只在真正跑完后记录。',
    result:s=>[s.value,fmt(s.v0/1000),fmt(s.end),names[sample(s,s.end).phase],fmt(sample(s,s.end).measuredPeriod)],
    questions:['① 抄四组q、v₀、结束时间与轨迹证据；碰体组和开放组，能否把参考周期/观测窗当实测一周？','② 写出相同初位/切向初速/固定源条件；临界与开放时速度和力为零吗？有限窗能看到无穷远吗？'],
    explanation:'q=.5/.6首次触面停止；q=0是径向落下。q=.7是近圆的椭圆，严格圆须q=1/√2；q=.8/.9有界但6000 s未必跑完一周。q=1严格逃逸临界，无有限周期；1.1/1.2开放，只显示有限窗。分类来自理想两体模型，不能以短轨迹证明到达无穷远。开放/临界的有限位置、速度和引力仍不为零。此高度的10.66556不能当地表11.2；更高圆轨道可慢于7.9。无需用机械能/微积分推导过关。',
    equations:'选读：v_c(r)=√(μ/r)，vₑ(r)=√(2μ/r)，q圆=1/√2；ε=v₀²/2−μ/r₀。ε<0仅给有界参考，还须排除接触；ε=0临界，ε>0开放。K=mv²/2，U=−μm/r（U∞=0）。通用变量按真实时间传播，不用匀速椭圆角。',
    transfer:{question:'另一球对称天体μ=1.28×10¹⁴ m³/s²、R=2×10⁶ m，沿用忽略条件。计算地表理想切向圆速度√(μ/R)与逃逸速度√(2μ/R)，分别填km/s（非任意高度统一门槛）。',fields:[{label:'地表第一速度 / km/s',answer:8,tolerance:.001},{label:'地表第二速度 / km/s',answer:11.31370849898476,tolerance:.001}],hint:'先μ/R=6.4×10⁷ m²/s²，开方再除1000；第二速度为第一的√2倍。'},
    predictionPaper:['预测阶段（2分钟）：画初位与切向初速，选择判断并留简短理由；先不写观测结论。'],
    paper:['0—2分钟：保留预测，抄q=.5/.8/1/1.1完整记录；区分碰体、窗口结束与真实一周。','2—4分钟：从两张图和矢量重构证据；标x右y上，指出开放时F仍非零；补q=.7与严格圆的区别。','4—6分钟：列固定源/球外/无推进等条件；说明有限观察窗不能证明已到无穷远，参考周期不是实测周期。','6—8分钟：算新天体地表两速度（μ=1.28×10¹⁴、R=2×10⁶，km/s）；写算式、单位及适用高度。','8—10分钟：辨7.9近地自由滑行、11.2地表地球逃逸、16.7利用公转与有利方向；地球单源不能证明逃离太阳系。文字仅留痕，不自动评分。']
  });
  const syncLab=INQUIRY.create({...common,id:'ch31-sync',step:2,rate:20000,stage:()=>drawStage('sync'),model:k=>model(k,'sync'),runLabel:'观察本组单颗卫星完整一周',
    control:{label:'k=r/rₛ',unit:'1',min:.1,max:1.6,step:.1,value:.8,digits:1},ready:trials=>[.8,1,1.2,.1].every(v=>trials.some(s=>s.value===v)),
    fixed:fixed+' 只改r=k rₛ，圆初速随r配置；锁定赤道平面、顺行圆轨道和无扰动。绿色经线仅为旋转参考标记，T自转=86164.0905 s固定；rₛ=(μ(T自转/2π)²)^(1/3)。每组只观察各自一周，物理时间不同；时间加速20000倍。本课“同步”专指对地静止（GEO），广义同周期轨道不一定静止。',
    question:'某一时刻恰好对齐绿色经线，就能说卫星对地静止吗？只改半径，怎样用整段记录检查？',
    options:['某时刻角度对齐即可','只比较一天后的同余角度即可','比较全时段连续相对经度并核查轨道条件','球内也可套球外圆轨道周期'],
    trialHint:'必须完整测k=.8/1/1.2/.1。比较连续未折返Δλ=(ω−ω地)t，正为向东漂移，负为向西；各有效组只跑自己一周。',
    columns:['k','r/(km)','本组一周/s','T/T自转','结束Δλ/rad'],tableCaption:'不同组终止物理时间不同；r≤R组只保留几何，其他量为—，参数不会自动修正。',
    result:s=>[s.value,fmt(s.r0/1000),fmt(sample(s,s.end).measuredPeriod),fmt(s.valid?s.period/TSPIN:null),fmt(sample(s,s.end).relativeLongitude)],
    questions:['① 抄.8/1/1.2三组各自一周时间、T/T自转和连续Δλ；与某时刻同余角度对齐有何区别？','② .1组为什么无周期/速度/力？写出GEO还锁定了哪些条件；只有同周期能否推出对地静止？'],
    explanation:'在已锁定赤道/顺行/圆轨道约束下，k=1全时Δλ=0，对地静止；.8向东漂，1.2向西漂。.1在地球实体内，本课无接触球外初态无效，不输出T/v/F/a/K/U。对比必须用连续未折返角，不能把某时刻角度同余当静止。广义同步仅要求同周期，倾斜或偏心轨道不一定对地静止。本课说的同步卫星是GEO。',
    equations:'圆轨道：v=√(μ/r)，T=2π√(r³/μ)，ω=√(μ/r³)；Δλ=(ω−2π/T自转)t（不折返）。GEO条件为赤道、顺行、圆轨道及T=T自转；rₛ=(μ(T自转/2π)²)^(1/3)，约42164.170 km；h约35793.170 km。',
    transfer:{question:'同类球对称中心天体，μ不变，自转周期变为8倍。保持赤道顺行圆且对中心表面静止，轨道半径比与线速度比分别多少？用T∝r^(3/2)、v∝r^(−1/2)计算。',fields:[{label:'新/原半径比',answer:4},{label:'新/原线速度比',answer:.5}],hint:'r比=8^(2/3)，再用v比=1/√(r比)。'},
    predictionPaper:['预测阶段（2分钟）：画卫星与表面经线；先写“持续静止”需要怎样的证据，暂不填写规律答案。'],
    paper:['10—12分钟：保留预测，完整测.8/1/1.2/.1并抄表，各组物理终止时间不同。','12—14分钟：作连续Δλ—t简图；标东正/西负，说明某一时刻角度同余不能证明持续对地静止。','14—16分钟：重构GEO四条件；球内组画几何并将未定义量留空，不能擅自把k调回有效值。','16—18分钟：固定μ，自转周期8倍，计算新旧静止轨道r比和v比，写关系式与步骤。','18—20分钟：说明高轨速度可以小于7.9；在同周期广义同步与GEO之间作条件区分。教师可纸条/举手收集预测；未提供云端全班统计，文字只留痕不评分。']
  });
  function guardStep(i){const n=[launchLab,syncLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}

  function heading(p,title,subtitle){txt(p,title,95,100,undefined,{size:34,weight:650});txt(p,subtitle,95,158,undefined,{size:22,fill:COL.dim});line(p,'M855 185V830',1,COL.faint);}
  function notes(p,rows){rows.forEach((row,i)=>txt(p,row,900,230+55*i,undefined,{size:23,fill:COL.dim}));}
  function intro(m,D){
    const p=panel(0);txt(p,'第31课 · 宇宙航行',110,150,m('title'),{size:43,weight:650});
    txt(p,'改变初速，会留下怎样的轨迹？',130,330,undefined,{size:35,fill:BLUE});
    txt(p,'改变半径，能一直对准地面吗？',130,440,undefined,{size:35,fill:ORAN});
    txt(p,'先写预测和理由，再用两段静音探究检查。',130,585,undefined,{size:29,fill:GRN});
    txt(p,'记录初态、完整过程与模型条件；本页先不公布结论。',130,675,undefined,{size:25,fill:COL.dim});
  }
  function first(m,D){
    const p=panel(0),s=model(Math.SQRT1_2),scale=2e-5,ox=360,oy=450;
    heading(p,'第一宇宙速度：把“近地”说清楚','地球理想球对称；忽略大气、自转与推进；切向自由滑行');
    mk('circle',{cx:ox,cy:oy,r:R*scale,fill:'#e3d4b8',stroke:COL.dim,'stroke-width':1.5},p);
    mk('circle',{cx:ox,cy:oy,r:s.r0*scale,fill:'none',stroke:BLUE,'stroke-width':2},p);
    txt(p,'地球 O',ox-35,oy+10,undefined,{size:23});
    const ball=mk('circle',{cx:0,cy:0,r:5,fill:BLUE},p),vl=path(p,'',{stroke:ORAN,'stroke-width':3}),vh=path(p,'',{stroke:ORAN,fill:ORAN}),fl=path(p,'',{stroke:RED,'stroke-width':3}),fh=path(p,'',{stroke:RED,fill:RED});
    const read=txt(p,'',95,650,undefined,{size:22,fill:BLUE});
    clockRun(t=>{const z=sample(s,Math.min(s.end,t*300)),x=ox+scale*z.x,y=oy-scale*z.y;ball.setAttribute('cx',x);ball.setAttribute('cy',y);setArw(vl,vh,x,y,x+.008*z.vx,y-.008*z.vy,.0001);setArw(fl,fh,x,y,x+.006*z.Fx,y-.006*z.Fy,.0001);read.textContent=`演示r=1.1R；v=${fmt(z.speed/1000)} km/s；t=${fmt(z.t)} s`;},D);
    txt(p,'同源圆运动；x/y同尺20舞台/(10⁶ m)',95,710,undefined,{size:21,fill:COL.dim});
    txt(p,'v×.008；F×.006；加速300倍；非发射全程',95,755,undefined,{size:21,fill:COL.dim});
    notes(p,['近地极限：r≈R，理想切向滑行','μm/R²=mv₁²/R','v₁=√(μ/R)≈7.9 km/s','更高圆轨道速率可以更低','左图 r = 1.1R，留有净空','左图圆速约 7.54 km/s','近地切向速度更低时会触地']);
  }
  function second(m,D){
    const p=panel(0);heading(p,'第二、第三宇宙速度：条件决定门槛','概念条件示意；本页没有太阳逃逸仿真');
    const rows=[['① 近地切向自由滑行','7.9 km/s：近地圆轨道',BLUE],['② 地表附近的地球逃逸','11.2 km/s：地球束缚门槛',RED],['③ 从地球出发的太阳系逃逸','16.7 km/s：有利方向的理想近似',ORAN]];
    rows.forEach(([a,b,c],i)=>{const y=280+175*i;mk('rect',{x:110,y:y-44,width:700,height:133,rx:13,fill:'#f4f1e6',stroke:c,'stroke-width':2},p);txt(p,a,135,y,undefined,{size:27,fill:c});txt(p,b,135,y+51,undefined,{size:25});});
    notes(p,['前两项：球对称、忽略大气/自转','推进关闭后的理想速度语境','11.2是近地门槛，不是任意高度','本实验1.1R：vₑ≈10.66556 km/s','逃逸也仍受地球引力','16.7还利用地球绕日公转','依赖有利发射方向与理想条件','不是朝任意方向达到便可逃逸','地球孤立两体不含太阳引力','不能用它证明脱离太阳系']);
    txt(p,'原旁白的速度范围比较：须固定初位、方向并满足对应模型条件。',110,840,undefined,{size:22,fill:GRN});
  }
  function orbit(m,D){
    const view=drawStage('sync'),s=model(1,'sync');
    notes(S.panel,['本课同步卫星＝对地静止（GEO）','赤道面、顺行、圆轨道、无扰动','T=T自转，才在本约束下静止','周期同为86164.0905 s','rₛ≈42164.170 km，从地心量','h≈35793.170 km，从地表量','广义同步只要求同周期','倾斜/偏心时可不对地静止','圆轨道：r增大，v减小，T增大','左图单颗卫星；不同组一周时长不同']);
    clockRun(t=>view.render(s,Math.min(s.end,t*20000),true,true),D);
  }
  function weightless(m,D){
    const p=panel(0),s=model(Math.SQRT1_2),scale=2e-5,ox=360,oy=440;
    heading(p,'失重：人和舱一起自由加速','同点共加速理想化：忽略舱内引力梯度、阻力、推进和相互扰动');
    mk('circle',{cx:ox,cy:oy,r:R*scale,fill:'#e3d4b8',stroke:COL.dim,'stroke-width':1.5},p);
    mk('circle',{cx:ox,cy:oy,r:s.r0*scale,fill:'none',stroke:BLUE,'stroke-width':2},p);txt(p,'地球 O',ox-35,oy+10,undefined,{size:23});
    const cabin=mk('rect',{x:0,y:0,width:24,height:20,rx:4,fill:'none',stroke:BLUE,'stroke-width':2},p),person=mk('circle',{cx:0,cy:0,r:4,fill:ORAN},p);
    const fl=path(p,'',{stroke:RED,'stroke-width':3}),fh=path(p,'',{stroke:RED,fill:RED});
    const read=txt(p,'',95,690,undefined,{size:23,fill:RED});
    clockRun(t=>{const z=sample(s,Math.min(s.end,t*300)),x=ox+scale*z.x,y=oy-scale*z.y;cabin.setAttribute('x',x-12);cabin.setAttribute('y',y-10);person.setAttribute('cx',x);person.setAttribute('cy',y);setArw(fl,fh,x,y,x+.006*z.Fx,y-.006*z.Fy,.0001);read.textContent=`1000 kg舱的|F_g|=${fmt(Math.hypot(z.Fx,z.Fy))} N ＞ 0`;},D);
    txt(p,'舱/人图标为放大示意，同点近似不表示实际尺寸',95,750,undefined,{size:22,fill:COL.dim});
    txt(p,'几何20舞台/(10⁶ m)；舱力×.006；时间加速300倍',95,800,undefined,{size:21,fill:COL.dim});
    notes(p,['地球引力仍使舱和人共同加速','a人≈a舱≈μ/r²，指向地心','自由漂浮时：支持力N≈0','但F_g>0；“失重”非引力消失','向心力是合力的作用效果','不添加另一个“向心力”','红箭为舱所受地球引力','人也受引力，但质量不同力不同','左图同点质点理想化、非舱内细节']);
  }
  function conditions(m,D){
    const p=panel(0);heading(p,'四点速查：先补条件再用结论','近地理想速度、圆轨道关系与失重判据');
    const rows=[['① 7.9：近地理想切向圆速度','忽略大气/自转/推进；高轨可更慢'],['② 11.2 / 16.7：分别核查条件','近地地球逃逸 / 利用公转且有利方向'],['③ 高轨低速长周期：同中心圆轨道','GEO还须赤道、顺行、圆且同周期'],['④ 失重：支持力N≈0','同点共加速近似下，地球引力仍在']];
    rows.forEach(([a,b],i)=>{txt(p,a,110,270+145*i,undefined,{size:25,fill:[BLUE,RED,ORAN,GRN][i]});txt(p,b,110,315+145*i,undefined,{size:21,fill:COL.dim});});
    notes(p,['7.9不是任意高度门槛','不是发射全程瞬时最低速度','11.2不是任何高度都适用','16.7不是地球单源实验的结论','同步在本课专指GEO','广义同周期不必定对地静止','本课圆轨道严格球外r>R','文字仅留痕，不自动评分','未提供云端全班统计']);
  }

  return {model,sample,times,csv,launchLab,syncLab,guardStep,intro,first,second,orbit,weightless,conditions};
})();
