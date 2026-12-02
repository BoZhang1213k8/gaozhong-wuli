/* 必修二、三共用元件：把每个物理模型的“对象、轨迹、矢量、读数、图像”
   放在同一张 1600×900 板书里。课程数据只描述场景参数与旁白，具体运动由这里统一驱动。 */
'use strict';
window.V23 = (() => {
  const DIM = COL.dim, FAINT = COL.faint;
  const svgNS = 'http://www.w3.org/2000/svg';
  const mm = (m, name, staticMode) => staticMode ? 0 : m(name);
  const qAt = (w, a, b, dur) => Math.max(0, Math.min(1, (w - mm({ x: () => 0 }, a, false) - 0) / 1));
  const gait = (w, a, b) => Math.max(0, Math.min(1, (w - a) / Math.max(.01, b - a)));
  function note(p, rows, t0 = .2) {
    rows.forEach((row, i) => {
      const s = Array.isArray(row) ? row[0] : row;
      const c = Array.isArray(row) ? row[1] : DIM;
      txt(p, s, 1284, 196 + i * 57, t0 + i * .07, { size: 21, fill: c || DIM });
    });
  }
  function title(p, text, y = 130, size = 34) {
    txt(p, text, 132, y, .1, { size, weight: 650 });
  }
  function formula(p, text, x, y, t0, opts = {}) {
    fml(p, text, x, y, t0, { size: opts.size || 40, fill: opts.fill || INK, anchor: opts.anchor || 'start' });
  }
  function vector(p, color) {
    const g = G(p);
    const shaft = line(g, '', 4, color), head = path(g, '', { fill: color, stroke: color, 'stroke-width': 2 });
    return { g, set: (x, y, xx, yy) => setArw(shaft, head, x, y, xx, yy, 1e-7) };
  }
  function badge(p, text, x, y, color = RED, t0 = .2) {
    const g = G(p, { x, y, o: 0 });
    mk('rect', { x: 0, y: -28, width: Math.max(66, text.length * 17), height: 40, rx: 20, fill: '#fff', stroke: color, 'stroke-width': 2.5 }, g);
    txt(g, text, 16, 0, undefined, { size: 22, fill: color, weight: 600 });
    show(g, t0);
    return g;
  }
  function motif(p, kind, x = 980, y = 390, scale = 1) {
    const g = G(p, { x, y, s: scale });
    if (kind === 'orbit') {
      mk('circle', { cx: 0, cy: 0, r: 92, fill: 'none', stroke: BLUE, 'stroke-width': 3, 'stroke-dasharray': '7 9' }, g);
      mk('circle', { cx: 0, cy: 0, r: 18, fill: ORAN, stroke: INK, 'stroke-width': 2 }, g);
      mk('circle', { cx: 72, cy: 8, r: 10, fill: BLUE, stroke: INK, 'stroke-width': 2 }, g);
    } else if (kind === 'wave') {
      const d = []; for (let i = 0; i <= 90; i++) d.push((i ? 'L' : 'M') + i * 2 + ' ' + (24 * Math.sin(i / 8)));
      path(g, d.join(''), { fill: 'none', stroke: RED, 'stroke-width': 4 });
    } else if (kind === 'electric') {
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(g, `M${42 * Math.cos(a)} ${42 * Math.sin(a)}L${92 * Math.cos(a)} ${92 * Math.sin(a)}`, 3, BLUE); }
      mk('circle', { cx: 0, cy: 0, r: 24, fill: '#fff', stroke: RED, 'stroke-width': 3 }, g);
      line(g, 'M-10 0H10M0 -10V10', 3, RED);
    } else {
      mk('circle', { cx: 0, cy: 0, r: 82, fill: 'none', stroke: COL.faint, 'stroke-width': 3 }, g);
      arw(g, -52, 52, 54, -54, RED, 4);
    }
    return g;
  }
  function intro(cfg, m, D, L) {
    const p = panel(0);
    txt(p, (L.unit || '') + ' · 第 ' + L.section + ' 节', 132, 126, .1, { size: 25, fill: DIM });
    txt(p, L.title, 128, 228, m('title'), { size: 78, weight: 700 });
    txt(p, L.subtitle, 134, 350, m('title', .35), { size: 37, fill: GRN, weight: 600 });
    motif(p, L.icon || 'curve', 728, 575, 1.45);
  }
  function curve(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '速度沿轨迹的切线方向');
    const track = path(p, cfg.d || 'M150 620C360 230 740 250 1080 600', { fill: 'none', stroke: BLUE, 'stroke-width': 5, 'stroke-linecap': 'round' });
    const len = track.getTotalLength(); const ball = mk('circle', { cx: 0, cy: 0, r: 12, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    const vel = vector(p, ORAN), force = vector(p, RED), dash = line(p, '', 2.5, DIM, { 'stroke-dasharray': '8 8' });
    const read = txt(p, '', 760, 705, undefined, { size: 27, fill: BLUE });
    const start = cfg.static ? 0.08 : 0.04, end = .92;
    function pose(w) {
      const q = cfg.static ? .68 : Math.max(start, Math.min(end, (w - (cfg.static ? 0 : m('go'))) / Math.max(.1, D - m('go') - .4)));
      const pt = track.getPointAtLength(len * q), pt2 = track.getPointAtLength(Math.min(len, len * q + 2));
      let dx = pt2.x - pt.x, dy = pt2.y - pt.y; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      ball.setAttribute('cx', pt.x); ball.setAttribute('cy', pt.y);
      vel.set(pt.x, pt.y, pt.x + 118 * dx, pt.y + 118 * dy);
      const fa = (cfg.forceAngle === undefined ? 72 : cfg.forceAngle) * Math.PI / 180;
      force.set(pt.x, pt.y, pt.x + 100 * Math.cos(fa), pt.y + 100 * Math.sin(fa));
      if (cfg.showSecant) { const p0 = track.getPointAtLength(0); dash.setAttribute('d', `M${p0.x} ${p0.y}L${pt.x} ${pt.y}`); }
      read.textContent = cfg.readout ? cfg.readout(q) : `位置：${(q * 100).toFixed(0)}% · 速度方向：切线`;
    }
    if (cfg.showForce) { show(force.g, m('force')); txt(p, 'F', 910, 250, m('force'), { size: 28, fill: RED }); }
    if (cfg.showSecant) show(dash, m('secant'));
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'v', 810, 190, .5, { size: 28, fill: ORAN });
    note(p, cfg.notes || ['曲线运动的速度沿切线', '速度方向时刻改变', '加速度一定不为零', '合力与速度不共线', '轨迹向合力一侧弯曲'], .3);
  }
  function projectile(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '把曲线运动分解为两个直线运动');
    ground(p, 690, 150, 1180);
    const x0 = 230, y0 = 235, x1 = 850, y1 = 650;
    const spl = cfg.split !== false;
    if (spl) {
      line(p, `M${x0} ${y0}V${y1}`, 2, FAINT); line(p, `M${x0} ${y1}H${x1}`, 2, FAINT);
      txt(p, 'x 方向：匀速', 300, y1 + 42, .3, { size: 23, fill: BLUE });
      txt(p, 'y 方向：自由落体', 730, 360, .3, { size: 23, fill: RED, anchor: 'middle' });
    }
    const ball = mk('circle', { cx: x0, cy: y0, r: 13, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    const twin = cfg.showTwin ? mk('circle', { cx: x0, cy: y0, r: 13, fill: BLUE, stroke: INK, 'stroke-width': 3 }, p) : null;
    const level = cfg.showTwin ? line(p, '', 2, DIM, { 'stroke-dasharray': '6 7' }) : null;
    if (cfg.showTwin) { txt(p, '自由落体', x0 - 20, y0 - 34, .3, { size: 23, fill: BLUE, anchor: 'end' }); txt(p, '平抛', x0 + 18, y0 - 34, .8, { size: 23, fill: ORAN }); }
    const trail = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 3, 'stroke-dasharray': '4 7' });
    const vx = vector(p, BLUE), vy = vector(p, RED), read = txt(p, '', 780, 735, undefined, { size: 28, fill: BLUE });
    const tt = cfg.total || 2, v0 = cfg.v0 || 2, g = cfg.g || 10;
    function pose(w) {
      const q = cfg.static ? .62 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .4)));
      const t = tt * q; const xx = x0 + (x1 - x0) * q; const yy = y0 + (y1 - y0) * q * q;
      ball.setAttribute('cx', xx); ball.setAttribute('cy', yy);
      if (twin) { twin.setAttribute('cx', x0); twin.setAttribute('cy', yy); level.setAttribute('d', `M${x0} ${yy}H${xx}`); }
      trail.setAttribute('d', `M${x0} ${y0}Q${(x0 + xx) / 2} ${y0} ${xx} ${yy}`);
      vx.set(xx, yy, xx + 115, yy); vy.set(xx, yy, xx, yy + 45 + 100 * q);
      read.textContent = `t = ${t.toFixed(2)} s；vx = ${v0.toFixed(1)} m/s；vy = ${(g * t).toFixed(1)} m/s`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'v₀', x0 + 12, y0 - 18, .4, { size: 28, fill: ORAN }); txt(p, 'vx', x0 + 128, y0 + 8, .7, { size: 24, fill: BLUE });
    txt(p, 'vy', x0 + 18, y0 + 88, .9, { size: 24, fill: RED });
    note(p, cfg.notes || ['水平方向不受力', '水平速度保持不变', '竖直方向只受重力', '竖直位移与 t² 成正比', '两个分运动共用同一时钟'], .3);
  }
  function circular(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '圆周运动用角速度与线速度共同描述');
    const cx = 500, cy = 445, r = cfg.r || 190;
    mk('circle', { cx, cy, r, fill: 'none', stroke: BLUE, 'stroke-width': 4 }, p);
    mk('circle', { cx, cy, r: 8, fill: RED }, p);
    const radius = line(p, '', 2.5, DIM, { 'stroke-dasharray': '7 7' });
    const ball = mk('circle', { cx, cy: cy - r, r: 14, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    const vel = vector(p, ORAN), force = vector(p, RED);
    const read = txt(p, '', 810, 315, undefined, { size: 27, fill: BLUE });
    const read2 = txt(p, '', 810, 390, undefined, { size: 27, fill: RED });
    const T = cfg.period || 4, omega = 2 * Math.PI / T;
    function pose(w) {
      const q = cfg.static ? .32 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .4)));
      const a = -Math.PI / 2 + 2 * Math.PI * q;
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      ball.setAttribute('cx', x); ball.setAttribute('cy', y);
      radius.setAttribute('d', `M${cx} ${cy}L${x} ${y}`);
      vel.set(x, y, x - 120 * Math.sin(a), y + 120 * Math.cos(a));
      force.set(x, y, x - 100 * Math.cos(a), y - 100 * Math.sin(a));
      read.textContent = `ω = ${omega.toFixed(2)} rad/s；v = ωr = ${(omega * r / 100).toFixed(2)} m/s`;
      read2.textContent = `T = ${T.toFixed(1)} s；转过的角 = ${(360 * q).toFixed(0)}°`;
    }
    if (cfg.showForce) { show(force.g, m('force')); txt(p, 'Fₙ', 590, 560, m('force'), { size: 28, fill: RED }); }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'v', 865, 205, .5, { size: 28, fill: ORAN });
    txt(p, 'r', (cx + 500) / 2, 390, .4, { size: 26, fill: DIM });
    note(p, cfg.notes || ['线速度沿切线', '角速度描述转动快慢', 'v = ωr', '同一转轴 ω 相同', '向心加速度指向圆心'], .3);
  }
  function vectors(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '矢量合成与分解');
    const ox = cfg.ox || 500, oy = cfg.oy || 560;
    const vs = cfg.vectors || [{ x: 280, y: 0, color: BLUE, label: 'v₁' }, { x: 0, y: -220, color: RED, label: 'v₂' }];
    const out = vs.map(v => ({ ...v, a: vector(p, v.color), labelEl: txt(p, v.label || '', 0, 0, .2, { size: 26, fill: v.color }) }));
    const result = vector(p, ORAN);
    const legend = txt(p, '', 805, 300, undefined, { size: 28, fill: ORAN });
    function pose(w) {
      const q = cfg.static ? 1 : Math.max(0, Math.min(1, (w - m('components')) / Math.max(.1, D - m('components') - .7)));
      out.forEach((v) => { v.a.set(ox, oy, ox + v.x * q, oy + v.y * q); v.labelEl.setAttribute('x', ox + v.x * .55 + (v.x >= 0 ? 10 : -40)); v.labelEl.setAttribute('y', oy + v.y * .55 + (v.y < 0 ? -12 : 32)); });
      if (cfg.showResult !== false) {
        result.set(ox, oy, ox + out.reduce((s, v) => s + v.x, 0) * q, oy + out.reduce((s, v) => s + v.y, 0) * q);
        legend.textContent = cfg.resultLabel || 'v = √(v₁² + v₂²)';
      }
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    if (cfg.showResult !== false) show(result.g, m('combine'));
    txt(p, 'O', ox - 24, oy + 32, .1, { size: 24, fill: DIM });
    note(p, cfg.notes || ['合运动与分运动等效', '位移、速度、加速度都按平行四边形合成', '同一分运动相互独立', '合运动的轨迹由两个分运动共同决定'], .3);
  }
  function inverse(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '平方反比规律');
    const cy = 360, x1 = cfg.x1 || 420, x2a = 760, x2b = 1010;
    mk('circle', { cx: x1, cy, r: 40, fill: '#f5d7b5', stroke: INK, 'stroke-width': 3 }, p);
    txt(p, cfg.left || 'M', x1, cy + 10, .2, { size: 26, anchor: 'middle', weight: 650 });
    const body = mk('circle', { cx: x2a, cy, r: 28, fill: '#dce6ef', stroke: INK, 'stroke-width': 3 }, p);
    txt(p, cfg.right || 'm', x2a, cy + 9, .2, { size: 24, anchor: 'middle', weight: 650 });
    const f1 = vector(p, RED), f2 = vector(p, RED);
    const read = txt(p, '', 760, 705, undefined, { size: 28, fill: RED });
    const xAxis = 240, yAxis = 740;
    line(p, `M${xAxis} ${yAxis}H${xAxis + 560}`, 2.5, DIM); line(p, `M${xAxis} ${yAxis}V${yAxis - 260}`, 2.5, DIM);
    txt(p, 'r', xAxis + 580, yAxis + 35, .2, { size: 24, fill: DIM }); txt(p, 'F', xAxis - 25, yAxis - 275, .2, { size: 24, fill: DIM });
    const graph = path(p, '', { fill: 'none', stroke: RED, 'stroke-width': 4 });
    function pose(w) {
      const q = cfg.static ? .45 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .4)));
      const x2 = x2a + (x2b - x2a) * q; body.setAttribute('cx', x2);
      const d = x2 - x1, F = 1 / ((d / 200) * (d / 200));
      f1.set(x1, cy, x1 + 240 * F, cy); f2.set(x2, cy, x2 - 240 * F, cy);
      read.textContent = `间距变为 ${(d / (x2a - x1)).toFixed(2)} 倍，F 变为 ${(F / (380 / 380) ** 2).toFixed(2)} 倍`;
      let dd = ''; for (let i = 0; i <= 80; i++) { const u = 1 + i / 80 * 3; const y = yAxis - 170 / (u * u); dd += (i ? 'L' : 'M') + (xAxis + u * 128) + ' ' + y; }
      graph.setAttribute('d', dd);
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, cfg.formula || 'F ∝ 1/r²', 900, 250, .8, { size: 38, fill: RED });
    note(p, cfg.notes || ['距离加倍，作用力变为四分之一', '方向沿两物体连线', '同一规律适用于引力与库仑力', '公式中的距离是中心间距'], .3);
  }
  function projectileGraph(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '图像与运动一一对应');
    const ax = 250, ay = 650, aw = 720, ah = 430;
    line(p, `M${ax} ${ay}H${ax + aw}`, 2.5, DIM); line(p, `M${ax} ${ay}V${ay - ah}`, 2.5, DIM);
    txt(p, cfg.xlab || 't / s', ax + aw + 20, ay + 35, .2, { size: 24, fill: DIM });
    txt(p, cfg.ylab || 'v / (m·s⁻¹)', ax - 20, ay - ah - 20, .2, { size: 24, fill: DIM });
    const cv = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 4 });
    const dot = mk('circle', { cx: ax, cy: ay, r: 9, fill: RED }, p);
    const read = txt(p, '', 850, 280, undefined, { size: 30, fill: ORAN });
    function pose(w) {
      const q = cfg.static ? .55 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .4)));
      let d = ''; for (let i = 0; i <= 80; i++) { const u = i / 80; const y = cfg.curve === 'quad' ? ay - 330 * u * u : ay - 330 * u; const x = ax + aw * u; d += (i ? 'L' : 'M') + x + ' ' + y; if (i / 80 <= q) dot.setAttribute('cx', x), dot.setAttribute('cy', y); }
      cv.setAttribute('d', d); read.textContent = cfg.readout ? cfg.readout(q) : `t = ${(q * 3).toFixed(1)} s`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    note(p, cfg.notes || ['横轴与纵轴写清物理量和单位', '斜率或面积要回到物理意义', '图像上的点与真实运动同一时刻'], .3);
  }
  function energy(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '功与能量');
    const mode = cfg.mode || 'work';
    const read = txt(p, '', 830, 265, undefined, { size: 27, fill: RED });
    const formulaEl = txt(p, cfg.formula || 'W = Fs cos θ', 850, 205, .5, { size: 36, fill: RED });
    const kFill = mk('rect', { x: 0, y: 0, width: 38, height: 0, fill: BLUE }, p);
    const pFill = mk('rect', { x: 56, y: 0, width: 38, height: 0, fill: ORAN }, p);
    const kLabel = txt(p, 'Ek', 0, 225, .4, { size: 22, fill: BLUE });
    const pLabel = txt(p, 'Ep', 56, 225, .4, { size: 22, fill: ORAN });
    const kBase = 620, scaleE = cfg.scaleE || 2.2;
    function bars(ke, pe) {
      kFill.setAttribute('x', 1090); kFill.setAttribute('y', kBase - ke * scaleE); kFill.setAttribute('height', ke * scaleE);
      pFill.setAttribute('x', 1146); pFill.setAttribute('y', kBase - pe * scaleE); pFill.setAttribute('height', pe * scaleE);
      kLabel.setAttribute('x', 1090); pLabel.setAttribute('x', 1146);
    }
    if (mode === 'work') {
      const x0 = 250, x1 = 920, y = 620;
      line(p, `M${x0} ${y}H${x1 + 40}`, 3, DIM);
      const box = mk('rect', { x: 0, y: y - 80, width: 90, height: 80, rx: 8, fill: '#e7e1cf', stroke: INK, 'stroke-width': 3 }, p);
      const f = vector(p, RED);
      const area = path(p, '', { fill: ORAN, stroke: 'none' }, { o: .18 });
      const ax = 260, ay = 720, aw = 560;
      line(p, `M${ax} ${ay}H${ax + aw}`, 2, DIM); line(p, `M${ax} ${ay}V${ay - 250}`, 2, DIM);
      txt(p, 'x', ax + aw + 18, ay + 34, .3, { size: 22, fill: DIM }); txt(p, 'F', ax - 22, ay - 270, .3, { size: 22, fill: DIM });
      const F = cfg.F || 20, sMax = cfg.s || 6, P = cfg.P || 120;
      function pose(w) {
        const q = cfg.static ? .62 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const x = x0 + 90 + 540 * q; box.setAttribute('x', x); box.setAttribute('y', y - 80);
        f.set(x + 90, y - 42, x + 90 + 130, y - 42);
        const work = F * sMax * q;
        area.setAttribute('d', `M${ax} ${ay}H${ax + aw * q}V${ay - 200 * q}H${ax}Z`);
        read.textContent = `s = ${(sMax * q).toFixed(1)} m；W = ${work.toFixed(0)} J；P = ${P.toFixed(0)} W`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, 'F', 560, y - 70, m('go', .25), { size: 28, fill: RED });
      txt(p, 'W = 面积', 650, 500, .7, { size: 25, fill: ORAN });
      bars(0, 0);
    } else if (mode === 'potential') {
      const gy = 690, x = 440, h0 = cfg.h0 || 4;
      ground(p, gy, 180, 1130);
      const obj = mk('circle', { cx: x, cy: gy - h0 * 90, r: 24, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
      const dashed = line(p, '', 2, DIM, { 'stroke-dasharray': '7 7' });
      function pose(w) {
        const q = cfg.static ? .45 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const h = h0 * (1 - q), y = gy - h * 90;
        obj.setAttribute('cy', y); dashed.setAttribute('d', `M${x} ${y + 24}V${gy}`);
        const m0 = cfg.m || 2, g = 10, pe = m0 * g * h, total = m0 * g * h0;
        bars(0, pe);
        read.textContent = `h = ${h.toFixed(1)} m；Ep = ${pe.toFixed(0)} J；E总 = ${total.toFixed(0)} J`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, 'h', 405, 390, .5, { size: 26, fill: BLUE }); txt(p, 'Ep = mgh', 810, 500, .8, { size: 36, fill: ORAN });
    } else if (mode === 'kinetic') {
      const y = 620, x0 = 220, x1 = 1040;
      ground(p, y, 150, 1130);
      const box = mk('rect', { x: 0, y: y - 70, width: 100, height: 70, rx: 8, fill: '#e7e1cf', stroke: INK, 'stroke-width': 3 }, p);
      const v0 = cfg.v0 || 20, a = cfg.a || 5, m0 = cfg.m || 2;
      function pose(w) {
        const q = cfg.static ? .55 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const t = Math.sqrt(2 * (x1 - x0) / a) * q;
        const x = x0 + .5 * a * t * t, v = Math.max(0, v0 - a * t);
        box.setAttribute('x', x); box.setAttribute('y', y - 70);
        const ke = .5 * m0 * v * v;
        bars(ke, 0);
        read.textContent = `v = ${v.toFixed(1)} m/s；Ek = ${ke.toFixed(0)} J；s = ${(x - x0).toFixed(1)} m`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, '刹车距离 ∝ v²', 720, 480, .8, { size: 31, fill: RED });
    } else if (mode === 'experiment') {
      const gy = 710, x = 300, top = 200;
      line(p, `M${x + 70} ${top}V${gy}`, 3, DIM);
      for (let i = 0; i <= 10; i++) line(p, `M${x + 62} ${top + i * 51}H${x + 78}`, 2, FAINT);
      const weight = mk('rect', { x: x - 28, y: top, width: 56, height: 52, rx: 6, fill: '#e7e1cf', stroke: INK, 'stroke-width': 3 }, p);
      const points = Array.from({ length: 7 }, (_, i) => mk('circle', { cx: 620, cy: 690, r: 5, fill: RED }, p));
      const ax = 610, ay = 710; line(p, `M${ax} ${ay}H${ax + 460}`, 2, DIM); line(p, `M${ax} ${ay}V${ay - 430}`, 2, DIM);
      txt(p, 'h', ax + 460, ay + 34, .3, { size: 22, fill: DIM }); txt(p, 'v²/2', ax - 20, ay - 450, .3, { size: 22, fill: DIM });
      const graph = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 4 });
      function pose(w) {
        const q = cfg.static ? .6 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const y = top + (gy - top - 60) * q * q; weight.setAttribute('y', y);
        points.forEach((c, i) => { const u = Math.min(q, i / 6); c.setAttribute('cx', ax + 420 * u); c.setAttribute('cy', ay - 360 * u); });
        graph.setAttribute('d', `M${ax} ${ay}L${ax + 420 * q} ${ay - 360 * q}`);
        const h = (y - top) / 100, vv = 2 * 10 * h;
        read.textContent = `下落 ${h.toFixed(2)} m；v²/2 = ${vv.toFixed(2)} m²/s²`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, '重物', x + 85, 310, .4, { size: 24, fill: BLUE });
      bars(0, 0);
    } else {
      const gy = 675, x0 = 250, x1 = 900;
      const track = path(p, cfg.track || 'M230 280C360 280 390 630 610 630C820 630 850 350 1000 350', { fill: 'none', stroke: BLUE, 'stroke-width': 5 });
      const ball = mk('circle', { cx: 0, cy: 0, r: 16, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
      const len = track.getTotalLength();
      function pose(w) {
        const q = cfg.static ? .55 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const pt = track.getPointAtLength(len * q), pt2 = track.getPointAtLength(Math.min(len, len * q + 1));
        ball.setAttribute('cx', pt.x); ball.setAttribute('cy', pt.y);
        const m0 = cfg.m || 1, g = 10, hRef = 5, h = Math.max(0, (gy - pt.y) / 80);
        const pe = m0 * g * h, total = m0 * g * hRef, ke = Math.max(0, total - pe);
        bars(ke, pe);
        read.textContent = `h = ${h.toFixed(1)} m；Ek = ${ke.toFixed(0)} J；Ep = ${pe.toFixed(0)} J`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, 'Ek + Ep = 常量', 820, 510, .8, { size: 34, fill: GRN });
    }
    note(p, cfg.notes || ['功是力与位移的积累', '动能变化看合外力做功', '重力势能与高度有关', '机械能守恒有条件'], .3);
  }

  function charges(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '电荷之间的相互作用');
    const mode = cfg.mode || 'pair';
    const read = txt(p, '', 820, 300, undefined, { size: 28, fill: RED });
    if (mode === 'transfer') {
      const a = mk('circle', { cx: 390, cy: 410, r: 72, fill: '#dce6ef', stroke: BLUE, 'stroke-width': 3 }, p);
      const b = mk('circle', { cx: 900, cy: 410, r: 72, fill: '#f5d7b5', stroke: RED, 'stroke-width': 3 }, p);
      txt(p, 'A', 390, 420, .2, { size: 28, anchor: 'middle', fill: BLUE }); txt(p, 'B', 900, 420, .2, { size: 28, anchor: 'middle', fill: RED });
      const electrons = Array.from({ length: 6 }, (_, i) => mk('circle', { cx: 390 + i * 9, cy: 370 + (i % 2) * 35, r: 5, fill: BLUE }, p));
      function pose(w) {
        const q = cfg.static ? .55 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        electrons.forEach((e, i) => { const u = Math.max(0, Math.min(1, q * 1.4 - i * .06)); e.setAttribute('cx', 390 + (510 * u) + (i % 3) * 12); e.setAttribute('cy', 370 + (i % 2) * 35); });
        read.textContent = `电子由 A 转移到 B；总电荷量守恒`;
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, '失去电子带正电', 250, 600, .5, { size: 25, fill: RED }); txt(p, '得到电子带负电', 810, 600, .7, { size: 25, fill: BLUE });
      note(p, cfg.notes || ['摩擦起电是电子转移', '总电荷量守恒', '失去电子带正电', '得到电子带负电'], .3); return;
    }
    if (mode === 'electroscope') {
      const x = 620, top = 230, base = 600;
      mk('circle', { cx: x, cy: top, r: 26, fill: '#f5d7b5', stroke: RED, 'stroke-width': 3 }, p);
      line(p, `M${x} ${top + 26}V${base}`, 5, INK);
      const left = path(p, '', { fill: 'none', stroke: RED, 'stroke-width': 5, 'stroke-linecap': 'round' });
      const right = path(p, '', { fill: 'none', stroke: RED, 'stroke-width': 5, 'stroke-linecap': 'round' });
      function pose(w) {
        const q = cfg.static ? .65 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
        const spread = 8 + 46 * q; left.setAttribute('d', `M${x} ${base}L${x - spread} ${base + 125}`); right.setAttribute('d', `M${x} ${base}L${x + spread} ${base + 125}`);
        read.textContent = `箔片张角：${(spread / 54 * 100).toFixed(0)}%`; 
      }
      pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
      txt(p, '金属球', x, top - 52, .3, { size: 24, fill: RED, anchor: 'middle' }); txt(p, '金属箔片', x, base + 170, .5, { size: 24, fill: RED, anchor: 'middle' });
      note(p, cfg.notes || ['同种电荷相互排斥', '箔片张开角反映电荷量', '金属球与箔片通过金属杆相连'], .3); return;
    }
    const x1 = 450, x2 = 800, y = 410;
    const q1 = cfg.q1 === undefined ? 1 : cfg.q1, q2 = cfg.q2 === undefined ? -1 : cfg.q2;
    const c1 = q1 >= 0 ? RED : BLUE, c2 = q2 >= 0 ? RED : BLUE;
    const a = mk('circle', { cx: x1, cy: y, r: 38, fill: q1 >= 0 ? '#f5d7b5' : '#dce6ef', stroke: c1, 'stroke-width': 3 }, p);
    const b = mk('circle', { cx: x2, cy: y, r: 38, fill: q2 >= 0 ? '#f5d7b5' : '#dce6ef', stroke: c2, 'stroke-width': 3 }, p);
    txt(p, q1 >= 0 ? '+' : '−', x1, y + 10, .2, { size: 30, anchor: 'middle', fill: c1 }); txt(p, q2 >= 0 ? '+' : '−', x2, y + 10, .2, { size: 30, anchor: 'middle', fill: c2 });
    const f1 = vector(p, RED), f2 = vector(p, RED);
    const same = q1 * q2 > 0;
    function pose(w) {
      const q = cfg.static ? .55 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
      const shift = 70 * q; a.setAttribute('cx', x1 - shift); b.setAttribute('cx', x2 + shift);
      if (same) { f1.set(x1 - shift - 42, y, x1 - shift - 160, y); f2.set(x2 + shift + 42, y, x2 + shift + 160, y); }
      else { f1.set(x1 - shift + 42, y, x1 - shift + 160, y); f2.set(x2 + shift - 42, y, x2 + shift - 160, y); }
      read.textContent = same ? '同种电荷：相互排斥' : '异种电荷：相互吸引';
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'F', 220, 380, m('force', .3), { size: 28, fill: RED }); txt(p, 'F', 1010, 380, m('force', .45), { size: 28, fill: RED });
    note(p, cfg.notes || ['同种电荷相互排斥', '异种电荷相互吸引', '力沿两电荷连线', '作用力与反作用力等大反向'], .3);
  }

  function field(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '电场');
    const mode = cfg.mode || 'field';
    if (mode === 'coulomb') {
      inverse({ ...cfg, title: cfg.title || '库仑力与距离平方成反比' }, m, D);
      return;
    }
    if (mode === 'capacitor' || mode === 'particle') {
      const y1 = 250, y2 = 620, xl = 510, xr = 850;
      line(p, `M${xl} ${y1}V${y2}`, 8, BLUE); line(p, `M${xr} ${y1}V${y2}`, 8, RED);
      for (let y = y1 + 38; y < y2; y += 48) { txt(p, '+', xl - 22, y + 10, .2, { size: 25, fill: BLUE }); txt(p, '−', xr + 10, y + 10, .2, { size: 25, fill: RED }); }
      for (let y = y1 + 40; y < y2; y += 70) line(p, `M${xl + 20} ${y}H${xr - 20}`, 2, FAINT);
      const e = txt(p, 'E', 970, 280, .4, { size: 30, fill: RED });
      if (mode === 'particle') {
        const beam = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 4 });
        const dot = mk('circle', { cx: 380, cy: 430, r: 10, fill: ORAN }, p);
        prog(q => { const x = 380 + 330 * q, y = 430 + 140 * q * q; dot.setAttribute('cx', x); dot.setAttribute('cy', y); beam.setAttribute('d', `M380 430Q${x - 60} 430 ${x} ${y}`); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
      } else {
        const cap = vector(p, ORAN); prog(q => cap.set(500, 390, 500 + 320 * q, 390), cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
      }
      txt(p, cfg.formula || 'U = Ed', 930, 390, .5, { size: 38, fill: RED });
      note(p, cfg.notes || ['极板间形成匀强电场', '电场方向由正极板指向负极板', '电荷在电场中受电场力'], .3); return;
    }
    if (mode === 'field') {
      const cx = 620, cy = 390;
      mk('circle', { cx, cy, r: 26, fill: cfg.negative ? '#dce6ef' : '#f5d7b5', stroke: cfg.negative ? BLUE : RED, 'stroke-width': 3 }, p);
      txt(p, cfg.negative ? '−' : '+', cx, cy + 10, .2, { size: 28, anchor: 'middle', fill: cfg.negative ? BLUE : RED });
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; arw(p, cx + 40 * Math.cos(a), cy + 40 * Math.sin(a), cx + 155 * Math.cos(a), cy + 155 * Math.sin(a), BLUE, 2.5); }
      const test = mk('circle', { cx: 920, cy: 260, r: 9, fill: ORAN, stroke: INK, 'stroke-width': 2 }, p);
      const f = vector(p, RED);
      prog(q => { const a = -1.1 + q * .7; const x = cx + 260 * Math.cos(a), y = cy + 260 * Math.sin(a); test.setAttribute('cx', x); test.setAttribute('cy', y); f.set(x, y, x + 90 * Math.cos(a), y + 90 * Math.sin(a)); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
      txt(p, cfg.formula || 'E = F/q', 930, 300, .5, { size: 40, fill: RED });
      note(p, cfg.notes || ['电场线从正电荷出发', '电场强度是矢量', '同一点场强与试探电荷无关', '电场线越密场强越大'], .3); return;
    }
    const a = mk('circle', { cx: 380, cy: 400, r: 18, fill: ORAN }, p), b = mk('circle', { cx: 900, cy: 400, r: 18, fill: ORAN }, p);
    const pathA = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 3, 'stroke-dasharray': '8 7' });
    prog(q => { const x = 380 + 520 * q, y = 400 - 120 * Math.sin(Math.PI * q); a.setAttribute('cx', x); a.setAttribute('cy', y); pathA.setAttribute('d', `M380 400Q640 ${400 - 240 * q} ${x} ${y}`); b.setAttribute('cx', 900); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
    txt(p, 'A', 350, 450, .3, { size: 28, fill: ORAN }); txt(p, 'B', 900, 450, .3, { size: 28, fill: ORAN });
    txt(p, cfg.formula || 'Wₐᵦ = qUₐᵦ', 900, 260, .5, { size: 38, fill: RED });
    note(p, cfg.notes || ['电势能属于电荷与电场组成的系统', '电场力做功与路径无关', '沿等势面移动不做功', '电势是标量'], .3);
  }
  function circuit(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '电路中的电流与能量');
    const x1 = 260, x2 = 970, y1 = 230, y2 = 620;
    line(p, `M${x1} ${y1}H${x2}V${y2}H${x1}V${y1}`, 4, INK);
    const batt = G(p); line(batt, `M${x1} ${360}V490`, 5, INK); line(batt, `M${x1 - 18} ${390}H${x1 + 18}M${x1 - 30} ${450}H${x1 + 30}`, 4, RED); txt(batt, '电源', x1 + 20, 435, .3, { size: 22, fill: RED });
    const mode = cfg.mode || 'source';
    if (mode === 'series') {
      mk('rect', { x: 500, y: 200, width: 130, height: 60, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      mk('rect', { x: 760, y: 200, width: 130, height: 60, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      txt(p, 'R₁', 565, 240, .3, { size: 25, anchor: 'middle' }); txt(p, 'R₂', 825, 240, .35, { size: 25, anchor: 'middle' });
    } else if (mode === 'parallel') {
      line(p, `M600 ${y1}V${y1 + 95}H820V${y1}`, 3, INK);
      mk('rect', { x: 660, y: 245, width: 100, height: 54, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      mk('rect', { x: 660, y: 375, width: 100, height: 54, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      txt(p, 'R₁', 710, 281, .3, { size: 23, anchor: 'middle' }); txt(p, 'R₂', 710, 411, .35, { size: 23, anchor: 'middle' });
      line(p, `M600 ${y1 + 95}V${y1}`, 3, INK);
    } else if (mode === 'meter') {
      mk('circle', { cx: 710, cy: 300, r: 62, fill: '#fff', stroke: ORAN, 'stroke-width': 4 }, p);
      txt(p, cfg.meter || 'A', 710, 320, .35, { size: 46, fill: ORAN, anchor: 'middle', weight: 700 });
      line(p, `M648 ${y1}H772V238`, 3, ORAN);
    } else if (mode === 'emf') {
      mk('rect', { x: 540, y: 200, width: 140, height: 60, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      txt(p, 'R', 610, 240, .3, { size: 26, anchor: 'middle' });
      mk('rect', { x: x1 + 26, y: 500, width: 76, height: 45, rx: 6, fill: '#f5d7b5', stroke: RED, 'stroke-width': 2 }, p);
      txt(p, 'r', x1 + 64, 531, .35, { size: 22, fill: RED, anchor: 'middle' });
    } else if (mode === 'power') {
      mk('rect', { x: 530, y: 200, width: 150, height: 60, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      txt(p, 'R', 605, 240, .3, { size: 25, anchor: 'middle' });
      mk('circle', { cx: 790, cy: 300, r: 50, fill: '#fff', stroke: GRN, 'stroke-width': 4 }, p);
      txt(p, 'M', 790, 316, .35, { size: 38, fill: GRN, anchor: 'middle', weight: 700 });
    } else {
      mk('rect', { x: 560, y: 200, width: 150, height: 60, rx: 8, fill: '#e9e3d1', stroke: INK, 'stroke-width': 3 }, p);
      txt(p, 'R', 620, 240, .3, { size: 26, anchor: 'middle' });
    }
    const dots = Array.from({ length: 14 }, (_, i) => mk('circle', { cx: 0, cy: 0, r: 5, fill: ORAN }, p));
    const read = txt(p, '', 760, 710, undefined, { size: 28, fill: ORAN });
    function pose(w) {
      const q = cfg.static ? .4 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .4)));
      const per = 1230, d = (q * per) % per;
      dots.forEach((c, i) => { const s = (d + i * per / dots.length) % per; let x, y; if (s < 710) x = x1 + s, y = y1; else if (s < 1000) x = x2, y = y1 + (s - 710); else if (s < 1390) x = x2 - (s - 1000), y = y2; else x = x1, y = y2 - (s - 1390); c.setAttribute('cx', x); c.setAttribute('cy', y); });
      read.textContent = cfg.readout || `I = ${(cfg.I || .5).toFixed(2)} A；U = ${(cfg.U || 6).toFixed(1)} V`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, cfg.formula || 'I = U/R', 900, 300, .5, { size: 40, fill: RED });
    note(p, cfg.notes || ['电流方向规定为正电荷定向移动方向', '串联电流相同', '并联电压相同', '电功率 P = UI'], .3);
  }
  function magnetic(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '磁场与电磁感应');
    const mode = cfg.mode || 'field';
    if (mode === 'flux') {
      const cx = 570, cy = 390; const coil = G(p);
      for (let i = 0; i < 4; i++) mk('ellipse', { cx, cy, rx: 40 + i * 32, ry: 150, fill: 'none', stroke: BLUE, 'stroke-width': 3 }, coil);
      for (let y = cy - 130; y <= cy + 130; y += 40) arw(p, 250, y, 960, y, ORAN, 2);
      const ang = cfg.angle || 0; const normal = txt(p, 'n', 720, 230, .4, { size: 28, fill: RED });
      prog(q => { const a = ang + 45 * q; normal.setAttribute('x', 720 + 130 * Math.cos(a * Math.PI / 180)); normal.setAttribute('y', 240 + 100 * Math.sin(a * Math.PI / 180)); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
      txt(p, cfg.formula || 'Φ = BS cos θ', 900, 260, .5, { size: 38, fill: RED });
      note(p, cfg.notes || ['磁通量表示穿过面的磁感线条数', '与面积、磁感应强度和夹角有关', '有效面积是垂直于 B 的投影'], .3); return;
    }
    if (mode === 'induction') {
      const coil = G(p); for (let i = 0; i < 4; i++) mk('ellipse', { cx: 620, cy: 400, rx: 36 + i * 30, ry: 145, fill: 'none', stroke: BLUE, 'stroke-width': 3 }, coil);
      const magnet = G(p); mk('rect', { x: -20, y: -80, width: 40, height: 160, rx: 6, fill: '#f5d7b5', stroke: INK, 'stroke-width': 3 }, magnet); mk('rect', { x: -20, y: 0, width: 40, height: 80, rx: 6, fill: '#c8d7e8', stroke: INK, 'stroke-width': 3 }, magnet);
      txt(magnet, 'N', 0, -30, undefined, { size: 22, anchor: 'middle' }); txt(magnet, 'S', 0, 45, undefined, { size: 22, anchor: 'middle' });
      const needle = vector(p, RED);
      prog(q => { const x = 930 - 380 * q; put(magnet, { x, y: 400 }); const a = -1.2 + 2.4 * Math.sin(q * Math.PI * 3); needle.set(620, 400, 620 + 120 * Math.cos(a), 400 + 120 * Math.sin(a)); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
      txt(p, cfg.formula || 'ε = −ΔΦ/Δt', 930, 260, .5, { size: 38, fill: RED });
      note(p, cfg.notes || ['磁通量变化产生感应电动势', '插入和抽出都能产生感应电流', '感应电流方向由楞次定律判断'], .3); return;
    }
    const cx = 620, cy = 390;
    mk('rect', { x: cx - 40, y: cy - 180, width: 80, height: 360, rx: 10, fill: '#f5d7b5', stroke: INK, 'stroke-width': 3 }, p);
    mk('rect', { x: cx - 40, y: cy, width: 80, height: 180, rx: 10, fill: '#c8d7e8', stroke: INK, 'stroke-width': 3 }, p);
    txt(p, 'N', cx, cy - 130, .3, { size: 28, anchor: 'middle' }); txt(p, 'S', cx, cy + 120, .3, { size: 28, anchor: 'middle' });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; const x = cx + 150 * Math.cos(a), y = cy + 220 * Math.sin(a); path(p, `M${cx + 70 * Math.cos(a)} ${cy + 100 * Math.sin(a)}Q${x + 40 * Math.cos(a + .6)} ${y + 20 * Math.sin(a + .6)} ${x} ${y}`, { fill: 'none', stroke: BLUE, 'stroke-width': 2 }); }
    note(p, cfg.notes || ['磁体外部磁感线由 N 极到 S 极', '磁感线不相交', '小磁针 N 极受力方向为磁场方向'], .3);
  }
  function wave(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '变化的电磁场向外传播');
    const cx = 620, cy = 430;
    const e = path(p, '', { fill: 'none', stroke: RED, 'stroke-width': 4 }), b = path(p, '', { fill: 'none', stroke: BLUE, 'stroke-width': 4 });
    prog(q => { let de = '', db = ''; for (let i = 0; i <= 100; i++) { const u = i / 100, x = 220 + 800 * u, y = cy - 150 * Math.sin(2 * Math.PI * (u * 2 - q)) * Math.sin(Math.PI * u); de += (i ? 'L' : 'M') + x + ' ' + y; db += (i ? 'L' : 'M') + x + ' ' + (cy + 110 * Math.cos(2 * Math.PI * (u * 2 - q)) * Math.sin(Math.PI * u)); } e.setAttribute('d', de); b.setAttribute('d', db); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
    arw(p, 220, cy, 1080, cy, DIM, 3); txt(p, '传播方向', 940, cy - 20, .5, { size: 24, fill: DIM });
    txt(p, 'E', 300, 240, .4, { size: 30, fill: RED }); txt(p, 'B', 300, 590, .4, { size: 30, fill: BLUE });
    note(p, cfg.notes || ['变化的电场产生磁场', '变化的磁场产生电场', '电磁波在真空中速度 c', 'E 与 B 相互垂直'], .3);
  }
  function quantum(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '能量量子化');
    const ax = 260, ay = 650; line(p, `M${ax} ${ay}H${ax + 650}`, 2.5, DIM); line(p, `M${ax} ${ay}V${ay - 390}`, 2.5, DIM);
    const curve = path(p, '', { fill: 'none', stroke: RED, 'stroke-width': 4 });
    prog(q => { let d = ''; for (let i = 0; i <= 100; i++) { const u = .08 + i / 100 * .9; const v = Math.pow(u, -5) / (Math.exp(1 / u) - 1); const x = ax + u * 600, y = ay - Math.min(340, v * 0.7); d += (i ? 'L' : 'M') + x + ' ' + y; } curve.setAttribute('d', d); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
    txt(p, 'λ / nm', ax + 610, ay + 35, .3, { size: 24, fill: DIM }); txt(p, '辐射强度', ax - 10, ay - 410, .3, { size: 24, fill: DIM });
    txt(p, cfg.formula || 'ε = hν', 900, 260, .5, { size: 40, fill: RED });
    note(p, cfg.notes || ['能量不是连续变化', '每一份能量称为能量子', 'ε = hν', '频率越高，单个光子能量越大'], .3);
  }
  function flow(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '能量的流向');
    const nodes = cfg.nodes || ['输入', '转化', '输出'];
    const gap = nodes.length > 1 ? 780 / (nodes.length - 1) : 0;
    nodes.forEach((s, i) => { const x = 260 + i * gap; mk('rect', { x: x - 100, y: 330, width: 200, height: 100, rx: 18, fill: '#f4f1e6', stroke: [BLUE, ORAN, GRN][i % 3], 'stroke-width': 3 }, p); txt(p, s, x, 390, .3 + i * .18, { size: nodes.length > 3 ? 21 : 25, anchor: 'middle' }); if (i < nodes.length - 1) arw(p, x + 105, 380, x + gap - 105, 380, RED, 4); });
    txt(p, cfg.formula || '', 800, 610, .6, { size: 36, fill: RED });
    note(p, cfg.notes || ['能量总量守恒', '每一次转化都有损耗', '提高效率要减少不必要的耗散'], .3);
  }
  function relative(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '相对论时空观');
    const x = 470, y1 = 240, y2 = 600; line(p, `M${x} ${y1}V${y2}`, 5, INK); line(p, `M${x + 280} ${y1}V${y2}`, 5, INK);
    const beam = path(p, '', { fill: 'none', stroke: ORAN, 'stroke-width': 4 }); const detector = mk('circle', { cx: x, cy: y2 + 40, r: 8, fill: RED }, p);
    prog(q => { const yy = y1 + (y2 - y1) * (q % 1); beam.setAttribute('d', `M${x} ${y2}L${x + 280} ${yy}L${x} ${y2}`); }, cfg.static ? 0 : m('go'), Math.max(.3, D - (cfg.static ? 0 : m('go')) - .5), io);
    txt(p, 'L', x - 30, 430, .3, { size: 32, fill: BLUE }); txt(p, '光钟', x + 310, 430, .3, { size: 24, fill: DIM });
    txt(p, cfg.formula || 'Δt = Δτ / √(1−v²/c²)', 850, 270, .5, { size: 36, fill: RED });
    note(p, cfg.notes || ['运动的钟变慢', '运动的尺沿运动方向缩短', '牛顿力学是低速近似'], .3);
  }


  function verticalCircle(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '竖直面内的圆周运动');
    const cx = 520, cy = 430, r = 210;
    mk('circle', { cx, cy, r, fill: 'none', stroke: BLUE, 'stroke-width': 5 }, p);
    mk('circle', { cx, cy, r: 7, fill: RED }, p);
    const ball = mk('circle', { cx, cy: cy - r, r: 15, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    const normal = vector(p, BLUE), weight = vector(p, INK), vel = vector(p, ORAN);
    const read = txt(p, '', 810, 300, undefined, { size: 28, fill: BLUE });
    const read2 = txt(p, '', 810, 380, undefined, { size: 28, fill: RED });
    const v = cfg.v || 4, m0 = cfg.m || 1, g = 10;
    function pose(w) {
      const q = cfg.static ? .04 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
      const a = -Math.PI / 2 + (cfg.mode === 'bridge' ? 0 : 2 * Math.PI * q);
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      ball.setAttribute('cx', x); ball.setAttribute('cy', y);
      const cosT = Math.max(-1, Math.min(1, -Math.sin(a)));
      const N = cfg.mode === 'bridge' ? Math.max(0, m0 * (g - v * v / (r / 100))) : Math.max(0, m0 * (v * v / (r / 100) - g * cosT));
      const inward = cfg.mode === 'bridge' ? -1 : 1;
      normal.set(x, y, x - inward * 110 * Math.cos(a), y - inward * 110 * Math.sin(a));
      weight.set(x, y, x, y + 95);
      vel.set(x, y, x - 105 * Math.sin(a), y + 105 * Math.cos(a));
      read.textContent = `v = ${v.toFixed(1)} m/s；r = ${(r / 100).toFixed(1)} m`;
      read2.textContent = cfg.mode === 'bridge' ? `N = ${N.toFixed(1)} N；失重` : `N = ${N.toFixed(1)} N；${N === 0 ? '临界失接触' : '维持圆周'}`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'N', 770, 250, m('go', .2), { size: 28, fill: BLUE }); txt(p, 'mg', 680, 620, m('go', .3), { size: 28, fill: INK });
    note(p, cfg.notes || ['速度沿切线', '合力指向圆心', '最高点存在临界速度', '最低点支持力最大', '桥面支持力可以小于重力'], .3);
  }

  function orbit(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '开普勒轨道');
    const cx = 570, cy = 430, a = cfg.a || 290, b = cfg.b || 170;
    const c = Math.sqrt(Math.max(0, a * a - b * b));
    mk('ellipse', { cx, cy, rx: a, ry: b, fill: 'none', stroke: BLUE, 'stroke-width': 4, transform: `rotate(${cfg.tilt || 0} ${cx} ${cy})` }, p);
    const sunX = cx - c;
    mk('circle', { cx: sunX, cy, r: 28, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    txt(p, cfg.centerLabel || '中心天体', sunX, cy + 58, .3, { size: 23, fill: ORAN, anchor: 'middle' });
    const planet = mk('circle', { cx: cx + a, cy, r: 13, fill: '#c8d7e8', stroke: INK, 'stroke-width': 3 }, p);
    const radius = line(p, '', 2, DIM, { 'stroke-dasharray': '6 7' });
    const area = path(p, '', { fill: RED, stroke: 'none' }, { o: .12 });
    const read = txt(p, '', 835, 280, undefined, { size: 27, fill: RED });
    function pose(w) {
      const q = cfg.static ? .42 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
      const th = -Math.PI / 2 + 2 * Math.PI * q;
      const x = cx + a * Math.cos(th), y = cy + b * Math.sin(th);
      const th0 = th - Math.max(.02, 2 * Math.PI / 90);
      const x0 = cx + a * Math.cos(th0), y0 = cy + b * Math.sin(th0);
      planet.setAttribute('cx', x); planet.setAttribute('cy', y);
      radius.setAttribute('d', `M${sunX} ${cy}L${x} ${y}`);
      if (cfg.area !== false) area.setAttribute('d', `M${sunX} ${cy}L${x0} ${y0}L${x} ${y}Z`);
      read.textContent = cfg.readout || `a = ${(a / 100).toFixed(1)}；T²/a³ = 常量`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'r', (sunX + cx + a) / 2, 390, .4, { size: 25, fill: DIM });
    if (cfg.formula) txt(p, cfg.formula, 835, 235, .8, { size: 38, fill: RED });
    note(p, cfg.notes || ['轨道是椭圆', '中心天体位于一个焦点', '相同时间扫过相同面积', '周期平方与半长轴立方成正比'], .3);
  }

  function deltaV(cfg, m, D) {
    const p = panel(0); title(p, cfg.title || '速度变化量指向圆心');
    const cx = 400, cy = 455, r = 170, ox = 850, oy = 470;
    mk('circle', { cx, cy, r, fill: 'none', stroke: BLUE, 'stroke-width': 4 }, p);
    const a1 = -Math.PI / 2, ball = mk('circle', { cx: cx + r * Math.cos(a1), cy: cy + r * Math.sin(a1), r: 12, fill: ORAN, stroke: INK, 'stroke-width': 3 }, p);
    const v1 = vector(p, ORAN), v2 = vector(p, ORAN), dv = vector(p, RED), radius = line(p, '', 2.5, DIM, { 'stroke-dasharray': '7 7' });
    const read = txt(p, '', 830, 265, undefined, { size: 27, fill: RED });
    function pose(w) {
      const q = cfg.static ? .7 : Math.max(0, Math.min(1, (w - m('go')) / Math.max(.1, D - m('go') - .5)));
      const a2 = a1 + Math.PI * q;
      const x = cx + r * Math.cos(a2), y = cy + r * Math.sin(a2);
      ball.setAttribute('cx', x); ball.setAttribute('cy', y); radius.setAttribute('d', `M${cx} ${cy}L${x} ${y}`);
      const vx = -Math.sin(a2) * 115, vy = Math.cos(a2) * 115;
      v1.set(ox, oy, ox + 115, oy); v2.set(ox, oy, ox + vx, oy + vy);
      dv.set(ox + 115, oy, ox + vx, oy + vy);
      read.textContent = `转过 ${(180 * q).toFixed(0)}°：Δv 指向圆心`;
    }
    pose(0); if (cfg.static) pose(1); else clockRun(pose, D, { tail: true });
    txt(p, 'v₁', ox + 70, oy - 20, .3, { size: 25, fill: ORAN }); txt(p, 'v₂', ox + 120, oy + 30, .5, { size: 25, fill: ORAN }); txt(p, 'Δv', ox + 35, oy - 40, m('combine'), { size: 26, fill: RED });
    note(p, cfg.notes || ['速度大小可以不变', '速度方向不断改变', 'Δv 指向圆心', '向心加速度改变速度方向', '加速度不为零'], .3);
  }

  const DRAW = { intro, curve, projectile, circular, vectors, inverse, projectileGraph, energy, field, circuit, magnetic, wave, quantum, flow, relative, verticalCircle, deltaV, orbit, charges };

  function questionBuild(q) {
    if (q.type === 'choice') {
      const options = q.options.map(s => [s]);
      return `choice(${JSON.stringify(options)}, ${q.right}, ${JSON.stringify(q.why)}, ${JSON.stringify(q.wrong || [])})`;
    }
    if (q.type === 'blanks') {
      const rows = q.rows.map(r => ({ parts: r.parts.map(x => typeof x === 'string' ? x : { box: String(x.box) }), why: r.why, hint: r.hint || '' }));
      return `blanks(${JSON.stringify(rows)})`;
    }
    throw new Error('unknown question type ' + q.type);
  }
  function practiceRows(items) {
    return items.map(q => {
      const prompt = JSON.stringify([q.prompt]);
      return `{id:${JSON.stringify(q.id)},prompt:${prompt},build:${questionBuild(q)}}`;
    }).join(',');
  }
  function quizVisual(cfg, m, D) {
    const p = panel(0);
    const rows = cfg.notes || ['先判断方向', '再写方程', '最后代数值'];
    txt(p, cfg.title || '把条件写清楚', 150, 160, .1, { size: 40, weight: 650 });
    rows.forEach((s, i) => txt(p, s, 180, 310 + i * 105, .3 + i * .18, { size: 31, fill: i === 0 ? BLUE : i === 1 ? RED : GRN }));
    if (cfg.formula) fml(p, cfg.formula, 185, 650, .7, { size: 44, fill: RED });
  }
  function build(L) {
    const out = [];
    for (const b of L.beats) {
      if (b.kind === 'quiz') {
        out.push({ id: b.id, title: b.title || '快速检查', run: (m, D) => quizVisual(b.visual || {}, m, D), ask: done => quiz({ x: 820, y: 120, w: 720, cls: 'side' }, [{ id: b.question.id, prompt: [b.question.prompt], build: eval(questionBuild(b.question)) }], done) });
      } else if (b.kind === 'intro') {
        out.push({ id: b.id, title: b.title || L.title, run: (m, D) => intro(b.visual || {}, m, D, L) });
      } else {
        out.push({ id: b.id, title: b.title, run: (m, D) => (DRAW[b.visual.type] || DRAW.curve)(b.visual, m, D) });
      }
    }
    out.push({ id: 'wrap', title: '本节小结', run: (m, D) => { const p = panel(0); title(p, L.wrap.title || '四点带走', 160, 42); (L.wrap.points || []).forEach((s, i) => txt(p, s, 180, 305 + i * 125, m('w' + (i + 1)), { size: 33, fill: [BLUE, RED, ORAN, GRN][i % 4] })); } });
    out.push({ id: 'final1', title: '课后练习', run: () => panel(0), ask: done => quiz(SCREEN, [{ id: 'practice-placeholder' }], done) });
    // Replace the placeholder through a closure to keep the generated practice list readable.
    out[out.length - 1].ask = done => {
      const items = L.practice.map(q => ({ id: q.id, prompt: [q.prompt], build: new Function('choice', 'blanks', 'return ' + questionBuild(q))(choice, blanks) }));
      quiz(SCREEN, items, done, '课后练习');
    };
    out.push({ id: 'finish', title: L.finishTitle || '本节完成', run: () => panel(0), ask: finishCard });
    return out;
  }



  function workedRows(L) {
    return L.workedExample.map((text, i) => ['s' + (i + 1), text]);
  }

  function runMethod(L, m) {
    const p = panel(0);
    title(p, '例题精讲', 133, 47);
    const labels = ['题目', '第一步', '第二步', '回看'];
    const colors = [BLUE, BLUE, RED, GRN];
    workedRows(L).forEach(([mark, text], i) => {
      const y = 255 + i * 137;
      const row = G(p, { o: 0 });
      row.setAttribute('data-example-step', mark);
      line(row, `M135 ${y - 50}v77`, 4, colors[i]);
      txt(row, labels[i], 162, y, undefined, { size: 25, fill: colors[i], weight: 650 });
      txt(row, text, 280, y, undefined, { size: 31 });
      show(row, m(mark), .25);
    });
  }

  function runReview(L, m) {
    const p = panel(0);
    title(p, '本课速查', 133, 47);
    L.wrap.points.forEach((point, i) => {
      const y = 255 + i * 137;
      const row = G(p, { o: 0 });
      txt(row, String(i + 1), 145, y, undefined, { size: 28, fill: [BLUE, RED, ORAN, GRN][i % 4], weight: 650 });
      txt(row, point.replace(/^[①②③④⑤⑥⑦⑧⑨]\s*/, ''), 206, y, undefined, { size: 32 });
      show(row, m('r' + (i + 1)), .25);
    });
  }

  function narration(L) {
    const beats = {};
    for (const b of L.beats) beats[b.id] = b.narration;
    beats.wrap = L.wrap.narration;
    beats.final1 = L.practiceNarration || '完成五道原创练习。每一题先画清研究对象，再写出对应的方程。';
    beats.finish = L.finishNarration || '本节完成。把现象、模型和计算连成一条线，物理就真正看懂了。';
    return { voice: 'zh-CN-YunyangNeural', rate: '-2%', engine: 'edge', beats };
  }

  function runBeat(L, index, m, D) {
    const b = L.beats[index];
    if (b.kind === 'intro') return intro(b.visual || {}, m, D, L);
    if (b.kind === 'quiz') return quizVisual(b.visual || {}, m, D);
    return (DRAW[b.visual.type] || DRAW.curve)(b.visual, m, D);
  }
  function askBeat(L, index, done) {
    const b = L.beats[index];
    const q = b.question;
    const build = new Function('choice', 'blanks', 'return ' + questionBuild(q))(choice, blanks);
    quiz({ x: 820, y: 120, w: 720, cls: 'side' }, [{ id: q.id, prompt: [q.prompt], build }], done);
  }
  function runWrap(L, m, D) {
    const p = panel(0); title(p, L.wrap.title || '四点带走', 160, 42);
    (L.wrap.points || []).forEach((s, i) => txt(p, s, 180, 305 + i * 125, m('w' + (i + 1)), { size: 33, fill: [BLUE, RED, ORAN, GRN][i % 4] }));
  }
  function askPractice(L, done) {
    const items = L.practice.map(q => ({ id: q.id, prompt: [q.prompt], build: new Function('choice', 'blanks', 'return ' + questionBuild(q))(choice, blanks) }));
    quiz(SCREEN, items, done, '课后练习');
  }
  return { draw: DRAW, build, narration, note, title, formula, vector, badge, intro, motif, quizVisual, questionBuild, practiceRows, runBeat, askBeat, runWrap, askPractice, runReview, runMethod, workedRows };
})();
