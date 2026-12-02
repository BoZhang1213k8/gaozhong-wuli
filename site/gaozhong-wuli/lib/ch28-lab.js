/* Scaled ideal central-field model, SI units. Universal variables are implementation
   only, not a required student derivation. Stop at the solid body's surface. */
'use strict';
const C28LAB = (() => {
  const MU=1, MASS=.1, BODY=.15, WINDOW=2;
  function stumpff(z){
    if(Math.abs(z)<.001){
      let C=.5,S=1/6,tc=C,ts=S;
      for(let k=1;k<12;k++){tc*=-z/((2*k+1)*(2*k+2));ts*=-z/((2*k+2)*(2*k+3));C+=tc;S+=ts;}
      return {C,S};
    }
    const q=Math.sqrt(Math.abs(z));return z>0?{C:(1-Math.cos(q))/z,S:(q-Math.sin(q))/(q*q*q)}:{C:(Math.cosh(q)-1)/(-z),S:(Math.sinh(q)-q)/(q*q*q)};
  }
  function propagate(s,t){
    const root=Math.sqrt(s.mu),alpha=s.alpha,r0=s.r0;
    const fun=chi=>{const z=stumpff(alpha*chi*chi);return (1-alpha*r0)*chi*chi*chi*z.S+r0*chi-root*t;};
    let lo=0,hi=Math.max(1,root*t/r0);
    while(fun(hi)<0)hi*=2;
    for(let i=0;i<65;i++){const mid=(lo+hi)/2;if(fun(mid)<0)lo=mid;else hi=mid;}
    const chi=t===0?0:(lo+hi)/2,{C,S}=stumpff(alpha*chi*chi),f=1-chi*chi*C/r0,g=t-chi*chi*chi*S/root;
    const x=f*r0,y=g*s.v0,r=Math.hypot(x,y),fdot=root*(alpha*chi*chi*chi*S-chi)/(r*r0),gdot=1-chi*chi*C/r;
    const vx=fdot*r0,vy=gdot*s.v0,ax=-s.mu*x/(r*r*r),ay=-s.mu*y/(r*r*r),v=Math.hypot(vx,vy);
    return {t,x,y,r,vx,vy,speed:v,ax,ay,Fx:s.mass*ax,Fy:s.mass*ay,area:s.h*t/2,arealRate:s.h/2,K:.5*s.mass*v*v,U:-s.mu*s.mass/r};
  }
  function model(value,mode='launch'){
    const s={value:+value,mode,mu:MU,mass:MASS,bodyRadius:BODY,impactTime:null,window:WINDOW,end:WINDOW};
    if(mode==='scale'){
      s.a=s.value;s.e=.4;s.r0=s.a*(1-s.e);s.v0=Math.sqrt(MU*(1+s.e)/(s.a*(1-s.e)));s.alpha=1/s.a;s.period=2*Math.PI*Math.sqrt(s.a**3/MU);s.end=s.period;s.window=s.period;s.orbit='ellipse';
    }else{
      s.r0=1;s.v0=s.value;s.alpha=2-s.v0*s.v0/MU;s.e=Math.abs(s.v0*s.v0/MU-1);
      const escape=Math.sqrt(2*MU/s.r0),circular=Math.sqrt(MU/s.r0);
      s.orbit=s.v0===escape?'parabola':s.v0===circular?'circle':s.v0<escape?'ellipse':'hyperbola';
      s.a=s.orbit==='ellipse'||s.orbit==='circle'?1/s.alpha:null;s.period=s.a!==null?2*Math.PI*Math.sqrt(s.a**3/MU):null;
      if(s.v0<1){
        // Compare initial speed directly so the exact grazing value is not
        // lost to cancellation in a*(1-e). Equality is first surface contact.
        if(s.v0<=Math.sqrt(2*MU*BODY/(s.r0*(s.r0+BODY)))){
          const E=2*Math.PI-Math.acos(Math.max(-1,Math.min(1,(1-BODY/s.a)/s.e)));
          s.impactTime=(E-s.e*Math.sin(E)-Math.PI)*Math.sqrt(s.a**3/MU);s.end=Math.min(WINDOW,s.impactTime);
        }
      }
    }
    if(s.v0===0){s.orbit='radial';s.a=null;s.period=null;}
    s.h=s.r0*s.v0;s.energy=.5*s.mass*s.v0*s.v0-s.mu*s.mass/s.r0;
    return s;
  }
  function sample(s,time){
    const t=Math.max(0,Math.min(s.end,time)),z=propagate(s,t);
    z.phase=s.impactTime!==null&&t>=s.impactTime-1e-10?'pre-impact':s.orbit;
    return z;
  }
  function times(s){
    return Array.from({length:41},(_,i)=>({t:s.end*i/40,kind:i===40?(s.impactTime!==null&&s.impactTime<=s.window?'pre-impact':s.mode==='scale'?'one-period':'window-end'):'equal-time'}));
  }
  function csv(trials){
    const headers=['trial','mode','control_value','t_s','sample_kind','phase','x_m','y_up_m','r_m','vx_m_s','vy_up_m_s','speed_m_s','ax_m_s2','ay_up_m_s2','Fnet_x_N','Fnet_y_up_N','swept_area_m2','areal_rate_m2_s','K_J','U_J','mass_kg','mu_m3_s2','body_radius_m','initial_r_m','initial_v_m_s','eccentricity','ideal_ellipse_a_m','ideal_ellipse_period_s'];
    const rows=[];trials.forEach((s,i)=>times(s).forEach(q=>{const z=sample(s,q.t),n=x=>x.toFixed(10);rows.push([i+1,s.mode,s.value,n(z.t),q.kind,z.phase,...[z.x,z.y,z.r,z.vx,z.vy,z.speed,z.ax,z.ay,z.Fx,z.Fy,z.area,z.arealRate,z.K,z.U].map(n),s.mass,s.mu,s.bodyRadius,s.r0,s.v0,n(s.e),s.a===null?'':n(s.a),s.period===null?'':n(s.period)]);}));return {headers,rows};
  }
  const teacher={hidden:false,locked:false,vectors:true},fmt=x=>x.toFixed(3);
  const orbitNames={radial:'零初速径向落体，无公转周期',circle:'圆（椭圆特例）',ellipse:'闭合椭圆参考轨道',hyperbola:'开放轨道，无椭圆周期',parabola:'开放临界轨道，无有限周期','pre-impact':'将碰实体表面前，停止'};
  function drawStage(mode){
    const p=panel(0),ox=420,oy=mode==='launch'?480:440,scale=60;
    Object.assign(p.dataset,{lab:'ch28',mode});
    txt(p,mode==='launch'?'只改初速：轨道一定闭合，速率一定不变？':'只改半长轴：变大两倍，周期也是两倍？',95,95,undefined,{size:29,weight:650});
    txt(p,'缩尺教学模型（非真实太阳尺度）：m=.1 kg，μ=1 m³/s²',95,140,undefined,{size:21,fill:COL.dim});
    txt(p,mode==='launch'?'初位r₀=1 m，初速竖直向上；实体中心半径.15 m':'同一中心，e=.4；从近日点开始，观测完整一周',95,175,undefined,{size:21,fill:COL.dim});
    const status=txt(p,'',95,211,undefined,{size:20,fill:COL.dim});
    const outline=path(p,'',{stroke:COL.faint,'stroke-width':2,'stroke-dasharray':'6 6'}),sectors=G(p),trail=path(p,'',{stroke:BLUE,'stroke-width':3}),dots=G(p);
    mk('circle',{cx:ox,cy:oy,r:BODY*scale,fill:ORAN,stroke:INK,'stroke-width':2},p);txt(p,'O',ox-25,oy+27,undefined,{size:20,fill:COL.dim});
    const ball=spot(p,ox+scale,oy,5,BLUE);put(ball,{s:1,o:1});ball.dataset.role='ball';
    const vectors=G(p);
    function vec(color,role){const a=path(vectors,'',{stroke:color,'stroke-width':3}),b=path(vectors,'',{stroke:color,fill:color});b.dataset.role=role;return [a,b];}
    const velocity=vec(ORAN,'velocity'),force=vec(RED,'force'),accel=vec(GRN,'acceleration');
    txt(vectors,'a平移示意，非第三个力',570,270,undefined,{size:19,fill:GRN});mk('circle',{cx:750,cy:430,r:3,fill:COL.dim},vectors);
    const forceRead=txt(p,'',95,600,undefined,{size:20,fill:COL.dim});
    txt(p,'v×20；F×15；a×1.5另原点；x/y同尺60舞台/m',95,630,undefined,{size:18,fill:COL.dim});
    const energy=G(p);txt(energy,'K/U：U以无穷远为零；条长180舞台/J',95,657,undefined,{size:18,fill:COL.dim});
    const energyRead=txt(energy,'',95,687,undefined,{size:18,fill:COL.dim});
    line(energy,'M650 640V700',1.5,COL.dim);txt(energy,'0',650,632,undefined,{size:16,fill:COL.dim,anchor:'middle'});txt(energy,'K',510,657,undefined,{size:18,fill:ORAN});txt(energy,'U',510,687,undefined,{size:18,fill:BLUE});
    const kbar=mk('rect',{x:650,y:646,width:0,height:12,fill:ORAN},energy),ubar=mk('rect',{x:650,y:676,width:0,height:12,fill:BLUE},energy);kbar.dataset.role='K-bar';ubar.dataset.role='U-bar';
    const plots=[{x:145,key:'speed',max:4,label:'速率 |v| / (m/s)',color:ORAN},{x:510,key:'area',max:mode==='launch'?2.1:12.5,label:'累计扫掠面积 S / m²',color:BLUE}];
    plots.forEach(c=>{c.py=v=>835-70*v/c.max;arw(p,c.x,835,c.x+252,835,COL.dim,2);arw(p,c.x,835,c.x,754,COL.dim,2);txt(p,c.label,c.x-20,730,undefined,{size:20,fill:c.color});
      for(const v of [c.max/2,c.max])txt(p,String(v),c.x-12,c.py(v)+5,undefined,{size:16,fill:COL.dim,anchor:'end'});
      c.ticks=[0,.5,1].map(q=>txt(p,'',c.x+240*q,860,undefined,{size:16,fill:COL.dim,anchor:'middle'}));txt(p,'t/s',c.x+272,860,undefined,{size:17,fill:COL.dim});c.path=path(p,'',{stroke:c.color,'stroke-width':3});c.path.dataset.plot=c.key;
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,t),x=ox+scale*z.x,y=oy-scale*z.y,px=q=>ox+scale*q.x,py=q=>oy-scale*q.y;put(ball,{x,y});
      let qs=launched?Array.from({length:201},(_,i)=>sample(s,z.t*i/200)):[];
      if(launched&&s.a!==null&&s.a*(1+s.e)<=4){const eccentricX=(s.r0*s.v0*s.v0/s.mu-1),cx=ox-scale*s.a*eccentricX,a=scale*s.a,b=a*Math.sqrt(Math.max(0,1-s.e*s.e));outline.setAttribute('d',`M${cx+a} ${oy}A${a} ${b} 0 1 1 ${cx-a} ${oy}A${a} ${b} 0 1 1 ${cx+a} ${oy}`);}else outline.setAttribute('d','');
      trail.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${px(q)} ${py(q)}`).join(''));
      dots.replaceChildren();if(launched)for(const q of times(s)){if(q.t>z.t+1e-12)break;const r=sample(s,q.t);mk('circle',{cx:px(r),cy:py(r),r:2,fill:BLUE},dots);}
      sectors.replaceChildren();const dt=s.end/10;
      if(launched&&z.t>=2*dt){
        for(const [start,color] of [[0,ORAN],[z.t-dt,GRN]]){
          const rs=Array.from({length:101},(_,i)=>sample(s,start+dt*i/100));path(sectors,`M${ox} ${oy}`+rs.map(q=>`L${px(q)} ${py(q)}`).join('')+'Z',{fill:color,'fill-opacity':.18,stroke:color,'stroke-width':1,'data-sector':color===ORAN?'first':'last'});
        }
      }
      vectors.style.visibility=showVectors&&launched?'visible':'hidden';setArw(...velocity,x,y,x+20*z.vx,y-20*z.vy,.0001);setArw(...force,x,y,x+15*z.Fx,y-15*z.Fy,.0001);setArw(...accel,750,430,750+1.5*z.ax,430-1.5*z.ay,.0001);
      status.textContent=launched?`t=${fmt(z.t)} s；${orbitNames[z.phase]}`:'先押判断：是否闭合？同一轨道各处快慢相同吗？';
      forceRead.textContent=launched?`r=${fmt(z.r)} m；|v|=${fmt(z.speed)} m/s；两扇形各Δt=${fmt(dt)} s`:'释放后显示轨迹；能容纳时显示理想点中心虚线轮廓';
      energy.style.visibility=launched?'visible':'hidden';energyRead.textContent=`K=${fmt(z.K)} J；U=${fmt(z.U)} J；总=${fmt(z.K+z.U)} J`;
      kbar.setAttribute('width',z.K*180);ubar.setAttribute('x',650+Math.min(0,z.U)*180);ubar.setAttribute('width',Math.abs(z.U)*180);
      plots.forEach(c=>{const px=t=>c.x+240*t/s.end;let d=qs.length?`M${px(qs[0].t)} ${c.py(qs[0][c.key])}`:'';
        for(let i=1;i<qs.length;i++){const a=qs[i-1],b=qs[i],h=b.t-a.t,der=q=>c.key==='area'?s.h/2:q.speed?(q.vx*q.ax+q.vy*q.ay)/q.speed:Math.hypot(q.ax,q.ay);
          d+=`C${px(a.t+h/3)} ${c.py(a[c.key]+der(a)*h/3)} ${px(b.t-h/3)} ${c.py(b[c.key]-der(b)*h/3)} ${px(b.t)} ${c.py(b[c.key])}`;}
        c.path.setAttribute('d',d);c.ticks.forEach((e,i)=>e.textContent=fmt(s.end*i/2));});
      Object.assign(p.dataset,{time:z.t,phase:z.phase,r:z.r,speed:z.speed,area:z.area,sectorDt:dt,sectorArea:s.h*dt/2,energyK:z.K,energyU:z.U});
    }
    render(model(mode==='launch'?.8:1,mode),0,false,false);return {render};
  }
  const common={teacher,title:'第28课 行星的运动',csv,
    columns:['参数','观测t/s','终态r/m','终态速率','终态'],tableCaption:'每组完整观测终态，回看不改表；碰体组止于首次表面接触前。',
    result:s=>{const z=sample(s,s.end);return [s.value,fmt(s.end),fmt(z.r),fmt(z.speed),orbitNames[z.phase]];},
    readout:(s,t)=>{const z=sample(s,t);return `t=${fmt(z.t)} s；x=${fmt(z.x)}、y=${fmt(z.y)} m；vₓ=${fmt(z.vx)}、vᵧ=${fmt(z.vy)} m/s；S=${fmt(z.area)} m²；|F|=${fmt(Math.hypot(z.Fx,z.Fy))} N；|a|=${fmt(Math.hypot(z.ax,z.ay))} m/s²`;}
  };
  const launch=INQUIRY.create({...common,id:'ch28-launch',step:1,rate:1,
    control:{label:'初始切向速度 u',unit:'m/s',min:0,max:2,step:.1,value:.8},stage:()=>drawStage('launch'),model:v=>model(v,'launch'),ready:trials=>[.8,1.2,.4,1.5].every(v=>trials.some(s=>Math.abs(s.value-v)<1e-9)),
    fixed:'缩尺教学模型，非真实太阳尺度。中心固定、μ=1 m³/s²，实体半径.15 m，质点m=.1 kg；初位(1,0)m，速度沿+y；忽略其他天体/阻力，仅改初速。观测2 s或首次碰体前；数据由模型生成，非天文实测。',
    question:'从同一位置沿同一切向方向释放：所有初速都闭合、各处都一样快吗？',options:['都闭合，沿椭圆也一样快','都闭合，但近远可能不同速','不保证闭合，同一轨道也可能变速','初速只改动画播放速度'],
    trialHint:'必须完整测.8、1.2、.4、1.5，再补1；比较等时点与同一组首/末等时扇形。',
    questions:['① .8与1.2各处速率相同吗？近/远处等时点间隔和两扇形面积有什么数值证据？','② .4与1.5为什么不能仍当成完整椭圆公转？碰体前截止与开放轨道分别意味着什么？'],
    explanation:'初速改变真实轨道和速率，不只是播放快慢。有效椭圆中中心位于焦点，近处快、远处慢；同一轨道的等时扫掠面积相同，不表示等弧长、等角度或不同行星的面积数值都相同。0是径向落体，无公转周期；1是圆特例，.4将碰实体表面而停止，1.5是开放轨道，不能强配闭合周期。虚线仅为忽略实体的理想轮廓。',
    equations:'同一条轨道：ΔS/Δt不变；只在近日点/远日点v⊥r时，r近v近=r远v远。一般位置不可把rv直接当两倍面积速度。开放轨道与碰体前的片段不冒充完整椭圆周期。',
    transfer:{question:'另一有效椭圆近日距离.5 m、远日距离1.5 m，近日速率3 m/s。求远日速率和两端瞬时面积速度。',fields:[{label:'远日速率 / (m/s)',answer:1},{label:'面积速度 / (m²/s)',answer:.75}],hint:'先说明两端v与r垂直，再令r近v近=r远v远，面积速度再乘1/2。'},
    predictionPaper:['用30秒预测：.8和1.2两组都闭合且各处同速吗？画预期轨迹并写理由，暂不查结论。'],
    paper:['先预测，再完整测.8/1.2；补1/.4/1.5，记录轨迹、近远速率、终点含义并写改错。','在有效椭圆图标中心与焦点；测同组两个相同Δt扇形，不能用等参数角或等弧长冒充等时。','画实际中心力与切向速度，解释两者一般不垂直；不把向心作用另加为第三力。','用CSV作S—t直线、|v|—t曲线，区分同一组恒定面积速度与不同组数值不必相等。','迁移：r近=.5、r远=1.5、v近=3，求v远和面积速度。写适用位置、方程、单位与改错陈述。']
  });
  const scaleLab=INQUIRY.create({...common,id:'ch28-scale',step:2,rate:4,
    tableCaption:'完整一周末态；表中t才是本组实测模型周期T，回看不改表。',
    control:{label:'轨道半长轴 a',unit:'m',min:.5,max:2,step:.25,value:1,digits:2},stage:()=>drawStage('scale'),model:a=>model(a,'scale'),ready:trials=>[1,2].every(a=>trials.some(s=>s.value===a)),
    fixed:'同一缩尺中心、μ=1 m³/s²、实体半径.15 m、m=.1 kg，椭圆偏心率固定.4；从近日点沿+y释放，只改半长轴a，观测一周。由模型配套初态生成不同大小的椭圆，不称其他初态全不变。',
    question:'同一中心，半长轴从1变为2 m，周期也是2倍吗？',options:['是，都是长度翻倍','不是，约2.83倍','不是，约4倍','轨道越大周期反而越短'],
    trialHint:'必须完整测a=1、2 m，再补.5/1.5；比较实际周期，用数据判断T与a的关系。',
    questions:['① 两组完整一周分别多久？哪项数值推翻/支持周期翻倍的预测？','② 用T²和a³重组数据后比值怎样？为什么不能直接将不同中心的轨道混用常量？'],
    explanation:'同一中心的有效椭圆，周期不与半长轴成正比。1 m约6.283 s，2 m约17.772 s，约2.83倍；T²/a³一致。固定偏心率只是控制变量；第三定律比较还必须同一中心且忽略质点对中心的反作用。第一段的碰体/开放组不是完整周期观测，不能混入拟合。',
    equations:'同一中心的有效椭圆：T²/a³=k。本模型k≈39.478 s²/m³；T₂/T₁=(a₂/a₁)^(3/2)。不要求推导中心场方程或微积分。',
    transfer:{question:'另一个同中心系统参考轨道a=2 m、T=8 s。新轨道a=8 m；另有T=1 s的轨道。分别求新周期和后者半长轴。',fields:[{label:'a=8时周期 / s',answer:64},{label:'T=1时半长轴 / m',answer:.5}],hint:'同一参考中心用比值式，先立方再开平方；反求a先平方再开立方，不套本课缩尺常量。'},
    predictionPaper:['先用30秒预测：半长轴1→2 m，周期是否翻倍？写一个可被数据推翻的理由。'],
    paper:['先预测，再完整测a=1/2，补.5/1.5；记录一周t=T，不把同一屏幕进度当相同真实时间。','列a、T、a³、T²、T²/a³表，画T²—a³并拟合；明确同一中心与单位。','用比值式解释a翻倍为什么T约2.83倍；常量不同不表示定律失效，先查中心是否相同。','迁移参考a=2、T=8：求a=8的新T及T=1的a；写规范已知、方程、代入、单位与条件。','归纳：椭圆焦点、等时等面积、同中心T²/a³三者分别回答什么？区分模型数据、真实观测与动力学解释；完成改错陈述。']
  });
  function guardStep(i){const pending=[launch,scaleLab].findIndex(l=>!l.isComplete());return Math.min(i,pending<0?(teacher.hidden?2:i):pending+1);}
  function demonstrate(mode,value){return (m,D)=>{
    const view=drawStage(mode),s=model(value,mode),c=card({x:870,y:85,w:660,maxH:720,cls:'side'},'explore-card');
    c.append(h('p','ex-kicker',mode==='scale'?'第三定律：比较同一中心的完整周期':'同一物理时钟推进，不是偏近点角匀速'),h('p','',mode==='scale'?'a=1 m：T≈6.283 s；a=2 m：T≈17.772 s。T比约2.828，T²/a³≈39.478 s²/m³。':'中心位于焦点；图中虚线是完整理想椭圆参考，实线是当前已走轨迹。两色扇形以相同真实Δt生成，不能用等角度代替等时间。'),h('p','ex-state','这是明确缩尺模型，不是太阳实测数据；力/能量为可选读图，不要求提前推导万有引力或机械能定理。'));
    clockRun(w=>{const q=Math.max(0,Math.min(1,(w-m('go'))/Math.max(.1,D-m('go')-.4)));view.render(s,s.end*q,true,teacher.vectors);},D,{tail:true});
  };}
  function method(){const p=panel(0);txt(p,'先描述，再解释：数据的身份要说清',130,150,undefined,{size:38,weight:650});
    ['真实观测：第谷记录天体位置','运动学规律：开普勒归纳轨道/面积/周期','动力学解释：下一节追问造成运动的实际作用','本页为理想模型生成数据，不冒充天文测量'].forEach((s,i)=>txt(p,s,150,300+i*125,undefined,{size:30,fill:[BLUE,ORAN,RED,GRN][i]}));}

  return {model,sample,times,csv,stumpff,launch,scaleLab,guardStep,demonstrate,method};
})();
