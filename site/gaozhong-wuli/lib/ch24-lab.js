/* Circular kinematics. Clockwise positive; local x right and y up, origin at each axle. */
'use strict';
const C24LAB = (() => {
  const END = 4, MASS_NOTE = '参考质点m=1 kg，外部驱动维持运动；只反算合力，不分解电机/摩擦。a和F合为后续课选看，不要求本课计算。观测4 s结束非停转。';
  const fmt = v => v !== 0 && Math.abs(v) < .1 ? v.toPrecision(6) : v.toFixed(3);
  function model(value, mode = 'disk') {
    const v = +value;
    return { mode, value: v, end: END, mass: 1,
      rA: mode === 'belt' ? .3 : .2, rB: mode === 'disk' ? v : mode === 'belt' ? .15 : .6,
      wA: mode === 'disk' ? Math.PI / 2 : mode === 'belt' ? 2 : 1,
      wB: mode === 'disk' ? Math.PI / 2 : v, beltSpeed: mode === 'belt' ? .6 : null };
  }
  function sample(s, time, point) {
    const t = Math.max(0, Math.min(time, s.end)), r = point === 'A' ? s.rA : s.rB, w = point === 'A' ? s.wA : s.wB;
    const theta = w * t, x = r * Math.cos(theta), y = -r * Math.sin(theta);
    const ax = -w * w * x, ay = -w * w * y;
    return { t, r, w, theta, arc: r * theta, x, y, vx: -r * w * Math.sin(theta), vy: -r * w * Math.cos(theta),
      ax, ay, Fx: s.mass * ax, Fy: s.mass * ay, acceleration: r * w * w, force: s.mass * r * w * w,
      speed: r * w, period: 2 * Math.PI / w, frequency: w / (2 * Math.PI),
      slip: s.mode === 'belt' ? s.beltSpeed - s.rB * s.wB : null };
  }
  function times() { return Array.from({ length: 41 }, (_, i) => i / 10); }
  function csv(trials) {
    const headers = ['trial', 'mode', 'parameter', 'point', 't_s', 'r_m', 'omega_rad_s', 'theta_clockwise_rad', 'arc_m', 'x_local_m', 'y_local_up_m', 'vx_m_s', 'vy_up_m_s', 'ax_m_s2', 'ay_up_m_s2', 'Fnet_x_N', 'Fnet_y_up_N', 'mass_kg', 'speed_m_s', 'period_s', 'frequency_Hz', 'belt_speed_m_s', 'belt_minus_Brim_m_s'];
    const rows = [];
    trials.forEach((s, i) => times().forEach(t => ['A', 'B'].forEach(point => {
      const z = sample(s, t, point), f = v => v === null ? '' : v.toFixed(10);
      rows.push([i + 1, s.mode, s.value, point, f(z.t), f(z.r), f(z.w), f(z.theta), f(z.arc), f(z.x), f(z.y), f(z.vx), f(z.vy), f(z.ax), f(z.ay), f(z.Fx), f(z.Fy), s.mass, f(z.speed), f(z.period), f(z.frequency), f(s.beltSpeed), f(z.slip)]);
    })));
    return { headers, rows };
  }
  const paper = [
    '先各用30秒预测：①刚性盘上r=0.20 m的A与r=0.60 m的B，谁转得快、谁走得快？②共轴但未固连，两轮角速度必相同吗？③皮带与小轮允许相对滑动，轮缘线速度必等于带速吗？分别写理由。',
    '基础：刚性盘ω=π/2 rad/s。B半径取0.20、0.60 m，记录t=2 s的转角、弧长与速率；画两点速度方向，用θ=ωt、s=rθ、v=ωr、T=2π/ω写规范步骤。',
    '数据：导出CSV，分别作θ—t、s—t图，写斜率单位；再作不同半径B的v—r图。注意速率—t恒定不表示速度矢量不变，x、y均以各自轴心为原点。',
    '前提失效：共轴独立轮取ωB=1、1.5 rad/s，与ωA=1对照；皮带速率0.60 m/s、小轮r=0.15 m，试ωB=2、4、5 rad/s。写“ωA=ωB”的固连条件及“不滑时u=ωBrB”的判据，列出带与轮缘的相对速率。这个模型能否求起滑摩擦阈值？',
    '迁移与改错：刚性盘ω=2 rad/s、rA=0.15 m、rB=0.45 m，求两点速率；独立共轴轮B的r=0.60 m、3 s转3 rad，求ωB和速率；带速0.80 m/s、小轮r=0.20 m，求不相对滑动时ωB，若实测3 rad/s相对速率多少。每题写方程、单位、条件，并写“原来以为……证据……现在修正为……”。'
  ];
  function drawStage(mode = 'disk', showSecant = false) {
    const p = panel(0), isBelt = mode === 'belt', scale = isBelt ? 300 : 230;
    p.dataset.lab = 'ch24'; p.dataset.mode = mode;
    const headings = { disk: '同盘不同半径：“快”指什么？', axle: '共轴但未固连，结论还成立吗？', belt: '带与轮缘是否始终一起走？' };
    txt(p, headings[mode], 95, 95, undefined, { size: 35, weight: 650 });
    txt(p, '顺时针转角为正；各自轴心为原点，x右、y上；图中同一几何比尺', 95, 140, undefined, { size: 21, fill: COL.dim });
    const status = txt(p, '未启动；先在右侧留下预测', 95, 185, undefined, { size: 23, fill: COL.dim });
    const centers = isBelt ? { A: [255, 420], B: [625, 420] } : { A: [400, 400], B: [400, 400] };
    const track = {}, radius = {}, balls = {}, arrows = {}, dots = G(p), vec = G(p);
    let belt, beltMarkers = [], beltLen = 0;
    if (isBelt) {
      const [ax, cy] = centers.A, [bx] = centers.B, ra = .3 * scale, rb = .15 * scale;
      const nx = (ra - rb) / (bx - ax), ny = -Math.sqrt(1 - nx * nx);
      const topA = [ax + ra * nx, cy + ra * ny], topB = [bx + rb * nx, cy + rb * ny];
      const bottomA = [ax + ra * nx, cy - ra * ny], bottomB = [bx + rb * nx, cy - rb * ny];
      belt = path(p, `M${topA}L${topB}A${rb} ${rb} 0 0 1 ${bottomB}L${bottomA}A${ra} ${ra} 0 1 1 ${topA}Z`, { fill: 'none', stroke: COL.dim, 'stroke-width': 5 });
      belt.dataset.role = 'belt'; beltLen = belt.getTotalLength();
      beltMarkers = Array.from({ length: 12 }, () => { const el = mk('circle', { r: 4, fill: ORAN }, p); el.dataset.role = 'belt-mark'; return el; });
      txt(p, '上侧带向右；橙点是带上标记', 300, 295, undefined, { size: 22, fill: COL.dim });
      txt(p, '大轮A：r=0.30 m', 140, 555, undefined, { size: 22, fill: GRN });
      txt(p, '小轮B：r=0.15 m', 510, 555, undefined, { size: 22, fill: BLUE });
    } else {
      // The disk outline is a fixed object; moving B does not resize it.
      mk('circle', { cx: 400, cy: 400, r: .8 * scale, fill: mode === 'disk' ? '#e7ebed' : 'none', 'fill-opacity': .35, stroke: COL.faint, 'stroke-width': 2 }, p);

    }
    for (const point of ['A', 'B']) {
      const color = point === 'A' ? GRN : BLUE, [cx, cy] = centers[point];
      track[point] = mk('circle', { cx, cy, r: 1, fill: 'none', stroke: color, 'stroke-width': 2 }, p);
      radius[point] = path(p, '', { stroke: color, 'stroke-width': 2, 'stroke-dasharray': point === 'B' ? '5 5' : 'none' });
      balls[point] = spot(p, cx, cy, point === 'A' ? 9 : 5, color); put(balls[point], { o: 1, s: 1 }); balls[point].dataset.point = point;
      arrows[point] = [path(vec, '', { stroke: ORAN, 'stroke-width': 3 }), path(vec, '', { fill: ORAN, stroke: ORAN })];
      arrows[point][1].dataset.point = point;
    }
    Object.values(centers).forEach(([cx, cy]) => mk('circle', { cx, cy, r: 4, fill: COL.dim }, p));
    const extra = G(p); extra.dataset.role = 'extra-vectors';
    const accel = [path(extra, '', { stroke: RED, 'stroke-width': 3 }), path(extra, '', { fill: RED, stroke: RED })];
    const force = [path(extra, '', { stroke: GRN, 'stroke-width': 3 }), path(extra, '', { fill: GRN, stroke: GRN })];
    accel[1].dataset.role = 'acceleration'; force[1].dataset.role = 'force';
    const accelText = txt(extra, '', 655, 235, undefined, { size: 17, fill: RED });
    const forceText = txt(extra, '', 720, 430, undefined, { size: 17, fill: GRN });
    txt(extra, 'B矢量平移，选看', 670, 210, undefined, { size: 17, fill: COL.dim });
    const secant = showSecant ? path(p, '', { stroke: BLUE, 'stroke-width': 2.5, 'stroke-dasharray': '6 5' }) : null;
    const neighbor = showSecant ? mk('circle', { r: 6, fill: BOARD, stroke: BLUE, 'stroke-width': 2 }, p) : null;
    const relation = txt(p, '', 95, 630, undefined, { size: 23, fill: COL.dim });
    txt(p, 'A绿/B蓝；橙v×70；右侧B红a×10、绿F合×10（对应SI单位）；点间隔0.20 s', 95, 660, undefined, { size: 17, fill: COL.dim });
    const charts = [
      { x: 145, max: 8, key: 'arc', label: '累计弧长 s / m' },
      { x: 510, max: 1.6, key: 'speed', label: '速率 |v| / (m/s)' }
    ];
    charts.forEach(c => {
      c.px = t => c.x + 240 * t / END; c.py = v => 820 - 112 * v / c.max;
      arw(p, c.x, 820, c.x + 255, 820, COL.dim, 2); arw(p, c.x, 820, c.x, 695, COL.dim, 2);
      txt(p, c.label, c.x - 20, 690, undefined, { size: 21, fill: COL.dim });
      for (const t of [0, 2, 4]) {
        line(p, `M${c.px(t)} 817v6`, 1.5, COL.dim);
        txt(p, String(t), c.px(t), 847, undefined, { size: 17, fill: COL.dim, anchor: 'middle' });
      }
      for (const v of [c.max / 2, c.max]) txt(p, String(v), c.x - 12, c.py(v) + 5, undefined, { size: 17, fill: COL.dim, anchor: 'end' });
      txt(p, 't/s', c.x + 250, 847, undefined, { size: 17, fill: COL.dim });
      c.paths = ['A', 'B'].map(point => path(p, '', { stroke: point === 'A' ? GRN : BLUE, 'stroke-width': point === 'A' ? 5 : 2.5, 'stroke-dasharray': point === 'B' ? '6 4' : 'none' }));
      c.paths.forEach((el, i) => { el.dataset.plot = c.key; el.dataset.point = i ? 'B' : 'A'; });
    });
    function render(s, time, launched, showVectors, delta = .8) {
      const t = Math.max(0, Math.min(s.end, time));
      dots.replaceChildren();
      ['A', 'B'].forEach((point, i) => {
        const z = sample(s, t, point), [cx, cy] = centers[point], x = cx + z.x * scale, y = cy - z.y * scale;
        track[point].setAttribute('r', z.r * scale);
        radius[point].setAttribute('d', `M${cx} ${cy}L${x} ${y}`); put(balls[point], { x, y });
        setArw(...arrows[point], x, y, x + z.vx * 70, y - z.vy * 70, .0001);
        if (launched) for (let n = 0; n * .2 <= t + 1e-9; n++) {
          const q = sample(s, n * .2, point);
          mk('circle', { cx: cx + q.x * scale, cy: cy - q.y * scale, r: point === 'A' ? 3.5 : 2, fill: point === 'A' ? GRN : BLUE }, dots);
        }
        charts.forEach(c => {
          const first = sample(s, 0, point);
          c.paths[i].setAttribute('d', launched ? `M${c.px(0)} ${c.py(first[c.key])}L${c.px(t)} ${c.py(z[c.key])}` : '');
        });
      });
      if (secant) {
        const z = sample(s, t, 'B'), [cx, cy] = centers.B;
        const px = cx + z.x * scale, py = cy - z.y * scale;
        const qx = cx + z.r * Math.cos(z.theta + delta) * scale, qy = cy + z.r * Math.sin(z.theta + delta) * scale;
        secant.setAttribute('d', `M${px} ${py}L${qx} ${qy}`);
        neighbor.setAttribute('cx', qx); neighbor.setAttribute('cy', qy);
      }
      if (belt) beltMarkers.forEach((el, i) => {
        const q = belt.getPointAtLength((i / beltMarkers.length * beltLen + s.beltSpeed * scale * t) % beltLen);
        el.setAttribute('cx', q.x); el.setAttribute('cy', q.y);
      });
      vec.style.visibility = showVectors && launched ? 'visible' : 'hidden';
      extra.style.visibility = showVectors && launched ? 'visible' : 'hidden';
      const b = sample(s, t, 'B');
      setArw(...accel, 750, 335, 750 + b.ax * 10, 335 - b.ay * 10, .0001);
      setArw(...force, 750, 520, 750 + b.Fx * 10, 520 - b.Fy * 10, .0001);
      accelText.textContent = `B |a|=${fmt(b.acceleration)} m/s²`;
      forceText.textContent = `B |F合|=${fmt(b.force)} N`;
      relation.textContent = !launched ? '预测后启动，比较同一时刻的转角、弧长和速率。' : isBelt ?
        `带−B轮缘=${fmt(s.beltSpeed - s.rB * s.wB)} m/s；${Math.abs(s.beltSpeed - s.rB * s.wB) < 1e-9 ? '无相对滑动' : '存在相对滑动（电机维持给定运动）'}` :
        `A：θ=${fmt(s.wA * t)} rad；B：θ=${fmt(s.wB * t)} rad（累计角，不按一圈取余）`;
      if (secant && launched) relation.textContent = `空心Q在P之后Δt=${fmt(delta / s.wB)} s；虚线PQ是割线，橙箭头沿P点切线`;
      status.textContent = !launched ? '未启动；先在右侧留下预测' : `t=${fmt(t)} s；${t >= s.end ? '观测结束，非停转' : '同一时钟观测'}；运动速率未被播放器改写`;
      p.dataset.time = t; p.dataset.slip = isBelt ? s.beltSpeed - s.rB * s.wB : ''; p.dataset.value = s.value;
    }
    render(model(mode === 'disk' ? .6 : mode === 'axle' ? 1.5 : 2, mode), 0, false, false);
    return { render };
  }
  const teacher = { hidden: false, locked: false, vectors: true };
  const common = { title: '第24课 圆周运动任务', teacher, rate: 1, runLabel: '启动并计时', csv, paper,
    tableCaption: '每组完整4 s观测结果（回看不改写本表）',
    readout: (s, t) => {
      const a = sample(s, t, 'A'), b = sample(s, t, 'B');
      return `t=${fmt(a.t)} s；A：θ=${fmt(a.theta)} rad，s=${fmt(a.arc)} m，|v|=${fmt(a.speed)} m/s；B：θ=${fmt(b.theta)} rad，s=${fmt(b.arc)} m，|v|=${fmt(b.speed)} m/s；选看B：|a|=${fmt(b.acceleration)} m/s²，|F合|=${fmt(b.force)} N`;
    },
    columns: ['参数', 'θA/rad', 'θB/rad', '|vA|/(m/s)', '|vB|/(m/s)'],
    result: s => [s.value, s.wA * END, s.wB * END, s.rA * s.wA, s.rB * s.wB].map(fmt)
  };
  const disk = INQUIRY.create({ ...common, id: 'ch24-disk', step: 1, stage: () => drawStage('disk'), model: v => model(v, 'disk'),
    predictionPaper: ['先用30秒预测：同一刚性盘上，A半径0.20 m、B半径0.60 m，同一时间谁的转角大、谁的弧长大？写理由。'],
    paper: ['保留同盘预测与原理由，实验后用数据修改。', paper[1], paper[2], '画t=2 s时两点的速度方向。解释速率—t水平线是否表示速度矢量不变。', '迁移：新刚性盘ω=2 rad/s，rA=0.15 m、rB=0.45 m，写方程求两点速率。'],
    fixed: '同一刚性转盘，A半径0.20 m；ω=π/2 rad/s；只改B测点半径，其余固定。' + MASS_NOTE,
    question: 'B半径0.60 m、A半径0.20 m，同一时间里谁转过的角大、谁走过的弧长大？',
    options: ['B转角与弧长都更大', '转角相同，B弧长更大', '转角与弧长都相同', 'A转角更大，B弧长更大'],
    control: { label: 'B测点半径 rB', unit: 'm', min: .1, max: .8, step: .1, value: .6, digits: 2 },
    trialHint: '至少完成rB=0.20、0.60 m两组。回看同一时刻，比较转角、弧长、速率和速度方向。',
    ready: trials => trials.some(s => Math.abs(s.value - .2) < 1e-9) && trials.some(s => Math.abs(s.value - .6) < 1e-9),
    questions: ['① 写出两组半径、同一时刻的转角与弧长，证据支持哪种“快”？', '② 速率—t是水平线，为什么速度仍改变？写出半径与角速度的控制关系。'],
    explanation: '同一刚性盘保证各点在相同时间转过相同角度；半径更大，走过的弧长更多、线速度大小更大。不能只说“外侧转得更快”。速率图水平只表示大小不变，速度方向仍沿切线不断改变。',
    equations: 'θ=ωt；s=rθ；v=ωr；T=2π/ω=4 s；f=1/T=0.25 Hz。rB=0.60 m时，vB=0.30π m/s；rA=0.20 m时，vA=0.10π m/s。',
    transfer: { question: '新转盘ω=2 rad/s，A、B半径0.15、0.45 m。求两点速率。', fields: [{ label: 'A速率 / (m/s)', answer: .3 }, { label: 'B速率 / (m/s)', answer: .9 }], hint: '先判断相同的角速度，再分别代入各自半径。' }
  });
  const axle = INQUIRY.create({ ...common, id: 'ch24-axle', step: 2, stage: () => drawStage('axle'), model: v => model(v, 'axle'),
    predictionPaper: ['先用30秒预测：两个轮子只共轴、没有固连，是否必须角速度相同？写理由。'],
    paper: ['保留共轴独立轮的预测与原理由，实验后改错。', 'A、B半径0.20、0.60 m，ωA=1 rad/s，ωB取1、1.5。分别求4 s内转角与两点速率。', '导出本段CSV，分别作两轮θ—t图并比较斜率。', '写出固连时相对转角的条件。仅共轴是否足够？举一组已实测数据反驳。', '迁移：B半径0.60 m、3 s均匀转3 rad，求角速度与速率，写规范步骤。'],
    fixed: '两个共轴独立轮，无刚性连接，各由电机维持匀速转动；rA=0.20 m，rB=0.60 m，ωA=1 rad/s；只改ωB。' + MASS_NOTE,
    question: '只有转轴位置相同、没有固连，是否就能断言ωA=ωB？',
    options: ['能，共轴就必须一样', '不能，还要检验固连条件', '能，半径大的角速度必定小'],
    control: { label: '独立轮B角速度 ωB', unit: 'rad/s', min: .5, max: 2.5, step: .5, value: 1.5 },
    trialHint: '分别测ωB=1、1.5 rad/s。比较同一4 s内累计转角；程序不会替你把独立轮调成同速。',
    ready: trials => trials.some(s => s.value === 1) && trials.some(s => s.value === 1.5),
    questions: ['① 两次实验的ωB、累计转角分别是多少，与A怎样比较？', '② “共轴”与“同一刚体固连”哪一个才保证相同角速度？写出失效前提。'],
    explanation: '转轴位置相同只是几何条件。两个独立轮可由不同电机保持不同角速度；只有同一刚体或同轴固连不相对转动，才保证角速度相同。本实验不是模拟连接断裂，只检验缺少固连时推论失效。',
    equations: 'θA=ωAt=1×4=4 rad；ωB=1时θB=4 rad，ωB=1.5时θB=6 rad。固连判据：θB−θA恒定，因而ωB=ωA；仅共轴不能推出这一式。',
    transfer: { question: '独立共轴轮B的r=0.60 m，3 s转过3 rad，均匀转动。求ωB及速率。', fields: [{ label: 'B角速度 / (rad/s)', answer: 1 }, { label: 'B速率 / (m/s)', answer: .6 }], hint: '用实测转角和时间求角速度，不从“共轴”假定它等于另一轮。' }
  });
  const belt = INQUIRY.create({ ...common, id: 'ch24-belt', step: 3, stage: () => drawStage('belt'), model: v => model(v, 'belt'),
    predictionPaper: ['先用30秒预测：皮带连接、但允许小轮与带相对滑动，轮缘速率是否总等于带速？写理由。'],
    fixed: '开口、不可伸长的理想皮带；大轮A半径0.30 m、ωA=2 rad/s且与带不滑，带速0.60 m/s。小轮B半径0.15 m，由独立电机维持给定ωB，允许与带滑动。只改ωB；不推算起滑摩擦阈值。' + MASS_NOTE,
    question: '皮带连接但允许与小轮打滑，是否总有vB=带速？',
    options: ['总相等，只要皮带连接就行', '仅无相对滑动时相等', '总有ωB=ωA'],
    control: { label: '小轮B角速度 ωB', unit: 'rad/s', min: 1, max: 6, step: .5, value: 2 },
    trialHint: '至少测ωB=2与4 rad/s，比较带标记和轮上标记。4在范围内部；再试5，观察相对运动反向。',
    ready: trials => trials.some(s => s.value === 2) && trials.some(s => s.value === 4),
    questions: ['① 两次小轮轮缘速率与带速分别多少，何时发生相对滑动？', '② “皮带连接”还缺什么条件才能写vA=vB？列出无相对滑动判据。'],
    explanation: '皮带连接不自动保证无滑动。此处大轮与带不滑，小轮由独立电机给定转速；轮缘与带速率不一致时会发生相对滑动，程序不替学生改成标准答案。只在小轮也不相对滑动时，才能用两轮轮缘速率相等求传动比。这里只规定运动，不能由它求真实起滑力或摩擦阈值。',
    equations: 'u=ωArA=0.60 m/s；vB=ωBrB。无相对滑动：u−ωBrB=0，ωB=4 rad/s。ωB=2时u−vB=+0.30 m/s；ωB=5时为−0.15 m/s，符号表示相对运动方向。',
    transfer: { question: '新皮带带速0.80 m/s，小轮半径0.20 m。求无相对滑动时ωB；若实测ωB=3 rad/s，求带−轮缘的相对速率。', fields: [{ label: '不滑时B角速度 / (rad/s)', answer: 4 }, { label: '带减轮缘速率 / (m/s)', answer: .2 }], hint: '无相对滑动时先写u=ωBrB；实测转速不合这个关系，就保留滑动结果。' }
  });
  function guardStep(i) {
    const pending = [disk, axle, belt].findIndex(lab => !lab.isComplete());
    return Math.min(i, pending < 0 ? (teacher.hidden ? 3 : i) : pending + 1);
  }
  function demonstrate(mode, value, heading, showSecant = false) {
    return (m, D) => {
      const view = drawStage(mode, showSecant), s = model(value, mode);
      const c = card({ x: 870, y: 120, w: 650, maxH: 680, cls: 'side' }, 'explore-card');
      const read = h('p', 'ex-readout');
      c.append(h('p', 'ex-kicker', heading), h('p', 'ex-fixed', mode === 'belt' ? `本段规定rA=0.30 m、rB=0.15 m，ωA=2、ωB=${value} rad/s；大轮与带不滑，小轮${Math.abs(.6 - .15 * value) < 1e-9 ? '与带也不滑' : '与带相对滑动'}。理想齿轮啮合处切向速率相等，外啮合两轮方向相反；本图不是齿轮图。` : '同一刚性转盘：rA=0.20 m、rB=0.60 m；ω=π/2 rad/s。'),
        h('p', '', 'θ=ωt；s=rθ；v=ωr；T=2π/ω；f=1/T。'), read,
        h('p', 'ex-state', '本图为匀速圆周运动。橙箭头始终垂直半径，指向运动的切线方向；速率不变不等于速度矢量不变。非匀速圆周运动的合力不必指向圆心。'), h('p', 'ex-state', MASS_NOTE));
      const pose = t => {
        const begin = m(mode === 'belt' ? 'components' : 'go');
        const q = Math.max(0, Math.min(1, (t - begin) / Math.max(.1, D - begin - .4))), elapsed = END * q;
        view.render(s, elapsed, true, teacher.vectors, .8 * (1 - q) + .001); read.textContent = common.readout(s, elapsed);
      };
      pose(0); clockRun(pose, D, { tail: true });
    };
  }
  return { disk, axle, belt, guardStep, model, sample, times, csv, demonstrate };
})();
