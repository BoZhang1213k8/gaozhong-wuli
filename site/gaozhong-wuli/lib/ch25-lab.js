/* Smooth horizontal table. Origin O; x right, y up; clockwise rotation from (0,R). */
'use strict';
const C25LAB = (() => {
  const END = .8, R = 1, MASS = 1, LIMIT = 9, GRAVITY = 10;
  const fmt = v => v !== 0 && Math.abs(v) < .1 ? v.toPrecision(6) : v.toFixed(3);
  function model(value, mode = 'speed') {
    const v0 = mode === 'speed' ? +value : 2, length = mode === 'slack' ? +value : R;
    const required = MASS * v0 * v0 / R, broken = mode === 'speed' && required > LIMIT + 1e-10;
    const loose = mode === 'slack' && length > R + 1e-10;
    const cutTime = mode === 'cut' ? +value : null;
    const contactTime = loose ? Math.sqrt(length * length - R * R) / v0 : null;
    return { mode, value: +value, r: R, mass: MASS, g: GRAVITY, limit: LIMIT, v0, length, required, broken, loose, cutTime, contactTime,
      end: contactTime === null ? END : Math.min(END, contactTime) };
  }
  function sample(s, time, side = 'post') {
    const t = Math.max(0, Math.min(s.end, time));
    const cut = s.cutTime !== null && (t > s.cutTime + 1e-10 || Math.abs(t - s.cutTime) <= 1e-10 && side !== 'pre');
    const free = s.broken || s.loose || cut;
    let x, y, vx, vy, ax = 0, ay = 0;
    if (free) {
      const tc = cut ? s.cutTime : 0, angle = s.v0 / s.r * tc, tau = t - tc;
      vx = s.v0 * Math.cos(angle); vy = -s.v0 * Math.sin(angle);
      x = s.r * Math.sin(angle) + vx * tau; y = s.r * Math.cos(angle) + vy * tau;
    } else {
      const angle = s.v0 / s.r * t;
      x = s.r * Math.sin(angle); y = s.r * Math.cos(angle);
      vx = s.v0 * Math.cos(angle); vy = -s.v0 * Math.sin(angle);
      ax = -s.v0 * s.v0 / (s.r * s.r) * x; ay = -s.v0 * s.v0 / (s.r * s.r) * y;
    }
    const Tension = free ? 0 : s.required;
    const phase = s.broken ? 'broken' : s.loose ? (t >= s.contactTime - 1e-10 ? 'pre-taut' : 'slack') : cut ? 'cut-free' : s.v0 === 0 ? 'rest' : 'circle';
    return { t, x, y, vx, vy, ax, ay, Fx: s.mass * ax, Fy: s.mass * ay, Tension,
      speed: s.v0, distance: Math.hypot(x, y), N: s.mass * s.g, weight: s.mass * s.g,
      K: .5 * s.mass * s.v0 * s.v0, U: 0, phase };
  }
  function times(s) {
    const out = [];
    for (let n = 0; n * .05 < s.end - 1e-10; n++) out.push({ t: n * .05, side: 'post', kind: 'equal-time' });
    out.push({ t: s.end, side: 'post', kind: s.loose ? 'pre-taut' : 'window-end' });
    if (s.cutTime !== null && s.cutTime <= s.end) {
      const i = out.findIndex(q => Math.abs(q.t - s.cutTime) < 1e-10);
      if (i >= 0) out.splice(i, 1);
      out.push({ t: s.cutTime, side: 'pre', kind: 'pre-cut' }, { t: s.cutTime, side: 'post', kind: 'post-cut' });
    }
    return out.sort((a, b) => a.t - b.t || (a.side === 'pre' ? -1 : 1));
  }
  function csv(trials) {
    const headers = ['trial', 'mode', 'parameter', 't_s', 'sample_kind', 'phase', 'x_m', 'y_up_m', 'vx_m_s', 'vy_up_m_s', 'speed_m_s', 'ax_m_s2', 'ay_up_m_s2', 'Fnet_x_N', 'Fnet_y_up_N', 'T_actual_N', 'N_N', 'weight_N', 'K_J', 'U_J', 'mass_kg', 'initial_radius_m', 'rope_length_m', 'v0_m_s', 'T_limit_N', 'T_required_for_initial_circle_N', 'distance_to_O_m'];
    const rows = [];
    trials.forEach((s, i) => times(s).forEach(q => {
      const z = sample(s, q.t, q.side), f = v => v.toFixed(10);
      rows.push([i + 1, s.mode, s.value, f(z.t), q.kind, z.phase, f(z.x), f(z.y), f(z.vx), f(z.vy), f(z.speed), f(z.ax), f(z.ay), f(z.Fx), f(z.Fy), f(z.Tension), z.N, z.weight, f(z.K), 0, s.mass, s.r, s.length, s.v0, s.limit, s.required, f(z.distance)]);
    }));
    return { headers, rows };
  }
  const tasks = [
    '基础：m=1 kg、R=1 m、绳承载上限9 N。比较v₀=1、2、3、4 m/s。先预测，再记录实际拉力与轨迹，区分“假设仍绕原圆所需”与断绳后实际拉力。',
    '作图：只取绳完整且绕原圆的数据，作T—v²图，拟合斜率并写单位；不把断后T=0的点拿来拟合原圆周关系。画实际受力图，竖直N与mg平衡，水平只有绳拉力。',
    '承载边界：写T=mv²/R≤9 N，求最大允许速率；等号按“可承受”处理。断裂后为什么不是沿半径飞出？写速度、加速度与力的变化。',
    '松绳：初始O距1 m、v₀=2 m/s，绳长1.40 m。接绳前实际拉力多少？写x=v₀t、y=1及x²+y²=L²，求首次伸直时刻；不预测伸直后的冲量。',
    '迁移：①新m=2 kg、R=0.50 m、承载16 N，求最大允许速率和v=1 m/s时拉力；②初始O距0.60 m、L=1 m、v₀=2 m/s，求接绳前持续时间与水平位移。每题写方程、单位、条件，并写“原来以为……证据……现在修正为……”。'
  ];
  function drawStage(mode = 'speed') {
    const p = panel(0), ox = 240, oy = 430, scale = 150;
    p.dataset.lab = 'ch25'; p.dataset.mode = mode;
    txt(p, mode === 'slack' ? '两端距离与绳长不等，会发生什么？' : mode === 'cut' ? '去掉绳的约束后，轨迹怎样改变？' : '速度变大，还能沿原圆运动吗？', 95, 95, undefined, { size: 34, weight: 650 });
    txt(p, '光滑水平桌面俯视 · O为原点，x右、y上 · m=1 kg，g=10 m/s²', 95, 140, undefined, { size: 21, fill: COL.dim });
    const status = txt(p, '释放前：先留下预测和理由', 95, 190, undefined, { size: 22, fill: COL.dim });
    mk('circle', { cx: ox, cy: oy, r: R * scale, fill: 'none', stroke: COL.faint, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, p);
    mk('circle', { cx: ox, cy: oy, r: 5, fill: COL.dim }, p);
    txt(p, 'O', ox - 25, oy + 10, undefined, { size: 22, fill: COL.dim });
    txt(p, '虚圆仅标初始R=1 m', 100, 230, undefined, { size: 19, fill: COL.dim });
    const rope = path(p, '', { stroke: GRN, 'stroke-width': 3 }), brokenMark = G(p);
    line(brokenMark, 'M227 341l26 18M227 359l26-18', 3, RED);
    const trajectory = path(p, '', { stroke: BLUE, 'stroke-width': 3, fill: 'none' }), dots = G(p);
    const vectors = G(p);
    function vector(color, role) {
      const shaft = path(vectors, '', { stroke: color, 'stroke-width': 3 }), head = path(vectors, '', { fill: color, stroke: color });
      head.dataset.role = role; return [shaft, head];
    }
    const velocity = vector(ORAN, 'velocity'), tension = vector(GRN, 'tension'), acceleration = vector(RED, 'acceleration');
    const ball = spot(p, ox, oy - R * scale, 8, BLUE); put(ball, { s: 1, o: 1 }); ball.dataset.role = 'ball';
    const side = G(vectors);
    txt(side, '竖直方向（另图）', 465, 410, undefined, { size: 20, fill: COL.dim });
    mk('circle', { cx: 520, cy: 500, r: 7, fill: BLUE }, side);
    arw(side, 520, 500, 520, 440, GRN, 3); arw(side, 520, 500, 520, 560, GRN, 3);
    txt(side, 'N=10 N', 545, 448, undefined, { size: 18, fill: GRN });
    txt(side, 'mg=10 N', 545, 569, undefined, { size: 18, fill: GRN });
    const aText = txt(vectors, '', 635, 335, undefined, { size: 18, fill: RED });
    txt(vectors, '红a为平移示意', 645, 545, undefined, { size: 18, fill: RED });
    const forceInfo = txt(p, '', 95, 625, undefined, { size: 21, fill: COL.dim });
    txt(p, '橙v×20；绿T×8；红a×8（对应SI单位）；点间隔0.05 s', 95, 656, undefined, { size: 18, fill: COL.dim });
    const energy = G(p), energyText = txt(energy, '', 465, 230, undefined, { size: 16, fill: COL.dim });
    const energyBar = mk('rect', { x: 465, y: 244, width: 0, height: 10, fill: ORAN }, energy);
    const charts = [{ x: 145, key: 'speed', max: 4, label: '速率 |v| / (m/s)', color: ORAN }, { x: 510, key: 'Tension', max: 10, label: '实际拉力 T / N', color: GRN }];
    charts.forEach(c => {
      c.px = t => c.x + 240 * t / END; c.py = v => 820 - v / c.max * 90;
      arw(p, c.x, 820, c.x + 252, 820, COL.dim, 2); arw(p, c.x, 820, c.x, 724, COL.dim, 2);
      txt(p, c.label, c.x - 20, 700, undefined, { size: 21, fill: c.color });
      for (const t of [0, .4, .8]) { line(p, `M${c.px(t)} 817v6`, 1.5, COL.dim); txt(p, t.toFixed(1), c.px(t), 846, undefined, { size: 17, fill: COL.dim, anchor: 'middle' }); }
      for (const v of [c.max / 2, c.max]) txt(p, String(v), c.x - 12, c.py(v) + 5, undefined, { size: 17, fill: COL.dim, anchor: 'end' });
      txt(p, 't/s', c.x + 270, 846, undefined, { size: 17, fill: COL.dim });
      c.path = path(p, '', { stroke: c.color, 'stroke-width': 3 }); c.path.dataset.plot = c.key;
    });
    function render(s, time, launched, showVectors) {
      const z = sample(s, time), x = ox + z.x * scale, y = oy - z.y * scale;
      put(ball, { x, y });
      const connected = !s.broken && z.phase !== 'cut-free';
      rope.setAttribute('d', connected ? `M${ox} ${oy}L${x} ${y}` : '');
      rope.setAttribute('stroke-dasharray', z.Tension > 0 ? 'none' : '6 6');
      brokenMark.style.visibility = launched && s.broken ? 'visible' : 'hidden';
      const tc = s.cutTime !== null ? Math.min(z.t, s.cutTime) : z.t, angle = s.v0 / s.r * tc;
      const cx = ox + s.r * Math.sin(angle) * scale, cy = oy - s.r * Math.cos(angle) * scale;
      const arc = angle > 1e-10 ? `M${ox} ${oy - s.r * scale}A${s.r * scale} ${s.r * scale} 0 0 1 ${cx} ${cy}` : `M${ox} ${oy - s.r * scale}`;
      trajectory.setAttribute('d', !launched ? '' : s.broken || s.loose ? `M${ox} ${oy - s.r * scale}L${x} ${y}` : arc + (z.phase === 'cut-free' ? `L${x} ${y}` : ''));
      dots.replaceChildren();
      if (launched) for (let n = 0; n * .05 <= z.t + 1e-10; n++) { const q = sample(s, n * .05); mk('circle', { cx: ox + q.x * scale, cy: oy - q.y * scale, r: 2.5, fill: BLUE }, dots); }
      vectors.style.visibility = showVectors && launched ? 'visible' : 'hidden';
      setArw(...velocity, x, y, x + z.vx * 20, y - z.vy * 20, .0001);
      setArw(...tension, x, y, x + z.Fx * 8, y - z.Fy * 8, .0001);
      setArw(...acceleration, 730, 430, 730 + z.ax * 8, 430 - z.ay * 8, .0001);
      aText.textContent = `|a|=${fmt(Math.hypot(z.ax, z.ay))} m/s²`;
      energy.style.visibility = launched ? 'visible' : 'hidden';
      energyText.textContent = `K=${fmt(z.K)} J；U=0（桌面参考）；能量条20舞台/J`;
      energyBar.setAttribute('width', z.K * 20);
      charts.forEach(c => {
        const pts = launched ? times(s).filter(q => q.t <= z.t + 1e-10).map(q => ({ ...sample(s, q.t, q.side) })) : [];
        if (launched) pts.push(z);
        c.path.setAttribute('d', pts.map((q, i) => `${i ? 'L' : 'M'}${c.px(q.t)} ${c.py(q[c.key])}`).join(''));
      });
      const names = { circle: '绳完整，沿原圆运动', broken: '初始需求超过承载，已断绳', slack: '绳松；虚线仅示两端距离，非绳形', 'pre-taut': '恰将伸直前；不模拟随后的冲量', 'cut-free': '已剪断；无水平外力', rest: '静止退化态，无拉力' };
      status.textContent = launched ? `t=${fmt(z.t)} s；${names[z.phase]}` : '释放前：先留下预测和理由';
      forceInfo.textContent = launched ? `实际T=${fmt(z.Tension)} N；到O距离=${fmt(z.distance)} m；N与mg竖直抵消` : '质点 · 绳不伸长、承载上限9 N · 空气阻力忽略';
      p.dataset.time = z.t; p.dataset.phase = z.phase; p.dataset.tension = z.Tension;
    }
    render(model(mode === 'slack' ? 1.4 : mode === 'cut' ? .3 : 2, mode), 0, false, false);
    return { render };
  }
  const teacher = { hidden: false, locked: false, vectors: true };
  const common = { teacher, title: '第25课 向心力任务', rate: .6, csv,
    columns: ['参数', '实际T/N', '终态', 't/s', '距O/m'], tableCaption: '各组完整观测的终态（松绳组止于接绳前；回看不改表）',
    result: s => { const z = sample(s, s.end); return [fmt(s.value), fmt(z.Tension), z.phase, s.end.toFixed(6), z.distance.toFixed(6)]; },
    readout: (s, t) => { const z = sample(s, t); return `t=${fmt(z.t)} s；x=${fmt(z.x)} m，y=${fmt(z.y)} m；vₓ=${fmt(z.vx)}、vᵧ=${fmt(z.vy)} m/s；|v|=${fmt(z.speed)} m/s；实际T=${fmt(z.Tension)} N，|a|=${fmt(Math.hypot(z.ax, z.ay))} m/s²`; }
  };
  const speed = INQUIRY.create({ ...common, id: 'ch25-speed', step: 1, stage: () => drawStage('speed'), model,
    fixed: '光滑水平桌面；m=1 kg、R=L=1 m，初速沿切线；绳能承受至9 N，超过即断（理想瞬时失效）。只改初速。竖直N与mg平衡；忽略绳质量、断裂耗能和冲量，断后无水平外力。观测0.80 s，不是停转。',
    question: '绳有承载上限，初速2与4 m/s时，两次都能沿原圆运动吗？',
    options: ['都能，只是绕圈快慢不同', '只有2 m/s能保持原圆', '只有4 m/s能保持原圆', '两次都不能保持原圆'],
    control: { label: '初始切向速率 v₀', unit: 'm/s', min: 0, max: 4, step: .5, value: 2 },
    trialHint: '至少完整测2与4 m/s，观察实际拉力和轨迹；再测1、3，比较未断绳的力与速度。',
    ready: trials => trials.some(s => s.value === 2) && trials.some(s => s.value === 4),
    questions: ['① 两组速率、实际拉力和轨迹分别是什么，哪条证据推翻或支持预测？', '② 画实际受力。绳的承载上限、维持原圆需要的力、断后实际力能否混为一谈？'],
    explanation: '绳完整且拉紧时，水平实际力只有绳拉力，它提供维持原圆运动的合力；向心力不是再多一个力。速度增大，需要的拉力按速度平方增长。本模型中4 m/s的初始需求超过绳承载，绳立即断裂；断后实际拉力为0，质点保留切向速度做匀速直线运动，不沿半径飞出。',
    equations: '竖直：N−mg=0。绳完整时径向：T=mv²/R=mω²R。m=1、R=1：v=1、2、3时T=1、4、9 N；T≤9得v≤3 m/s。等号可承受，v>3即断，断后T实际=0；不能仍把mv²/R当实际拉力。',
    transfer: { question: '新质点m=2 kg、R=0.50 m，绳可承受至16 N。求最大允许速率，以及v=1 m/s时实际拉力。', fields: [{ label: '最大允许速率 / (m/s)', answer: 2 }, { label: 'v=1时拉力 / N', answer: 4 }], hint: '先写实际拉力的径向方程，再与承载上限比较；别把最大承载当成每次实际拉力。' },
    predictionPaper: ['先用30秒预测2与4 m/s能否保持原圆；画出你认为的释放后轨迹，写理由。'],
    paper: [tasks[0], tasks[1], tasks[2], '断绳瞬间的速度与断后速度怎样衔接？同样速率时，速度方向是否还改变？用图和方程解释。', '新m=2 kg、R=0.50 m、承载16 N，求最大允许速率与v=1 m/s时拉力；写改错陈述。']
  });
  const slack = INQUIRY.create({ ...common, id: 'ch25-slack', step: 2, stage: () => drawStage('slack'), model: v => model(v, 'slack'),
    fixed: '同一光滑水平桌面；m=1 kg，初始到O距离固定1 m，切向初速2 m/s；绳承载9 N，只改绳长L=1—1.60 m。松绳不施拉力；第一次伸直前停止，不模拟收绳冲量。虚线只示两端距离，不代表实际绳形。',
    question: '初始O距1 m，绳长1.40 m，刚释放到绳首次伸直前，轨迹怎样？',
    options: ['立刻沿半径1.40 m的圆', '仍沿半径1 m的圆', '先沿初速方向直线，接绳后另行分析', '沿半径向外飞出'],
    control: { label: '绳长 L', unit: 'm', min: 1, max: 1.6, step: .1, value: 1.4, digits: 2 },
    trialHint: '分别完成L=1与1.40 m，对照初始位置相同但拉力/轨迹不同；回看松绳组接绳前距离。',
    ready: trials => trials.some(s => Math.abs(s.value - 1) < 1e-9) && trials.some(s => Math.abs(s.value - 1.4) < 1e-9),
    questions: ['① 两组绳长、实际拉力和轨迹怎样比较？松绳组的终点表示什么？', '② 是否只要系着绳就有向心力？列出松绳与伸直的几何判据，并说明本模型何时停止。'],
    explanation: '系着绳不等于绳正在拉。L=1 m、初始距离等于绳长且速度切向，绳拉力可维持原圆；L=1.40 m时初始绳松，T=0，质点先沿初速方向直线运动。距离增至绳长才将伸直，收绳后的冲量与运动不在本模型中，不能把接绳前的零拉力延用到接绳后。',
    equations: '接绳前：x=v₀t，y=R，T=0；几何伸直判据x²+y²=L²，t伸直=√(L²−R²)/v₀。L=1.40、R=1、v₀=2：t=√0.96/2≈0.489898 s，x≈0.979796 m。L=R是初始绳伸直的真实边界，不是任意参数端点；L<R无法摆成给定初态，未列入取值。',
    transfer: { question: '新初始到O距离0.60 m、绳长1 m、切向初速2 m/s。求接绳前持续时间与水平位移。', fields: [{ label: '接绳前持续时间 / s', answer: .4 }, { label: '水平位移 / m', answer: .8 }], hint: '用两端距离首次等于绳长的几何关系，再由水平匀速运动求时间；不计算接绳后冲量。' },
    predictionPaper: ['先用30秒预测：初始O距1 m、L=1.40 m、切向初速2 m/s。画接绳前轨迹，写理由。'], paper: tasks
  });
  function guardStep(i) { const pending = [speed, slack].findIndex(lab => !lab.isComplete()); return Math.min(i, pending < 0 ? (teacher.hidden ? 2 : i) : pending + 1); }
  function demonstrate(mode, value, heading) {
    return (m, D) => {
      const view = drawStage(mode), s = model(value, mode);
      const c = card({ x: 870, y: 100, w: 650, maxH: 690, cls: 'side' }, 'explore-card'), read = h('p', 'ex-readout');
      c.append(h('p', 'ex-kicker', heading), h('p', 'ex-fixed', mode === 'cut' ? `m=1 kg、R=1 m、v=2 m/s；在t=${value} s剪断绳；桌面光滑，竖直平衡。` : `m=1 kg、R=1 m、v₀=${value} m/s；承载至9 N；初始原圆需求${s.required} N。`), read,
        h('p', '', '实际受力：N、mg、T。竖直N与mg抵消；完整拉紧时水平合力就是T，不再另画一个向心力。'),
        h('p', '', '完整圆周段：T=mv²/R；断绳后：T=0，a=0，速度连续。速率不变不等于速度矢量始终不变。'), h('p', 'ex-state', '蓝虚圆仅为参照，实际轨迹由蓝实线给出；红a是平移示意，不是实际力。'));
      const begin = m('go'), cutAt = mode === 'cut' ? m('cut') : null;
      const clamp = q => Math.max(0, Math.min(1, q));
      const pose = t => {
        // Narration time and physical time are distinct; tie the event to its spoken mark.
        const elapsed = cutAt === null ? s.end * clamp((t - begin) / Math.max(.1, D - begin - .4))
          : t < cutAt ? s.cutTime * clamp((t - begin) / Math.max(.1, cutAt - begin))
          : s.cutTime + (s.end - s.cutTime) * clamp((t - cutAt) / Math.max(.1, D - cutAt - .4));
        view.render(s, elapsed, true, teacher.vectors); read.textContent = common.readout(s, elapsed);
      };
      pose(0); clockRun(pose, D, { tail: true });
    };
  }
  function sources(m) {
    const p = panel(0);
    txt(p, '先画性质力，再找它们的向心效果', 95, 95, undefined, { size: 36, weight: 650 });
    txt(p, '以下均为匀速圆周运动的局部受力示意；箭头同图内按相同比例', 95, 145, undefined, { size: 24, fill: COL.dim });
    txt(p, '水平转盘', 135, 225, m('components'), { size: 29, fill: BLUE });
    txt(p, '俯视：静摩擦指向圆心', 95, 275, m('components'), { size: 23, fill: COL.dim });
    mk('circle', { cx: 150, cy: 420, r: 5, fill: COL.dim }, p); txt(p, 'O', 135, 455, undefined, { size: 21 });
    mk('rect', { x: 310, y: 400, width: 40, height: 40, fill: '#dce6ef', stroke: INK }, p);
    arw(p, 330, 420, 230, 420, GRN, 4); txt(p, 'f静', 240, 395, undefined, { size: 25, fill: GRN });
    txt(p, '竖直N、mg平衡', 95, 555, undefined, { size: 22, fill: COL.dim });
    txt(p, 'f静 = mv²/r', 105, 640, undefined, { size: 28, fill: GRN });
    txt(p, '圆锥摆（侧视）', 480, 225, m('combine'), { size: 29, fill: BLUE });
    const pivot = [560, 300], bx = 690, by = 525, theta = Math.atan2(130, 225), weight = 10, tension = weight / Math.cos(theta), k = 8;
    line(p, `M${pivot}L${bx} ${by}`, 3, COL.dim); line(p, `M560 300V540`, 2, COL.faint, { 'stroke-dasharray': '6 6' });
    line(p, 'M560 345A45 45 0 0 0 582.5 338.97', 2, COL.dim);
    txt(p, 'θ', 570, 365, undefined, { size: 22, fill: COL.dim });
    mk('circle', { cx: bx, cy: by, r: 10, fill: BLUE }, p);
    arw(p, bx, by, bx - tension * Math.sin(theta) * k, by - weight * k, GRN, 4);
    arw(p, bx, by, bx, by + weight * k, GRN, 4);
    txt(p, 'T', 620, 450, undefined, { size: 25, fill: GRN }); txt(p, 'mg', 710, 590, undefined, { size: 25, fill: GRN });
    txt(p, 'T cosθ = mg', 485, 680, undefined, { size: 27 }); txt(p, 'T sinθ = mv²/r', 485, 730, undefined, { size: 27 });
    txt(p, '水平路面转弯', 890, 225, m('combine'), { size: 29, fill: BLUE });
    txt(p, '俯视：轮胎静摩擦向弯内', 850, 275, undefined, { size: 23, fill: COL.dim });
    mk('circle', { cx: 920, cy: 420, r: 5, fill: COL.dim }, p);
    mk('rect', { x: 1110, y: 395, width: 65, height: 45, rx: 7, fill: '#e6e0cf', stroke: INK }, p);
    arw(p, 1140, 420, 1040, 420, GRN, 4); txt(p, 'f静', 1040, 390, undefined, { size: 25, fill: GRN });
    txt(p, '竖直N、mg平衡', 900, 555, undefined, { size: 22, fill: COL.dim });
    txt(p, 'f静 = mv²/r', 900, 640, undefined, { size: 28, fill: GRN });
    txt(p, '只画实际力；合力不是第三个实际力，红加速度箭头也不是力', 95, 815, undefined, { size: 26, fill: RED });
  }
  return { speed, slack, guardStep, model, sample, times, csv, demonstrate, sources };
})();
