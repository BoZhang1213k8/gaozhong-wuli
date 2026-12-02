/* Ideal Newtonian homogeneous spheres. SI units. No post-collision propagation.
   The tunnel is a mathematical idealization: removed mass/drag/deformation ignored. */
'use strict';
const C29LAB = (() => {
  const GRAVITY=6.67e-11, BIG=4e9, SMALL=1e9;
  function fall(r0,mu,t){
    const scale=Math.sqrt(r0*r0*r0/(2*mu)),value=t/scale;
    let lo=0,hi=Math.PI/2;
    for(let i=0;i<65;i++){const q=(lo+hi)/2;if(q+Math.sin(q)*Math.cos(q)<value)lo=q;else hi=q;}
    const eta=t===0?0:(lo+hi)/2,r=r0*Math.cos(eta)**2;
    return {r,v:t===0?0:-Math.sqrt(2*mu/r0)*Math.tan(eta)};
  }
  function hitTime(r0,r,mu){const eta=Math.acos(Math.sqrt(r/r0));return Math.sqrt(r0**3/(2*mu))*(eta+Math.sin(eta)*Math.cos(eta));}
  function model(value,mode='pair'){
    if(mode==='pair'){
      const d0=+value,mu=GRAVITY*(BIG+SMALL),contact=.6,impactTime=hitTime(d0,contact,mu),end=Math.min(2,impactTime);
      return {value:d0,mode,d0,mu,M:BIG,m:SMALL,Gconst:GRAVITY,RA:.4,RB:.2,contact,impactTime,window:2,end,energy:-GRAVITY*BIG*SMALL/d0};
    }
    const r0=+value,R=1,mu=GRAVITY*BIG,m=.1,omega=Math.sqrt(mu/R**3),entryTime=r0>R?hitTime(r0,R,mu):0;
    const entrySpeed=r0>R?-Math.sqrt(2*mu*(1/R-1/r0)):0;
    const centerTime=r0===0?null:entryTime+Math.atan2(omega*(r0>R?R:r0),-entrySpeed)/omega;
    const U=r0>=R?-mu*m/r0:mu*m*(r0*r0-3*R*R)/(2*R**3);
    return {value:r0,mode,r0,R,mu,M:BIG,m,Gconst:GRAVITY,omega,entryTime,entrySpeed,centerTime,end:4,window:4,energy:U};
  }
  function sample(s,time){
    const t=Math.max(0,Math.min(s.end,time));
    if(s.mode==='pair'){
      const q=fall(s.d0,s.mu,t),d=q.r,relativeV=q.v,F=s.Gconst*s.M*s.m/(d*d),ratioA=s.m/(s.M+s.m),ratioB=s.M/(s.M+s.m);
      const xA=-ratioA*d,xB=ratioB*d,vA=-ratioA*relativeV,vB=ratioB*relativeV,aA=F/s.M,aB=-F/s.m,K=.5*s.M*vA*vA+.5*s.m*vB*vB,U=-s.Gconst*s.M*s.m/d;
      return {t,xA,xB,vA,vB,aA,aB,FA:F,FB:-F,F,d,surfaceGap:d-s.contact,relativeV,relativeA:-s.mu/(d*d),K,U,phase:t>=s.impactTime-1e-10?'pre-contact':'separate'};
    }
    let x,v;
    if(s.r0>s.R&&t<s.entryTime){const q=fall(s.r0,s.mu,t);x=q.r;v=q.v;}
    else{const tau=t-s.entryTime,a=s.r0>s.R?s.R:s.r0;x=a*Math.cos(s.omega*tau)+s.entrySpeed/s.omega*Math.sin(s.omega*tau);v=-a*s.omega*Math.sin(s.omega*tau)+s.entrySpeed*Math.cos(s.omega*tau);}
    if(s.r0===0){x=0;v=0;}
    if(t===s.centerTime)x=0;
    const r=Math.abs(x),a=r>=s.R?-s.mu*x/(r*r*r):-s.mu*x/s.R**3,F=s.m*a,U=r>=s.R?-s.mu*s.m/r:s.mu*s.m*(x*x-3*s.R*s.R)/(2*s.R**3),K=.5*s.m*v*v;
    return {t,x,v,a,F,r,surfaceHeight:r-s.R,pointModelApplicable:r>=s.R,pointMassForce:r>0?-s.mu*s.m*x/r**3:null,K,U,phase:s.r0===0?'center-rest':r===0?'center-crossing':r>=s.R?'outside':'inside'};
  }
  function times(s){
    if(s.end===0)return [{t:0,kind:'pre-contact'}];
    const rows=Array.from({length:41},(_,i)=>({t:i===40?s.end:s.end*i/40,kind:i===40?(s.mode==='pair'&&s.impactTime<=s.window?'pre-contact':'window-end'):'equal-time'}));
    if(s.mode==='tunnel')for(const [t,kind] of [[s.entryTime,'surface-entry'],[s.centerTime,'center-crossing']]){
      if(t===null||t<=0||t>s.end)continue;const row=rows.find(q=>Math.abs(q.t-t)<1e-10);if(row)row.kind=kind;else rows.push({t,kind});
    }
    return rows.sort((a,b)=>a.t-b.t);
  }
  function csv(trials){
    const headers=['trial','mode','control_value','t_s','sample_kind','phase','x_A_or_probe_m','x_B_m','v_A_or_probe_m_s','v_B_m_s','a_A_or_probe_m_s2','a_B_m_s2','F_A_or_probe_N','F_B_N','center_distance_m','surface_gap_or_height_m','K_J','U_J','mass_source_kg','mass_other_kg','G_m3_kg_s2','radius_A_or_source_m','radius_B_m','initial_center_distance_m','point_center_model_applicable'];
    const rows=[];trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t),pair=s.mode==='pair',f=x=>Number.isFinite(x)?x.toPrecision(13):'';rows.push([i+1,s.mode,s.value,f(z.t),q.kind,z.phase,...(pair?[z.xA,z.xB,z.vA,z.vB,z.aA,z.aB,z.FA,z.FB,z.d,z.surfaceGap,z.K,z.U]:[z.x,null,z.v,null,z.a,null,z.F,null,z.r,z.surfaceHeight,z.K,z.U]).map(f),s.M,s.m,s.Gconst,pair?s.RA:s.R,pair?s.RB:'',pair?s.d0:s.r0,pair?1:z.pointModelApplicable?1:0]);}));return {headers,rows};
  }
  const teacher={hidden:false,locked:false,vectors:true},fmt=x=>x===0?'0':x.toPrecision(5);
  const phases={'pre-contact':'首次表面接触前；不模拟碰撞',separate:'两球自由相互靠近',outside:'质点在球外',inside:'质点在理想细隧道内','center-rest':'零初位：静置球心','center-crossing':'穿过球心：力为0但速度不为0'};
  function drawStage(mode){
    const pair=mode==='pair',p=panel(0),ox=pair?300:360,oy=400,scale=120;
    Object.assign(p.dataset,{lab:'ch29',mode});
    txt(p,pair?'两球互相吸引：谁受力大，谁动得更快？':'球外公式能一直套到球心吗？',95,95,undefined,{size:30,weight:650});
    txt(p,pair?'理想均匀刚性球 A：4×10⁹ kg / .4 m；B：1×10⁹ kg / .2 m':'理想均匀球 M=4×10⁹ kg、R=1 m；试探质点 .1 kg',95,140,undefined,{size:20,fill:COL.dim});
    txt(p,pair?'无外力/形变，从静止释放；G=6.67×10⁻¹¹，米尺度教学构造':'径向真空细隧道；忽略挖洞质量/阻力/形变，源球固定',95,175,undefined,{size:20,fill:COL.dim});
    const status=txt(p,'',95,211,undefined,{size:20,fill:COL.dim});
    txt(p,pair?'只改初始球心距 d₀；两球不穿透，接触前停止':'只改初始球心距 r₀；初速度0；不是实际地球密度模型',95,245,undefined,{size:20,fill:COL.dim});
    let bodyA,bodyB,probe,labelA,labelB,trail;
    if(pair){
      bodyA=spot(p,ox,oy,.4*scale,'#eddbba');bodyB=spot(p,ox,oy,.2*scale,'#cbdcef');put(bodyA,{s:1,o:1});put(bodyB,{s:1,o:1});bodyA.dataset.role='body-A';bodyB.dataset.role='body-B';
      labelA=txt(p,'A',ox,470,undefined,{size:23,anchor:'middle'});labelB=txt(p,'B',ox,470,undefined,{size:23,anchor:'middle'});labelA.dataset.role='label-A';labelB.dataset.role='label-B';
      mk('circle',{cx:ox,cy:oy,r:3,fill:COL.dim},p);txt(p,'质心O',95,445,undefined,{size:19,fill:COL.dim});
    }else{
      mk('circle',{cx:ox,cy:oy,r:scale,fill:'#efe9d9','fill-opacity':.5,stroke:COL.dim,'stroke-width':3},p);
      line(p,`M95 ${oy}H735`,2,COL.faint);txt(p,'O',ox,oy+36,undefined,{size:20,anchor:'middle',fill:COL.dim});
      trail=path(p,'',{stroke:BLUE,'stroke-width':3});probe=spot(p,ox,oy,6,BLUE);put(probe,{s:1,o:1});probe.dataset.role='probe';
    }
    const vectors=G(p);
    function vec(color,role){const a=path(vectors,'',{stroke:color,'stroke-width':3}),b=path(vectors,'',{stroke:color,fill:color});b.dataset.role=role;return [a,b];}
    const va=vec(ORAN,'velocity-A'),vb=pair?vec(ORAN,'velocity-B'):null,fa=vec(RED,'force-A'),fb=pair?vec(RED,'force-B'):null,aa=vec(GRN,'acceleration-A'),ab=pair?vec(GRN,'acceleration-B'):null;
    if(pair){txt(vectors,'v_A平移',95,300,undefined,{size:20,fill:ORAN});txt(vectors,'v_B平移',95,520,undefined,{size:20,fill:ORAN});txt(vectors,'a_A平移',625,315,undefined,{size:19,fill:GRN});txt(vectors,'a_B平移',625,435,undefined,{size:19,fill:GRN});}
    else txt(vectors,'a平移示意；不是另一个力',555,300,undefined,{size:19,fill:GRN});
    const read=txt(p,'',95,550,undefined,{size:19,fill:COL.dim}),read2=txt(p,'',95,580,undefined,{size:19,fill:COL.dim});
    txt(p,pair?'F×6e−8，上下错开16；v×200上/下平移；a×100另原点':'F×2500上移16；v×150；a×200另原点；几何120/m',95,614,undefined,{size:18,fill:COL.dim});
    read.dataset.role='coordinate-read';read2.dataset.role='force-read';
    const energy=G(p);txt(energy,pair?'能量 / (10⁸ J)；U∞=0；条长20舞台/(10⁸J)':'K/U以无穷远U=0；条长2500舞台/J（可选读图）',95,650,undefined,{size:18,fill:COL.dim});
    const energyRead=txt(energy,'',95,684,undefined,{size:17,fill:COL.dim});line(energy,'M650 630V700',1.5,COL.dim);txt(energy,'0',650,625,undefined,{size:16,anchor:'middle',fill:COL.dim});txt(energy,'K',520,650,undefined,{size:18,fill:ORAN});txt(energy,'U',520,684,undefined,{size:18,fill:BLUE});
    const kbar=mk('rect',{x:650,y:639,width:0,height:12,fill:ORAN},energy),ubar=mk('rect',{x:650,y:673,width:0,height:12,fill:BLUE},energy);kbar.dataset.role='K-bar';ubar.dataset.role='U-bar';
    const plots=[{x:145,key:pair?'vB':'v',unit:1,max:1,signed:true,label:pair?'v_B / (m/s)，右正':'v / (m/s)，右正',color:ORAN},{x:510,key:pair?'FA':'F',unit:pair?1e8:1,max:pair?8:.03,signed:!pair,label:pair?'F_A / (10⁸ N)，向右':'F / N，向右为正',color:RED}];
    plots.forEach(c=>{c.py=v=>c.signed?795-40*v/c.unit/c.max:835-80*v/c.unit/c.max;
      arw(p,c.x,835,c.x+252,835,COL.dim,2);arw(p,c.x,835,c.x,748,COL.dim,2);txt(p,c.label,c.x-20,720,undefined,{size:20,fill:c.color});
      for(const v of c.signed?[-c.max,0,c.max]:[c.max/2,c.max])txt(p,String(v),c.x-12,c.py(v*c.unit)+5,undefined,{size:16,anchor:'end',fill:COL.dim});
      if(c.signed)line(p,`M${c.x} 795H${c.x+240}`,1,COL.faint,{'stroke-dasharray':'4 5'});
      c.ticks=[0,.5,1].map(q=>txt(p,'',c.x+q*240,872,undefined,{size:16,anchor:'middle',fill:COL.dim}));txt(p,'t/s',c.x+292,872,undefined,{size:17,fill:COL.dim});c.path=path(p,'',{stroke:c.color,'stroke-width':3});c.path.dataset.plot=c.key;
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,t),ts=launched?Array.from({length:201},(_,i)=>z.t*i/200):[];
      if(launched&&s.mode==='tunnel')for(const event of [s.entryTime,s.centerTime])if(event!==null&&event>0&&event<z.t)ts.push(event);
      ts.sort((a,b)=>a-b);const qs=ts.map(t=>sample(s,t));
      if(pair){
        const xa=ox+scale*z.xA,xb=ox+scale*z.xB;put(bodyA,{x:xa,y:oy});put(bodyB,{x:xb,y:oy});put(labelA,{x:xa});put(labelB,{x:xb});
        setArw(...va,xa,300,xa+200*z.vA,300,.0001);setArw(...vb,xb,520,xb+200*z.vB,520,.0001);
        setArw(...fa,xa,oy-16,xa+6e-8*z.FA,oy-16,.0001);setArw(...fb,xb,oy+16,xb+6e-8*z.FB,oy+16,.0001);
        setArw(...aa,740,345,740+100*z.aA,345,.0001);setArw(...ab,740,465,740+100*z.aB,465,.0001);
        read2.textContent=launched?`两力各${fmt(z.F/1e8)}×10⁸ N（方向相反）`:'';
        read.textContent=launched?`球心距=${fmt(z.d)} m；表面隙=${Math.abs(z.surfaceGap)<1e-12?'0':fmt(z.surfaceGap)} m`:'释放前：先判断力、加速度与初始球心距离的因果';
      }else{
        const x=ox+scale*z.x;put(probe,{x,y:oy});trail.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${ox+scale*q.x} ${oy}`).join(''));
        setArw(...va,x,oy,x+150*z.v,oy,.0001);setArw(...fa,x,oy-16,x+2500*z.F,oy-16,.0001);setArw(...aa,740,430,740+200*z.a,430,.0001);
        read2.textContent=launched?`实际F=${fmt(z.F)} N；a=${fmt(z.a)} m/s²`:'';
        read.textContent=launched?`x=${fmt(z.x)} m；r=${fmt(z.r)} m`:'释放前：球外结论能直接外推到球心吗？先写理由';
      }
      vectors.style.visibility=launched&&showVectors?'visible':'hidden';status.textContent=launched?`t=${fmt(z.t)} s；${phases[z.phase]}`:'先预测，再释放，回看不算新增实测';
      const eunit=pair?1e8:1,escale=pair?2e-7:2500;energy.style.visibility=launched?'visible':'hidden';energyRead.textContent=`K=${(z.K/eunit).toPrecision(4)}；U=${(z.U/eunit).toPrecision(4)}；E=${((z.K+z.U)/eunit).toPrecision(4)}`;
      kbar.setAttribute('width',z.K*escale);ubar.setAttribute('x',650+Math.min(0,z.U)*escale);ubar.setAttribute('width',Math.abs(z.U)*escale);
      plots.forEach(c=>{const px=t=>c.x+240*t/Math.max(s.end,1e-12);c.path.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${px(q.t)} ${c.py(q[c.key])}`).join(''));c.ticks.forEach((e,i)=>e.textContent=fmt(s.end*i/2));});
      Object.assign(p.dataset,{time:z.t,phase:z.phase,energyK:z.K,energyU:z.U,coordinate:pair?z.d:z.x,force:pair?z.F:z.F});
    }
    render(model(pair?1.2:.5,mode),0,false,false);return {render};
  }
  const common={teacher,title:'第29课 万有引力定律',csv,
    columns:['初始距/m','初态|F|/N','终态t/s','终态距/m','终态'],
    tableCaption:'初态力与完整观测终态分列；回看不改表，别用终态力比较初始距离的平方反比。',
    result:s=>{const a=sample(s,0),z=sample(s,s.end);return [s.value,(s.mode==='pair'?a.F:Math.abs(a.F)).toExponential(5),fmt(s.end),fmt(s.mode==='pair'?z.d:z.r),phases[z.phase]];},
    readout:(s,t)=>{const z=sample(s,t);return s.mode==='pair'?`t=${fmt(z.t)} s；xA=${fmt(z.xA)}、xB=${fmt(z.xB)} m；vA=${fmt(z.vA)}、vB=${fmt(z.vB)} m/s；aA=${fmt(z.aA)}、aB=${fmt(z.aB)} m/s²；FA=${z.FA.toExponential(5)}、FB=${z.FB.toExponential(5)} N`:`t=${fmt(z.t)} s；x=${fmt(z.x)}、r=${fmt(z.r)} m；v=${fmt(z.v)} m/s；a=${fmt(z.a)} m/s²；F=${fmt(z.F)} N；球外全部M的质点等效${z.pointModelApplicable?'适用':'不适用'}`;}
  };
  const pairLab=INQUIRY.create({...common,id:'ch29-pair',step:1,rate:.8,stage:()=>drawStage('pair'),model:d=>model(d,'pair'),
    control:{label:'初始球心距离 d₀',unit:'m',min:.7,max:3,step:.1,value:1.2},ready:trials=>[1.2,2.4,.8].every(v=>trials.some(s=>Math.abs(s.value-v)<1e-9)),
    fixed:'理想均匀刚性球A：4×10⁹ kg、半径.4 m；B：1×10⁹ kg、半径.2 m，G=6.67×10⁻¹¹。宏大质量/米尺度为教学构造，非普通材料实验。初始均静止、质心静止，无外力/形变/自转/阻力，仅改球心距离。观测2 s或首次表面接触前，不模拟碰撞。',
    question:'初始球心距翻倍，引力减半吗？质量大的A是否受到更大的引力、动得更快？',options:['力减半，而且A受力更大','力为1/4，两球力相等，但B加速度更大','力为1/4，因此两球运动完全相同','距离只改动画位置，不改真实力'],
    trialHint:'必须完整测d₀=1.2、2.4、.8 m；回看t=0比较初态力，再看同组两力和运动；.8组止于接触前。',
    questions:['① 1.2与2.4的初态力比是多少？同一组FA/FB与aA/aB能否用同一个比值概括？','② .8组终点表示什么？若继续把两均匀球当互不接触的质点而穿透，缺了什么物理过程？'],
    explanation:'距离翻倍时初态引力为1/4，不是1/2。每组两球实际引力始终等大反向，分别作用于A/B；B质量小，加速度大小是A的4倍，从静止到同一时刻速度大小也是4倍。靠近中距离会变、力会变，不能用不同组的终态力替代初态比较。.8组已到首次表面接触前，不擅算碰撞或穿透后运动。',
    equations:'两质点或互不重叠均匀球：|FA|=|FB|=G M m/d²，方向相反；aA=F/M、|aB|=F/m。质量不同影响加速度，不改变两力相等的关系。d是球心距，不是表面间隙。',
    transfer:{question:'新情境：一质点质量变为3倍，中心距变为2倍，求F新/F旧；另两球M:m=5:1，同一时刻求|a小|/|a大|。',fields:[{label:'F新/F旧',answer:.75},{label:'|a小|/|a大|',answer:5}],hint:'先分别比较质量乘积和中心距平方；两球力相等，再用各自质量算加速度比。'},
    predictionPaper:['用30秒预测：初始球心距1.2→2.4 m，引力变成多少？同组两球谁受力大、谁加速度大？画图并写理由。'],
    paper:['先预测，再完整测1.2/2.4/.8，记录初态力、两球力方向和接触前终点；写改错。','画两球各自受力；说明作用反作用不在同一物体上，等力不等于等加速度。','写F=GMm/d²和d=表面隙+RA+RB；只以t=0的有效数据拟合F₀—1/d₀²。','说明.8组止于首次表面接触前，未模拟什么；不能继续穿透或自动改初始参数。','迁移：一质量×3、中心距×2，求F倍数；M:m=5:1求加速度比。补条件、方程、单位、步骤与改错陈述。']
  });
  const tunnelLab=INQUIRY.create({...common,id:'ch29-tunnel',step:2,rate:1.5,stage:()=>drawStage('tunnel'),model:r=>model(r,'tunnel'),
    control:{label:'初始球心距离 r₀',unit:'m',min:0,max:2.5,step:.25,value:.5,digits:2},ready:trials=>[.5,2,1,0].every(v=>trials.some(s=>s.value===v)),
    fixed:'理想均匀球M=4×10⁹ kg、R=1 m，中心固定，.1 kg试探质点反作用忽略。理想径向真空细隧道，忽略挖洞移除质量/接触摩擦/阻力/源球形变。非真实地球密度模型。仅改r₀、初速度0，观测4 s；球内分布由程序计算，不要求推导球内公式/势能/简谐解。',
    question:'把球外全部质量等效到球心的公式，一直套到球心会怎样？实际球心引力也会无限大吗？',options:['球外公式处处适用，球心力无限大','球心实际力为0，但内部不能仍套全部M/r²','球心速度一定等于0，所以力为0','到了球面引力突然消失'],
    trialHint:'必须完整测r₀=.5、2、1、0；可加测1.25看穿球面前后；.5看穿中心，0看静置中心。',
    questions:['① .5与2的初态实际力，及1/0两组说明了球外等效的什么适用范围？不能把哪种公式外推？','② 穿过球心时F=0，速度是否也为0？负x后引力朝哪边？与r₀=0从静止开始有什么不同？'],
    explanation:'均匀球外可等效为球心质点，内部必须考虑质量分布，不能仍用全部M/r²，球心实际场为0而非无穷大。理想隧道内的质点可以带速度穿过球心；零瞬时力不等于零速度。r₀=0从静止开始才严格留在球心。进入负x侧后引力向右指向中心。这里失效的是球外全部质量点化的前提，不是万有引力定律本身。',
    equations:'必经球外：r=R+h，g=GM/r²，F=mg；仅在球外/表面、球对称和忽略自转等条件下使用。球内只依据方向/数据判断全部M的球心质点等效不适用，不要求推导球内分布公式。',
    transfer:{question:'球外新情境：均匀球地表g₀=8 m/s²，R=2 m，物体质量.5 kg；位于高度h=2 m，求当地g及引力。',fields:[{label:'当地g / (m/s²)',answer:2},{label:'引力大小 / N',answer:1}],hint:'球心距是R+h=2R，不是h；先用g/g₀=R²/(R+h)²，再F=mg。'},
    predictionPaper:['用30秒预测：球外全部M/r²能直接套到球内/球心吗？球心实际力与速度分别可能怎样？先写理由，不先看结论。'],
    paper:['先预测，再完整测.5/2/1/0；记录初态力及球面/中心前后方向，写原判断如何修正。','在球外图标R、h、r，写r=R+h和F=GMm/r²适用条件；不能漏R。','根据模型数据辨球心瞬时F0与v非0、初始静置球心的区别；负侧箭头仍指向中心。','说明均匀球/理想细隧道/忽略挖洞质量/源球固定等简化，模型数据不是地球实测；球内公式推导非必经。','迁移：R=2、g地表8、m=.5、h=2，求当地g和F。写条件、方程、代入、单位与改错；球外/球内数据分域，不把中心无穷大当实测值。']
  });
  function guardStep(i){const n=[pairLab,tunnelLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function comparison(m,D){
    const p=panel(0);p.dataset.comparison='ch29';txt(p,'释放瞬间对比：质量不变，球心距翻倍',95,100,undefined,{size:35,weight:650});
    txt(p,'A：4×10⁹ kg / .4 m；B：1×10⁹ kg / .2 m；G=6.67×10⁻¹¹；两组均静止',95,150,undefined,{size:23,fill:COL.dim});
    for(const [d,y] of [[1.2,330],[2.4,590]]){
      const s=model(d),z=sample(s,0),xA=260,xB=xA+120*d;
      mk('circle',{cx:xA,cy:y,r:48,fill:'#eddbba',stroke:INK,'stroke-width':2},p);mk('circle',{cx:xB,cy:y,r:24,fill:'#cbdcef',stroke:INK,'stroke-width':2},p);
      txt(p,'A',xA,y+78,undefined,{size:23,anchor:'middle'});txt(p,'B',xB,y+78,undefined,{size:23,anchor:'middle'});
      arw(p,xA,y-16,xA+2e-7*z.FA,y-16,RED,3);arw(p,xB,y+16,xB+2e-7*z.FB,y+16,RED,3);
      txt(p,`d=${fmt(d)} m；两力各${fmt(z.F/1e8)}×10⁸ N`,130,y-95,undefined,{size:25});
    }
    txt(p,'两组比较：F₂/F₁=1/4；同组两力始终等大反向',95,785,undefined,{size:28,fill:RED});
    txt(p,'几何同尺120/m；力箭2e−7舞台/N，上下错开16；这是初态快照，不是自由移动动画',95,840,undefined,{size:21,fill:COL.dim});
    const x=950,y=680,w=450;arw(p,x,y,x+w+15,y,COL.dim,2);arw(p,x,y,x,250,COL.dim,2);txt(p,'d/m',x+w+25,y+30,undefined,{size:21});txt(p,'F/(10⁸N)',x-35,230,undefined,{size:23,fill:RED});
    const px=d=>x+(d-.6)/2.4*w,py=f=>y-f/1e8*50;const d=Array.from({length:401},(_,i)=>{const r=.6+2.4*i/400,F=GRAVITY*BIG*SMALL/(r*r);return `${i?'L':'M'}${px(r)} ${py(F)}`;}).join('');const graph=path(p,d,{stroke:RED,'stroke-width':3});graph.dataset.plot='inverse';
    for(const r of [.6,1.2,2.4,3])txt(p,String(r),px(r),y+30,undefined,{size:18,anchor:'middle',fill:COL.dim});
    for(const f of [2,4,6,8])txt(p,String(f),x-12,py(f*1e8)+5,undefined,{size:18,anchor:'end',fill:COL.dim});
    for(const r of [1.2,2.4])mk('circle',{cx:px(r),cy:py(GRAVITY*BIG*SMALL/r**2),r:5,fill:BLUE},p);
  }
  function outside(m,D){
    const p=panel(0);p.dataset.outside='ch29';const s=model(2,'tunnel'),z=sample(s,0),ox=400,oy=430,scale=120,x=ox+scale*z.x;
    txt(p,'球外瞬时：r=R+h，不是表面高度h',95,100,undefined,{size:36,weight:650});txt(p,'理想均匀源球 M=4×10⁹ kg、R=1 m；试探质量.1 kg，源球反作用忽略',95,155,undefined,{size:23,fill:COL.dim});
    mk('circle',{cx:ox,cy:oy,r:scale,fill:'#efe9d9',stroke:INK,'stroke-width':3},p);txt(p,'O',ox,oy+10,undefined,{size:24,anchor:'middle'});mk('circle',{cx:x,cy:oy,r:7,fill:BLUE},p);arw(p,x,oy,x+9000*z.F,oy,RED,4);
    txt(p,'引力指向球心',x-30,oy-65,undefined,{size:24,fill:RED});
    line(p,`M${ox} 615H${ox+scale}M${ox+scale} 615H${x}`,2,COL.dim);for(const q of [ox,ox+scale,x])line(p,`M${q} 605V625`,2,COL.dim);
    txt(p,'R=1 m',ox+scale/2,655,undefined,{size:24,anchor:'middle'});txt(p,'h=1 m',ox+scale*1.5,655,undefined,{size:24,anchor:'middle'});line(p,`M${ox} 705H${x}`,2,BLUE);txt(p,'r=R+h=2 m',ox+scale,750,undefined,{size:27,anchor:'middle',fill:BLUE});
    txt(p,'球外/表面：F=GMm/r²，g=GM/r²',850,300,undefined,{size:29,fill:RED});txt(p,`本图g=${fmt(Math.abs(z.a))} m/s²；F=${Math.abs(z.F).toFixed(5)} N`,850,380,undefined,{size:27});
    txt(p,'地球近似球对称；求重力时忽略自转/地形等影响',850,480,undefined,{size:23,fill:COL.dim});txt(p,'不能将球外全部M的等效强行延伸到球内',850,535,undefined,{size:23,fill:COL.dim});txt(p,'本图教学参数不是实际地球质量/半径',850,590,undefined,{size:23,fill:COL.dim});txt(p,'同尺120舞台/m；力箭9000舞台/N；只画释放瞬间',95,830,undefined,{size:22,fill:COL.dim});
  }

  return {model,sample,times,csv,pairLab,tunnelLab,guardStep,comparison,outside};
})();
