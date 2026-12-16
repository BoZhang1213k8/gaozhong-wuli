/* unilateral smooth vertical circle, real loss of contact and free fall.
   x right, y up, theta clockwise from the top. No collision impulse is simulated. */
'use strict';
const C27LAB = (() => {
  const STEP=.0005, WINDOW=.6, R=.9, GRAVITY=10, MASS=1;
  function speed(s,theta){return Math.sqrt(Math.max(0,s.v0*s.v0+2*s.g*s.r*(1-Math.cos(theta))));}
  function advance(s,theta,dt){
    const f=q=>speed(s,q)/s.r,a=f(theta),b=f(theta+dt*a/2),c=f(theta+dt*b/2),d=f(theta+dt*c);
    return theta+dt*(a+2*b+2*c+d)/6;
  }
  function model(value,mode='exterior'){
    const v0=+value,s={value:v0,v0,mode,r:R,g:GRAVITY,mass:MASS,window:WINDOW,end:WINDOW,releaseTime:null,release:null,impactTime:null,nodes:[{t:0,theta:0}]};
    s.initialDemand=mode==='exterior'?MASS*(GRAVITY-v0*v0/R):MASS*(v0*v0/R-GRAVITY);
    const initialFree=mode==='exterior'?v0*v0>=GRAVITY*R:v0*v0<GRAVITY*R;
    if(initialFree){s.releaseTime=0;s.release={t:0,x:0,y:R,vx:v0,vy:0};}
    if(mode==='interior'&&initialFree){s.impactTime=2*Math.sqrt(GRAVITY*R-v0*v0)/GRAVITY;s.end=Math.min(WINDOW,s.impactTime);}
    if(!initialFree){
      const thetaLoss=mode==='exterior'?Math.acos((2+v0*v0/(GRAVITY*R))/3):Infinity;
      let t=0,theta=0;
      while(t<WINDOW-1e-12){
        const dt=Math.min(STEP,WINDOW-t),next=advance(s,theta,dt);
        if(next>=thetaLoss){
          let lo=0,hi=dt;
          for(let i=0;i<45;i++){const mid=(lo+hi)/2;if(advance(s,theta,mid)<thetaLoss)lo=mid;else hi=mid;}
          t+=(lo+hi)/2;theta=thetaLoss;s.nodes.push({t,theta});
          const v=speed(s,theta);s.releaseTime=t;s.release={t,x:R*Math.sin(theta),y:R*Math.cos(theta),vx:v*Math.cos(theta),vy:-v*Math.sin(theta)};break;
        }
        t+=dt;theta=next;s.nodes.push({t,theta});
      }
    }
    return s;
  }
  function sample(s,time){
    const t=Math.max(0,Math.min(s.end,time));let x,y,vx,vy,ax,ay,N,theta=null,phase;
    if(s.releaseTime!==null&&t>=s.releaseTime-1e-12){
      const q=s.release,tau=Math.max(0,t-q.t);x=q.x+q.vx*tau;y=q.y+q.vy*tau-.5*s.g*tau*tau;vx=q.vx;vy=q.vy-s.g*tau;ax=0;ay=-s.g;N=0;
      phase=s.impactTime!==null&&t>=s.impactTime-1e-10?'pre-impact':'free';
    }else{
      let lo=0,hi=s.nodes.length-1;
      while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(s.nodes[mid].t<=t)lo=mid;else hi=mid-1;}
      const node=s.nodes[lo];theta=advance(s,node.theta,t-node.t);const v=speed(s,theta),sn=Math.sin(theta),cs=Math.cos(theta);
      x=s.r*sn;y=s.r*cs;vx=v*cs;vy=-v*sn;
      const an=v*v/s.r,at=s.g*sn;ax=-an*sn+at*cs;ay=-an*cs-at*sn;
      N=s.mass*(s.mode==='exterior'?s.g*cs-an:an-s.g*cs);phase=v===0?'rest':'contact';
    }
    const sign=s.mode==='exterior'?1:-1,normalX=N===0?0:sign*N*x/s.r,normalY=N===0?0:sign*N*y/s.r;
    return {t,x,y,vx,vy,ax,ay,N,normalX,normalY,Fx:normalX,Fy:normalY-s.mass*s.g,speed:Math.hypot(vx,vy),theta,phase,
      weight:s.mass*s.g,K:.5*s.mass*(vx*vx+vy*vy),U:s.mass*s.g*y};
  }
  function times(s){
    const rows=[];for(let n=0;n*.025<s.end-1e-10;n++)rows.push({t:n*.025,kind:'equal-time'});
    rows.push({t:s.end,kind:s.impactTime!==null&&s.impactTime<=s.window?'pre-impact':'window-end'});
    if(s.releaseTime!==null&&s.releaseTime<=s.end){const row=rows.find(q=>Math.abs(q.t-s.releaseTime)<1e-10);if(row)row.kind='loss-of-contact';else rows.push({t:s.releaseTime,kind:'loss-of-contact'});}
    return rows.sort((a,b)=>a.t-b.t);
  }
  function csv(trials){
    const headers=['trial','mode','v0_m_s','t_s','sample_kind','phase','x_m','y_up_m','vx_m_s','vy_up_m_s','speed_m_s','ax_m_s2','ay_up_m_s2','Fnet_x_N','Fnet_y_up_N','N_actual_N','N_x_N','N_y_up_N','weight_N','K_J','U_J','mass_kg','radius_m','g_m_s2','N_required_initial_circle_N'];
    const rows=[];trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t),f=v=>v.toFixed(10);rows.push([i+1,s.mode,s.v0,f(z.t),q.kind,z.phase,...[z.x,z.y,z.vx,z.vy,z.speed,z.ax,z.ay,z.Fx,z.Fy,z.N,z.normalX,z.normalY,z.weight,z.K,z.U].map(f),s.mass,s.r,s.g,f(s.initialDemand)]);}));return {headers,rows};
  }
  const fmt=v=>v!==0&&Math.abs(v)<.1?v.toPrecision(6):v.toFixed(3);
  const teacher={hidden:false,locked:false,vectors:true};
  const names={contact:'贴轨运动',rest:'严格静置顶点',free:'已失接触，仅受重力','pre-impact':'将再次碰轨前；不模拟碰撞'};
  function drawStage(mode){
    const p=panel(0),ox=200,oy=350,scale=120;
    Object.assign(p.dataset,{lab:'ch27',mode});
    txt(p,mode==='exterior'?'凸弧外侧：速度更大，一定压得更紧？':'圆环内侧：相同速度，接触条件也相同？',95,95,undefined,{size:32,weight:650});
    txt(p,'光滑质点 · m=1 kg、r=.90 m、g=10 · x右y上；O为原点',95,140,undefined,{size:21,fill:COL.dim});
    const status=txt(p,'',95,188,undefined,{size:21,fill:COL.dim});
    const track=mode==='exterior'?`M${ox-R*scale} ${oy}A${R*scale} ${R*scale} 0 0 1 ${ox+R*scale} ${oy}`:`M${ox} ${oy-R*scale}A${R*scale} ${R*scale} 0 1 1 ${ox-.01} ${oy-R*scale}`;
    path(p,track,{stroke:COL.faint,'stroke-width':4});
    mk('circle',{cx:ox,cy:oy,r:4,fill:COL.dim},p);txt(p,'O',ox-25,oy+8,undefined,{size:22,fill:COL.dim});
    const trail=path(p,'',{stroke:BLUE,'stroke-width':3}),dots=G(p);
    const ball=spot(p,ox,oy-R*scale,8,BLUE);put(ball,{s:1,o:1});ball.dataset.role='ball';
    const vectors=G(p);
    function vec(color,role){const a=path(vectors,'',{stroke:color,'stroke-width':3}),b=path(vectors,'',{fill:color,stroke:color});b.dataset.role=role;return [a,b];}
    const vel=vec(ORAN,'velocity'),normal=vec(GRN,'normal'),weight=vec(INK,'weight'),accel=vec(RED,'acceleration');
    txt(vectors,'总a平移示意（不是另一个力）',490,230,undefined,{size:20,fill:RED});
    txt(vectors,'箭长×1.5；含重力切向效果',490,265,undefined,{size:18,fill:COL.dim});
    mk('circle',{cx:730,cy:430,r:3,fill:COL.dim},vectors);
    const forceRead=txt(p,'',95,550,undefined,{size:21,fill:COL.dim});
    txt(p,'橙v×10；绿N、黑mg×1.5（mg右移10）；点间隔.025 s',95,582,undefined,{size:18,fill:COL.dim});
    const energy=G(p),energyTitle=txt(energy,'K/U：以圆心y=0为零势能；条长5舞台/J',95,615,undefined,{size:18,fill:COL.dim});
    const energyRead=txt(energy,'',95,650,undefined,{size:20,fill:COL.dim});
    line(energy,'M600 595V661',1.5,COL.dim);txt(energy,'0',600,588,undefined,{size:16,fill:COL.dim,anchor:'middle'});
    txt(energy,'K',520,615,undefined,{size:18,fill:ORAN});txt(energy,'U',520,650,undefined,{size:18,fill:BLUE});
    const kbar=mk('rect',{x:600,y:601,width:0,height:13,fill:ORAN},energy),ubar=mk('rect',{x:600,y:636,width:0,height:13,fill:BLUE},energy);
    kbar.dataset.role='K-bar';ubar.dataset.role='U-bar';
    const plots=[{x:145,key:'speed',max:8,label:'速率 |v| / (m/s)',color:ORAN},{x:510,key:'N',max:80,label:'实际支持力 N / N',color:GRN}];
    plots.forEach(c=>{c.px=t=>c.x+240*t/WINDOW;c.py=v=>820-90*v/c.max;
      arw(p,c.x,820,c.x+252,820,COL.dim,2);arw(p,c.x,820,c.x,724,COL.dim,2);txt(p,c.label,c.x-20,700,undefined,{size:20,fill:c.color});
      for(const t of [0,.3,.6])txt(p,t.toFixed(1),c.px(t),846,undefined,{size:17,fill:COL.dim,anchor:'middle'});
      for(const v of [c.max/2,c.max])txt(p,String(v),c.x-12,c.py(v)+5,undefined,{size:17,fill:COL.dim,anchor:'end'});
      txt(p,'t/s',c.x+270,846,undefined,{size:17,fill:COL.dim});c.path=path(p,'',{stroke:c.color,'stroke-width':3});c.path.dataset.plot=c.key;
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,t),x=ox+scale*z.x,y=oy-scale*z.y;put(ball,{x,y});
      const ts=launched?Array.from({length:201},(_,i)=>z.t*i/200):[];
      if(launched&&s.releaseTime!==null&&s.releaseTime<=z.t)ts.push(s.releaseTime);
      ts.sort((a,b)=>a-b);const qs=ts.map(time=>sample(s,time));
      trail.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${ox+scale*q.x} ${oy-scale*q.y}`).join(''));
      dots.replaceChildren();if(launched)for(let n=0;n*.025<=z.t+1e-10;n++){const q=sample(s,n*.025);mk('circle',{cx:ox+scale*q.x,cy:oy-scale*q.y,r:2.5,fill:BLUE},dots);}
      vectors.style.visibility=showVectors&&launched?'visible':'hidden';
      setArw(...vel,x,y,x+10*z.vx,y-10*z.vy,.0001);setArw(...normal,x,y,x+1.5*z.normalX,y-1.5*z.normalY,.0001);
      setArw(...weight,x+10,y,x+10,y+1.5*z.weight,.0001);setArw(...accel,730,430,730+1.5*z.ax,430-1.5*z.ay,.0001);
      status.textContent=launched?`t=${fmt(z.t)} s；${names[z.phase]}`:'释放前：先预测接触与支持力的变化';
      forceRead.textContent=launched?`实际N=${fmt(z.N)} N；mg=${fmt(z.weight)} N；|a|=${fmt(Math.hypot(z.ax,z.ay))} m/s²`:'轨道只推不拉；失接触后不强制沿原圆运动';
      energy.style.visibility=launched?'visible':'hidden';energyRead.textContent=`K=${fmt(z.K)} J；U=${fmt(z.U)} J；总=${fmt(z.K+z.U)} J`;
      kbar.setAttribute('width',z.K*5);ubar.setAttribute('x',600+Math.min(0,z.U)*5);ubar.setAttribute('width',Math.abs(z.U)*5);
      plots.forEach(c=>{
        let d=qs.length?`M${c.px(qs[0].t)} ${c.py(qs[0][c.key])}`:'';
        for(let i=1;i<qs.length;i++){
          const a=qs[i-1],b=qs[i],dt=b.t-a.t,mid=sample(s,(a.t+b.t)/2);
          const contact=mid.phase==='contact'||mid.phase==='rest';
          // One-sided physical derivatives at contact loss keep the graph's kink;
          // cubic Hermite avoids 100% relative error of a first secant at N~t².
          const slope=q=>contact?(c.key==='speed'?s.g*q.x/s.r:(s.mode==='exterior'?-1:1)*3*s.mass*s.g*q.x*q.speed/(s.r*s.r)):(c.key==='N'?0:q.speed>0?-s.g*q.vy/q.speed:s.g);
          d+=`C${c.px(a.t+dt/3)} ${c.py(a[c.key]+slope(a)*dt/3)} ${c.px(b.t-dt/3)} ${c.py(b[c.key]-slope(b)*dt/3)} ${c.px(b.t)} ${c.py(b[c.key])}`;
        }
        c.path.setAttribute('d',d);
      });
      Object.assign(p.dataset,{time:z.t,phase:z.phase,normal:z.N,energyK:z.K,energyU:z.U,ax:z.ax,ay:z.ay});
    }
    render(model(2,mode),0,false,false);return {render};
  }
  const common={teacher,title:'第27课 生活中的圆周运动',rate:.4,csv,
    control:{label:'最高点水平初速 v₀',unit:'m/s',min:0,max:5,step:.5,value:2},
    columns:['v₀','终态t/s','实际N/N','终态','终态y/m'],tableCaption:'各组完整观测的终态；回看不改表。',
    result:s=>{const z=sample(s,s.end);return [s.v0,s.end.toFixed(6),fmt(z.N),names[z.phase],fmt(z.y)];},
    readout:(s,t)=>{const z=sample(s,t);return `t=${fmt(z.t)} s；x=${fmt(z.x)}、y=${fmt(z.y)} m；vₓ=${fmt(z.vx)}、vᵧ=${fmt(z.vy)} m/s；|v|=${fmt(z.speed)} m/s；实际N=${fmt(z.N)} N；aₓ=${fmt(z.ax)}、aᵧ=${fmt(z.ay)} m/s²`;},
    ready:trials=>[2,4].every(v=>trials.some(s=>s.v0===v))
  };
  const exteriorPaper=[
    '预测后完整测凸弧外侧v₀=2、4，再补3、0。记录最高点实际N、接触状态、释放后轨迹；用数值证据修正原预测。',
    '画最高点实际受力：mg向下、N向上，圆心在下方。写mg−N=mv²/r及N≥0；求边界速率，区分“可以初始接触”和“全程贴弧”。',
    '回看v₀=2从N>0到N=0的时刻，失接触后实际N和加速度怎样？不能把负需求截成0还继续圆周。v₀=0严格静置，不人为给它初速。',
    '数据加工：用最高点满足接触判据的数据作N₀—v₀²图；失接触后的零N不参与同一贴弧拟合；用一组离桥数据拟合vᵧ—t，估计g。',
    '迁移：新m=2 kg、r=1.60 m、g=10，求最高点N=0的边界速率和v=2 m/s时实际N；写适用条件、方程、单位与改错陈述。'
  ];
  const interiorPaper=[
    '先预测，再测圆环内侧v₀=2、4；补3，与凸弧外侧同速比较。画最高点真实受力并记录N，不能把N<0当成轨道会拉球。',
    '径向向下为正：N+mg=mv²/r，N≥0。求最高点刚好不脱离的下界，与凸弧外侧上界比较；N=0不等于重力0，也不等于速度0。',
    'v₀=2失接触后，写x=v₀t、y=r−gt²/2；用x²+y²=r²找首次再次碰轨前的时间。程序不模拟碰撞冲量或之后运动。',
    '数据加工：内侧最高点N₀—v₀²的斜率与外侧符号为何相反？只用满足各自接触条件的数据，不把两个模型混成一条线。',
    '迁移：新r=.40 m、m=1 kg、g=10，求刚好不脱离的速率与v=3 m/s时N；另写外轨抬高时N与mg如何合成径向力。全部补规范步骤与改错陈述。'
  ];
  const exterior=INQUIRY.create({...common,id:'ch27-exterior',step:1,stage:()=>drawStage('exterior'),model:v=>model(v,'exterior'),
    fixed:'凸圆弧外侧，光滑质点m=1 kg、r=.90 m、g=10；初始在最高点，速度水平向右；只改v₀。仅重力和轨道支持力，忽略阻力。观测.60 s；轨道只推不拉，不是强制匀速圆周。',
    question:'凸弧外侧最高点，初速2与4 m/s都能从接触状态沿圆弧运动吗？',options:['都能，4 m/s压得更紧','只有2 m/s能初始接触','只有4 m/s能初始接触','两组都不能初始接触'],
    trialHint:'至少完整测2、4 m/s，再补3与0；回看最高点与离桥前后，别把完整终态当成初态。',
    questions:['① 两组最高点实际N与释放后轨迹分别怎样？哪条数据支持/推翻预测？','② v₀=2后来为什么离桥？N=0后还有哪些实际力，速度是否沿原圆继续改变？'],
    explanation:'速度更大不代表桥面支持力更大。最高点圆心在下方，重力减支持力提供径向合力；4 m/s若仍贴弧将要求轨道向下拉球，外侧支承做不到，实际N=0，立即作抛体。2 m/s初始可接触，但下滑变速后也会自然离桥。0速严格静置顶点，不偷偷推一把。',
    equations:'最高点：mg−N=mv₀²/r，N≥0，得到v₀≤√(gr)=3 m/s（初始接触边界）。外侧v₀=3在顶点N=0，随后立即离开凸弧；不能说等号能全程贴桥。离桥后N=0、aₓ=0、aᵧ=−g，位置与速度连续。',
    transfer:{question:'新m=2 kg、r=1.60 m、g=10。求最高点N=0的边界速率，以及v=2 m/s时实际支持力。',fields:[{label:'边界速率 / (m/s)',answer:4},{label:'v=2时支持力 / N',answer:15}],hint:'最高点先画N、mg方向，再写向下径向方程；不能直接把mv²/r当N。'},
    predictionPaper:['用30秒预测凸弧外侧最高点初速2/4 m/s能否初始接触、哪个支持力大；画轨迹并写理由。'],paper:exteriorPaper
  });
  const interior=INQUIRY.create({...common,id:'ch27-interior',step:2,tableCaption:'各组完整观测的终态；回看不改表。内侧失接触组止于再次碰轨前。',stage:()=>drawStage('interior'),model:v=>model(v,'interior'),
    fixed:'圆环内侧，光滑质点m=1 kg、r=.90 m、g=10；同在最高点，水平向右；只改v₀。轨道只推不拉。至.60 s或首次再次碰轨前停止，不模拟碰撞冲量；重力始终存在。',
    question:'换成圆环内侧，初速2与4 m/s时，哪组能沿圆弧运动？',options:['都能，和外侧没有区别','只有2 m/s能贴轨','只有4 m/s能贴轨','两组都不能贴轨'],
    trialHint:'至少完整测2、4，再补3；比较最高点N的方向和同一初速的两种接触条件。',
    questions:['① 两组最高点N和后续轨迹怎样？欠速组终点表示什么，不表示什么？','② 两侧最高点圆心都在下方，为什么N的加减号与允许速度范围不同？重力和N=0分别说明什么？'],
    explanation:'内侧轨道对球的压力指向圆心；在最高点与重力同向。2 m/s若沿原圆会要求轨道向上拉球，不能实现，实际N=0，先作抛体；再次碰轨前结束，不能把零支持力延伸到碰撞之后。4 m/s可贴轨，速度与支持力随高度变化。3 m/s顶部N=0却能随后贴轨；不能见N=0就一律说已脱离。',
    equations:'内侧最高点：N+mg=mv₀²/r，N≥0，所以v₀≥√(gr)=3 m/s。欠速脱离段x=v₀t，y=r−gt²/2；首次重碰轨前t=2√(gr−v₀²)/g，v₀=2时t≈.4472135955 s。外侧等号随后离开，内侧等号随后N增长，必须结合约束方向与趋势判断。',
    transfer:{question:'新r=.40 m、m=1 kg、g=10，求最高点刚好不脱离的速率和v=3 m/s时支持力。',fields:[{label:'刚好不脱离速率 / (m/s)',answer:2},{label:'v=3时支持力 / N',answer:12.5}],hint:'内侧N与mg在最高点同向，先写径向方程和N≥0，再求边界与实际N。'},
    predictionPaper:['用30秒预测：换成圆环内侧，同样的初速2/4 m/s，哪组能贴轨？画真实受力并写理由。'],paper:interiorPaper
  });
  function guardStep(i){const pending=[exterior,interior].findIndex(l=>!l.isComplete());return Math.min(i,pending<0?(teacher.hidden?2:i):pending+1);}
  function top(mode,value){return (m,D)=>{
    const view=drawStage(mode),s=model(value,mode);view.render(s,0,true,teacher.vectors);
    const c=card({x:870,y:85,w:660,maxH:720,cls:'side'},'explore-card');const z=sample(s,0);
    c.append(h('p','ex-kicker','只分析最高点这一瞬，不是整圈匀速动画'),h('p','',`质点化示意：m=1 kg、r=.90 m、v=${value} m/s、g=10。实际N=${fmt(z.N)} N。`),h('p','',mode==='exterior'?'外侧最高点：mg向下，N向上；mg−N=mv²/r。汽车对桥面的压力与此N是一对相互作用力，大小相等。':'内侧最高点：mg与N都向下；mg+N=mv²/r。检查N≥0，不能将负需求截零却继续绕圆。'),h('p','ex-state','图线只显示当前瞬时起点；真实脱离后的轨迹和数据已经在前面的探究中呈现。'));
  };}
  function train(m,D){
    const p=panel(0);txt(p,'倾斜轨的横截面：先画真实力，再求合力',95,95,undefined,{size:34,weight:650});
    txt(p,'设计速率v=10 m/s、r=50 m、g=10、m=1 kg；tanθ=.20；忽略轮缘挤压',95,145,undefined,{size:23,fill:COL.dim});
    txt(p,'速度垂直此横截面，弯道内侧在左',95,200,undefined,{size:24,fill:COL.dim});
    line(p,'M350 570L800 480',5,COL.dim);txt(p,'内轨',340,550,undefined,{size:24});txt(p,'外轨抬高',740,640,undefined,{size:24});
    mk('rect',{x:570,y:480,width:60,height:40,fill:'#e6e0cf',stroke:INK,transform:'rotate(-11.3099 600 500)'},p);
    arw(p,600,500,576,380,GRN,4);arw(p,600,500,600,620,INK,4);
    txt(p,'N≈10.198 N',445,350,undefined,{size:26,fill:GRN});txt(p,'mg=10 N',625,610,undefined,{size:25});
    line(p,'M600 500V365',1.5,COL.faint,{'stroke-dasharray':'6 6'});line(p,'M600 452A48 48 0 0 0 590.586 452.932',1.5,COL.dim);txt(p,'θ',560,450,undefined,{size:23,fill:COL.dim});
    txt(p,'3D 视图：蓝内轨低、红外轨高；红箭头指向弯道内侧',990,125,undefined,{size:20,fill:COL.dim});
    mk('image',{href:'img/banked-track-3d.png',x:990,y:150,width:520,height:325,preserveAspectRatio:'xMidYMid meet'},p);
    txt(p,'另图：合力是矢量和，非第三个实际力',940,535,undefined,{size:25,fill:RED});
    arw(p,1160,605,1136,605,RED,4);txt(p,'水平向内 F合=2 N',990,655,undefined,{size:26,fill:RED});
    txt(p,'N cosθ=mg；N sinθ=mv²/r；tanθ=v²/(rg)=.20',95,740,undefined,{size:29});
    txt(p,'此处为设计速率，不表示任意速率都不需要轮缘作用；实际力箭长12舞台/N',95,810,undefined,{size:24,fill:COL.dim});
  }

  return {model,sample,times,csv,exterior,interior,guardStep,top,train};
})();
