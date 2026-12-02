/* Rigid horizontal turntable, no slip up to the first static-friction limit.
   Clockwise positive; mathematical x right/y up. No post-slip dynamics are invented. */
'use strict';
const C26LAB = (() => {
  const PURPLE = '#8056a6';
  const fmt = x => x !== 0 && Math.abs(x) < .1 ? x.toPrecision(6) : x.toFixed(3);
  function model(value) {
    const alpha = +value, r = 1, mass = 1, g = 10, mu = .4, w0 = 1, window = 1;
    const maxForce = mu * mass * g, criticalW = Math.pow(Math.pow(maxForce / (mass * r), 2) - alpha * alpha, .25);
    const candidates = alpha === 0 ? [] : [(criticalW - w0) / alpha, (-criticalW - w0) / alpha].filter(t => t > 1e-10);
    const slipTime = candidates.length ? Math.min(...candidates) : Infinity;
    const end = Math.min(window, slipTime), stopTime = alpha < 0 ? -w0 / alpha : null;
    return { value: alpha, alpha, r, mass, g, mu, w0, window, maxForce, slipTime, end,
      limited: slipTime <= window, stopTime: stopTime !== null && stopTime <= end + 1e-10 ? stopTime : null };
  }
  function sample(s, time) {
    const t = Math.max(0, Math.min(s.end, time)), w = s.w0 + s.alpha * t, theta = s.w0 * t + .5 * s.alpha * t * t;
    const sn = Math.sin(theta), cs = Math.cos(theta), x = s.r * sn, y = s.r * cs;
    const vx = s.r * w * cs, vy = -s.r * w * sn, anx = -w * w * x, any = -w * w * y;
    const atx = s.r * s.alpha * cs, aty = -s.r * s.alpha * sn, ax = anx + atx, ay = any + aty;
    const Fx = s.mass * ax, Fy = s.mass * ay, speed = s.r * Math.abs(w), an = s.r * w * w, atSigned = s.r * s.alpha;
    const total = Math.hypot(ax, ay), friction = s.mass * total;
    const phase = s.limited && t >= s.end - 1e-10 ? 'incipient-slip' : Math.abs(w) < 1e-10 ? 'instant-rest' : w < 0 ? 'reverse' : 'forward';
    return { t, theta, w, x, y, vx, vy, speed, anx, any, atx, aty, ax, ay, an, atSigned, total, Fx, Fy, friction,
      N: s.mass * s.g, weight: s.mass * s.g, K: .5 * s.mass * speed * speed, phase };
  }
  function times(s) {
    const out = [];
    for (let n = 0; n * .05 < s.end - 1e-10; n++) out.push({ t: n * .05, kind: 'equal-time' });
    out.push({ t: s.end, kind: s.limited ? 'incipient-slip' : 'window-end' });
    if (s.stopTime !== null) {
      const row = out.find(q => Math.abs(q.t - s.stopTime) < 1e-10);
      if (row) row.kind = 'instant-rest'; else out.push({ t: s.stopTime, kind: 'instant-rest' });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function csv(trials) {
    const headers = ['trial','alpha_rad_s2','t_s','sample_kind','phase','x_m','y_up_m','vx_m_s','vy_up_m_s','speed_m_s','omega_clockwise_rad_s','theta_clockwise_rad','an_m_s2','at_clockwise_m_s2','an_x_m_s2','an_y_up_m_s2','at_x_m_s2','at_y_up_m_s2','ax_m_s2','ay_up_m_s2','a_total_m_s2','Fnet_x_N','Fnet_y_up_N','friction_actual_N','friction_limit_N','N_N','weight_N','K_J','U_J','mass_kg','radius_m','mu_static','omega0_rad_s'];
    const rows = [];
    trials.forEach((s, i) => times(s).forEach(q => {
      const z = sample(s, q.t), f = v => v.toFixed(10);
      rows.push([i+1,s.alpha,f(z.t),q.kind,z.phase,...[z.x,z.y,z.vx,z.vy,z.speed,z.w,z.theta,z.an,z.atSigned,z.anx,z.any,z.atx,z.aty,z.ax,z.ay,z.total,z.Fx,z.Fy,z.friction].map(f),s.maxForce,z.N,z.weight,f(z.K),0,s.mass,s.r,s.mu,s.w0]);
    }));
    return { headers, rows };
  }
  function drawStage() {
    const p = panel(0), ox = 285, oy = 420, scale = 145;
    p.dataset.lab = 'ch26';
    txt(p, '瞬时停下，加速度也一定为零吗？', 95, 95, undefined, { size: 34, weight: 650 });
    txt(p, '水平转盘俯视 · 与盘无相对滑动时 · x右y上、顺时针为正', 95, 140, undefined, { size: 21, fill: COL.dim });
    const status = txt(p, '', 95, 188, undefined, { size: 21, fill: COL.dim });
    mk('circle', { cx: ox, cy: oy, r: scale, fill: 'none', stroke: COL.faint, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, p);
    txt(p, 'O', ox - 25, oy + 8, undefined, { size: 22, fill: COL.dim });
    mk('circle', { cx: ox, cy: oy, r: 4, fill: COL.dim }, p);
    const dots = G(p), trace = path(p, '', { stroke: BLUE, 'stroke-width': 3 });
    const ball = spot(p, ox, oy - scale, 8, BLUE); put(ball, { s: 1, o: 1 }); ball.dataset.role = 'ball';
    const vectors = G(p);
    function vec(color, role) {
      const a = path(vectors, '', { stroke: color, 'stroke-width': 3 }), b = path(vectors, '', { fill: color, stroke: color });
      b.dataset.role = role; return [a,b];
    }
    const vel = vec(ORAN,'velocity'), force = vec(GRN,'friction'), normal = vec(BLUE,'normal'), tangent = vec(PURPLE,'tangent'), total = vec(RED,'acceleration');
    txt(vectors, '加速度平移图（不是受力图）', 495, 270, undefined, { size: 20, fill: COL.dim });
    txt(vectors, '蓝aₙ、紫aₜ、红总a；箭长×18', 495, 305, undefined, { size: 18, fill: COL.dim });
    mk('circle', { cx: 710, cy: 410, r: 3, fill: COL.dim }, vectors);
    txt(vectors, '竖直另图：N与mg平衡', 480, 570, undefined, { size: 19, fill: COL.dim });
    mk('circle', { cx: 550, cy: 470, r: 6, fill: BLUE }, vectors);
    arw(vectors,550,470,550,415,GRN,3); arw(vectors,550,470,550,525,GRN,3);
    txt(vectors,'N=10 N',575,425,undefined,{size:18,fill:GRN});txt(vectors,'mg=10 N',575,535,undefined,{size:18,fill:GRN});
    const components = txt(p,'',95,610,undefined,{size:21,fill:COL.dim});
    txt(p,'橙v×25；绿实际静摩擦×18；不再额外画“向心力”',95,645,undefined,{size:18,fill:COL.dim});
    const energy = G(p), energyText = txt(energy,'',475,225,undefined,{size:16,fill:COL.dim});
    const bar = mk('rect',{x:475,y:238,width:0,height:9,fill:ORAN},energy);
    const plots = [{x:145,key:'speed',max:2,label:'速率 |v| / (m/s)',color:ORAN},{x:510,key:'an',max:4,label:'a / (m/s²)：蓝aₙ，红总a',color:BLUE},{x:510,key:'total',max:4,color:RED}];
    plots.forEach(c => {
      c.px = t => c.x + 240*t; c.py = v => 820-v/c.max*90;
      if(c.label){
        arw(p,c.x,820,c.x+252,820,COL.dim,2);arw(p,c.x,820,c.x,724,COL.dim,2);
        txt(p,c.label,c.x-20,700,undefined,{size:20,fill:c.color});
        for(const t of [0,.5,1])txt(p,t.toFixed(1),c.px(t),846,undefined,{size:17,fill:COL.dim,anchor:'middle'});
        for(const v of [c.max/2,c.max])txt(p,String(v),c.x-12,c.py(v)+5,undefined,{size:17,fill:COL.dim,anchor:'end'});
        txt(p,'t/s',c.x+270,846,undefined,{size:17,fill:COL.dim});
      }
      c.path=path(p,'',{stroke:c.color,'stroke-width':3});c.path.dataset.plot=c.key;
    });
    function render(s,t,launched,showVectors){
      const z=sample(s,t),x=ox+scale*z.x,y=oy-scale*z.y;
      put(ball,{x,y});trace.setAttribute('d',launched?Array.from({length:81},(_,i)=>{const q=sample(s,z.t*i/80);return `${i?'L':'M'}${ox+scale*q.x} ${oy-scale*q.y}`;}).join(''):'');
      dots.replaceChildren();if(launched)for(const q of times(s).filter(q=>q.t<=z.t+1e-10&&Math.abs(q.t/.05-Math.round(q.t/.05))<1e-8)){const a=sample(s,q.t);mk('circle',{cx:ox+scale*a.x,cy:oy-scale*a.y,r:2.5,fill:BLUE},dots);}
      vectors.style.visibility=launched&&showVectors?'visible':'hidden';
      setArw(...vel,x,y,x+25*z.vx,y-25*z.vy,.0001);setArw(...force,x,y,x+18*z.Fx,y-18*z.Fy,.0001);
      setArw(...normal,710,410,710+18*z.anx,410-18*z.any,.0001);setArw(...tangent,710,410,710+18*z.atx,410-18*z.aty,.0001);setArw(...total,710,410,710+18*z.ax,410-18*z.ay,.0001);
      const names={'forward':'正向转动','reverse':'已反向','instant-rest':'瞬时停下；后续是否反向请回看','incipient-slip':'静摩擦恰到上限；不模拟起滑之后'};
      status.textContent=launched?`t=${fmt(z.t)} s；${names[z.phase]}`:'先留下预测和理由，再设置角加速度';
      components.textContent=launched?`aₙ=${fmt(z.an)}；有向aₜ=${fmt(z.atSigned)}；|a|=${fmt(z.total)} m/s²`:'m=1 kg、r=1 m、ω₀=1 rad/s；静摩擦系数0.40，g=10';
      energy.style.visibility=launched?'visible':'hidden';energyText.textContent=`K=${fmt(z.K)} J；U=0；条长50舞台/J`;bar.setAttribute('width',z.K*50);
      plots.forEach(c=>{
        if(launched && c.key==='an'){
          // Exact quadratic, not a secant approximation near the zero-normal event.
          const a0=s.r*s.w0*s.w0, control=a0+s.r*s.w0*s.alpha*z.t;
          c.path.setAttribute('d',`M${c.px(0)} ${c.py(a0)}Q${c.px(z.t/2)} ${c.py(control)} ${c.px(z.t)} ${c.py(z.an)}`);
        } else {
          const qs=!launched?[]:c.key==='total'?Array.from({length:121},(_,i)=>sample(s,z.t*i/120)):times(s).filter(q=>q.t<=z.t+1e-10).map(q=>sample(s,q.t));
          if(launched)qs.push(z);c.path.setAttribute('d',qs.map((q,i)=>`${i?'L':'M'}${c.px(q.t)} ${c.py(q[c.key])}`).join(''));
        }
      });
      Object.assign(p.dataset,{time:z.t,phase:z.phase,normal:z.an,tangent:z.atSigned,total:z.total,friction:z.friction});
    }
    render(model(0),0,false,false);return {render};
  }
  const tasks = [
    '先用30秒预测：转盘减速至物块瞬时停下，总加速度是否也为零？写理由。完整测α=0、−2、2 rad/s²；只改α，其他条件固定。',
    '回看α=−2的t=.5 s及两侧：记录v、aₙ、aₜ、总a与实际摩擦；画速度与实际受力，不另加“向心力”。写原预测被什么数值支持/推翻。',
    '分解：aₙ=rω²=v²/r，有向aₜ=rα，总a为矢量和。切向正方向按盘的顺时针切线规定，不随反向翻转；速率是否增加还要比较ω与α的符号。',
    '临界：写ω=ω₀+αt=0的停转判据；写m√[(rω²)²+(rα)²]≤μₛmg的无相对滑动条件。α=2时求首次到上限时刻，不能只用aₙ检验摩擦，也不能延长本模型到起滑后。',
    '迁移：新r=.5 m、ω=2 rad/s、α=2 rad/s²，求aₙ、有向aₜ和总a；m=1、μₛ=.5、g=10时能否不滑？同轴且固连与不打滑传动分别固定什么量？写方程、单位和改错陈述。'
  ];
  const lab=INQUIRY.create({id:'ch26-turntable',step:1,title:'第26课 向心加速度',stage:drawStage,model,csv,rate:.6,
    fixed:'水平刚性转盘，物块m=1 kg、初始r=1 m、ω₀=1 rad/s，μₛ=.40、g=10。电机保持设定角加速度α（顺时针为正），仅静摩擦水平带动物块。只改α；保持无相对滑动，到1 s或静摩擦首次达4 N时结束，不模拟起滑之后。',
    question:'转盘减速至物块瞬时停下时，总加速度是否也一定为零？',options:['一定为零，因为此时速度为零','不一定，必须分别看法向与切向分量','一定指向圆心且非零','有速度才可能有加速度'],
    control:{label:'有向角加速度 α',unit:'rad/s²',min:-2,max:2,step:.5,value:0},
    trialHint:'完整测α=0、−2、2。特别回看−2组的t=.5 s及两侧；2组终点为何不足1 s？',
    ready:trials=>[0,-2,2].every(v=>trials.some(s=>s.value===v)),
    columns:['α','终态t/s','aₙ','有向aₜ','总a','实际f/N'],tableCaption:'各组完整观测终态；单位a为m/s²；回看不改表。临界组止于起滑前。',
    result:s=>{const z=sample(s,s.end);return [s.alpha,s.end.toFixed(6),fmt(z.an),fmt(z.atSigned),fmt(z.total),fmt(z.friction)];},
    readout:(s,t)=>{const z=sample(s,t);return `t=${fmt(z.t)} s；ω=${fmt(z.w)} rad/s，|v|=${fmt(z.speed)} m/s；aₙ=${fmt(z.an)}，有向aₜ=${fmt(z.atSigned)}，|a|=${fmt(z.total)} m/s²；实际f=${fmt(z.friction)} N；x=${fmt(z.x)}，y=${fmt(z.y)} m`;},
    questions:['① α=−2在t=.5 s，v、aₙ、有向aₜ、总a分别是多少？前后速度怎样？用数据检验预测。','② α=2组为什么提前结束？实际摩擦提供哪些加速度分量；只按mv²/r能否检查无相对滑动？'],
    explanation:'瞬时速度为零不代表总加速度为零。α=−2、t=.5时ω=0，法向分量为0，但有向切向分量为−2 m/s²，总a大小2，之后反向。α=0为匀速圆周，只有法向分量。α=2时摩擦既要改变速度方向也要改变速率，先达到总摩擦上限，不能仍假装随盘转。',
    equations:'ω=1+αt；aₙ=rω²=v²/r，有向aₜ=rα；|a|=√(aₙ²+aₜ²)。实际f=m|a|≤μₛmg=4 N；α=2时(1+2t)⁴+4=16，t=(12^(1/4)−1)/2≈.430605 s。末态为恰到上限的左极限，不是滑动段。停转ω=0是方向反转的真实边界，不是摩擦失效。',
    transfer:{question:'新r=.5 m、ω=2 rad/s、α=2 rad/s²，求法向加速度和有向切向加速度；纸上再判断m=1、μₛ=.5时是否能不滑。',fields:[{label:'法向加速度 / (m/s²)',answer:2},{label:'有向切向加速度 / (m/s²)',answer:1}],hint:'分别使用rω²与rα，再合成；不要把总加速度直接当成rω²。'},
    predictionPaper:['用30秒预测：转盘减速到物块瞬时停下，总加速度是否也为零？写理由和示意图。'],paper:tasks
  });
  function demonstrate(alpha){return (m,D)=>{const view=drawStage(),s=model(alpha);const c=card({x:870,y:90,w:660,maxH:720,cls:'side'},'explore-card'),read=h('p','ex-readout');
    c.append(h('p','ex-kicker','从实际摩擦分析运动'),h('p','',`α=${alpha} rad/s²；m=r=1（SI），ω₀=1 rad/s，μₛ=.40。`),read,h('p','','蓝法向、紫切向、红总加速度为平移示意；绿箭才是物块实际受到的水平静摩擦。竖直N、mg另图平衡。'),h('p','','aₙ=v²/r=ω²r；有向aₜ=rα；|a|=√(aₙ²+aₜ²)。α=0才在整个运动中只有法向分量。'),h('p','ex-state','非匀速运动不要把瞬时ω套进整圈周期公式。表征使用同一物理时钟。'));
    const pose=t=>{const elapsed=s.end*Math.max(0,Math.min(1,(t-m('go'))/Math.max(.1,D-m('go')-.4)));view.render(s,elapsed,true,true);const z=sample(s,elapsed);read.textContent=`t=${fmt(z.t)} s；|v|=${fmt(z.speed)} m/s；aₙ=${fmt(z.an)}，有向aₜ=${fmt(z.atSigned)}，|a|=${fmt(z.total)} m/s²`;};pose(0);clockRun(pose,D,{tail:true});};}
  function difference(m,D){
    const p=panel(0);txt(p,'匀速圆周：先作矢量差，再让时间间隔趋近0',95,95,undefined,{size:34,weight:650});
    txt(p,'两点对称取在中点时刻两侧；v=2 m/s、r=1 m、ω=2 rad/s',95,145,undefined,{size:23,fill:COL.dim});
    const ox=300,oy=445,scale=140;mk('circle',{cx:ox,cy:oy,r:scale,fill:'none',stroke:COL.faint,'stroke-width':2},p);
    line(p,'M300 305V445',2,COL.dim,{'stroke-dasharray':'6 6'});txt(p,'O',280,480,undefined,{size:23});txt(p,'中点时刻',215,275,undefined,{size:22,fill:COL.dim});
    const balls=[-1,1].map(()=>mk('circle',{cx:0,cy:0,r:8,fill:BLUE},p));
    const make=color=>[path(p,'',{stroke:color,'stroke-width':3}),path(p,'',{fill:color,stroke:color})];
    const local=[make(ORAN),make(ORAN)],shared=[make(BLUE),make(ORAN)],dv=make(RED);
    txt(p,'平移到同一起点',600,265,undefined,{size:24});txt(p,'v₁（蓝）与v₂（橙）',600,310,undefined,{size:22,fill:COL.dim});
    txt(p,'Δv从v₁的箭头端指向v₂的箭头端',600,540,undefined,{size:23,fill:RED});
    const read=txt(p,'',95,650,undefined,{size:24,fill:COL.dim});
    txt(p,'Δv/Δt指向中点时刻的圆心；有限间隔不冒充端点的瞬时加速度',95,710,undefined,{size:25,fill:RED});
    txt(p,'当Δt→0，大小趋于v²/r=4 m/s²；此推导限于匀速圆周',95,770,undefined,{size:25});
    const pose=t=>{const q=Math.max(0,Math.min(1,(t-m('go'))/Math.max(.1,D-m('go')-.4))),angle=.8-.72*q,half=angle/2,v=2;
      [-1,1].forEach((sign,i)=>{const theta=sign*half,x=ox+scale*Math.sin(theta),y=oy-scale*Math.cos(theta);balls[i].setAttribute('cx',x);balls[i].setAttribute('cy',y);setArw(...local[i],x,y,x+60*v*Math.cos(theta),y+60*v*Math.sin(theta),.0001);setArw(...shared[i],620,410,620+90*v*Math.cos(theta),410+90*v*Math.sin(theta),.0001);});
      const xx=620+180*Math.cos(half),dy=180*Math.sin(half);setArw(...dv,xx,410-dy,xx,410+dy,.0001);
      read.textContent=`Δθ=${angle.toFixed(3)} rad；Δt=${(angle/2).toFixed(3)} s；|Δv|/Δt=${(4*Math.sin(half)/half).toFixed(6)} m/s²`;
      Object.assign(p.dataset,{delta:angle,dt:angle/2,quotient:4*Math.sin(half)/half});};pose(0);clockRun(pose,D,{tail:true});
  }
  function compare(m,D){
    const p=panel(0);txt(p,'先固定相同量，比较才有意义',95,95,undefined,{size:36,weight:650});
    txt(p,'同轴且固连：ω=2 rad/s',95,185,undefined,{size:28,fill:BLUE});
    [50,100].forEach(r=>mk('circle',{cx:500,cy:335,r,fill:'none',stroke:COL.faint,'stroke-width':2},p));
    mk('circle',{cx:500,cy:335,r:4,fill:COL.dim},p);txt(p,'共同轴O',430,460,undefined,{size:22,fill:COL.dim});
    mk('circle',{cx:500,cy:285,r:7,fill:BLUE},p);arw(p,500,285,525,285,ORAN,3);arw(p,500,285,500,321,RED,3);
    mk('circle',{cx:600,cy:335,r:7,fill:BLUE},p);arw(p,600,335,600,385,ORAN,3);arw(p,600,335,528,335,RED,3);
    txt(p,'内点r=.5 m；v=1 m/s；aₙ=2 m/s²',740,315,undefined,{size:22});
    txt(p,'外点r=1 m；v=2 m/s；aₙ=4 m/s²',740,370,undefined,{size:22});
    txt(p,'不打滑传动：边缘|v|=1 m/s',95,505,undefined,{size:28,fill:BLUE});
    [.5,1].forEach((r,i)=>{const cx=310+i*490,cy=660,rad=r*100,an=1/r;mk('circle',{cx,cy,r:rad,fill:'none',stroke:COL.faint,'stroke-width':2},p);mk('circle',{cx,cy:cy-rad,r:7,fill:BLUE},p);arw(p,cx,cy-rad,cx+25,cy-rad,ORAN,3);arw(p,cx,cy-rad,cx,cy-rad+18*an,RED,3);txt(p,`r=${r} m；v=1 m/s；aₙ=${an} m/s²`,cx-140,785,undefined,{size:22});});
    txt(p,'两行是两组独立的瞬时局部比较；下行不绘制传动机构，不据此推断起滑阈值',95,850,undefined,{size:23,fill:COL.dim});
  }
  return {model,sample,times,csv,lab,guardStep:lab.guardStep,demonstrate,difference,compare};
})();
