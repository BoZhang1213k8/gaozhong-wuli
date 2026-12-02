// CH43_KERNEL_BEGIN
(function (root) {
  'use strict';
  const identities = new WeakSet();
  const cleanZero = v => v === 0 ? 0 : v;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const freeze = value => {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const DOMAIN = freeze({
    reference: Array.from({ length: 17 }, (_, i) => (i - 8) * 25),
    equipotential: Array.from({ length: 17 }, (_, i) => (i - 8) * 45 / 4)
  });
  const SETTINGS = freeze({
    reference: { mode: 'reference', parameter: 'c_V', unit: 'V', values: DOMAIN.reference, min: -200, max: 200, step: 25, default: 0, sample_count: 1, ui_duration_ms: 2000, scan_kind: 'static-endpoints' },
    equipotential: { mode: 'equipotential', parameter: 'theta_deg', unit: 'deg', values: DOMAIN.equipotential, min: -90, max: 90, step: 11.25, default: 45, sample_count: 81, ui_duration_ms: 4000, scan_kind: 'guided-path-parameter' }
  });
  function settings(mode) {
    if (arguments.length !== 1) throw new TypeError('settings requires exactly 1 arguments');
    if (typeof mode !== 'string' || !Object.prototype.hasOwnProperty.call(SETTINGS, mode)) throw new TypeError('Unknown mode');
    return SETTINGS[mode];
  }
  function model(mode, parameter) {
    if (arguments.length !== 2) throw new TypeError('model requires exactly 2 arguments');
    const cfg = settings(mode);
    if (!finite(parameter) || !cfg.values.includes(parameter)) throw new RangeError('Parameter outside discrete domain');
    const isA = mode === 'reference';
    const c = isA ? parameter : 0;
    let cosine = null, sine = null;
    if (!isA) {
      cosine = Math.abs(parameter) === 90 ? 0 : parameter === 0 ? 1 : Math.cos(parameter * Math.PI / 180);
      sine = parameter === 90 ? 1 : parameter === -90 ? -1 : parameter === 0 ? 0 : Math.sin(parameter * Math.PI / 180);
    }
    const q = isA ? -2e-9 : 2e-9;
    const phiA = 100 + c, phiB = isA ? 50 + c : 100 - 50 * cosine;
    const U = isA ? 50 : 50 * cosine;
    const W = cleanZero(q * U);
    const m = freeze({
      mode, parameter_name: cfg.parameter, parameter_value: cleanZero(parameter),
      c_V: c, theta_deg: isA ? null : cleanZero(parameter), cos_theta: cosine, sin_theta: sine,
      Ex_N_per_C: 100, Ey_N_per_C: 0, q_C: q,
      Ax_m: 0, Ay_m: 0, Bx_m: isA ? .5 : .5 * cosine, By_m: isA ? 0 : cleanZero(.5 * sine),
      L_m: isA ? null : .5, x_ref_m: 1 + c / 100,
      phiA_V: phiA, phiB_V: phiB, U_AB_V: U, U_BA_V: cleanZero(-U),
      Fx_N: q * 100, Fy_N: 0,
      EpA_J: cleanZero(q * phiA), EpB_J: cleanZero(q * phiB),
      W_AB_J: W, W_BA_J: cleanZero(-W), delta_Ep_AB_J: cleanZero(-W),
      scan_kind: cfg.scan_kind, sample_count: cfg.sample_count
    });
    identities.add(m);
    return m;
  }
  function sample(m, u) {
    if (arguments.length !== 2) throw new TypeError('sample requires exactly 2 arguments');
    if (!m || !identities.has(m)) throw new TypeError('Use a model returned by model()');
    const isA = m.mode === 'reference';
    if (isA ? u !== null : !finite(u) || u < 0 || u > 1) throw new RangeError('Static sample requires null; guided sample requires finite u in [0,1]');
    const W = isA ? null : cleanZero(m.W_AB_J * u);
    const phi = isA ? null : 100 - m.U_AB_V * u;
    return freeze({
      u: isA ? null : cleanZero(u), s_m: isA ? null : .5 * u,
      x_m: isA ? null : m.Bx_m * u, y_m: isA ? null : cleanZero(m.By_m * u),
      phi_V: phi, U_A_to_u_V: isA ? null : m.U_AB_V * u,
      Ep_J: isA ? null : m.q_C * phi, W_A_to_u_J: W, delta_Ep_J: isA ? null : cleanZero(-W),
      Ex_N_per_C: m.Ex_N_per_C, Ey_N_per_C: m.Ey_N_per_C, Fx_N: m.Fx_N, Fy_N: m.Fy_N,
      t_s: null, vx_m_per_s: null, vy_m_per_s: null, ax_m_per_s2: null, ay_m_per_s2: null, K_J: null
    });
  }
  function samples(m) {
    if (arguments.length !== 1) throw new TypeError('samples requires exactly 1 arguments');
    if (!m || !identities.has(m)) throw new TypeError('Use a model returned by model()');
    return freeze(m.mode === 'reference' ? [sample(m, null)] : Array.from({ length: 81 }, (_, i) => sample(m, i / 80)));
  }
  const MODEL_UNITS = freeze({
    mode: 'text', parameter_name: 'text', parameter_value: 'V or deg', c_V: 'V', theta_deg: 'deg', cos_theta: '1', sin_theta: '1',
    Ex_N_per_C: 'N/C', Ey_N_per_C: 'N/C', q_C: 'C', Ax_m: 'm', Ay_m: 'm', Bx_m: 'm', By_m: 'm', L_m: 'm', x_ref_m: 'm',
    phiA_V: 'V', phiB_V: 'V', U_AB_V: 'V', U_BA_V: 'V', Fx_N: 'N', Fy_N: 'N', EpA_J: 'J', EpB_J: 'J', W_AB_J: 'J', W_BA_J: 'J', delta_Ep_AB_J: 'J', scan_kind: 'text', sample_count: 'count'
  });
  const SAMPLE_UNITS = freeze({ u: '1', s_m: 'm', x_m: 'm', y_m: 'm', phi_V: 'V', U_A_to_u_V: 'V', Ep_J: 'J', W_A_to_u_J: 'J', delta_Ep_J: 'J', Ex_N_per_C: 'N/C', Ey_N_per_C: 'N/C', Fx_N: 'N', Fy_N: 'N', t_s: 's (inapplicable)', vx_m_per_s: 'm/s (inapplicable)', vy_m_per_s: 'm/s (inapplicable)', ax_m_per_s2: 'm/s² (inapplicable)', ay_m_per_s2: 'm/s² (inapplicable)', K_J: 'J (inapplicable)' });
  const SUMMARY_FIELDS = freeze(['learning_summary']);
  const COLUMNS = freeze(['trial_id', 'complete', 'sample_index', ...Object.keys(MODEL_UNITS), ...Object.keys(SAMPLE_UNITS).filter(k => !(k in MODEL_UNITS)), 'ui_started_iso', 'ui_completed_iso', 'summary_scope', ...SUMMARY_FIELDS]);
  function primitiveText(value) {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string') throw new TypeError('Text fields require primitive strings');
    return value;
  }
  function cell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') {
      if (!finite(value)) throw new TypeError('Nonfinite CSV number');
      return String(cleanZero(value));
    }
    if (typeof value === 'boolean') return String(value);
    const text = primitiveText(value);
    const shielded = /^[\s\x00-\x20\x7f-\x9f]*[=+\-−@]/u.test(text) ? "'" + text : text;
    return '"' + shielded.replace(/"/g, '""') + '"';
  }
  function toCSV(trials, summary) {
    if (arguments.length !== 2) throw new TypeError('toCSV requires exactly 2 arguments');
    if (!Array.isArray(trials)) throw new TypeError('Trials must be an array');
    if (typeof summary !== 'string') throw new TypeError('Summary must be a primitive string');
    const lines = [COLUMNS.map(cell).join(',')];
    trials.forEach((trial, i) => {
      if (!trial || trial.complete !== true) return;
      const m = model(trial.mode, trial.parameter_value);
      const id = primitiveText(trial.id === undefined ? String(i + 1) : trial.id);
      const start = primitiveText(trial.ui_started_iso), end = primitiveText(trial.ui_completed_iso);
      samples(m).forEach((point, index) => {
        const row = { ...m, ...point, trial_id: id, complete: true, sample_index: index, ui_started_iso: start, ui_completed_iso: end, summary_scope: 'latest-session-summary; not contemporaneous per trial', learning_summary: summary };
        lines.push(COLUMNS.map(k => cell(row[k])).join(','));
      });
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }
  const api = freeze({ model, settings, sample, samples, toCSV, columns: COLUMNS, modelUnits: MODEL_UNITS, sampleUnits: SAMPLE_UNITS, summaryFields: SUMMARY_FIELDS });
  root.Ch43Lab = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'object' ? window : globalThis);
// CH43_KERNEL_END

// CH43_UI_APPEND_BEGIN — scientific kernel above is frozen.
(function (root) {
  'use strict';
  if (typeof document !== 'object') return;
  const K = root.Ch43Lab;
  const STORAGE = 'gaozhong-wuli:ch43:inquiry:v1';
  const NS43 = 'http://www.w3.org/2000/svg';
  const required = { A: [-200, -100, -50, 0, 200, 0], B: [-90, -45, 0, 45, 90, 45] };
  const session = { schema: 1, sessionId: 'ch43-' + Date.now(), complete: {}, learning: { predictions: {}, rebuild: { A: [], B: [] }, transfers: { A: { attempts: [], accepted: null }, B: { attempts: [], accepted: null } }, paper: {} }, trials: [], events: [] };
  let storageAvailable = true;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (stored && stored.schema === 1 && stored.sessionId && stored.learning && stored.complete && Array.isArray(stored.trials) && Array.isArray(stored.events)) Object.assign(session, stored);
  } catch (error) { storageAvailable = false; }
  // An interrupted browser session never turns a partial attempt into a complete trial.
  session.trials.filter(t => t.complete !== true && !t.cancelled).forEach(t => { t.cancelled = true; t.cancel_reason = 'page-reopened'; });
  let beatId = 'intro', mode = 'reference', parameter = 0, u = null, viewOnly = true;
  let active = null, paused = false, controlsLocked = false, showE = true, showF = true, showExplanation = false;
  let teacherBypass = false, host = null, science = null, currentDone = null, timer = null, raf = null;
  let predictionElapsed = 0, predictionLast = 0;
  const values = { reference: 0, equipotential: 45 };
  const $43 = id => document.getElementById(id);
  const letter = () => mode === 'reference' ? 'A' : 'B';
  const nowISO = () => new Date().toISOString();
  const currentModel = () => K.model(mode, parameter);
  const currentSample = () => K.sample(currentModel(), mode === 'reference' ? null : u);
  const format = v => v === 0 ? '0' : Number(v.toPrecision(8)).toString().replace(/^-/, '−');
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('ch43:' + name, { detail }));
  function snapshot() {
    return JSON.parse(JSON.stringify({ schema: session.schema, sessionId: session.sessionId, beatId, mode, parameter_value: parameter, model: currentModel(), sample: currentSample(), u, viewOnly, running: !!active, paused, controlsLocked, showE, showF, showExplanation, complete: session.complete, learning: session.learning, trials: session.trials, events: session.events, required, teacherBypass, storageAvailable }));
  }
  function persist(type, detail) {
    session.events.push({ type, beatId, ui_iso: nowISO(), detail });
    try { localStorage.setItem(STORAGE, JSON.stringify(session)); } catch (error) { storageAvailable = false; }
    emit('session', snapshot());
  }
  function button(id, label, action, parent = host) {
    const b = document.createElement('button'); b.id = id; b.type = 'button'; b.textContent = label;
    b.addEventListener('click', action); parent.append(b); return b;
  }
  function el(tag, text, parent = host, cls) {
    const n = document.createElement(tag); if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls; parent.append(n); return n;
  }
  function input(id, label, kind = 'text', parent = host) {
    const l = el('label', label, parent); l.htmlFor = id;
    const n = document.createElement(kind === 'textarea' ? 'textarea' : 'input');
    if (kind !== 'textarea') n.type = kind; n.id = id; parent.append(n); return n;
  }
  function feedback(text, good) {
    const f = $43('ch43-feedback'); if (!f) return;
    f.textContent = text; f.className = good ? 'ch43-hint' : 'ch43-warning';
  }
  function statusArea() { const f = el('p', ''); f.id = 'ch43-feedback'; f.setAttribute('role', 'status'); f.setAttribute('aria-live', 'polite'); }
  function actions() { return el('div', undefined, host, 'ch43-actions'); }
  function svg(tag, attrs, parent = science) {
    const n = document.createElementNS(NS43, tag); Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, String(v))); parent.append(n); return n;
  }
  function textSvg(parent, text, x, y, size = 22, color = '#1f2427', extra = {}) {
    const n = svg('text', { x, y, 'font-size': size, fill: color, 'font-family': 'PingFang SC, sans-serif', ...extra }, parent); n.textContent = text; return n;
  }
  function lineSvg(parent, x1, y1, x2, y2, color = '#c5c4bb', extra = {}) { return svg('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 2, ...extra }, parent); }
  function vector(parent, key, x, y, value, scale, unit, color, label) {
    const g = svg('g', { 'data-ch43': key, 'data-value': value, 'data-unit': unit, 'data-px-per-unit': scale, visibility: (key === 'E' ? showE : showF) ? 'visible' : 'hidden' }, parent);
    const end = x + value * scale, d = Math.sign(value);
    lineSvg(g, x, y, end, y, color, { 'data-part': 'shaft', 'stroke-width': 5 });
    svg('polygon', { points: `${end},${y} ${end - d * 13},${y - 7} ${end - d * 13},${y + 7}`, fill: color, 'data-part': 'head' }, g);
    textSvg(g, `${label} ${format(value)} ${unit}`, 570, y - 20, 19, color, { 'data-part': 'label' }); return g;
  }
  const XY = (x, y) => [350 + 280 * x, 340 - 280 * y];
  function chart(parent, kind, curves, xDomain, yDomain, currentX, unit) {
    const potential = kind === 'potential';
    const x0 = potential ? 120 : 600, x1 = potential ? 490 : 970;
    const y0 = potential ? 700 : 670, y1 = 580;
    const g = svg('g', { 'data-ch43': kind + '-plot', 'data-x-min': xDomain[0], 'data-x-max': xDomain[1], 'data-y-min': yDomain[0], 'data-y-max': yDomain[1], 'data-unit': unit }, parent);
    const px = x => x0 + (x - xDomain[0]) * (x1 - x0) / (xDomain[1] - xDomain[0]);
    const py = y => y0 - (y - yDomain[0]) * (y0 - y1) / (yDomain[1] - yDomain[0]);
    lineSvg(g, x0, y1, x0, y0, '#6e777b'); lineSvg(g, x0, y0, x1, y0, '#6e777b');
    if (yDomain[0] < 0) lineSvg(g, x0, py(0), x1, py(0), '#bbb8b0', { 'stroke-dasharray': '4 4' });
    textSvg(g, (potential ? '电势 / 电势差' : '能量') + '（' + unit + '）', x0, 550, 22);
    textSvg(g, mode === 'reference' ? 'c / V' : 'u（无量纲）', x0 + 110, y0 + 23, 17);
    textSvg(g, format(yDomain[1]), x0 + 5, y1 + 17, 14, '#53616b');
    textSvg(g, format(yDomain[0]), x0 + 5, y0 - 5, 14, '#53616b');
    textSvg(g, format(xDomain[0]), x0 - 8, y0 + 23, 15, '#53616b');
    textSvg(g, format(xDomain[1]), x1 - 18, y0 + 23, 15, '#53616b');
    curves.forEach((curve, i) => {
      const d = curve.points.map(([x, y], j) => `${j ? 'L' : 'M'}${px(x)},${py(y)}`).join(' ');
      svg('path', { d, fill: 'none', stroke: curve.color, 'stroke-width': 2.5, 'data-ch43': kind + '-line', 'data-quantity': curve.name }, g);
      svg('circle', { cx: px(currentX), cy: py(curve.value), r: 4.5, fill: curve.color, 'data-ch43': kind + '-marker', 'data-quantity': curve.name, 'data-value': curve.value, 'data-axis-value': currentX }, g);
      textSvg(g, curve.label, x0 + i * (potential ? 125 : 125), potential ? 764 : 804, 17, curve.color);
    });
  }
  function renderScience() {
    if (!science || !science.isConnected) return;
    const m = currentModel(), p = currentSample(), isA = mode === 'reference';
    science.replaceChildren();
    Object.entries({ mode, 'parameter-value': parameter, u: isA ? '' : u, 'view-only': viewOnly }).forEach(([k, v]) => science.setAttribute('data-' + k, v));
    svg('rect', { x: 95, y: 170, width: 900, height: 330, rx: 15, fill: '#f4f2e8', stroke: '#ddd8c9' });
    textSvg(science, isA ? '固定 A、B：静态端点对照' : '外部导引：给定直线路线的参数扫描', 120, 155, 24);
    const field = svg('g', { 'data-ch43': 'field' });
    [210, 280, 350, 420, 490].forEach(x => {
      lineSvg(field, x, 225, x, 475, '#b4c8df', { 'stroke-dasharray': '5 6' });
    });
    [255, 410].forEach(y => {
      lineSvg(field, 180, y, 520, y, '#a2b2c3');
      svg('polygon', { points: `520,${y} 510,${y - 5} 510,${y + 5}`, fill: '#a2b2c3' }, field);
    });
    field.setAttribute('visibility', showE ? 'visible' : 'hidden');
    textSvg(science, '竖虚线：等势面剖面的等势线', 120, 519, 17, '#53616b');
    textSvg(science, '横向场线 +x；x、y 坐标同比例', 570, 483, 17, '#53616b');
    lineSvg(science, 140, 340, 535, 340, '#6e777b'); lineSvg(science, 350, 445, 350, 218, '#6e777b');
    textSvg(science, 'x / m', 490, 365, 17); textSvg(science, 'y / m', 365, 229, 17);
    [-.5, 0, .5].forEach(x => { const a = XY(x, 0); lineSvg(science, a[0], 337, a[0], 344); textSvg(science, String(x), a[0] - 12, 385, 15); });
    [-.5, .5].forEach(y => { const a = XY(0, y); lineSvg(science, 345, a[1], 355, a[1]); textSvg(science, String(y), 316, a[1] + 5, 15); });
    const A = XY(0, 0), B = XY(m.Bx_m, m.By_m);
    lineSvg(science, ...A, ...B, '#2f6fd0', { 'data-ch43': 'path', 'stroke-width': 4, 'stroke-dasharray': isA ? '7 4' : 'none' });
    svg('circle', { cx: A[0], cy: A[1], r: 7, fill: '#2f6fd0', 'data-endpoint': 'A', 'data-x-m': 0, 'data-y-m': 0 });
    svg('circle', { cx: B[0], cy: B[1], r: 7, fill: '#2f6fd0', 'data-endpoint': 'B', 'data-x-m': m.Bx_m, 'data-y-m': m.By_m });
    textSvg(science, 'A', A[0] - 27, A[1] - 12); textSvg(science, 'B', B[0] + 12, B[1] - 10);
    if (!isA) { const P = XY(p.x_m, p.y_m); svg('circle', { cx: P[0], cy: P[1], r: 10, fill: '#d1741a', stroke: '#fbfaf5', 'stroke-width': 2, 'data-ch43': 'point', 'data-x-m': p.x_m, 'data-y-m': p.y_m }); }
    vector(science, 'E', 720, 245, m.Ex_N_per_C, 1.4, 'N/C', '#c8402f', 'Eₓ =');
    vector(science, 'F', 720, 315, m.Fx_N, 7e8, 'N', '#1f8a5f', 'Fₓ =');
    textSvg(science, 'E 标尺：1.4 px / (N/C)', 570, 355, 17, '#53616b');
    textSvg(science, 'F 标尺：7×10⁸ px / N', 570, 379, 17, '#53616b');
    textSvg(science, isA ? '端点推算；没有发生运动' : 'u 不是时间；外部导引非自由运动', 570, 412, 19, '#1f8a5f');
    textSvg(science, isA ? `统一参考 x₀ = ${format(m.x_ref_m)} m` : '路线长度始终 0.5 m', 570, 444, 19);
    const blue = '#2f6fd0', red = '#c8402f', green = '#1f8a5f';
    if (isA) {
      chart(science, 'potential', [
        { name: 'phiA_V', label: 'φA', color: blue, points: [[-200, -100], [200, 300]], value: m.phiA_V },
        { name: 'phiB_V', label: 'φB', color: green, points: [[-200, -150], [200, 250]], value: m.phiB_V },
        { name: 'U_AB_V', label: 'UAB', color: red, points: [[-200, 50], [200, 50]], value: m.U_AB_V }
      ], [-200, 200], [-175, 325], parameter, 'V');
      chart(science, 'energy', [
        { name: 'EpA_J', label: 'EpA', color: blue, points: [[-200, 2e-7], [200, -6e-7]], value: m.EpA_J },
        { name: 'EpB_J', label: 'EpB', color: green, points: [[-200, 3e-7], [200, -5e-7]], value: m.EpB_J },
        { name: 'W_AB_J', label: 'WAB', color: red, points: [[-200, -1e-7], [200, -1e-7]], value: m.W_AB_J }
      ], [-200, 200], [-7e-7, 4e-7], parameter, 'J');
    } else {
      chart(science, 'potential', [
        { name: 'phi_V', label: 'φ(u)', color: blue, points: [[0, m.phiA_V], [1, m.phiB_V]], value: p.phi_V },
        { name: 'U_A_to_u_V', label: 'UA→u', color: red, points: [[0, 0], [1, m.U_AB_V]], value: p.U_A_to_u_V }
      ], [0, 1], [0, 125], u, 'V');
      chart(science, 'energy', [
        { name: 'Ep_J', label: 'Ep(u)', color: blue, points: [[0, m.EpA_J], [1, m.EpB_J]], value: p.Ep_J },
        { name: 'W_A_to_u_J', label: 'WA→u', color: red, points: [[0, 0], [1, m.W_AB_J]], value: p.W_A_to_u_J },
        { name: 'delta_Ep_J', label: 'ΔEp', color: green, points: [[0, 0], [1, m.delta_Ep_AB_J]], value: p.delta_Ep_J }
      ], [0, 1], [-1e-7, 3e-7], u, 'J');
    }
    const bars = isA ? [['EpA_J', m.EpA_J, 'EpA'], ['EpB_J', m.EpB_J, 'EpB'], ['W_AB_J', m.W_AB_J, 'WAB']] : [['EpA_J', m.EpA_J, 'EpA'], ['Ep_J', p.Ep_J, 'Ep(u)'], ['W_A_to_u_J', p.W_A_to_u_J, 'WA→u']];
    bars.forEach(([key, value, label], i) => {
      const y = 710 + 35 * i, width = Math.abs(value) * 2e8;
      textSvg(science, label, 575, y + 12, 16);
      lineSvg(science, 650, y + 6, 970, y + 6, '#dfdcd1'); lineSvg(science, 780, y - 3, 780, y + 17, '#6e777b');
      svg('rect', { x: 780 + Math.min(0, value * 2e8), y, width, height: 13, fill: [blue, green, red][i], 'data-ch43': 'energy-bar', 'data-quantity': key, 'data-value': value, 'data-unit': 'J', 'data-px-per-J': 2e8 });
    });
    textSvg(science, '势能与功：零线两侧带符号条（2×10⁸ px/J）', 575, 839, 16, '#53616b');
    textSvg(science, isA ? '只改参考：外场、端点、电荷量均固定' : '引导路线，只有位置参数；不提供速度、加速度与动能', 120, 821, 19, '#53616b');
    updateReadout();
  }
  function updateReadout() {
    const r = $43('ch43-readout'); if (!r) return;
    const m = currentModel(), p = currentSample();
    const lines = [mode === 'reference' ? `c = ${format(parameter)} V` : `θ = ${format(parameter)}°；u = ${format(u)}`, `φA = ${format(m.phiA_V)} V；φB = ${format(m.phiB_V)} V`, `UAB = ${format(m.U_AB_V)} V；UBA = ${format(m.U_BA_V)} V`, `EpA = ${format(m.EpA_J)} J；EpB = ${format(m.EpB_J)} J`, `WAB = ${format(m.W_AB_J)} J；WBA = ${format(m.W_BA_J)} J；ΔEpAB = ${format(m.delta_Ep_AB_J)} J`, `Eₓ = ${format(m.Ex_N_per_C)} N/C；Fₓ = ${format(m.Fx_N)} N`];
    if (mode === 'equipotential') lines.push(`x = ${format(p.x_m)} m；y = ${format(p.y_m)} m；s = ${format(p.s_m)} m`, `φ(u) = ${format(p.phi_V)} V；Ep(u) = ${format(p.Ep_J)} J`, `WA→u = ${format(p.W_A_to_u_J)} J；ΔEp = ${format(p.delta_Ep_J)} J`);
    r.textContent = lines.join('\n');
    const val = $43('ch43-parameter-value'); if (val) val.textContent = format(parameter) + (mode === 'reference' ? ' V' : '°');
    const seek = $43('ch43-u'); if (seek && mode === 'equipotential') seek.value = u;
  }
  function observeReady(which) {
    const targetMode = which === 'A' ? 'reference' : 'equipotential';
    const done = session.trials.filter(t => t.mode === targetMode && t.complete === true).map(t => t.parameter_value);
    return [...new Set(required[which])].every(value => done.includes(value)) && done.filter(v => v === (which === 'A' ? 0 : 45)).length >= 2;
  }
  function history() {
    const list = $43('ch43-history'); if (!list) return; list.replaceChildren();
    const complete = session.trials.filter(t => t.mode === mode && t.complete === true);
    const summary = el('p', `完整对照 ${complete.length} 次；指定五值 + ${letter() === 'A' ? '0 V' : '45°'} 重复：${observeReady(letter()) ? '已留齐' : '尚待完成'}`, list); summary.id = 'ch43-comparison';
    complete.forEach(t => {
      const m = K.model(t.mode, t.parameter_value);
      const row = el('p', `${t.mode === 'reference' ? 'c=' : 'θ='}${format(t.parameter_value)}${t.mode === 'reference' ? ' V' : '°'}；φA/φB=${format(m.phiA_V)}/${format(m.phiB_V)} V；UAB=${format(m.U_AB_V)} V；WAB=${format(m.W_AB_J)} J`, list, 'ch43-record'); row.dataset.trialId = t.id;
    });
    const next = $43('ch43-continue'); if (next && /-observe$/.test(beatId)) next.disabled = !observeReady(letter()) && !session.complete[beatId];
  }
  function controls() {
    const param = $43('ch43-parameter'); if (param) param.disabled = controlsLocked || !!active;
    const run = $43('ch43-run'); if (run) run.disabled = !!active;
    const pause = $43('ch43-pause'); if (pause) pause.disabled = !active || paused;
    const resume = $43('ch43-resume'); if (resume) resume.disabled = !active || !paused;
  }
  function pauseRun(reason) {
    if (!active || paused) return;
    paused = true; active.last = null; emit('pause', { reason }); persist('pause', { reason, trial_id: active.trial.id });
    controls(); feedback('对照已暂停。返回后请按“恢复本次对照”。', false);
  }
  function cancel(reason) {
    if (!active) return;
    const trial = active.trial; trial.cancelled = true; trial.cancel_reason = reason; trial.ui_cancelled_iso = nowISO();
    active = null; paused = false; if (raf !== null) cancelAnimationFrame(raf); raf = null;
    emit('cancel', { reason, trial_id: trial.id }); persist('cancel', { reason, trial_id: trial.id }); controls();
  }
  function tickRun(now) {
    if (!active) return;
    if (document.hidden || !P.playing || !$('help').hidden) pauseRun(document.hidden ? 'background' : 'player-pause');
    if (!paused) {
      if (active.last !== null) active.elapsed += Math.min(100, Math.max(0, now - active.last));
      active.last = now;
      const progress = Math.min(1, active.elapsed / K.settings(mode).ui_duration_ms);
      if (mode === 'equipotential') u = progress;
      renderScience();
      if (progress === 1) {
        const trial = active.trial; trial.complete = true; trial.ui_completed_iso = nowISO(); trial.samples = K.samples(currentModel());
        active = null; paused = false; raf = null; viewOnly = false; controls(); history(); persist('trial-complete', { trial_id: trial.id }); emit('trial', JSON.parse(JSON.stringify(trial))); feedback('本次完整对照已保存。改变参数后可继续；重复对照也会保留。', true); return;
      }
    }
    raf = requestAnimationFrame(tickRun);
  }
  function startRun() {
    if (active || !/-observe$/.test(beatId) || document.hidden) return;
    const trial = { id: session.sessionId + '-t' + (session.trials.length + 1), mode, parameter_value: parameter, complete: false, ui_started_iso: nowISO(), ui_completed_iso: '' };
    session.trials.push(trial); active = { trial, elapsed: 0, last: null }; paused = false; viewOnly = false; u = mode === 'reference' ? null : 0;
    setPlaying(true); controls(); renderScience(); persist('trial-start', { trial_id: trial.id }); raf = requestAnimationFrame(tickRun);
  }
  function continueButton(enabled = true, mark = true) {
    const b = button('ch43-continue', '继续', () => {
      if (b.disabled) return;
      if (mark) { session.complete[beatId] = true; persist('gate-complete', { gate: beatId }); }
      const done = currentDone; teardown('continue'); if (done) done();
    }, actions()); b.className = 'ch43-primary'; b.disabled = !enabled; return b;
  }
  function makeToolbar() {
    if ($43('ch43-toolbar')) return;
    const bar = el('div', undefined, $('ui')); bar.id = 'ch43-toolbar';
    const l = el('label', undefined, bar); const box = document.createElement('input'); box.type = 'checkbox'; box.id = 'ch43-teacher'; box.checked = teacherBypass; l.append(box, document.createTextNode('教师跳转')); box.onchange = () => { teacherBypass = box.checked; persist('teacher-navigation', { enabled: teacherBypass }); };
    button('ch43-export-csv', '保存 CSV', () => download('ch43-raw.csv', K.toCSV(session.trials, JSON.stringify({ complete: session.complete, learning: session.learning })), 'text/csv;charset=utf-8'), bar);
    button('ch43-export-json', '保存记录', () => download('ch43-session.json', JSON.stringify(snapshot(), null, 2), 'application/json'), bar);
  }
  function download(name, value, mime) {
    const url = URL.createObjectURL(new Blob([value], { type: mime })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function teardown(reason) {
    cancel(reason); if (timer !== null) clearInterval(timer); timer = null;
    host?.remove(); host = null; $43('ch43-toolbar')?.remove(); currentDone = null;
  }
  function beginPanel(kind, done) {
    teardown('leave-beat'); beatId = kind; currentDone = done;
    if (kind.startsWith('a-')) mode = 'reference'; else if (kind.startsWith('b-')) mode = 'equipotential';
    parameter = values[mode]; u = mode === 'reference' ? null : 0; viewOnly = true;
    host = el('section', undefined, $('ui')); host.id = 'ch43-panel'; host.dataset.beat = kind; host.setAttribute('aria-label', '电势差探究任务');
    makeToolbar(); P.cleanup.push(() => teardown('leave-beat'));
  }
  const fixedText = {
    A: ['只有“全场电势统一平移 c”可变，17 个值，−200 至 +200 V，间隔 25 V。', '外静电场 Eₓ=+100 N/C，q=−2×10⁻⁹ C；A(0,0) m、B(0.5,0) m 固定。', '给定 φ(x)=100−100x+c V；参考点 x₀=1+c/100 m。不是改变外场，也不是给系统另加能量。', '这是静态端点推算；按下对照后的两秒只供界面确认，没有运动时间。'],
    B: ['只有路线与 +x 方向的有向夹角 θ 可变：−90° 至 +90°，间隔 11.25°。', '外场 Eₓ=+100 N/C，q=+2×10⁻⁹ C；A(0,0) m、路线长度 0.5 m 固定。', '参考 x₀=1 m；给定 φ(x)=100−100x V。终点 B=(0.5cosθ,0.5sinθ) m。', 'u∈[0,1] 是无量纲路线参数。外部导引，电场力并非唯一力；四秒扫描不表示运动时间，不推断速度或动能。']
  };
  function prediction(which) {
    el('h2', which + ' · 先独立预测');
    el('p', which === 'A' ? '把两端电势一起平移，甚至由正变负，UAB 和电功会跟着变吗？' : '沿等势面导引移动，电功为零，是否就说明没有电场或没有电场力？');
    el('p', '先独立思考至少 30 秒，押判断并写原理由。允许出错，第一次提交会保留。', host, 'ch43-note');
    const clock = el('p', '', host, 'ch43-clock'); clock.id = 'ch43-countdown';
    const l = el('label', '你的判断'); l.htmlFor = 'ch43-predict-choice';
    const choice = el('select'); choice.id = 'ch43-predict-choice';
    ['请选择', '会 / 是', '不会 / 否', '暂不能判断'].forEach((t, i) => { const o = el('option', t, choice); o.value = i ? String(i) : ''; });
    const reason = input('ch43-predict-reason', '原理由（提交后保留首条）', 'textarea');
    const original = el('p', '', host, 'ch43-record'); original.id = 'ch43-prediction-original';
    statusArea();
    const save = button('ch43-predict-save', '保存首次预测', () => {
      if (session.learning.predictions[which]) return;
      if (predictionElapsed < 30000 || !choice.value || !reason.value.trim()) { feedback('请完成独立思考，选择判断并写下理由。', false); return; }
      session.learning.predictions[which] = { choice: choice.value, reason: reason.value, elapsed_ms: predictionElapsed, ui_iso: nowISO(), causalVerified: false };
      persist('prediction-first', { which }); showSaved();
    }, actions());
    const thinkActions = actions();
    button('ch43-pause', '暂停独立思考', () => setPlaying(false), thinkActions);
    button('ch43-resume', '恢复独立思考', () => { if (!document.hidden) { predictionLast = performance.now(); setPlaying(true); } }, thinkActions);
    const next = continueButton(!!session.learning.predictions[which]);
    function showSaved() {
      const first = session.learning.predictions[which]; if (!first) return;
      choice.value = first.choice; reason.value = first.reason; choice.disabled = reason.disabled = true; save.disabled = true; next.disabled = false;
      original.textContent = '首次判断：' + choice.options[choice.selectedIndex].text + '；原理由：' + first.reason;
      clock.textContent = '原预测已保存；先观察，再重建理由。'; feedback('保存表达，不自动判定因果解释正确。', true);
    }
    predictionElapsed = 0; predictionLast = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      if (!document.hidden && P.playing && $('help').hidden && $('cover').hidden) predictionElapsed += Math.min(500, now - predictionLast);
      predictionLast = now;
      if (!session.learning.predictions[which]) { clock.textContent = `独立思考 ${Math.min(30, Math.floor(predictionElapsed / 1000))} / 30 秒`; save.disabled = predictionElapsed < 30000; }
    }, 100);
    clock.textContent = '独立思考 0 / 30 秒'; save.disabled = true; showSaved();
  }
  function fixed(which) {
    el('h2', which + ' · 固定条件与唯一参数'); fixedText[which].forEach(t => el('p', t));
    el('p', '本课采用理想小试探电荷，不扰动外场源。', host, 'ch43-note');
    const ack = input('ch43-fixed-ack', '我已逐项辨认固定条件与可变参数', 'checkbox');
    const next = continueButton(!!session.complete[beatId]); ack.checked = !!session.complete[beatId]; ack.onchange = () => { next.disabled = !ack.checked; };
  }
  function observation(which) {
    el('h2', which + ' · 做完整对照');
    el('p', which === 'A' ? '请依次对照 −200、−100、−50、0、+200 V，并再做一次 0 V。' : '请对照 −90°、−45°、0°、45°、90°，并再做一次 45°。');
    el('p', '拖动参数只改变预览；按“开始完整对照”才开始留证。离开此拍取消未完成的对照。', host, 'ch43-note');
    const range = input('ch43-parameter', which === 'A' ? '全场电势统一平移 c / V' : '路线夹角 θ / °', 'range');
    const cfg = K.settings(mode); Object.assign(range, { min: cfg.min, max: cfg.max, step: cfg.step, value: parameter });
    const output = el('output', '', host); output.id = 'ch43-parameter-value'; output.htmlFor = range.id;
    range.oninput = () => { if (active || controlsLocked) return; parameter = Number(range.value); values[mode] = parameter; u = mode === 'reference' ? null : 0; viewOnly = true; renderScience(); };
    const lock = input('ch43-lock', '锁定当前参数', 'checkbox'); lock.checked = controlsLocked; lock.onchange = () => { controlsLocked = lock.checked; controls(); };
    const view = el('div');
    [['ch43-show-e', '显示 E（独立场强标尺）', 'E'], ['ch43-show-f', '显示 F（独立力标尺）', 'F']].forEach(([id, label, key]) => {
      const b = input(id, label, 'checkbox', view); b.checked = key === 'E' ? showE : showF;
      b.onchange = () => { if (key === 'E') showE = b.checked; else showF = b.checked; renderScience(); };
    });
    const acts = actions(); button('ch43-run', '开始完整对照', startRun, acts);
    button('ch43-pause', '暂停', () => pauseRun('explicit-pause'), acts);
    button('ch43-resume', '恢复本次对照', () => { if (!active || !paused || document.hidden) return; paused = false; active.last = null; setPlaying(true); persist('resume', { trial_id: active.trial.id }); controls(); }, acts);
    button('ch43-reset', '复位预览', () => { cancel('reset'); parameter = cfg.default; values[mode] = parameter; u = mode === 'reference' ? null : 0; viewOnly = true; range.value = parameter; renderScience(); history(); }, acts);
    const seek = input('ch43-u', '回看路线 u（仅查看，不记新对照）', 'range'); Object.assign(seek, { min: 0, max: 1, step: .0125, value: 0, disabled: which === 'A' });
    seek.oninput = () => { if (mode !== 'equipotential') return; cancel('view-seek'); u = Number(seek.value); viewOnly = true; renderScience(); };
    const readout = el('div'); readout.id = 'ch43-readout'; readout.setAttribute('aria-live', 'off');
    const explain = input('ch43-show-explanation', '显示关系式与解释', 'checkbox'); explain.checked = showExplanation;
    const exp = el('p', which === 'A' ? 'UAB=φA−φB，WAB=qUAB；统一改变参考会同时改变两端电势及势能，固定场与端点的差和电功另作比较。功是标量，交换端点使 U、W 符号改变。' : 'φ(u)=100−50cosθ·u，WA→u=q[φA−φ(u)]，ΔEp=−W。θ=±90° 沿等势线，仍有非零 E 与 F；这里没有时间、速度与动能信息。', host, 'ch43-note'); exp.hidden = !showExplanation;
    explain.onchange = () => { showExplanation = explain.checked; exp.hidden = !showExplanation; };
    const hist = el('div'); hist.id = 'ch43-history'; statusArea(); continueButton(observeReady(which));
    renderScience(); controls(); history();
  }
  const rebuildQuestions = {
    A: ['对照 φA、φB 的改变与 UAB、WAB 的记录：为什么只知道某点的绝对电势不能确定电功？这依赖怎样的统一参考与固定外场条件？', '交换端点后 UBA、WBA 怎样变？为什么负试探电荷从高电势到低电势时 W 为负、势能增加？请区分带符号标量与空间方向。'],
    B: ['用 θ=±90° 的完整对照说明：为什么 E、F 非零而电功为零？联系等势面法向及力与位移的关系，说明外部导引条件。', '对照 ±45° 镜像与 0°：相同总路长为何电功不同？为什么 u 不能当作时间，也不能从扫描推断速度、动能？交换端点与平移参考又有什么不同？']
  };
  function rebuild(which, index) {
    el('h2', `${which} · 重建理由 ${index + 1}`); el('p', rebuildQuestions[which][index]);
    const first = session.learning.predictions[which];
    const original = el('p', first ? '你的原理由：' + first.reason : '尚无原预测；教师跳转没有代填原理由。', host, 'ch43-record'); original.id = 'ch43-prediction-original';
    const answer = input('ch43-rebuild-reason', '用完整与重复对照支持你的解释', 'textarea');
    statusArea(); const previous = session.learning.rebuild[which][index]; if (previous) answer.value = previous.reason;
    const next = continueButton(!!previous);
    button('ch43-rebuild-save', '保存本条重构', () => {
      if (!answer.value.trim()) { feedback('请写下依据与理由后再保存。', false); return; }
      if (!session.learning.rebuild[which][index]) session.learning.rebuild[which][index] = { reason: answer.value, ui_iso: nowISO(), causalVerified: false };
      persist('rebuild-saved', { which, index }); next.disabled = false; answer.disabled = true; feedback('已保留这条表达。解释是否成立，请和教师、同伴核对证据。', true);
    }, actions());
    if (previous) answer.disabled = true;
  }
  function strictNumber(raw) {
    const s = raw.trim().replace(/−/g, '-');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null;
  }
  function transfer(which) {
    el('h2', which + ' · 换一组数值独立迁移');
    el('p', which === 'A' ? '同一参考：φA=−40 V，φB=−90 V；q=+3×10⁻⁹ C。求 UAB 与 WAB。' : '同一参考：φA=−20 V，φB=+40 V；q=−3×10⁻⁹ C。求 UAB 与 WAB。');
    el('p', '按 SI 单位输入数值，可写 1.5e-7。理由说明差、两次正负与单位；B 还要联系同端点等势的反例。', host, 'ch43-note');
    const a = input('ch43-transfer-u', 'UAB 的数值 / V'); const b = input('ch43-transfer-w', 'WAB 的数值 / J');
    const reason = input('ch43-transfer-reason', '带符号的计算与解释', 'textarea'); statusArea();
    const record = session.learning.transfers[which];
    const next = continueButton(!!record.accepted);
    button('ch43-transfer-check', '检查数值并保存尝试', () => {
      const av = strictNumber(a.value), bv = strictNumber(b.value), target = which === 'A' ? [50, 1.5e-7] : [-60, 1.8e-7];
      const numberOK = av !== null && bv !== null && Math.abs(av - target[0]) <= Math.max(1e-14, 1e-12 * Math.abs(target[0])) && Math.abs(bv - target[1]) <= Math.max(1e-14, 1e-12 * Math.abs(target[1]));
      const attempt = { U_raw: a.value, W_raw: b.value, U_V: av, W_J: bv, reason: reason.value, numberOK, reasonPresent: !!reason.value.trim(), causalVerified: false, ui_iso: nowISO() };
      record.attempts.push(attempt); if (numberOK && attempt.reasonPresent && !record.accepted) record.accepted = attempt;
      persist('transfer-attempt', { which, attempt }); next.disabled = !record.accepted;
      feedback(numberOK && attempt.reasonPresent ? '两数值与单位尺度相符，解释已保存待讨论；此处不自动认证因果理解。' : !attempt.reasonPresent ? '请补充非空理由；数值和空理由的尝试已保留。' : '数值尚不相符。请检查 A 减 B、带符号乘法和 C/J 单位。尝试已保留。', numberOK && attempt.reasonPresent);
    }, actions());
    if (record.accepted) { a.value = record.accepted.U_raw; b.value = record.accepted.W_raw; reason.value = record.accepted.reason; }
    el('p', '已保存 ' + record.attempts.length + ' 次尝试；首条错误也保留。', host, 'ch43-note');
  }
  function paper(which) {
    el('h2', which + ' · 同节纸笔 10 分钟');
    el('p', '屏幕部分先暂停。请在同一节课完成本段独立纸笔：画图、写条件、列带符号关系、解释反例，并由教师核验。A 与 B 合计 20 分钟。');
    el('p', '下载和点击只表示领取任务，不能证明已经完成；页面不替代教师评价。', host, 'ch43-warning');
    button('ch43-paper-download', '下载纸笔任务', () => {
      const a = document.createElement('a'); a.href = 'paper-tasks.md'; a.download = 'ch43-paper-tasks.md'; a.click();
      const prev = session.learning.paper[which] || {};
      session.learning.paper[which] = { ...prev, downloaded: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() }; persist('paper-download', { which });
    }, actions());
    const next = continueButton(!!session.learning.paper[which]?.acknowledged);
    button('ch43-paper-ack', '已领取纸笔任务（仍待教师核验）', () => {
      session.learning.paper[which] = { ...session.learning.paper[which], acknowledged: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() };
      persist('paper-acknowledged', { which, completionVerified: false }); next.disabled = false;
    }, actions());
  }
  function readonly(kind) {
    el('h2', kind === 'chain' ? '只读 · 三点电势差加法' : '只读 · 条件与单位');
    const rows = kind === 'chain' ? [
      '同一外场、同一参考；C(−0.5,0) m，A(0,0) m，B(0.5,0) m；E 沿 +x。',
      'φA=100 V，φB=50 V，φC=150 V。',
      'UAB=+50 V；UBC=−100 V；UAC=−50 V。UAB+UBC=UAC，UBA=−50 V。',
      '固定 q=−2×10⁻⁹ C：WAB=−1×10⁻⁷ J；WBC=+2×10⁻⁷ J；WAC=+1×10⁻⁷ J。电功满足相加。',
      '这里只比较给定端点，不改变前面的 c 或 θ，也不新记一次对照。'
    ] : [
      '在 E≠0 的位置，场线沿等势面的法向，从高电势指向低电势；零场点不能强说唯一方向。不同电势的等势面不相交。',
      '点电荷的等势面为球面；匀强场为平面。示意剖面中的曲线称等势线。',
      '电势、电势差、电势能与功均是带符号标量。正负功不是空间方向。',
      '理想小试探电荷不扰动源；外部导引路线不是仅受电场力的自由轨迹，u 不是时间，不据此推断动能。',
      '1 eV≈1.60×10⁻¹⁹ J，是能量单位，不是电压。只有明确初末条件且仅电场力做功时，才可由电功讨论动能的增加。'
    ]; rows.forEach(t => el('p', t)); continueButton(true, false);
  }
  function open(kind, done) {
    beginPanel(kind, done); const which = letter();
    if (kind.endsWith('-predict')) prediction(which);
    else if (kind.endsWith('-fixed')) fixed(which);
    else if (kind.endsWith('-observe')) observation(which);
    else if (/-rebuild[12]$/.test(kind)) rebuild(which, kind.endsWith('1') ? 0 : 1);
    else if (kind.endsWith('-transfer')) transfer(which);
    else if (kind.endsWith('-paper')) paper(which);
    else readonly(kind);
  }
  function neutralCanvas(kind, heading, lines) {
    const p = panel(0); p.id = 'ch43-canvas'; p.setAttribute('data-beat', kind);
    textSvg(p, heading, 100, 112, 36);
    svg('line', { x1: 1020, y1: 145, x2: 1020, y2: 815, stroke: '#d8d4c8', 'stroke-dasharray': '6 7' }, p);
    lines.forEach((t, i) => textSvg(p, t, 130, 270 + i * 75, i === 0 ? 29 : 24, i === 0 ? '#2f6fd0' : '#53616b'));
    return p;
  }
  function draw(kind) {
    const targetMode = kind.startsWith('b-') ? 'equipotential' : kind.startsWith('a-') ? 'reference' : mode;
    const neutral = /-(predict|fixed|transfer|paper)$/.test(kind);
    const label = kind.startsWith('a-') ? 'A · 电势参考对照' : kind.startsWith('b-') ? 'B · 导引路线对照' : kind === 'chain' ? '同一参考下的三点' : '模型与适用条件';
    const lines = neutral ? ['先保留你的独立判断与理由', targetMode === 'reference' ? '固定外场、固定端点与电荷量' : '固定外场、路线长度与电荷量', '只改变一个给定参数；对照后重建解释', '同一节课：屏幕探究 15—20 分钟', 'A、B 各 10 分钟独立纸笔，教师核验'] : [];
    const p = neutralCanvas(kind, label, lines);
    if (!neutral && !['chain', 'conditions'].includes(kind)) {
      mode = targetMode; parameter = values[mode]; u = mode === 'reference' ? null : 0;
      science = svg('g', { 'data-ch43': 'science' }, p); renderScience();
    } else science = null;
    if (kind === 'chain') {
      const chain = svg('g', { 'data-ch43': 'chain' }, p);
      lineSvg(chain, 170, 450, 900, 450, '#6e777b');
      [['C', 150, 260], ['A', 100, 520], ['B', 50, 780]].forEach(([name, value, x]) => { svg('circle', { cx: x, cy: 450, r: 12, fill: '#2f6fd0' }, chain); textSvg(chain, `${name}  ${value} V`, x - 50, 405, 26); });
      vector(chain, 'E', 570, 580, 100, 1.4, 'N/C', '#c8402f', 'Eₓ =');
      textSvg(chain, 'C −0.5 m          A 0 m          B +0.5 m', 220, 505, 22);
      textSvg(chain, '各差值统一使用同一参考；只读示意', 170, 680, 25, '#1f8a5f');
    }
    if (kind === 'conditions') {
      const g = svg('g', { 'data-ch43': 'conditions' }, p);
      [55, 95, 135].forEach(r => svg('circle', { cx: 320, cy: 410, r, fill: 'none', stroke: '#2f6fd0', 'stroke-width': 2 }, g));
      textSvg(g, '点电荷：球面剖面的等势线', 120, 625, 24);
      [650, 725, 800, 875].forEach(x => lineSvg(g, x, 270, x, 550, '#2f6fd0'));
      lineSvg(g, 600, 410, 925, 410, '#c8402f'); svg('polygon', { points: '925,410 911,402 911,418', fill: '#c8402f' }, g);
      textSvg(g, '匀强场：平面剖面的等势线', 575, 625, 24);
      textSvg(g, 'E≠0 处场线与等势面法向一致', 190, 735, 27, '#1f8a5f');
    }
  }
  function media(kind, marks) {
    const entries = {
      intro: ['先判断，再对照', ['同样两点，换参考会怎样？', '不同导引路线，会得到怎样的记录？', '先保存自己的判断与理由', '请准备同节 A10+B10 分钟纸笔任务']],
      definition: ['电势差有顺序和正负', ['UAB = φA − φB', 'UBA = −UAB；电势差是带符号标量', '参考统一平移，比较两端差值', '单点 φ=0 不表示 E=0']],
      work: ['电功与带符号的电势差', ['WAB = qUAB', 'q、U 都带符号代入', '功是标量；正负联系能量转移', '端点确定时，电场力做功不随路径改变']],
      sign: ['功与电势能的变化', ['ΔEp = −WAB', 'WAB>0：电势能减少', 'WAB<0：电势能增加', '负电荷：电势降低时电势能可增加']],
      uniform: ['零功，也可能存在电场与电场力', ['沿同一等势面导引：UAB=0，WAB=0', 'E、F 可以非零；力与位移垂直', 'E≠0 处：场线从高电势指向低电势', '外部导引路径不能据此推断速度与动能']],
      q1: ['快速检查 · 研究对象和条件', ['试探电荷从 A 到 B', '电荷量以 C 表示，电势差以 V 表示', '请独立写出功的数值与 J 单位']],
      q2: ['快速检查 · 保留已知符号', ['试探电荷从 A 到 B', '所有已知量均保留符号', '请独立写出功的数值与 J 单位']],
      methodcard: ['例题精讲', LESSON23.workedExample],
      review: ['本课速查', ['UAB = φA − φB；UBA = −UAB', 'WAB = qUAB', 'ΔEp = −WAB；功是带符号标量', '等势面上 W=0，不代表 E 或 F=0']],
      wrap: ['保留对照证据，带走四点', ['① 电势差有顺序与正负', '② 电功由 q 与 UAB 共同决定', '③ 正功减势能，负功增势能', '④ 沿等势面导引不做功']],
      final1: ['课后练习', []],
      finish: ['屏幕探究结束 · 纸笔待教师核验', ['保存原预测、完整与重复的对照证据', '保留重构理由和全部迁移尝试', '同节 A10+B10 分钟纸笔仍需完成', '点击下载不能替代完成与教师核验']]
    };
    const [heading, rows] = entries[kind];
    const p = neutralCanvas(kind, heading, []); science = null;
    rows.forEach((row, i) => {
      const g = svg('g', {}, p); textSvg(g, row, 130, 265 + i * 100, 28, ['#2f6fd0', '#c8402f', '#1f8a5f', '#53616b'][i % 4]);
      const mark = { intro: ['title'], definition: ['go', 'force'], work: ['go', 'combine'], sign: ['go', 'force'], uniform: ['go', 'combine'], methodcard: ['s1', 's2', 's3', 's4'], review: ['r1', 'r2', 'r3', 'r4'], wrap: ['w1', 'w2', 'w3', 'w4'] }[kind];
      if (mark && mark[i]) { put(g, { o: 0 }); show(g, marks(mark[i])); }
    });
  }
  function finish(done) {
    beginPanel('finish', done); el('h2', '屏幕探究结束');
    el('p', '纸笔任务待教师核验。A 与 B 各 10 分钟须在同一节课完成；下载、点击与页面记录不认证完成。');
    el('p', '请保存原预测、完整与重复对照、重构理由和迁移尝试。下次复看会保留本机记录。', host, 'ch43-note');
    el('p', '课堂汇总仅为本机记录，并非全班在线统计。', host, 'ch43-note');
    const count = session.trials.filter(t => t.complete === true).length; el('p', `已保存完整对照 ${count} 次；纸笔：待教师核验。`);
    button('ch43-paper-download', '下载纸笔任务', () => { const a = document.createElement('a'); a.href = 'paper-tasks.md'; a.download = 'ch43-paper-tasks.md'; a.click(); }, actions());
    button('ch43-finish-review', '回看本课记录', () => { hideCover(); seek(3, false); }, actions());
    // No engine finishCard()/done(): acknowledging paper must not award completed book progress.
  }
  function guard(index) {
    if (teacherBypass) return index;
    for (let i = 0; i < index; i++) {
      const beat = LESSON23.interaction_sequence[i];
      if (beat?.kind === 'gate' && !session.complete[beat.id]) return i;
    }
    return index;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pauseRun('background'); predictionLast = performance.now(); setPlaying(false); }
  });
  document.addEventListener('click', event => {
    if (active && event.target.closest('#bPlay,#bHelp')) pauseRun('player-control');
  }, true);
  document.addEventListener('keydown', event => {
    if (active && event.key === ' ' && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) pauseRun('player-keyboard');
  }, true);
  window.addEventListener('pagehide', () => cancel('pagehide'));
  root.Ch43UI = Object.freeze({ open, draw, media, finish, snapshot, cancel, guard });
})(typeof window === 'object' ? window : globalThis);
// CH43_UI_APPEND_END
