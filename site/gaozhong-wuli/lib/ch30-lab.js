/* SI Newtonian circular models. Height: fixed-source test-body approximation.
   Binary: two moving homogeneous nonoverlapping spheres about their barycentre. */
'use strict';
const C30LAB = (() => {
  const GRAVITY=6.67e-11,BIG=6e24;
  function model(value,mode='height'){
    const M=BIG,m=mode==='height'?1000:BIG*+value,Gconst=GRAVITY;
    const R=mode==='height'?6e6:4e6,RB=mode==='height'?0:2e6,h=mode==='height'?+value*1e6:null,d=mode==='height'?R+h:1.2e7;
    const valid=mode==='height'?h>0:d>R+RB,mu=Gconst*(mode==='height'?M:M+m),omega=valid?Math.sqrt(mu/d**3):null,T=valid?2*Math.PI/omega:null;
    return {value:+value,mode,M,m,Gconst,R,RB,h,d,valid,mu,omega,T,end:valid?T:0,q:mode==='height'?m/M:+value,
      radiusA:mode==='height'?0:d*m/(M+m),radiusB:mode==='height'?d:d*M/(M+m),
      inferredM:valid?4*Math.PI**2*d**3/(Gconst*T*T):null,wrongHeightM:valid&&mode==='height'?4*Math.PI**2*h**3/(Gconst*T*T):null,
      energy:valid?-Gconst*M*m/(2*d):null,phase:valid?'circular':h===0?'initial-contact':'initial-overlap'};
  }
  function sample(s,time){
    const t=Math.max(0,Math.min(s.end,time));
    if(!s.valid)return {t,xA:0,yA:0,xB:s.d,yB:0,vxA:null,vyA:null,vxB:null,vyB:null,axA:null,ayA:null,axB:null,ayB:null,FxA:null,FyA:null,FxB:null,FyB:null,K:null,U:null,phase:s.phase};
    const theta=t===s.T?0:s.omega*t,c=Math.cos(theta),n=Math.sin(theta),rA=s.radiusA,rB=s.radiusB,F=s.Gconst*s.M*s.m/s.d**2;
    const xA=-rA*c,yA=-rA*n,xB=rB*c,yB=rB*n,vxA=rA*s.omega*n,vyA=-rA*s.omega*c,vxB=-rB*s.omega*n,vyB=rB*s.omega*c;
    const axA=-(s.omega**2)*xA,ayA=-(s.omega**2)*yA,axB=-(s.omega**2)*xB,ayB=-(s.omega**2)*yB;
    return {t,xA,yA,xB,yB,vxA,vyA,vxB,vyB,axA,ayA,axB,ayB,FxA:s.mode==='height'?null:F*c,FyA:s.mode==='height'?null:F*n,FxB:-F*c,FyB:-F*n,
      K:.5*s.M*(vxA*vxA+vyA*vyA)+.5*s.m*(vxB*vxB+vyB*vyB),U:-s.Gconst*s.M*s.m/s.d,phase:t===s.T?'one-period':'circular'};
  }
  function times(s){return s.valid?Array.from({length:41},(_,i)=>({t:i===40?s.end:s.end*i/40,kind:i===40?'one-period':'equal-time'})):[{t:0,kind:s.phase}];}
  function csv(trials){
    const headers=['trial','mode','control_value','t_s','sample_kind','phase','x_A_m','y_A_up_m','x_B_m','y_B_up_m','vx_A_m_s','vy_A_up_m_s','vx_B_m_s','vy_B_up_m_s','ax_A_m_s2','ay_A_up_m_s2','ax_B_m_s2','ay_B_up_m_s2','F_A_x_N','F_A_y_up_N','F_B_x_N','F_B_y_up_N','K_J','U_J','mass_A_kg','mass_B_kg','G_m3_kg_s2','radius_A_m','radius_B_m','center_distance_m','surface_height_m','mass_ratio_q','true_period_s','candidate_M_kg','wrong_height_candidate_M_kg','noncontact_circular_valid','fixed_source_approximation'];
    const rows=[];trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t),f=x=>Number.isFinite(x)?x.toPrecision(13):'';rows.push([i+1,s.mode,s.value,f(z.t),q.kind,z.phase,...[z.xA,z.yA,z.xB,z.yB,z.vxA,z.vyA,z.vxB,z.vyB,z.axA,z.ayA,z.axB,z.ayB,z.FxA,z.FyA,z.FxB,z.FyB,z.K,z.U,s.M,s.m,s.Gconst,s.R,s.RB,s.d,s.h,s.q,s.T,s.inferredM,s.wrongHeightM].map(f),s.valid?1:0,s.mode==='height'?1:0]);}));return {headers,rows};
  }
  const teacher={hidden:false,locked:false,vectors:true},fmt=x=>x===null?'—':x===0?'0':x.toPrecision(5);
  const phases={circular:'球外无接触圆周运动','one-period':'完整一周回到初态','initial-contact':'初态已接触：本课无接触模型停止','initial-overlap':'初态在球内：不套球外圆轨道'};
  function drawStage(mode){
    const height=mode==='height',p=panel(0),ox=365,oy=410,scale=6e-6;
    Object.assign(p.dataset,{lab:'ch30',mode});
    txt(p,height?'同一天体会被“称”出不同质量吗？':'环绕体很重，中心还能当成不动吗？',95,95,undefined,{size:30,weight:650});
    txt(p,height?'理想源球R=6×10⁶ m；1000 kg轻卫星；G=6.67×10⁻¹¹':'理想两球A：6×10²⁴ kg / 4×10⁶ m；B半径2×10⁶ m',95,140,undefined,{size:20,fill:COL.dim});
    txt(p,height?'源固定；无自转/大气/扰动；非实际地球观测数据':'无外力/形变/自转/扰动；初始质心静止；仅改q=m/M',95,175,undefined,{size:20,fill:COL.dim});
    const status=txt(p,'',95,211,undefined,{size:20,fill:COL.dim});
    txt(p,height?'仅改高度h；初速随r设为圆周值；表面即止是本课约束':'球心距固定1.2×10⁷ m；初速随q配成两体圆周初态',95,245,undefined,{size:20,fill:COL.dim});
    const trackA=path(p,'',{stroke:COL.faint,'stroke-width':1.5,'stroke-dasharray':'4 6'}),trackB=path(p,'',{stroke:BLUE,'stroke-width':2});
    const bodyA=spot(p,ox,oy,scale*(height?6e6:4e6),'#eddbba'),bodyB=spot(p,ox,oy,height?5:scale*2e6,'#cbdcef');put(bodyA,{s:1,o:1});put(bodyB,{s:1,o:1});bodyA.dataset.role='body-A';bodyB.dataset.role='body-B';
    const labelA=txt(p,'A',ox,oy+65,undefined,{size:20,anchor:'middle'}),labelB=txt(p,'B',ox,oy+30,undefined,{size:20,anchor:'middle'});labelA.dataset.role='label-A';labelB.dataset.role='label-B';
    mk('circle',{cx:ox,cy:oy,r:3,fill:COL.dim},p);txt(p,height?'固定源心O':'共同静止质心O',95,325,undefined,{size:19,fill:COL.dim});
    const vectors=G(p);
    function vec(color,role){const a=path(vectors,'',{stroke:color,'stroke-width':3}),b=path(vectors,'',{stroke:color,fill:color});b.dataset.role=role;return [a,b];}
    const vB=vec(ORAN,'velocity-B'),fB=vec(RED,'force-B'),aB=vec(GRN,'acceleration-B'),vA=height?null:vec(ORAN,'velocity-A'),fA=height?null:vec(RED,'force-A');
    txt(vectors,'a_B平移（非附加力）',555,315,undefined,{size:19,fill:GRN});
    const read1=txt(p,'',95,550,undefined,{size:19,fill:COL.dim}),read2=txt(p,'',95,580,undefined,{size:19,fill:COL.dim});read1.dataset.role='position-read';read2.dataset.role='force-read';
    txt(p,height?'几何6/10⁶m；v×.010；F×.014；a×10另原点':'几何6/10⁶m；v×.010；F×3e−24；a×10另原点',95,614,undefined,{size:18,fill:COL.dim});
    const energy=G(p),unit=height?1e10:1e32;txt(energy,height?'K/U / (10¹⁰ J)，U∞=0；条长16/(10¹⁰J)':'K/U / (10³² J)，U∞=0；条长40/(10³²J)',95,650,undefined,{size:18,fill:COL.dim});
    const energyRead=txt(energy,'',95,684,undefined,{size:17,fill:COL.dim});line(energy,'M650 630V700',1.5,COL.dim);txt(energy,'0',650,625,undefined,{size:16,anchor:'middle',fill:COL.dim});txt(energy,'K',520,650,undefined,{size:18,fill:ORAN});txt(energy,'U',520,684,undefined,{size:18,fill:BLUE});
    const kbar=mk('rect',{x:650,y:639,width:0,height:12,fill:ORAN},energy),ubar=mk('rect',{x:650,y:673,width:0,height:12,fill:BLUE},energy);kbar.dataset.role='K-bar';ubar.dataset.role='U-bar';
    const plots=[{x:145,key:'vxB',unit:1e3,max:10,label:'v_Bx / (10³ m/s)，右正',color:ORAN},{x:510,key:'FxB',unit:height?1e3:1e25,max:height?10:2,label:height?'F_Bx / (10³ N)，右正':'F_Bx / (10²⁵ N)，右正',color:RED}];
    plots.forEach(c=>{c.py=v=>795-40*v/c.unit/c.max;arw(p,c.x,835,c.x+252,835,COL.dim,2);arw(p,c.x,835,c.x,748,COL.dim,2);txt(p,c.label,c.x-20,720,undefined,{size:20,fill:c.color});
      for(const v of [-c.max,0,c.max])txt(p,String(v),c.x-12,c.py(v*c.unit)+5,undefined,{size:16,anchor:'end',fill:COL.dim});line(p,`M${c.x} 795H${c.x+240}`,1,COL.faint,{'stroke-dasharray':'4 5'});
      c.ticks=[0,.5,1].map(q=>txt(p,'',c.x+q*240,872,undefined,{size:16,anchor:'middle',fill:COL.dim}));txt(p,'t/s',c.x+304,872,undefined,{size:17,fill:COL.dim});c.path=path(p,'',{stroke:c.color,'stroke-width':3});c.path.dataset.plot=c.key;
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,t),xa=ox+scale*z.xA,ya=oy-scale*z.yA,xb=ox+scale*z.xB,yb=oy-scale*z.yB,qs=launched&&s.valid?Array.from({length:201},(_,i)=>sample(s,z.t*i/200)):[];
      put(bodyA,{x:xa,y:ya});put(bodyB,{x:xb,y:yb});put(labelA,{x:xa,y:ya+6});put(labelB,{x:height?xb+21:xb,y:Math.max(300,Math.min(520,yb+6))});
      const circle=r=>`M${ox+r} ${oy}A${r} ${r} 0 1 0 ${ox-r} ${oy}A${r} ${r} 0 1 0 ${ox+r} ${oy}`;
      trackA.setAttribute('d',s.valid&&s.radiusA>0?circle(scale*s.radiusA):'');trackB.setAttribute('d',s.valid?circle(scale*s.radiusB):'');
      if(s.valid){
        const fscale=height?.014:3e-24;
        setArw(...vB,xb,yb,xb+.010*z.vxB,yb-.010*z.vyB,.0001);setArw(...fB,xb,yb,xb+fscale*z.FxB,yb-fscale*z.FyB,.0001);setArw(...aB,740,430,740+10*z.axB,430-10*z.ayB,.0001);
        if(!height){setArw(...vA,xa,ya,xa+.010*z.vxA,ya-.010*z.vyA,.0001);setArw(...fA,xa,ya,xa+fscale*z.FxA,ya-fscale*z.FyA,.0001);}
      }
      vectors.style.visibility=launched&&s.valid&&showVectors?'visible':'hidden';energy.style.visibility=launched&&s.valid?'visible':'hidden';
      status.textContent=launched?`t=${fmt(z.t)} s；${phases[z.phase]}`:'先预测后观测；物理时钟加速4000倍，回看非新实测';
      read1.textContent=launched?`${height?'r=R+h':'球心距d'}=${fmt(s.d/1e6)}×10⁶ m；${s.valid?'T='+fmt(s.T)+' s':'本课无接触圆轨道不适用'}`:'初态：先留下距离或中心静止模型的判断';
      read2.textContent=launched&&s.valid?`|F_B|=${fmt(Math.hypot(z.FxB,z.FyB))} N；|a_B|=${fmt(Math.hypot(z.axB,z.ayB))} m/s²`:launched?'不输出虚构周期/力/能量；保留初始位置':'';
      if(s.valid){energyRead.textContent=`K=${(z.K/unit).toPrecision(4)}；U=${(z.U/unit).toPrecision(4)}；E=${((z.K+z.U)/unit).toPrecision(4)}`;const escale=height?1.6e-9:4e-31;kbar.setAttribute('width',z.K*escale);ubar.setAttribute('x',650+z.U*escale);ubar.setAttribute('width',Math.abs(z.U)*escale);}
      plots.forEach(c=>{c.path.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${c.x+240*q.t/s.end} ${c.py(q[c.key])}`).join(''));c.ticks.forEach((e,i)=>e.textContent=s.valid?(s.end*i/2).toFixed(1):'—');});
      Object.assign(p.dataset,{time:z.t,phase:z.phase,valid:s.valid,coordinate:s.d,energyK:z.K??'',energyU:z.U??'',period:s.T??'',candidateM:s.inferredM??''});
    }
    render(model(height?2:.001,mode),0,false,false);return {render};
  }
  const common={teacher,title:'第30课 万有引力理论的成就',csv,runLabel:'运行并测一周（无接触模型）',
    readout:(s,t)=>{const z=sample(s,t);return !s.valid?`${phases[s.phase]}；t=0；仅保留几何，不伪造周期/速度/力。`:s.mode==='height'?`t=${fmt(z.t)} s；r=R+h=${fmt(s.d)} m；v_B=(${fmt(z.vxB)},${fmt(z.vyB)}) m/s；F_B=(${fmt(z.FxB)},${fmt(z.FyB)}) N`:`t=${fmt(z.t)} s；x_A=${fmt(z.xA)}、x_B=${fmt(z.xB)} m；两球都在运动；F_A=(${fmt(z.FxA)},${fmt(z.FyA)}) N，F_B反向。`;}
  };
  const heightLab=INQUIRY.create({...common,id:'ch30-height',step:1,rate:4000,stage:()=>drawStage('height'),model:h=>model(h,'height'),
    control:{label:'表面高度 h',unit:'10⁶ m',min:-1,max:12,step:1,value:2,digits:0},ready:trials=>[2,6,0,-1].every(v=>trials.some(s=>s.value===v)),
    fixed:'理想球对称源R=6×10⁶ m，质量固定待推断；1000 kg试探卫星，忽略其反作用、源自转/大气/其他天体扰动。只改h，程序随r设置对应圆轨道初速度，非固定速度发射。仅球外无接触模型；初态触面即止是本课约束，不声称理想光滑贴面轨道数学上不存在。G=6.67×10⁻¹¹，教学构造非地球实测。时间加速4000倍。',
    question:'同一天体的卫星高度改变，会被“称”出不同质量吗？公式中的r应直接取表面高度h吗？',options:['直接用h，称得不同M也合理','用R+h，不同有效圆轨道应称得同一M','h与R+h都行，只影响画面','初态碰到/进入实体，也可照算球外无接触周期'],
    trialHint:'完整测h=2、6、0、−1；比较两种距离候选的质量估计，失效组不硬编一周。h单位为10⁶m。',
    columns:['h/(10⁶m)','r/(10⁶m)','T/s','按r候选M/(10²⁴kg)','误用h候选M/(10²⁴kg)'],
    tableCaption:'候选估计是待检验算法，误用h列不是另一种真实质量；无效组以—表示未定义，不以0冒充测量。',
    result:s=>[s.value,s.d/1e6,fmt(s.T),fmt(s.inferredM===null?null:s.inferredM/1e24),fmt(s.wrongHeightM===null?null:s.wrongHeightM/1e24)],
    questions:['① 2/6两组周期、两种候选质量各是多少？什么量应保持一致，错把h当r会造成什么偏差？','② 0/−1组为什么没有实测周期？写出本课无接触边界和球外公式适用前提，不能自动改哪一个参数？'],
    explanation:'本模型同一中心天体质量不变。r=R+h，按r与T求出的候选质量均为6×10²⁴ kg；误用h会得到随高度变化的错误估计。圆周初速度是随r自动配置的依赖量，不是同速发射。h=0已触面、h<0在实体内，本课无接触球外圆轨道模型停止，不输出虚构周期，也不自动修正高度。',
    equations:'轻卫星/固定源近似、球对称、球外无接触圆轨道且忽略扰动：GMm/r²=m(2π/T)²r；r=R+h，M=4π²r³/(GT²)。本课无接触约束r>R；初触面即止，不是关于理想球面一切可能运动的断言。',
    transfer:{question:'新情境：轻卫星绕球对称天体，R=3单位、h=3单位，观测T不变。若误把h当r，M误/M正确是多少？另两颗轻卫星r比4、T比8，推得M比是多少？',fields:[{label:'M误/M正确',answer:.125},{label:'两组推得M比',answer:1}],hint:'先r=R+h，再比较距离立方；M比为r比的立方除以T比的平方。'},
    predictionPaper:['用30秒预测：高度不同会把同一天体称出不同M吗？r取h还是R+h？初态触面/进入实体，能否仍测无接触圆轨道一周？先画图写理由。'],
    paper:['先预测再完整测2/6/0/−1，抄T与两种候选质量，指出哪种算法自相矛盾。','画R、h、r并写r=R+h；列轻卫星圆周运动的万有引力与向心方程，逐步约去m。','写本课无接触条件r>R，解释0/−1为何无实测T；不得把未定义量当0或偷偷修正高度。','只筛有效组，作T²—r³拟合中心M；不能作T²—h³来替代，数据为确定性模型非地球实测。','迁移R=3/h=3误用h的质量比、r比4/T比8的M比；写条件、方程、单位与证据改错。']
  });
  const binaryLab=INQUIRY.create({...common,id:'ch30-binary',step:2,rate:4000,stage:()=>drawStage('binary'),model:q=>model(q,'binary'),
    control:{label:'质量比 q=m/M',unit:'1',min:.001,max:1,step:.001,value:.001,digits:3},ready:trials=>[.001,.1,1].every(v=>trials.some(s=>s.value===v)),
    fixed:'理想两均匀刚性球A质量6×10²⁴ kg/半径4×10⁶ m；B半径2×10⁶ m，球心距d=1.2×10⁷ m。孤立、无自转/形变/阻力/其他扰动，初始共同质心静止。只改q=m/M，初速随q配成两体圆周初态；变质量而固定半径是理想密度构造，非真实行星。无需推导质心/有限质量公式，依据位置与数据判断近似条件。时间加速4000倍。',
    question:'当环绕体质量越来越大，仍把A当成固定中心，用两球距离和周期去“只称A”，结果还可靠吗？',options:['A始终严格不动，轻体公式任何质量比都准确','两球都可能明显运动，中心固定近似要检验','质量只改力，不会改任何运动','看到偏差就证明万有引力不成立'],
    trialHint:'完整测q=.001、.1、1；比较A的运动与按两球距离/周期套轻体式的候选质量偏差。不要将它称作任意质量比下的A真实质量。',
    columns:['q','T/s','A绕质心半径/(10⁶m)','候选M估/M已知','相对偏差'],
    tableCaption:'候选M估=4π²d³/(GT²)，d为两球距离；比较已知A质量，只用于检验“中心固定/轻体”前提。',
    result:s=>[s.value,fmt(s.T),fmt(s.radiusA/1e6),fmt(s.inferredM/s.M),(100*(s.inferredM/s.M-1)).toPrecision(4)+'%'],
    questions:['① .001/.1/1时A的位置是否相同？候选M估/M已知是多少，偏差随q如何变化？','② 失效的是哪一个近似前提？只有两球距离与周期时，为什么不能无条件说它只给A质量？不要求推导精确两体公式。'],
    explanation:'q很小时A运动很小，可近似固定；q变大，两球绕共同质心的运动明显，按两球距离d与周期T套轻体式，候选估计不再等于A已知质量。误差来自忽略环绕体质量与中心运动的近似失效，不是引力定律失效。本理想两体圆周模型中候选量实际对应M+m，这是选读结论，不要求推导；另有独立已知质量时可进一步求另一质量，不能泛称永远不能求m。',
    equations:'必经仍限轻体近似：GMm/r²≈m(2π/T)²r，先核对M≫m、近圆、球外/球对称/忽略扰动。非轻体只要求用数据判前提不成立，不要求推导质心、约化质量或微积分。',
    transfer:{question:'回到轻卫星新情境：两中心系统的轨道半径比3、周期比3，求中心质量比；在同一固定源模型中将试探卫星质量×5而保持同一圆轨道，周期比是多少？',fields:[{label:'中心质量比',answer:3},{label:'轻卫星周期比',answer:1}],hint:'只在题设轻卫星近圆模型内用M比=r比³/T比²；同一源同r时m被约去。'},
    predictionPaper:['用30秒预测：环绕体质量从很小到与A相当时，A还可一直当固定中心吗？按两球距离和周期套轻体称量式会怎样？写理由，先不看解释。'],
    paper:['先预测再完整测.001/.1/1，记录A运动/周期/候选估计偏差，写数值证据与改错。','画两球各自受力，等大反向；说明两球都运动不是两个额外向心力，不把作用反作用画在同一物体。','写轻体公式的近似条件与本课两类失效：初接触/内点无接触球外轨道不可用；非轻体中心固定近似不成立。','画M估/M已知—q诊断图，说明候选公式偏差不是引力定律失效；不要求推导有限质量修正式。','迁移：轻卫星r比3/T比3的中心M比；同源同r轻卫星质量×5的T比。写条件/方程/步骤；另说明理论预言必须接受新观测检验。']
  });
  function guardStep(i){const n=[heightLab,binaryLab].findIndex(l=>!l.isComplete());return Math.min(i,n<0?(teacher.hidden?2:i):n+1);}
  function earth(m,D){
    const p=panel(0);p.dataset.explanation='earth';txt(p,'从地表g称量：先声明球对称与忽略自转',95,100,undefined,{size:35,weight:650});
    const R=6e6,g=GRAVITY*BIG/R**2;mk('circle',{cx:380,cy:430,r:150,fill:'#eddbba',stroke:INK,'stroke-width':3},p);mk('circle',{cx:530,cy:430,r:6,fill:BLUE},p);arw(p,530,430,430,430,RED,4);line(p,'M380 510H530',2,BLUE);txt(p,'R=6×10⁶ m',455,560,undefined,{size:26,anchor:'middle',fill:BLUE});txt(p,'O',380,438,undefined,{size:24,anchor:'middle'});
    txt(p,'mg≈GMm/R² → g≈GM/R²',800,300,undefined,{size:33,fill:RED});txt(p,'M≈gR²/G',800,390,undefined,{size:36,fill:BLUE});txt(p,`本模型g=${fmt(g)} m/s²，得M=6×10²⁴ kg`,800,490,undefined,{size:25});txt(p,'G=6.67×10⁻¹¹；教学构造，非地球测量记录',800,560,undefined,{size:23,fill:COL.dim});txt(p,'球外/表面引力关系；地面重力近似等于引力',95,760,undefined,{size:25,fill:COL.dim});txt(p,'示意图，不按天体照片比例；红箭只示引力方向',95,825,undefined,{size:22,fill:COL.dim});
  }
  function weighing(m,D){
    const p=panel(0);p.dataset.explanation='weighing';txt(p,'由轨道称量：先看距离与模型条件',95,100,undefined,{size:36,weight:650});txt(p,'以下只在轻卫星、中心近似固定、球外近圆且忽略扰动时使用',95,160,undefined,{size:27,fill:COL.dim});
    for(const [h,y] of [[2,330],[6,550]]){const s=model(h);txt(p,`h=${h}×10⁶ m；r=R+h=${s.d/1e6}×10⁶ m`,130,y,undefined,{size:29});txt(p,`T=${fmt(s.T)} s → M估=6×10²⁴ kg`,130,y+65,undefined,{size:29,fill:BLUE});}
    txt(p,'GMm/r²=m(2π/T)²r',850,330,undefined,{size:34,fill:RED});txt(p,'M=4π²r³/(GT²)',850,430,undefined,{size:35,fill:BLUE});txt(p,'m被约去是轻体/固定源近似内的结果',850,535,undefined,{size:25,fill:COL.dim});txt(p,'环绕体不轻时，先查A的运动与候选估计偏差',850,600,undefined,{size:24,fill:COL.dim});txt(p,'初触面/球内不编造无接触圆轨道；r不是表面高度h',95,785,undefined,{size:28,fill:RED});txt(p,'本课两体拓展只辨前提，不以精确两体推导作为过关要求',95,840,undefined,{size:23,fill:COL.dim});
  }
  function neptune(m,D){
    const p=panel(0);p.dataset.explanation='neptune';txt(p,'海王星案例：预言不是观测的替代品',95,100,undefined,{size:36,weight:650});txt(p,'推理示意；不是天王星实测轨道、也不是三体数值仿真',95,165,undefined,{size:27,fill:COL.dim});
    const labels=['观测与已有模型出现偏差','提出可能的未知天体扰动','根据假设计算待查位置','在预言区域附近继续观测'];labels.forEach((s,i)=>{txt(p,s,220,300+120*i,undefined,{size:33,fill:[BLUE,ORAN,RED,GRN][i]});if(i<3)arw(p,180,318+120*i,180,380+120*i,COL.dim,2);});
    txt(p,'偏差也要核查观测与模型条件',850,320,undefined,{size:23,fill:COL.dim});txt(p,'不能只凭不符就证明某个假设',850,365,undefined,{size:23,fill:COL.dim});txt(p,'新证据支持或修正原判断',850,440,undefined,{size:23,fill:COL.dim});txt(p,'本页不伪造历史测量数据',850,485,undefined,{size:23,fill:COL.dim});txt(p,'本课采用历史概念说明，不要求学生反演行星位置',95,830,undefined,{size:24,fill:COL.dim});
  }

  return {model,sample,times,csv,heightLab,binaryLab,guardStep,earth,weighing,neptune};
})();
