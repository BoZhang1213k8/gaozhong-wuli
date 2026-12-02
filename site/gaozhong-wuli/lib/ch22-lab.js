/* ch22: deterministic point-mass comparison. All positions use downward-positive y. */
'use strict';
const C22LAB = (() => {
  const H = .8, GRAVITY = 10, MASS = .1;
  const MODES = {
    speed: { title: '只改水平初速度', label: '水平初速度 v₀', unit: 'm/s', min: 0, max: 4, step: .5, value: 2,
      fixed: 'h=0.80 m；g=10 m/s²；两球同时释放，竖直初速度均为0。',
      question: '同高同时释放，B有水平初速度，A自由下落。你预测谁先落地？',
      explanation: '两球竖直初速度均为0，加速度均为g。y=½gt²决定落地时间；水平速度只改变水平位移。即使B走过更长的曲线，落地时间也不增加。' },
    delay: { title: '检验“同时释放”条件', label: 'B延迟释放 Δt', unit: 's', min: 0, max: .2, step: .05, value: .1,
      fixed: 'h=0.80 m；v₀=2 m/s；g=10 m/s²；只改B释放时刻。',
      question: 'A先释放，B延迟0.10 s释放。按同一时钟记录，谁先落地？',
      explanation: '两球各自在空中的时间仍为0.40 s；B晚释放，按共同的时钟也晚落地。原来“同时落地”的条件缺了“同时释放”，并非水平方向改变了竖直运动。' },
    vertical: { title: '检验“水平抛出”条件', label: 'B向下初速度 uᵧ', unit: 'm/s', min: 0, max: 2, step: .25, value: 1,
      fixed: 'h=0.80 m；v₀=2 m/s；g=10 m/s²；同时释放，只改B竖直初速度。',
      question: 'B释放时还带有1 m/s向下的初速度，A由静止释放。谁先落地？',
      explanation: 'B不再是水平抛出：y=uᵧτ+½gτ²。相同竖直位移下，B有向下初速度，先落地。要同时落地，还须两球竖直初速度相同。' }
  };
  function settings(mode, value) {
    return { mode, value: +value, h: H, g: GRAVITY, m: MASS,
      vx: mode === 'speed' ? +value : 2,
      delay: mode === 'delay' ? +value : 0,
      uy: mode === 'vertical' ? +value : 0 };
  }
  function flightTime(s, ball) {
    const u = ball === 'B' ? s.uy : 0;
    return 2 * s.h / (Math.sqrt(u * u + 2 * s.g * s.h) + u);
  }
  function landingTime(s, ball) { return flightTime(s, ball) + (ball === 'B' ? s.delay : 0); }
  function sample(s, t, ball) {
    const delay = ball === 'B' ? s.delay : 0, duration = flightTime(s, ball);
    const waiting = t < delay - 1e-9, landed = t > delay + duration + 1e-9;
    const tau = Math.max(0, Math.min(duration, t - delay));
    const vx = ball === 'B' ? s.vx : 0, uy = ball === 'B' ? s.uy : 0;
    const y = uy * tau + .5 * s.g * tau * tau;
    const status = waiting ? 'waiting' : landed ? 'landed' : 'flight';
    const vy = uy + s.g * tau;
    return { t, tau, x: vx * tau, y, status,
      vx: waiting ? 0 : landed ? null : vx, vy: waiting ? 0 : landed ? null : vy,
      ay: waiting ? 0 : landed ? null : s.g,
      Fy: waiting ? 0 : landed ? null : s.m * s.g,
      K: waiting ? 0 : landed ? null : .5 * s.m * (vx * vx + vy * vy), U: s.m * s.g * (s.h - y) };
  }
  function samples(s) {
    const end = Math.max(landingTime(s, 'A'), landingTime(s, 'B'));
    const times = new Set([0, s.delay, landingTime(s, 'A'), landingTime(s, 'B'), end]);
    for (let i = 1; i * .05 < end - 1e-9; i++) times.add(+(i * .05).toFixed(8));
    return [...times].sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 1e-9);
  }
  const paper = [
    '预测（30秒）：圈出先落地的球，写下理由。实验后写“我原来以为……证据是……现在修正为……”。',
    '基础：h=0.80 m，g=10 m/s²。分别写出A、B的竖直位移方程，求落地时间；B的v₀从2变为4 m/s，射程怎样变？',
    '中档：导出数据，取落地前等间隔0.05 s的位置。作x—t图及y—t²图，写斜率、单位并由后者求g。比较连续三段Δx及Δy。',
    '条件检验：B延迟0.10 s释放，写出两球按共同钟计的落地时刻；B带1 m/s向下初速度时，独立列出竖直位移方程，判断谁先落地。明确失效的前提。',
    '迁移：h=1.80 m，B水平速度12 m/s，g=10 m/s²，A静止释放。写方程求两球落地时间与B射程，解释路径长度为何不能决定落地先后。'
  ];
  let view = null;
  const session = { completed: false, hidden: false, locked: false, vectors: true };
  function guardStep(i) { return i > 1 && (!session.completed || session.hidden) ? 1 : i; }
  function stage() {
    const p = panel(0);
    txt(p, '先预测，再让两球亲自作证', 100, 100, undefined, { size: 36, weight: 650 });
    txt(p, '质点模型 · 无空气阻力 · 水平地面 · 落地后不模拟碰撞', 100, 145, undefined, { size: 22, fill: COL.dim });
    const status = txt(p, '未释放；先在右侧留下预测与理由', 100, 195, undefined, { size: 25, fill: COL.dim });
    const geometry = { ax: 140, bx: 260, releaseY: 250, groundY: 490, sx: 300, sy: 300 };
    const { ax, bx, releaseY, groundY, sx, sy } = geometry;
    txt(p, 'A 自由落体', 95, 230, undefined, { size: 21, fill: GRN });
    const bName = txt(p, 'B 水平抛出（条件可检验）', 300, 230, undefined, { size: 21, fill: BLUE });
    line(p, `M95 ${groundY}H810`, 3, COL.dim);
    txt(p, '地面 y=0.80 m', 615, groundY + 29, undefined, { size: 20, fill: COL.dim });
    arw(p, bx, releaseY, 800, releaseY, COL.dim, 2);
    arw(p, bx, releaseY, bx, groundY + 12, COL.dim, 2);
    for (const x of [.4, .8, 1.2, 1.6]) {
      line(p, `M${bx + x * sx} ${releaseY - 5}v10`, 1.5, COL.dim);
      txt(p, x.toFixed(1), bx + x * sx, releaseY + 28, undefined, { size: 18, fill: COL.dim, anchor: 'middle' });
    }
    txt(p, 'x / m', 775, releaseY - 15, undefined, { size: 20, fill: COL.dim });
    txt(p, '0', bx - 16, releaseY - 12, undefined, { size: 18, fill: COL.dim });
    for (const y of [.2, .4, .6]) {
      line(p, `M${bx - 5} ${releaseY + y * sy}h10`, 1.5, COL.dim);
      txt(p, y.toFixed(1), bx - 12, releaseY + y * sy + 6, undefined, { size: 18, fill: COL.dim, anchor: 'end' });
    }
    txt(p, 'y↓ / m', bx - 12, groundY - 18, undefined, { size: 19, fill: COL.dim, anchor: 'end' });
    const trace = G(p), vectors = G(p);
    const balls = { A: spot(p, ax, releaseY, 9, GRN), B: spot(p, bx, releaseY, 9, BLUE) };
    Object.values(balls).forEach(b => put(b, { s: 1, o: 1 }));
    function vector(color) {
      return [path(vectors, '', { stroke: color, 'stroke-width': 3 }), path(vectors, '', { fill: color, stroke: color })];
    }
    const velocity = vector(ORAN), accel = vector(RED), force = vector(GRN);
    const legend = txt(p, 'B飞行中：橙 v；红 a=10 m/s²；绿 F合=1.00 N（固定比尺）', 100, 630, undefined, { size: 18, fill: COL.dim });
    const energy = G(p);
    txt(energy, 'K', 125, 610, undefined, { size: 17, fill: ORAN });
    txt(energy, 'U', 415, 610, undefined, { size: 17, fill: GRN });
    const kbar = mk('rect', { x: 150, y: 600, width: 0, height: 10, fill: ORAN }, energy);
    const ubar = mk('rect', { x: 440, y: 600, width: 0, height: 10, fill: GRN }, energy);
    const energyText = txt(energy, '', 100, 595, undefined, { size: 18, fill: COL.dim });
    const plots = [
      { x: 140, max: 4, label: 'B：vₓ / (m/s)', key: 'vx', color: ORAN },
      { x: 495, max: 6, label: 'B：vᵧ↓ / (m/s)', key: 'vy', color: RED }
    ];
    plots.forEach(g => {
      g.px = t => g.x + t / .65 * 240;
      g.py = v => 800 - v / g.max * 110;
      arw(p, g.x, 800, g.x + 255, 800, COL.dim, 2);
      arw(p, g.x, 800, g.x, 675, COL.dim, 2);
      txt(p, g.label, g.x - 20, 665, undefined, { size: 21, fill: g.color });
      txt(p, 't / s', g.x + 250, 836, undefined, { size: 18, fill: COL.dim });
      for (const t of [0, .2, .4, .6]) {
        line(p, `M${g.px(t)} 797v6`, 1.5, COL.dim);
        txt(p, t.toFixed(1), g.px(t), 826, undefined, { size: 18, fill: COL.dim, anchor: 'middle' });
      }
      for (const v of [g.max / 2, g.max]) {
        txt(p, String(v), g.x - 10, g.py(v) + 6, undefined, { size: 18, fill: COL.dim, anchor: 'end' });
      }
      g.line = path(p, '', { stroke: g.color, 'stroke-width': 3, fill: 'none' });
    });
    function renderTrial(s, t, launched, showVectors) {
      trace.replaceChildren();
      bName.textContent = s.uy > 0 ? 'B 斜向下抛（uᵧ≠0）' : s.vx === 0 ? 'B 自由落体（v₀=0）' : 'B 水平抛出（条件可检验）';
      const a = sample(s, t, 'A'), b = sample(s, t, 'B');
      [a, b].forEach((z, i) => put(balls[i ? 'B' : 'A'], { x: (i ? bx : ax) + z.x * sx, y: releaseY + z.y * sy }));
      if (launched) {
        ['A', 'B'].forEach((ball, i) => {
          for (let n = 0; n * .05 <= t + 1e-9; n++) {
            const z = sample(s, n * .05, ball);
            if (z.status === 'flight') mk('circle', { cx: (i ? bx : ax) + z.x * sx, cy: releaseY + z.y * sy, r: 3.5, fill: i ? BLUE : GRN }, trace);
          }
          [ball === 'B' ? s.delay : 0, landingTime(s, ball)].forEach(eventTime => {
            if (eventTime > t + 1e-9 || Math.abs(eventTime / .05 - Math.round(eventTime / .05)) < 1e-7) return;
            const z = sample(s, eventTime, ball);
            mk('circle', { cx: (i ? bx : ax) + z.x * sx, cy: releaseY + z.y * sy, r: 5.5, fill: BOARD, stroke: i ? BLUE : GRN, 'stroke-width': 2 }, trace);
          });
        });
      }
      plots.forEach(g => {
        const points = launched ? samples(s).filter(q => q <= t + 1e-9).map(q => sample(s, q, 'B')).filter(z => z.status === 'flight') : [];
        if (launched && b.status === 'flight') points.push(b);
        g.line.setAttribute('d', points.map((z, i) => `${i ? 'L' : 'M'}${g.px(z.t)} ${g.py(z[g.key])}`).join(''));
      });
      vectors.style.visibility = showVectors && launched && b.status === 'flight' ? 'visible' : 'hidden';
      legend.style.visibility = showVectors ? 'visible' : 'hidden';
      const x = bx + b.x * sx, y = releaseY + b.y * sy;
      setArw(...velocity, x, y, x + (b.vx || 0) * 10, y + (b.vy || 0) * 10);
      setArw(...accel, x + 22, y, x + 22, y + 50);
      setArw(...force, x + 45, y, x + 45, y + 50);
      energy.style.visibility = launched && b.status === 'flight' ? 'visible' : 'hidden';
      kbar.setAttribute('width', (b.K || 0) * 30);
      ubar.setAttribute('width', b.U * 30);
      energyText.textContent = `B能量：K=${(b.K || 0).toFixed(3)} J　U=${b.U.toFixed(3)} J（同一比尺；地面势能为0）`;
      status.textContent = launched ? `t=${t.toFixed(3)} s；实心点每0.05 s，空心点为触地事件` : '未释放；预测后调参，再点击“同时钟释放”';
      p.dataset.time = t;
      return { a, b };
    }
    view = { render: renderTrial, geometry, panel: p };
    renderTrial(settings('speed', 2), 0, false, false);
    P.cleanup.push(() => { view = null; });
  }
  function demonstrate(m, D) {
    stage();
    const picture = view;
    const s = settings('speed', 2);
    const pose = t => picture.render(s, .4 * Math.max(0, Math.min(1, (t - m('go')) / Math.max(.1, D - m('go') - .4))), true, session.vectors);
    pose(0);
    clockRun(pose, D, { tail: true });
  }
  function ask(done) {
    const c = card({ x: 870, y: 65, w: 660, maxH: 770, cls: 'side' }, 'explore-card c22-lab');
    c.addEventListener('keydown', e => { if (e.target.matches('textarea, select')) e.stopPropagation(); });
    c.innerHTML = `
      <p class="ex-kicker">预测 → 实验 → 证据 → 重构 → 迁移</p>
      <label class="c22-field">实验条件<select aria-label="实验条件"><option value="speed">只改水平初速度</option><option value="delay">检验同时释放</option><option value="vertical">检验水平抛出</option></select></label>
      <p class="ex-fixed" data-role="fixed"></p><p class="ex-q" data-role="question"></p>
      <fieldset class="c22-predict"><legend>先用30秒写下判断与理由</legend><label><input type="radio" name="c22-prediction" value="A">A先落地</label><label><input type="radio" name="c22-prediction" value="B">B先落地</label><label><input type="radio" name="c22-prediction" value="same">同时落地</label><textarea aria-label="预测理由" rows="2" placeholder="我预测……因为……"></textarea><button type="button" class="btn quiet" data-action="predict">提交预测，开始实验</button></fieldset>
      <p data-role="feedback" aria-live="polite"></p>
      <div class="ex-controls" hidden><label class="c22-field" data-role="parameter-label"><span></span><input type="range" aria-label="实验参数"><output></output></label>
      <div class="ex-actions"><button type="button" class="btn go" data-action="run">同时钟释放</button><button type="button" class="btn quiet" data-action="reset">回到释放前</button></div>
      <label class="c22-field">回看共同钟 t / s<input type="range" aria-label="共同钟 t" min="0" max="0.6" step="0.001" value="0" disabled></label>
      <div class="ex-readout" data-role="readout" aria-live="polite"></div>
      <p class="ex-hint">至少完成两组不同参数。记录落地时刻；回看等时点，比较Δx、Δy。</p>
      <table class="c22-table"><thead><tr><th>参数</th><th>A落地/s</th><th>B落地/s</th><th>B射程/m</th></tr></thead><tbody></tbody></table></div>
      <fieldset data-role="rebuild" hidden><legend>用证据修正预期</legend><label>① 哪两组数据支持或推翻了预测？<textarea aria-label="实验证据" rows="2"></textarea></label><label>② 哪个竖直条件决定落地时间？<textarea aria-label="重构理由" rows="2"></textarea></label><button type="button" class="btn quiet" data-action="rebuild">提交重构并核对</button></fieldset>
      <div class="c22-answer" hidden><p data-role="explanation"></p><label><input type="checkbox" data-action="equations">显示方程</label><p data-role="equations" hidden></p><p>迁移：h=1.80 m，v₀=12 m/s，g=10 m/s²，同高同时水平抛出/静止释放。</p><label>两球落地时间/s <input type="number" step="any" aria-label="迁移时间"></label><label>B射程/m <input type="number" step="any" aria-label="迁移射程"></label><button type="button" class="btn quiet" data-action="transfer">检查迁移结果</button><p data-role="transfer-feedback" aria-live="polite"></p></div>
      <div class="ex-actions"><button type="button" class="btn quiet" data-action="csv" disabled>导出原始 CSV</button><button type="button" class="btn quiet" data-action="paper">打印纸笔任务</button><button type="button" class="btn go" data-action="finish" disabled>完成实验</button></div>
      <details class="ex-task"><summary>教师开关与纸笔任务</summary><label><input type="checkbox" data-action="lock">锁定参数及实验条件</label><label><input type="checkbox" data-action="hide">隐藏推理与答案（保留在实验）</label><label><input type="checkbox" data-action="vectors" checked>显示B的速度、加速度、合力</label><p>教师可用纸条/举手收集全班预测，并在黑板统计分布；本页仅保留本机本次记录。</p><ol></ol></details>`;
    const one = s => c.querySelector(s), action = name => one(`[data-action="${name}"]`), role = name => one(`[data-role="${name}"]`);
    const modeControl = one('select'), parameter = one('input[aria-label="实验参数"]'), time = one('input[aria-label="共同钟 t"]');
    paper.forEach(text => one('.ex-task ol').append(h('li', '', text)));
    let mode = 'speed', committed = false, running = false, launched = false, currentTime = 0;
    let frameId = 0, disposed = false, unlocked = false, active = settings(mode, 2), trials = [], allTrials = [];
    const gen = P.gen;
    const labView = view;
    action('hide').checked = session.hidden; action('lock').checked = session.locked; action('vectors').checked = session.vectors;
    function stop() { cancelAnimationFrame(frameId); running = false; action('run').disabled = !committed; }
    function answerVisibility() {
      one('.c22-answer').hidden = !unlocked || action('hide').checked;
      action('finish').disabled = !c.dataset.transferPassed || session.hidden;
    }
    function paint() {
      const z = labView.render(active, currentTime, launched, action('vectors').checked);
      role('readout').textContent = !launched ? '释放前：A、B同高。参数改变后须重新释放。' :
        `t=${currentTime.toFixed(3)} s；A：y=${z.a.y.toFixed(3)} m；B：x=${z.b.x.toFixed(3)} m，y=${z.b.y.toFixed(3)} m；${z.b.status === 'landed' ? 'B已落地，速度不再记录' : Math.abs(currentTime - landingTime(active, 'B')) < 1e-8 ? 'B接地前瞬间：vₓ=' + z.b.vx.toFixed(3) + '，vᵧ=' + z.b.vy.toFixed(3) + ' m/s' : 'B：vₓ=' + z.b.vx.toFixed(3) + '，vᵧ=' + z.b.vy.toFixed(3) + ' m/s'}`;
      time.value = currentTime;
    }
    function locks() {
      const locked = action('lock').checked;
      parameter.disabled = !committed || locked || running;
      modeControl.disabled = locked || running;
    }
    function updateParameter() {
      stop(); launched = false; currentTime = 0;
      active = settings(mode, parameter.value);
      one('output').textContent = `${(+parameter.value).toFixed(mode === 'delay' ? 2 : 1)} ${MODES[mode].unit}`;
      time.disabled = true;
      paint(); locks();
    }
    function resetMode() {
      stop(); mode = modeControl.value; const spec = MODES[mode];
      session.completed = false;
      committed = false; unlocked = false; trials = []; delete c.dataset.transferPassed; delete c.dataset.trials;
      role('fixed').textContent = spec.fixed + ' 两球质量均为0.10 kg。';
      role('question').textContent = spec.question;
      one('.c22-predict').disabled = false;
      one('.c22-predict').hidden = false;
      one('.c22-predict textarea').value = '';
      c.querySelectorAll('[name="c22-prediction"]').forEach(r => { r.checked = false; });
      role('feedback').textContent = '';
      one('.ex-controls').hidden = true; role('rebuild').hidden = true;
      role('rebuild').querySelectorAll('textarea').forEach(t => { t.value = ''; });
      one('tbody').replaceChildren();
      role('parameter-label').querySelector('span').textContent = `${spec.label} / ${spec.unit}（${spec.min}—${spec.max}）`;
      Object.assign(parameter, { min: spec.min, max: spec.max, step: spec.step, value: spec.value });
      role('explanation').textContent = spec.explanation;
      role('equations').textContent = mode === 'vertical' ? 'A：0.80=5t²；B：0.80=uᵧτ+5τ²，x=v₀τ；同时释放时t=τ。' :
        mode === 'delay' ? 'A：0.80=5t²；B：0.80=5(t−Δt)²，x=v₀(t−Δt)，t≥Δt。' : 'A、B：0.80=5t²；B：x=v₀t；vₓ=v₀，vᵧ=gt。';
      role('equations').hidden = true; action('equations').checked = false;
      one('[aria-label="迁移时间"]').value = ''; one('[aria-label="迁移射程"]').value = '';
      role('transfer-feedback').textContent = '';
      updateParameter(); answerVisibility();
    }
    function record() {
      const record = { ...active, prediction: c.dataset.prediction, reason: one('.c22-predict textarea').value };
      allTrials.push(record);
      if (!trials.some(t => t.value === active.value)) trials.push(record);
      one('tbody').replaceChildren();
      trials.forEach(s => {
        const row = h('tr');
        [s.value, landingTime(s, 'A').toFixed(6), landingTime(s, 'B').toFixed(6), (s.vx * flightTime(s, 'B')).toFixed(6)]
          .forEach(text => row.append(h('td', '', String(text))));
        one('tbody').append(row);
      });
      action('csv').disabled = false;
      role('rebuild').hidden = trials.length < 2;
      role('feedback').textContent = trials.length < 2 ? '记录了第一组。再改一个参数值，释放第二组。' : '两组证据已记录。先写自己的解释，再核对规律。';
      c.dataset.trials = trials.length;
    }
    action('predict').onclick = () => {
      const chosen = one('[name="c22-prediction"]:checked'), reason = one('.c22-predict textarea').value.trim();
      if (!chosen || reason.length < 4) { role('feedback').textContent = '请留下预测，并用至少4个字说明理由。'; return; }
      committed = true; c.dataset.prediction = chosen.value;
      one('.c22-predict').disabled = true;
      one('.ex-controls').hidden = false;
      role('feedback').textContent = '预测已记录，暂不判对错。请用两组实验检验。';
      action('run').disabled = false; locks();
    };
    action('run').onclick = () => {
      if (!committed || running) return;
      launched = true; running = true; currentTime = 0;
      const end = Math.max(landingTime(active, 'A'), landingTime(active, 'B'));
      time.max = end; time.disabled = false;
      action('run').disabled = true; locks();
      const startAt = performance.now();
      function step(now) {
        if (disposed || P.gen !== gen) return;
        currentTime = Math.min(end, (now - startAt) / 1000 * .25);
        paint();
        if (currentTime >= end) { stop(); locks(); record(); }
        else frameId = requestAnimationFrame(step);
      }
      frameId = requestAnimationFrame(step);
    };
    time.oninput = () => { stop(); locks(); currentTime = +time.value; paint(); };
    parameter.oninput = updateParameter;
    modeControl.onchange = resetMode;
    action('reset').onclick = updateParameter;
    action('lock').onchange = () => { session.locked = action('lock').checked; locks(); };
    action('hide').onchange = () => { session.hidden = action('hide').checked; answerVisibility(); };
    action('vectors').onchange = () => { session.vectors = action('vectors').checked; paint(); };
    action('equations').onchange = () => { role('equations').hidden = !action('equations').checked; };
    action('rebuild').onclick = () => {
      const texts = [...role('rebuild').querySelectorAll('textarea')].map(t => t.value.trim());
      if (trials.length < 2 || texts.some(t => t.length < 6)) { role('feedback').textContent = '请用两组数据回答两条追问，每条至少6个字；随后才核对规律。'; return; }
      unlocked = true; answerVisibility();
      role('feedback').textContent = '重构已记录。对照证据核查解释，再完成迁移题。';
    };
    function transferValid() { return Math.abs(+one('[aria-label="迁移时间"]').value - .6) < .0001 && Math.abs(+one('[aria-label="迁移射程"]').value - 7.2) < .0001; }
    for (const input of c.querySelectorAll('input[type=number]')) input.oninput = () => {
      delete c.dataset.transferPassed; role('transfer-feedback').textContent = '答案已修改，请重新检查。'; answerVisibility();
    };
    action('transfer').onclick = () => {
      if (transferValid()) {
        c.dataset.transferPassed = 'yes';
        role('transfer-feedback').textContent = '计算一致。请在纸上补全两球的竖直方程和B的水平方程。';
      } else {
        delete c.dataset.transferPassed;
        role('transfer-feedback').textContent = '还需核对：先由竖直位移求时间，再代入水平位移关系。';
      }
      answerVisibility();
    };
    action('paper').onclick = () => EXPLORE.printTasks('第22课 平抛双球实验任务单', '无空气阻力；g=10 m/s²；坐标原点在释放点，y向下。交互15—20分钟，纸笔20分钟。', paper);
    action('csv').onclick = () => {
      const headers = ['trial', 'mode', 'parameter', 'ball', 't_s', 'tau_s', 'status', 'x_m', 'y_down_m', 'vx_m_s', 'vy_down_m_s', 'ay_m_s2', 'Fnet_y_N', 'K_J', 'U_J', 'h_m', 'g_m_s2', 'mass_kg', 'delay_s', 'uy_m_s'];
      const rows = [];
      allTrials.forEach((s, i) => samples(s).forEach(t => ['A', 'B'].forEach(ball => {
        const z = sample(s, t, ball), f = v => v === null ? '' : v.toFixed(8);
        rows.push([i + 1, s.mode, s.value, ball, f(t), f(z.tau), z.status, f(z.x), f(z.y), f(z.vx), f(z.vy), f(z.ay), f(z.Fy), f(z.K), f(z.U), s.h, s.g, s.m, s.delay, s.uy]);
      })));
      EXPLORE.download(headers, rows, 'ch22-projectile-raw.csv');
    };
    action('finish').onclick = () => { if (c.dataset.transferPassed && transferValid() && !session.hidden) { session.completed = true; done(); } };
    P.cleanup.push(() => { disposed = true; cancelAnimationFrame(frameId); });
    P.keys = e => !c.contains(e.target) && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key);
    resetMode();
  }
  return { stage, demonstrate, ask, guardStep, settings, flightTime, landingTime, sample, samples };
})();
