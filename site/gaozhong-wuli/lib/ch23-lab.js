/* Horizontal projectile and an ideal thin wall. Positive y points down. */
'use strict';
const C23LAB = (() => {
  const H = 20, GACC = 10, WALL_X = 8, WALL_H = 15, MASS = 1;
  const fmt = v => v !== 0 && Math.abs(v) < .1 ? v.toPrecision(6) : v.toFixed(3);
  function model(value, obstacle = true) {
    const v0 = +value, groundTime = Math.sqrt(2 * H / GACC);
    const wallTime = v0 > 0 ? WALL_X / v0 : Infinity;
    const wallY = .5 * GACC * wallTime ** 2;
    let event = 'ground', end = groundTime;
    if (obstacle && wallTime <= groundTime + 1e-10 && wallY >= H - WALL_H - 1e-10) {
      end = Math.min(wallTime, groundTime);
      event = Math.abs(wallY - H) < 1e-8 ? 'foot-contact' : Math.abs(wallY - (H - WALL_H)) < 1e-8 ? 'top-contact' : 'wall-contact';
    }
    return { value: v0, v0, h: H, g: GACC, m: MASS, obstacle, groundTime, wallTime, wallY, end, event };
  }
  const events = { ground: '落地', 'foot-contact': '恰到墙脚', 'top-contact': '触及墙顶', 'wall-contact': '撞墙' };
  function sample(s, time) {
    const t = Math.max(0, Math.min(time, s.end));
    const x = s.v0 * t, y = .5 * s.g * t * t, vx = s.v0, vy = s.g * t;
    return { t, x, y, vx, vy, speed: Math.hypot(vx, vy), ax: 0, ay: s.g, Fy: s.m * s.g,
      K: .5 * s.m * (vx * vx + vy * vy), U: s.m * s.g * (s.h - y) };
  }
  function times(s) {
    const out = [];
    for (let n = 0; n * .1 < s.end - 1e-9; n++) out.push(n * .1);
    out.push(s.end); return out;
  }
  function result(s) {
    const z = sample(s, s.end);
    return [s.v0.toFixed(1), events[s.event], s.end.toFixed(6), z.x.toFixed(6), z.y.toFixed(6)];
  }
  function csv(trials) {
    const headers = ['trial', 'v0_m_s', 't_s', 'sample_kind', 'end_event', 'x_m', 'y_down_m', 'vx_m_s', 'vy_down_m_s', 'speed_m_s', 'ax_m_s2', 'ay_m_s2', 'Fnet_y_N', 'K_J', 'U_J', 'h_m', 'wall_x_m', 'wall_height_m', 'mass_kg', 'g_m_s2'];
    const rows = [];
    trials.forEach((s, i) => times(s).forEach(t => {
      const z = sample(s, t), f = v => v.toFixed(8);
      rows.push([i + 1, s.v0, f(t), Math.abs(t - s.end) < 1e-9 ? 'pre-impact' : 'equal-time', s.event,
        f(z.x), f(z.y), f(z.vx), f(z.vy), f(z.speed), 0, s.g, z.Fy, f(z.K), f(z.U), s.h, WALL_X, WALL_H, s.m, s.g]);
    }));
    return { headers, rows };
  }
  const paper = [
    '预测30秒：从20 m高处水平抛出，距释放点水平8 m处有15 m高的薄墙。初速度6和10 m/s哪次能越墙？先写理由。',
    '基础：改变水平初速度，记录4、6、8、10 m/s各次终止时刻、位置与事件。区分因撞墙提前终止和无障碍自由落地的时间。画受力图、速度分解图。',
    '中档：只用触地/触墙前数据作x—t和y—t²图，拟合斜率测v₀与g；用勾股定理求合速度，解释为什么不能直接相加。',
    '临界：分别列出恰到墙脚、触及墙顶时的水平和竖直位移方程，求两个初速度；写出先落地、撞墙、越墙的速度区间，说明等号表示接触。',
    '迁移：释放高度45 m，墙距12 m、墙高25 m，g=10 m/s²。求恰到墙脚速度和触及墙顶速度；写“原来以为……证据……现在修正为……”。'
  ];
  function drawStage({ obstacle = true, heading = '改初速度，落点和墙前结果怎样变？' } = {}) {
    const p = panel(0), ox = 145, oy = 220, scale = 16;
    p.dataset.lab = 'ch23';
    txt(p, heading, 95, 95, undefined, { size: 35, weight: 650 });
    txt(p, obstacle ? '质点 · 无阻力；薄墙x=8 m、高15 m；g=10 m/s²；y向下' : '质点 · 无空气阻力 · g=10 m/s² · y向下 · 只研究接触前', 95, 140, undefined, { size: 22, fill: COL.dim });
    const status = txt(p, '未释放；先在右侧留下预测', 95, 185, undefined, { size: 24, fill: COL.dim });
    arw(p, ox, oy, 795, oy, COL.dim, 2);
    arw(p, ox, oy, ox, oy + H * scale + 15, COL.dim, 2);
    txt(p, '0', ox - 16, oy - 8, undefined, { size: 18, fill: COL.dim });
    for (let x = 8; x <= 32; x += 8) {
      line(p, `M${ox + x * scale} ${oy - 5}v10`, 1.5, COL.dim);
      txt(p, String(x), ox + x * scale, oy - 14, undefined, { size: 18, fill: COL.dim, anchor: 'middle' });
    }
    for (let y = 5; y <= 20; y += 5) {
      line(p, `M${ox - 5} ${oy + y * scale}h10`, 1.5, COL.dim);
      txt(p, String(y), ox - 13, oy + y * scale + 6, undefined, { size: 18, fill: COL.dim, anchor: 'end' });
    }
    txt(p, 'x / m', 750, oy - 15, undefined, { size: 20, fill: COL.dim });
    txt(p, 'y↓ / m', 80, 585, undefined, { size: 20, fill: COL.dim });
    line(p, `M95 ${oy + H * scale}H805`, 3, COL.dim);
    txt(p, '地面y=20 m', 630, 574, undefined, { size: 20, fill: COL.dim });
    if (obstacle) {
      line(p, `M${ox + WALL_X * scale} ${oy + (H - WALL_H) * scale}V${oy + H * scale}`, 7, COL.dim);
    }
    const trajectory = path(p, '', { stroke: BLUE, 'stroke-width': 3, fill: 'none' }), marks = G(p);
    const ball = spot(p, ox, oy, 8, BLUE); put(ball, { o: 1, s: 1 }); ball.dataset.role = 'ball';
    const vectors = G(p);
    const vector = color => [path(vectors, '', { stroke: color, 'stroke-width': 3 }), path(vectors, '', { fill: color, stroke: color })];
    const vx = vector(ORAN), vy = vector(ORAN), velocity = vector(ORAN), acceleration = vector(RED), force = vector(GRN);
    const legend = txt(p, '橙：合速度（虚线分量）　红：a　绿：F合；各量固定比尺', 95, 615, undefined, { size: 19, fill: COL.dim });
    vx[0].setAttribute('stroke-dasharray', '4 5'); vy[0].setAttribute('stroke-dasharray', '4 5');
    const energy = G(p);
    const energyText = txt(energy, '', 95, 650, undefined, { size: 19, fill: COL.dim });
    const kb = mk('rect', { x: 120, y: 660, height: 9, width: 0, fill: ORAN }, energy);
    const ub = mk('rect', { x: 420, y: 660, height: 9, width: 0, fill: GRN }, energy);
    txt(energy, 'K', 95, 669, undefined, { size: 17, fill: ORAN }); txt(energy, 'U', 395, 669, undefined, { size: 17, fill: GRN });
    const charts = [{ x: 145, max: 12, key: 'vx', label: 'vₓ / (m/s)', color: ORAN }, { x: 500, max: 20, key: 'vy', label: 'vᵧ↓ / (m/s)', color: RED }];
    charts.forEach(c => {
      c.px = t => c.x + t / 2.2 * 235; c.py = v => 815 - v / c.max * 95;
      arw(p, c.x, 815, c.x + 250, 815, COL.dim, 2); arw(p, c.x, 815, c.x, 702, COL.dim, 2);
      txt(p, c.label, c.x - 20, 695, undefined, { size: 21, fill: c.color });
      for (const t of [0, 1, 2]) { line(p, `M${c.px(t)} 812v6`, 1.5, COL.dim); txt(p, String(t), c.px(t), 840, undefined, { size: 18, anchor: 'middle', fill: COL.dim }); }
      for (const v of [c.max / 2, c.max]) txt(p, String(v), c.x - 12, c.py(v) + 5, undefined, { size: 18, anchor: 'end', fill: COL.dim });
      txt(p, 't / s', c.x + 243, 840, undefined, { size: 18, fill: COL.dim });
      c.path = path(p, '', { stroke: c.color, 'stroke-width': 3 });
    });
    function render(s, t, launched, showVectors) {
      const z = sample(s, t), x = ox + z.x * scale, y = oy + z.y * scale;
      put(ball, { x, y });
      marks.replaceChildren();
      const points = launched ? times(s).filter(q => q <= t + 1e-9).map(q => sample(s, q)) : [];
      if (launched) points.push(z);
      trajectory.setAttribute('d', launched ? `M${ox} ${oy}Q${(ox + x) / 2} ${oy} ${x} ${y}` : '');
      if (launched) for (let n = 0; n * .1 <= Math.min(t, s.end) + 1e-9; n++) {
        const q = sample(s, n * .1); mk('circle', { cx: ox + q.x * scale, cy: oy + q.y * scale, r: 3, fill: BLUE }, marks);
      }
      charts.forEach(c => c.path.setAttribute('d', points.map((q, i) => `${i ? 'L' : 'M'}${c.px(q.t)} ${c.py(q[c.key])}`).join('')));
      vectors.style.visibility = showVectors && launched ? 'visible' : 'hidden';
      legend.style.visibility = showVectors ? 'visible' : 'hidden';
      setArw(...vx, x, y, x + z.vx * 3, y, .001);
      setArw(...vy, x + z.vx * 3, y, x + z.vx * 3, y + z.vy * 3, .001);
      setArw(...velocity, x, y, x + z.vx * 3, y + z.vy * 3, .001);
      setArw(...acceleration, x + 55, y, x + 55, y + z.ay * 4, .001);
      setArw(...force, x + 75, y, x + 75, y + z.Fy * 4, .001);
      energy.style.visibility = launched ? 'visible' : 'hidden';
      energyText.textContent = `K=${fmt(z.K)} J　U=${fmt(z.U)} J；能量条同一比尺；地面U=0`;
      kb.setAttribute('width', z.K * .6); ub.setAttribute('width', z.U * .6);
      status.textContent = !launched ? '未释放；先在右侧留下预测' : t >= s.end - 1e-9 ? `${events[s.event]}前瞬间：t=${fmt(z.t)} s（不模拟碰撞）` : `t=${fmt(z.t)} s；实心点间隔0.10 s；接触前自由飞行`;
      p.dataset.time = z.t; p.dataset.event = t >= s.end - 1e-9 && launched ? s.event : 'flight';
    }
    render(model(6, obstacle), 0, false, false);
    return { render };
  }
  const lab = INQUIRY.create({
    id: 'ch23-wall', title: '第23课 平抛越墙探究', stage: drawStage, model, rate: .65,
    fixed: '释放高度h=20 m；g=10 m/s²；m=1 kg；薄墙x=8 m、墙高15 m；只改水平初速度；接触后停止，等号算接触。',
    question: '同高水平抛出，初速度6与10 m/s，哪次能越过这堵墙？',
    options: ['两次都能越墙', '只有6 m/s能越墙', '只有10 m/s能越墙', '两次都不能越墙'],
    control: { label: '水平初速度 v₀', unit: 'm/s', min: 0, max: 12, step: .5, value: 6 },
    columns: ['v₀/(m/s)', '终止事件', 't/s', 'x/m', 'y↓/m'], result,
    trialHint: '完成至少两组不同初速度，且分别观察到撞墙与越墙后落地，再用证据解释。可进一步尝试4、8 m/s的边界。',
    ready: trials => trials.some(s => s.event === 'wall-contact') && trials.some(s => s.event === 'ground' && sample(s, s.end).x > WALL_X),
    questions: ['① 两组初速度、位置和事件怎样支持或推翻预测？', '② 同一时刻与同一水平位置的下落量能否混用？请说明时间怎样确定。'],
    explanation: '墙前是否接触，要在到达墙所在水平位置的同一时刻比较竖直位置。水平初速度大，到墙用时较短、下落较少。无障碍时两次到地面均需2 s；撞墙会提前终止本次自由飞行，不能把终止时刻都当作自由落地时间。速度分量垂直，合速度大小不能直接相加。',
    equations: 'x=v₀t；y=½gt²；vₓ=v₀，vᵧ=gt，v²=vₓ²+vᵧ²。恰到墙脚：8=v₀t、20=5t²，v₀=4 m/s。触及墙顶：8=v₀t、5=5t²，v₀=8 m/s。v₀<4先落地；4≤v₀≤8接触墙；v₀>8越墙。',
    transfer: { question: '迁移：释放高度45 m，墙距12 m、墙高25 m，g=10 m/s²。求两个接触边界的水平初速度。', fields: [{ label: '恰到墙脚速度 / (m/s)', answer: 4 }, { label: '触及墙顶速度 / (m/s)', answer: 6 }], hint: '先分清到墙脚、墙顶分别下落多少，再共用水平与竖直方程中的时间。' },
    readout: (s, t) => { const z = sample(s, t); return `t=${fmt(z.t)} s；x=${fmt(z.x)} m，y=${fmt(z.y)} m；vₓ=${fmt(z.vx)}，vᵧ=${fmt(z.vy)} m/s；|v|=${fmt(z.speed)} m/s`; },
    csv, paper
  });
  function demonstrate(v0) {
    return (m, D) => {
      const view = drawStage({ obstacle: false, heading: '同一时钟下的位置与速度分解' }), s = model(v0, false);
      const notes = card({ x: 870, y: 120, w: 650, maxH: 650, cls: 'side' }, 'explore-card');
      const read = h('p', 'ex-readout');
      notes.append(h('p', 'ex-kicker', '无障碍对照：同一时钟'), h('p', 'ex-fixed', `h=20 m；v₀=${v0} m/s；g=10 m/s²；x向右、y向下。此段移除薄墙。`),
        h('p', '', 'x=v₀t；y=½gt²；消去t得y=gx²/(2v₀²)。'), h('p', '', 'vₓ=v₀；vᵧ=gt；|v|=√(v₀²+g²t²)。'), read,
        h('p', 'ex-state', '左右两幅速度图和轨迹使用同一时刻；速度图的横轴是时间，轨迹的横轴是水平位置。'));
      const pose = t => {
        const elapsed = s.end * Math.max(0, Math.min(1, (t - m('go')) / Math.max(.1, D - m('go') - .4)));
        view.render(s, elapsed, true, true);
        const z = sample(s, elapsed);
        read.textContent = `t=${fmt(z.t)} s；x=${fmt(z.x)} m；y=${fmt(z.y)} m；vₓ=${fmt(z.vx)} m/s；vᵧ=${fmt(z.vy)} m/s；|v|=${fmt(z.speed)} m/s`;
      };
      pose(0); clockRun(pose, D, { tail: true });
    };
  }
  return { ...lab, model, sample, times, csv, demonstrate };
})();
