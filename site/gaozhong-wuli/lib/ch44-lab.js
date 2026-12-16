// CH44_KERNEL_BEGIN
(function (root) {
  'use strict';
  const identities = new WeakSet();
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const cleanZero = value => value === 0 ? 0 : value;
  const freeze = value => {
    if (value && (typeof value === 'object' || typeof value === 'function')) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const SETTINGS = freeze({
    projection: {
      mode: 'projection', parameter: 'theta_deg', unit: 'deg',
      values: Array.from({ length: 17 }, (_, k) => k * 45 / 4),
      min: 0, max: 180, step: 11.25, default: 45,
      sample_count: 1, ui_duration_ms: 2000, scan_kind: 'static-endpoints'
    },
    acceleration: {
      mode: 'acceleration', parameter: 'd_m', unit: 'm',
      values: Array.from({ length: 17 }, (_, k) => (k + 4) / 200),
      min: .020, max: .100, step: .005, default: .040,
      sample_count: 81, ui_duration_ms: 4000, scan_kind: 'uniform-field-acceleration-first-arrival'
    }
  });
  function settings(mode) {
    if (arguments.length !== 1) throw new TypeError('settings requires exactly 1 argument');
    if (typeof mode !== 'string' || !Object.prototype.hasOwnProperty.call(SETTINGS, mode)) throw new TypeError('Unknown mode');
    return SETTINGS[mode];
  }
  function model(mode, parameter) {
    if (arguments.length !== 2) throw new TypeError('model requires exactly 2 arguments');
    const cfg = settings(mode);
    if (!finite(parameter) || !cfg.values.includes(parameter)) throw new RangeError('Parameter outside discrete domain');
    const isA = mode === 'projection';
    let cosine = null, sine = null;
    if (isA) {
      cosine = parameter === 0 ? 1 : parameter === 90 ? 0 : parameter === 180 ? -1 : Math.cos(parameter * Math.PI / 180);
      sine = parameter === 0 || parameter === 180 ? 0 : parameter === 90 ? 1 : Math.sin(parameter * Math.PI / 180);
    }
    const d = isA ? null : parameter;
    const dx = isA ? cleanZero(.4 * cosine) : d;
    const U = isA ? cleanZero(40 * cosine) : 200;
    const q = isA ? 2e-9 : 8e-15;
    const Ex = isA ? 100 : 200 / d;
    const phiA = isA ? 100 : 200, phiB = isA ? 100 - U : 0;
    const W = isA ? cleanZero(8e-8 * cosine) : 1.6e-12;
    const m = freeze({
      mode, parameter_name: cfg.parameter, parameter_value: cleanZero(parameter),
      theta_deg: isA ? cleanZero(parameter) : null, d_m: d,
      cos_theta: cosine, sin_theta: sine,
      Ex_N_per_C: Ex, Ey_N_per_C: 0, q_C: q, m_kg: isA ? null : 2e-15,
      Ax_m: 0, Ay_m: 0, Bx_m: dx, By_m: isA ? cleanZero(.4 * sine) : 0,
      L_m: isA ? .4 : d, delta_x_m: dx, x_ref_m: isA ? 1 : d,
      phiA_V: phiA, phiB_V: phiB, U_AB_V: U, U_BA_V: cleanZero(-U),
      U_over_L_V_per_m: isA ? cleanZero(100 * cosine) : Ex,
      U_over_delta_x_V_per_m: dx === 0 ? null : Ex,
      Fx_N: isA ? 2e-7 : 1.6e-12 / d, Fy_N: 0,
      EpA_J: isA ? 2e-7 : 1.6e-12, EpB_J: isA ? q * phiB : 0,
      W_AB_J: W, W_BA_J: cleanZero(-W), delta_Ep_AB_J: cleanZero(-W),
      vx0_m_per_s: isA ? null : 0, vy0_m_per_s: isA ? null : 0,
      t_hit_s: isA ? null : d / 20,
      vx_hit_m_per_s: isA ? null : 40, vy_hit_m_per_s: isA ? null : 0,
      K_hit_J: isA ? null : 1.6e-12, energy_total_J: isA ? null : 1.6e-12,
      scan_kind: cfg.scan_kind, sample_count: cfg.sample_count
    });
    identities.add(m);
    return m;
  }
  function sample(m, t_s) {
    if (arguments.length !== 2) throw new TypeError('sample requires exactly 2 arguments');
    if (!m || !identities.has(m)) throw new TypeError('Use a model returned by model()');
    const isA = m.mode === 'projection';
    if (isA ? t_s !== null : !finite(t_s) || t_s < 0 || t_s > m.t_hit_s) throw new RangeError('Static sample requires null; acceleration requires scientific t_s in [0,t_hit_s]');
    const tau = isA ? null : t_s === 0 ? 0 : t_s === m.t_hit_s ? 1 : t_s / m.t_hit_s;
    const fraction = isA ? null : tau * tau;
    const W = isA ? null : cleanZero(1.6e-12 * fraction);
    return freeze({
      tau, t_s: isA ? null : cleanZero(t_s),
      x_m: isA ? null : tau === 1 ? m.d_m : cleanZero(m.d_m * fraction),
      y_m: isA ? null : 0,
      phi_V: isA ? null : cleanZero(200 * (1 - fraction)),
      U_A_to_x_V: isA ? null : cleanZero(200 * fraction),
      Ep_J: isA ? null : cleanZero(1.6e-12 * (1 - fraction)),
      W_A_to_x_J: W, delta_Ep_J: isA ? null : cleanZero(-W),
      Ex_N_per_C: m.Ex_N_per_C, Ey_N_per_C: m.Ey_N_per_C,
      Fx_N: m.Fx_N, Fy_N: m.Fy_N,
      vx_m_per_s: isA ? null : cleanZero(40 * tau), vy_m_per_s: isA ? null : 0,
      ax_m_per_s2: isA ? null : 800 / m.d_m, ay_m_per_s2: isA ? null : 0,
      K_J: W
    });
  }
  function samples(m) {
    if (arguments.length !== 1) throw new TypeError('samples requires exactly 1 argument');
    if (!m || !identities.has(m)) throw new TypeError('Use a model returned by model()');
    return freeze(m.mode === 'projection' ? [sample(m, null)] : Array.from({ length: 81 }, (_, i) => sample(m, i === 80 ? m.t_hit_s : m.t_hit_s * i / 80)));
  }
  const MODEL_UNITS = freeze({
    mode: 'text', parameter_name: 'text', parameter_value: 'deg or m',
    theta_deg: 'deg', d_m: 'm', cos_theta: '1', sin_theta: '1',
    Ex_N_per_C: 'N/C', Ey_N_per_C: 'N/C', q_C: 'C', m_kg: 'kg',
    Ax_m: 'm', Ay_m: 'm', Bx_m: 'm', By_m: 'm', L_m: 'm', delta_x_m: 'm', x_ref_m: 'm',
    phiA_V: 'V', phiB_V: 'V', U_AB_V: 'V', U_BA_V: 'V',
    U_over_L_V_per_m: 'V/m', U_over_delta_x_V_per_m: 'V/m',
    Fx_N: 'N', Fy_N: 'N', EpA_J: 'J', EpB_J: 'J',
    W_AB_J: 'J', W_BA_J: 'J', delta_Ep_AB_J: 'J',
    vx0_m_per_s: 'm/s', vy0_m_per_s: 'm/s', t_hit_s: 's',
    vx_hit_m_per_s: 'm/s', vy_hit_m_per_s: 'm/s', K_hit_J: 'J', energy_total_J: 'J',
    scan_kind: 'text', sample_count: 'count'
  });
  const SAMPLE_UNITS = freeze({
    tau: '1', t_s: 's', x_m: 'm', y_m: 'm', phi_V: 'V', U_A_to_x_V: 'V',
    Ep_J: 'J', W_A_to_x_J: 'J', delta_Ep_J: 'J',
    Ex_N_per_C: 'N/C', Ey_N_per_C: 'N/C', Fx_N: 'N', Fy_N: 'N',
    vx_m_per_s: 'm/s', vy_m_per_s: 'm/s', ax_m_per_s2: 'm/s²', ay_m_per_s2: 'm/s²', K_J: 'J'
  });
  const SUMMARY_FIELDS = freeze(['learning_summary']);
  const COLUMNS = freeze([
    'trial_id', 'complete', 'sample_index',
    ...Object.keys(MODEL_UNITS), ...Object.keys(SAMPLE_UNITS).filter(key => !(key in MODEL_UNITS)),
    'ui_started_iso', 'ui_completed_iso', 'summary_scope', ...SUMMARY_FIELDS
  ]);
  function primitiveText(value) {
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
      const start = primitiveText(trial.ui_started_iso === undefined ? '' : trial.ui_started_iso);
      const end = primitiveText(trial.ui_completed_iso === undefined ? '' : trial.ui_completed_iso);
      samples(m).forEach((point, index) => {
        const row = {
          ...m, ...point, trial_id: id, complete: true, sample_index: index,
          ui_started_iso: start, ui_completed_iso: end,
          summary_scope: 'latest-session-summary; not contemporaneous per trial', learning_summary: summary
        };
        lines.push(COLUMNS.map(key => cell(row[key])).join(','));
      });
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }
  const api = freeze({ model, settings, sample, samples, toCSV, columns: COLUMNS, modelUnits: MODEL_UNITS, sampleUnits: SAMPLE_UNITS, summaryFields: SUMMARY_FIELDS });
  root.Ch44Lab = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
// CH44_KERNEL_END

// CH44_UI_APPEND_BEGIN
(function (root) {
  'use strict';
  if (typeof document !== 'object') return;
  const K = root.Ch44Lab, NS = 'http://www.w3.org/2000/svg';
  const STORAGE = 'gaozhong-wuli:ch44:inquiry:v1';
  const required = { A: [0, 45, 90, 135, 180, 90], B: [.02, .04, .06, .08, .10, .04] };
  const session = { schema: 1, sessionId: 'ch44-' + Date.now(), complete: {}, learning: { predictions: {}, rebuild: { A: [], B: [] }, transfers: { A: { attempts: [], accepted: null }, B: { attempts: [], accepted: null } }, paper: {} }, trials: [], events: [] };
  let storageAvailable = true;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (stored && stored.schema === 1 && typeof stored.sessionId === 'string' && stored.learning?.predictions && stored.learning?.rebuild?.A && stored.learning?.rebuild?.B && stored.learning?.transfers?.A && stored.learning?.transfers?.B && stored.learning?.paper && stored.complete && Array.isArray(stored.trials) && Array.isArray(stored.events)) {
      ['sessionId', 'learning', 'complete', 'trials', 'events'].forEach(key => { session[key] = stored[key]; });
    }
  } catch (error) { storageAvailable = false; }
  session.trials.filter(t => t.complete !== true && !t.cancelled).forEach(t => { t.cancelled = true; t.cancel_reason = 'page-reopened'; });
  let beatId = 'intro', mode = 'projection', parameter = 45, u = null, viewOnly = true;
  let active = null, paused = false, controlsLocked = false, showE = true, showF = true, showV = true, showA = true, showExplanation = false;
  let teacherBypass = false, host = null, science = null, currentDone = null, timer = null, raf = null;
  let predictionElapsed = 0, predictionLast = 0, predictionPaused = false;
  const values = { projection: 45, acceleration: .04 };
  const $44 = id => document.getElementById(id);
  const letter = () => mode === 'projection' ? 'A' : 'B';
  const nowISO = () => new Date().toISOString();
  const currentModel = () => K.model(mode, parameter);
  const currentSample = () => { const m = currentModel(); return K.sample(m, mode === 'projection' ? null : u * m.t_hit_s); };
  const format = value => value === 0 ? '0' : Number(value.toPrecision(8)).toString().replace(/^-/, '−');
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('ch44:' + name, { detail }));
  function snapshot() {
    return JSON.parse(JSON.stringify({ schema: session.schema, sessionId: session.sessionId, beatId, mode, parameter_value: parameter, model: currentModel(), sample: currentSample(), u, tau: u, fractionMeaning: 'dimensionless UI review fraction; sample.t_s is scientific seconds', viewOnly, running: !!active, paused, predictionPaused, predictionElapsed_ms: predictionElapsed, controlsLocked, showE, showF, showV, showA, showExplanation, complete: session.complete, learning: session.learning, trials: session.trials, events: session.events, required, teacherBypass, storageAvailable, completionVerified: false }));
  }
  function persist(type, detail) {
    session.events.push({ type, beatId, ui_iso: nowISO(), detail });
    try { localStorage.setItem(STORAGE, JSON.stringify(session)); } catch (error) { storageAvailable = false; }
    emit('session', snapshot());
  }
  function el(tag, text, parent = host, cls) {
    const n = document.createElement(tag); if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls; parent.append(n); return n;
  }
  function button(id, label, action, parent = host) {
    const n = el('button', label, parent); n.id = id; n.type = 'button'; n.addEventListener('click', action); return n;
  }
  function input(id, label, kind = 'text', parent = host) {
    const l = el('label', label, parent); l.htmlFor = id;
    const n = el(kind === 'textarea' ? 'textarea' : 'input', undefined, parent);
    if (kind !== 'textarea') n.type = kind; n.id = id; return n;
  }
  const actions = () => el('div', undefined, host, 'ch44-actions');
  function statusArea() { const f = el('p', ''); f.id = 'ch44-feedback'; f.setAttribute('role', 'status'); f.setAttribute('aria-live', 'polite'); }
  function feedback(text, good) { const f = $44('ch44-feedback'); if (f) { f.textContent = text; f.className = good ? 'ch44-hint' : 'ch44-warning'; } }
  function svg(tag, attrs, parent = science) {
    const n = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([key, value]) => n.setAttribute(key, String(value))); parent.append(n); return n;
  }
  function textSvg(parent, text, x, y, size = 22, color = '#1f2427', extra = {}) {
    const n = svg('text', { x, y, 'font-size': size, fill: color, 'font-family': 'PingFang SC, sans-serif', ...extra }, parent); n.textContent = text; return n;
  }
  function lineSvg(parent, x1, y1, x2, y2, color = '#c5c4bb', extra = {}) { return svg('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 2, ...extra }, parent); }
  function vector(key, x, y, value, scale, unit, color, label, visible) {
    const g = svg('g', { 'data-ch44': key, 'data-value': value, 'data-unit': unit, 'data-px-per-unit': scale, visibility: visible ? 'visible' : 'hidden' });
    const end = x + value * scale;
    lineSvg(g, x, y, end, y, color, { 'data-part': 'shaft', 'stroke-width': 4 });
    if (value !== 0) svg('polygon', { points: `${end},${y} ${end - 10},${y - 6} ${end - 10},${y + 6}`, fill: color, 'data-part': 'head' }, g);
    textSvg(g, `${label} ${format(value)} ${unit}`, x - 20, y - 16, 18, color, { 'data-part': 'label' });
    textSvg(g, `${format(scale)} px/(${unit})`, x - 20, y + 23, 15, '#53616b', { 'data-part': 'scale' });
  }
  function plot(kind, x0, yTop, width, height, xDomain, yDomain, curves, currentX, xLabel, yLabel) {
    const g = svg('g', { 'data-ch44': kind + '-plot', 'data-x-min': xDomain[0], 'data-x-max': xDomain[1], 'data-y-min': yDomain[0], 'data-y-max': yDomain[1], 'data-x-label': xLabel, 'data-y-label': yLabel });
    const bottom = yTop + height;
    const px = x => x0 + (x - xDomain[0]) * width / (xDomain[1] - xDomain[0]);
    const py = y => bottom - (y - yDomain[0]) * height / (yDomain[1] - yDomain[0]);
    lineSvg(g, x0, yTop, x0, bottom, '#6e777b'); lineSvg(g, x0, bottom, x0 + width, bottom, '#6e777b');
    if (yDomain[0] < 0) lineSvg(g, x0, py(0), x0 + width, py(0), '#aaa69d', { 'stroke-dasharray': '4 4' });
    if (xDomain[0] < 0) lineSvg(g, px(0), yTop, px(0), bottom, '#aaa69d', { 'stroke-dasharray': '4 4' });
    textSvg(g, yLabel, x0, yTop - 18, 20);
    textSvg(g, xLabel, x0 + width / 2 - 25, bottom + 44, 17);
    [[xDomain[0], x0], [xDomain[1], x0 + width]].forEach(([v, x]) => textSvg(g, format(v), x - 9, bottom + 22, 14, '#53616b'));
    [[yDomain[0], bottom], [yDomain[1], yTop]].forEach(([v, y]) => textSvg(g, format(v), x0 + 5, y - 4, 14, '#53616b'));
    curves.forEach(curve => {
      svg('path', { d: curve.points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x)},${py(y)}`).join(' '), fill: 'none', stroke: curve.color, 'stroke-width': 3, 'data-ch44': kind + '-line', 'data-quantity': curve.name }, g);
      if (currentX !== null && curve.value !== undefined) svg('circle', { cx: px(currentX), cy: py(curve.value), r: 5, fill: curve.color, 'data-ch44': kind + '-marker', 'data-quantity': curve.name, 'data-value': curve.value, 'data-axis-value': currentX }, g);
    });
    return g;
  }
  function energyBars(m, p) {
    const isA = mode === 'projection', scale = isA ? 4e8 : 8e13, zero = isA ? 470 : 150;
    const items = isA ? [['EpA_J', m.EpA_J, 'EpA'], ['EpB_J', m.EpB_J, 'EpB'], ['W_AB_J', m.W_AB_J, 'WAB']] : [['K_J', p.K_J, 'K'], ['Ep_J', p.Ep_J, 'Ep'], ['W_A_to_x_J', p.W_A_to_x_J, 'W']];
    const g = svg('g', { 'data-ch44': 'energy-bars', 'data-zero-x': zero, 'data-px-per-J': scale });
    textSvg(g, `势能 / 功${isA ? '' : ' / 动能'} · J（${format(scale)} px/J）`, 120, 733, 19);
    items.forEach(([key, value, label], i) => {
      const y = 752 + 27 * i, signedWidth = value * scale;
      textSvg(g, label, 120, y + 12, 16);
      lineSvg(g, 150, y + 5, 650, y + 5, '#dfdcd1'); lineSvg(g, zero, y - 2, zero, y + 15, '#6e777b');
      svg('rect', { x: zero + Math.min(0, signedWidth), y, width: Math.abs(signedWidth), height: 12, fill: ['#d1741a', '#2f6fd0', '#1f8a5f'][i], 'data-ch44': 'energy-bar', 'data-quantity': key, 'data-value': value, 'data-unit': 'J', 'data-px-per-J': scale }, g);
      textSvg(g, `${format(value)} J`, 685, y + 12, 17);
    });
  }
  function renderScience() {
    if (!science || !science.isConnected) return;
    const m = currentModel(), p = currentSample(), isA = mode === 'projection';
    science.replaceChildren();
    Object.entries({ mode, 'parameter-value': parameter, u: isA ? '' : u, 't-s': isA ? '' : p.t_s, 'view-only': viewOnly }).forEach(([key, value]) => science.setAttribute('data-' + key, value));
    svg('rect', { x: 100, y: 165, width: 900, height: 285, rx: 15, fill: '#f4f2e8', stroke: '#ddd8c9' });
    if (isA) {
      const xy = (x, y) => [335 + 400 * x, 390 - 400 * y];
      [-.4, -.2, 0, .2, .4].forEach(x => {
        const [sx] = xy(x, 0); lineSvg(science, sx, 205, sx, 414, '#a6bbd4', { 'stroke-dasharray': '4 5', 'data-ch44': 'equipotential', 'data-phi-V': 100 - 100 * x });
        lineSvg(science, sx, 386, sx, 395); textSvg(science, format(x), sx - 15, 433, 16);
      });
      lineSvg(science, 145, 390, 530, 390, '#6e777b'); lineSvg(science, 335, 414, 335, 195, '#6e777b');
      textSvg(science, 'x / m', 500, 411, 16); textSvg(science, 'y / m', 345, 207, 16);
      textSvg(science, '0.4', 344, 235, 16); textSvg(science, 'x、y 同尺度：400 px/m', 122, 188, 18);
      const A = xy(0, 0), B = xy(m.Bx_m, m.By_m);
      lineSvg(science, ...A, ...B, '#2f6fd0', { 'stroke-width': 3, 'stroke-dasharray': '6 4', 'data-ch44': 'endpoint-link', 'data-L-m': m.L_m });
      lineSvg(science, A[0], 407, B[0], 407, '#1f8a5f', { 'stroke-width': 4, 'data-ch44': 'projection', 'data-delta-x-m': m.delta_x_m });
      lineSvg(science, B[0], B[1], B[0], 407, '#1f8a5f', { 'stroke-dasharray': '3 5' });
      [['A', A, 0, 0], ['B', B, m.Bx_m, m.By_m]].forEach(([name, point, x, y]) => {
        svg('circle', { cx: point[0], cy: point[1], r: 7, fill: '#2f6fd0', 'data-endpoint': name, 'data-x-m': x, 'data-y-m': y });
        textSvg(science, name, point[0] + 9, point[1] - 9, 20);
      });
      vector('E', 700, 240, m.Ex_N_per_C, 1.4, 'N/C', '#c8402f', 'Eₓ =', showE);
      vector('F', 700, 330, m.Fx_N, 7e8, 'N', '#1f8a5f', 'Fₓ =', showF);
      textSvg(science, '固定端点推算 · 不表示粒子运动', 585, 405, 19, '#1f8a5f');
      plot('u-dx', 140, 520, 350, 145, [-.4, .4], [-40, 40], [{ name: 'U_AB_V', color: '#c8402f', points: [[-.4,-40],[.4,40]], value: m.U_AB_V }], m.delta_x_m, 'Δx / m', 'UAB / V');
      plot('phi-x', 610, 520, 350, 145, [-.4, .4], [60, 140], [{ name: 'phiB_V', color: '#2f6fd0', points: [[-.4,140],[.4,60]], value: m.phiB_V }], m.Bx_m, 'x / m', 'φ / V');
    } else {
      const x0 = 150, scale = 3600, plateB = x0 + m.d_m * scale;
      const field = svg('g', { 'data-ch44': 'field', visibility: showE ? 'visible' : 'hidden' });
      [248, 305, 362].forEach(y => {
        lineSvg(field, x0 + 12, y, plateB - 12, y, '#a6bbd4');
        svg('polygon', { points: `${plateB - 12},${y} ${plateB - 22},${y - 5} ${plateB - 22},${y + 5}`, fill: '#a6bbd4' }, field);
      });
      [['A', x0, 0, '+'], ['B', plateB, m.d_m, '−']].forEach(([name, x, position, sign]) => {
        svg('rect', { x: x - 4, y: 220, width: 8, height: 165, fill: name === 'A' ? '#c8402f' : '#2f6fd0', 'data-ch44': 'plate', 'data-endpoint': name, 'data-x-m': position, 'data-px-per-m': scale });
        textSvg(science, sign, x - 8, 211, 24); textSvg(science, name, x - 5, 409, 19);
      });
      lineSvg(science, x0, 426, x0 + .1 * scale, 426, '#6e777b');
      [0,.02,.04,.06,.08,.1].forEach(x => { lineSvg(science, x0 + x * scale, 421, x0 + x * scale, 431); textSvg(science, format(x), x0 + x * scale - 12, 448, 14); });
      textSvg(science, 'x / m · 固定 3600 px/m', 210, 477, 17);
      svg('circle', { cx: x0, cy: 305, r: 10, fill: 'none', stroke: '#d1741a', 'stroke-dasharray': '3 3', 'data-ch44': 'initial-point', 'data-x-m': 0 });
      svg('circle', { cx: x0 + p.x_m * scale, cy: 305, r: 9, fill: '#d1741a', stroke: '#fbfaf5', 'stroke-width': 2, 'data-ch44': 'point', 'data-x-m': p.x_m, 'data-y-m': 0 });
      textSvg(science, '正板旁由静止出发，仅到负板前一瞬', 120, 188, 20);
      vector('E', 720, 215, m.Ex_N_per_C, .016, 'N/C', '#c8402f', 'Eₓ =', showE);
      vector('F', 720, 280, m.Fx_N, 2e12, 'N', '#1f8a5f', 'Fₓ =', showF);
      vector('v', 720, 345, p.vx_m_per_s, 4, 'm/s', '#d1741a', 'vₓ =', showV);
      vector('a', 720, 410, p.ax_m_per_s2, .004, 'm/s²', '#c8402f', 'aₓ =', showA);
      textSvg(science, `科学 t=${format(p.t_s)} s / t_hit=${format(m.t_hit_s)} s`, 120, 507, 21, '#2f6fd0', { 'data-ch44': 'scientific-time', 'data-t-s': p.t_s, 'data-t-hit-s': m.t_hit_s });
      textSvg(science, '界面4秒慢放；u=t/t_hit 为回看比例', 585, 490, 18, '#53616b');
      const points = K.samples(m);
      plot('vt', 140, 553, 350, 112, [0, .005], [0, 40], [{ name: 'vx_m_per_s', color: '#d1741a', points: points.map(s => [s.t_s, s.vx_m_per_s]), value: p.vx_m_per_s }], p.t_s, '科学 t / s', 'vₓ / (m/s)');
      plot('phi-x', 610, 553, 350, 112, [0, .1], [0, 200], [{ name: 'phi_V', color: '#2f6fd0', points: [[0,200],[m.d_m,0]], value: p.phi_V }], p.x_m, 'x / m', 'φ / V');
    }
    energyBars(m, p);
    const eq = svg('g', { 'data-ch44': 'equations', visibility: showExplanation ? 'visible' : 'hidden' });
    textSvg(eq, isA ? 'W=qEₓΔx=qUAB；UAB=EₓΔx；ΔEp=−W' : 'x=½at²；v=at；W=qEₓx=K；K+Ep=qUAB', 120, 855, 21, '#1f8a5f');
    updateReadout();
  }
  function updateReadout() {
    const r = $44('ch44-readout'); if (!r) return;
    const m = currentModel(), p = currentSample(), isA = mode === 'projection';
    const lines = [isA ? `θ=${format(parameter)}°；Δx=${format(m.delta_x_m)} m；L=0.4 m` : `d=${format(parameter)} m；固定 UAB=200 V`, `φA=${format(m.phiA_V)} V；φB=${format(m.phiB_V)} V`, `UAB=${format(m.U_AB_V)} V；UBA=${format(m.U_BA_V)} V`, `Eₓ=${format(m.Ex_N_per_C)} N/C；Fₓ=${format(m.Fx_N)} N`];
    if (isA) lines.push(`UAB/L=${format(m.U_over_L_V_per_m)} V/m（连线方向分量）`, m.U_over_delta_x_V_per_m === null ? 'UAB/Δx：0/0，未定义；E、F仍非零' : `UAB/Δx=${format(m.U_over_delta_x_V_per_m)} V/m`, `EpA=${format(m.EpA_J)} J；EpB=${format(m.EpB_J)} J`, `WAB=${format(m.W_AB_J)} J；WBA=${format(m.W_BA_J)} J`, `ΔEp=${format(m.delta_Ep_AB_J)} J`, '静态端点推算：时间、速度、加速度和动能不适用。');
    else lines.push(`科学 t=${format(p.t_s)} s；t_hit=${format(m.t_hit_s)} s`, `回看比例 u=t/t_hit=${format(u)}；界面4秒慢放`, `x=${format(p.x_m)} m；vₓ=${format(p.vx_m_per_s)} m/s`, `aₓ=${format(p.ax_m_per_s2)} m/s²；y=vᵧ=aᵧ=0`, `φ(x)=${format(p.phi_V)} V；UA→x=${format(p.U_A_to_x_V)} V`, `K=${format(p.K_J)} J；Ep=${format(p.Ep_J)} J`, `WA→x=${format(p.W_A_to_x_J)} J；ΔEp=${format(p.delta_Ep_J)} J`, '到板前一瞬：不模拟碰撞或板外运动。');
    r.textContent = lines.join('\n');
    const val = $44('ch44-parameter-value'); if (val) val.textContent = format(parameter) + (isA ? ' °' : ' m');
    const seekInput = $44('ch44-u'); if (seekInput && !isA) seekInput.value = u;
  }
  function observeReady(which) {
    const target = which === 'A' ? 'projection' : 'acceleration';
    const done = session.trials.filter(t => t.mode === target && t.complete === true).map(t => t.parameter_value);
    return [...new Set(required[which])].every(value => done.includes(value)) && done.filter(value => value === (which === 'A' ? 90 : .04)).length >= 2;
  }
  function history() {
    const list = $44('ch44-history'); if (!list) return; list.replaceChildren();
    const done = session.trials.filter(t => t.mode === mode && t.complete === true), isA = mode === 'projection';
    const summary = el('p', `完整对照 ${done.length} 次；指定五值 + ${isA ? '90°' : '0.04 m'} 重复：${observeReady(letter()) ? '已留齐' : '尚待完成'}`, list); summary.id = 'ch44-comparison';
    done.forEach(t => {
      const m = K.model(t.mode, t.parameter_value);
      const row = el('p', isA ? `θ=${format(m.theta_deg)}°；Δx=${format(m.delta_x_m)} m；UAB=${format(m.U_AB_V)} V；WAB=${format(m.W_AB_J)} J` : `d=${format(m.d_m)} m；E=${format(m.Ex_N_per_C)} N/C；a=${format(800 / m.d_m)} m/s²；t_hit=${format(m.t_hit_s)} s；v_hit=${format(m.vx_hit_m_per_s)} m/s`, list, 'ch44-record'); row.dataset.trialId = t.id;
    });
    const next = $44('ch44-continue'); if (next && /-observe$/.test(beatId)) next.disabled = !observeReady(letter());
  }
  function controls() {
    const param = $44('ch44-parameter'); if (param) param.disabled = controlsLocked || !!active;
    const run = $44('ch44-run'); if (run) run.disabled = !!active;
    const pause = $44('ch44-pause'); if (pause) pause.disabled = !active || paused;
    const resume = $44('ch44-resume'); if (resume) resume.disabled = !active || !paused;
  }
  function pauseRun(reason) {
    if (!active || paused) return;
    paused = true; active.last = null; emit('pause', { reason }); persist('pause', { reason, trial_id: active.trial.id });
    controls(); feedback('本次对照已暂停。返回后请显式点击“恢复本次对照”。', false);
  }
  function cancel(reason) {
    if (!active) return;
    const trial = active.trial; trial.cancelled = true; trial.cancel_reason = reason; trial.ui_cancelled_iso = nowISO();
    active = null; paused = false; if (raf !== null) cancelAnimationFrame(raf); raf = null;
    persist('cancel', { reason, trial_id: trial.id }); emit('cancel', { reason, trial_id: trial.id }); controls();
  }
  function foreground() { return !document.hidden && $('help').hidden && $('cover').hidden; }
  function tickRun(now) {
    if (!active) return;
    if (!foreground() || !P.playing) pauseRun(document.hidden ? 'background' : 'player-pause-or-help');
    if (!paused) {
      if (active.last !== null) active.elapsed += Math.min(100, Math.max(0, now - active.last));
      active.last = now;
      const fraction = Math.min(1, active.elapsed / K.settings(mode).ui_duration_ms);
      if (mode === 'acceleration') u = fraction;
      renderScience();
      if (fraction === 1) {
        const trial = active.trial; trial.complete = true; trial.ui_completed_iso = nowISO(); trial.samples = K.samples(currentModel());
        active = null; paused = false; raf = null; viewOnly = false; controls(); history(); persist('trial-complete', { trial_id: trial.id }); emit('trial', JSON.parse(JSON.stringify(trial))); feedback('本次完整对照已保存，重复对照也会保留。', true); return;
      }
    }
    raf = requestAnimationFrame(tickRun);
  }
  function startRun() {
    if (active || !/-observe$/.test(beatId) || !foreground()) return;
    const trial = { id: session.sessionId + '-t' + (session.trials.length + 1), mode, parameter_value: parameter, complete: false, ui_started_iso: nowISO(), ui_completed_iso: '' };
    session.trials.push(trial); active = { trial, elapsed: 0, last: null }; paused = false; viewOnly = false; u = mode === 'projection' ? null : 0;
    setPlaying(true); controls(); renderScience(); persist('trial-start', { trial_id: trial.id }); raf = requestAnimationFrame(tickRun);
  }
  function continueButton(enabled = true, mark = true) {
    const b = button('ch44-continue', '继续', () => {
      if (b.disabled) return;
      if (mark) { session.complete[beatId] = true; persist('gate-complete', { gate: beatId }); }
      const done = currentDone; teardown('continue'); if (done) done();
    }, actions()); b.className = 'ch44-primary'; b.disabled = !enabled; return b;
  }
  function download(name, value, mime) {
    const url = URL.createObjectURL(new Blob([value], { type: mime })), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function makeToolbar() {
    if ($44('ch44-toolbar')) return;
    const bar = el('div', undefined, $('ui')); bar.id = 'ch44-toolbar';
    const box = input('ch44-teacher', '教师跳转', 'checkbox', bar); box.checked = teacherBypass; box.title = '只跳转，不代完成';
    box.onchange = () => { teacherBypass = box.checked; persist('teacher-navigation', { enabled: teacherBypass }); };
    button('ch44-export-csv', '保存 CSV', () => download('ch44-raw.csv', K.toCSV(session.trials, JSON.stringify({ complete: session.complete, learning: session.learning })), 'text/csv;charset=utf-8'), bar);
    button('ch44-export-json', '保存记录', () => download('ch44-session.json', JSON.stringify(snapshot(), null, 2), 'application/json'), bar);
  }
  function teardown(reason) {
    cancel(reason); if (timer !== null) clearInterval(timer); timer = null;
    host?.remove(); host = null; $44('ch44-toolbar')?.remove(); currentDone = null;
  }
  function beginPanel(kind, done) {
    teardown('leave-beat'); beatId = kind; currentDone = done;
    if (kind.startsWith('a-')) mode = 'projection'; else if (kind.startsWith('b-')) mode = 'acceleration';
    parameter = values[mode]; u = mode === 'projection' ? null : 0; viewOnly = true;
    host = el('section', undefined, $('ui')); host.id = 'ch44-panel'; host.dataset.beat = kind; host.setAttribute('aria-label', '电势差与电场强度探究任务');
    makeToolbar(); P.cleanup.push(() => teardown('leave-beat'));
  }
  const fixedText = {
    A: ['唯一可变：θ=0°至180°，17值，间隔11.25°，默认45°。', 'Eₓ=+100 N/C，Eᵧ=0；q=+2×10⁻⁹ C；A=(0,0) m，连线长度L=0.4 m固定。', '给定φ(x)=100−100x V，电势参考x₀=1 m；B=(0.4cosθ,0.4sinθ) m。', '这里仅对给定端点推算电势和电功。2秒只是界面确认，不表示粒子沿斜线运动或达到平衡的时间。'],
    B: ['唯一可变：板距d=0.020至0.100 m，17值，间隔0.005 m，默认0.040 m。', '理想电压源维持UAB=+200 V；不是断电后保持电荷量的电容器。q=+8×10⁻¹⁵ C，m=2×10⁻¹⁵ kg。', '从正板旁A的x=0⁺静止出发，负板B在x=d，y=0；理想真空匀强场，忽略边缘和空间电荷，仅静电力做功。', 'g取10 m/s²；mg=2×10⁻¹⁴ N，最小电场力1.6×10⁻¹¹ N，为重力800倍，忽略重力。', '只计算到负板前一瞬，不模拟撞板、反弹或板外运动。4秒界面慢放与科学飞行时间分开显示。']
  };
  function prediction(which) {
    el('h2', which + ' · 先独立预测');
    el('p', which === 'A' ? '同一E和同一连线长度，转动连线后，U/L总等于E且U总为正吗？' : '电压不变，板距增大，粒子加速路程变长，到板前末速会更大吗？');
    el('p', '独立思考至少30秒，选择判断并写原理由。允许出错，首条提交会永久保留。', host, 'ch44-note');
    const clock = el('p', '独立思考 0 / 30 秒', host, 'ch44-clock'); clock.id = 'ch44-countdown';
    const label = el('label', '你的判断'); label.htmlFor = 'ch44-predict-choice';
    const choice = el('select'); choice.id = 'ch44-predict-choice';
    ['请选择', '会 / 是', '不会 / 否', '暂不能判断'].forEach((text, i) => { const o = el('option', text, choice); o.value = i ? String(i) : ''; });
    const reason = input('ch44-predict-reason', '首次原理由', 'textarea');
    const original = el('p', '', host, 'ch44-record'); original.id = 'ch44-prediction-original'; statusArea();
    const save = button('ch44-predict-save', '保存首次预测', () => {
      if (session.learning.predictions[which]) return;
      if (predictionElapsed < 30000 || !choice.value || !reason.value.trim()) { feedback('请完成30秒思考，选择判断并写下理由。', false); return; }
      session.learning.predictions[which] = { choice: choice.value, reason: reason.value, elapsed_ms: predictionElapsed, ui_iso: nowISO(), causalVerified: false };
      persist('prediction-first', { which }); showSaved();
    }, actions()); save.disabled = true;
    const thinkActions = actions();
    button('ch44-pause', '暂停独立思考', () => { predictionPaused = true; setPlaying(false); }, thinkActions);
    button('ch44-resume', '恢复独立思考', () => { if (foreground()) { predictionPaused = false; predictionLast = performance.now(); setPlaying(true); } }, thinkActions);
    const next = continueButton(!!session.learning.predictions[which]);
    function showSaved() {
      const first = session.learning.predictions[which]; if (!first) return;
      choice.value = first.choice; reason.value = first.reason; choice.disabled = reason.disabled = save.disabled = true; next.disabled = false;
      original.textContent = '首次判断：' + choice.options[choice.selectedIndex].text + '；原理由：' + first.reason;
      clock.textContent = '首次预测已保存；观察后再重建理由。'; feedback('保存表达，不自动判定因果解释正确。', true);
    }
    predictionElapsed = 0; predictionLast = performance.now(); predictionPaused = false;
    timer = setInterval(() => {
      const now = performance.now();
      if (!foreground() || !P.playing) predictionPaused = true;
      if (!predictionPaused) predictionElapsed += Math.min(500, Math.max(0, now - predictionLast));
      predictionLast = now;
      if (!session.learning.predictions[which]) { clock.textContent = `独立思考 ${Math.min(30, Math.floor(predictionElapsed / 1000))} / 30 秒${predictionPaused ? '（已暂停，请显式恢复）' : ''}`; save.disabled = predictionElapsed < 30000; }
    }, 100);
    showSaved();
  }
  function fixed(which) {
    el('h2', which + ' · 固定条件与唯一参数'); fixedText[which].forEach(text => el('p', text));
    const ack = input('ch44-fixed-ack', '我已逐项辨认固定条件与可变参数', 'checkbox');
    const next = continueButton(!!session.complete[beatId]); ack.checked = !!session.complete[beatId]; ack.onchange = () => { next.disabled = !ack.checked; };
  }
  function observation(which) {
    el('h2', which + ' · 完整与重复对照');
    el('p', which === 'A' ? '做0°、45°、90°、135°、180°五组完整对照，再完整重复90°。' : '做0.02、0.04、0.06、0.08、0.10 m五组完整对照，再完整重复0.04 m。');
    el('p', '拖动参数只预览；开始完整对照才留证。离拍、复位或回看会取消未完成的一次。', host, 'ch44-note');
    const range = input('ch44-parameter', which === 'A' ? '连线夹角 θ / °' : '板距 d / m', 'range');
    const cfg = K.settings(mode); Object.assign(range, { min: cfg.min, max: cfg.max, step: cfg.step, value: parameter });
    const out = el('output', ''); out.id = 'ch44-parameter-value'; out.htmlFor = range.id;
    range.oninput = () => {
      if (active || controlsLocked) return;
      const index = Math.round((Number(range.value) - cfg.min) / cfg.step);
      parameter = cfg.values[index]; values[mode] = parameter; u = mode === 'projection' ? null : 0; viewOnly = true; renderScience();
    };
    const lock = input('ch44-lock', '锁定当前参数', 'checkbox'); lock.checked = controlsLocked; lock.onchange = () => { controlsLocked = lock.checked; controls(); };
    const toggles = el('div', undefined, host, 'ch44-toggles');
    [['e', 'E：场强 / N/C'], ['f', 'F：力 / N'], ...(which === 'B' ? [['v', 'v：速度 / (m/s)'], ['a', 'a：加速度 / (m/s²)']] : [])].forEach(([key, label]) => {
      const box = input('ch44-show-' + key, label, 'checkbox', toggles);
      box.checked = ({ e: showE, f: showF, v: showV, a: showA })[key];
      box.onchange = () => { if (key === 'e') showE = box.checked; else if (key === 'f') showF = box.checked; else if (key === 'v') showV = box.checked; else showA = box.checked; renderScience(); };
    });
    const acts = actions(); button('ch44-run', '开始完整对照', startRun, acts);
    button('ch44-pause', '暂停', () => pauseRun('explicit-pause'), acts);
    button('ch44-resume', '恢复本次对照', () => { if (!active || !paused || !foreground()) return; paused = false; active.last = null; setPlaying(true); persist('resume', { trial_id: active.trial.id }); controls(); }, acts);
    button('ch44-reset', '复位预览', () => { cancel('reset'); if (!controlsLocked) parameter = cfg.default; values[mode] = parameter; u = mode === 'projection' ? null : 0; viewOnly = true; range.value = parameter; renderScience(); history(); }, acts);
    const seekInput = input('ch44-u', '回看比例 u=t/t_hit（只查看，不新增对照）', 'range'); Object.assign(seekInput, { min: 0, max: 1, step: .0125, value: 0, disabled: which === 'A' });
    seekInput.oninput = () => { if (mode !== 'acceleration') return; cancel('view-seek'); u = Math.max(0, Math.min(1, Number(seekInput.value))); viewOnly = true; renderScience(); };
    const readout = el('div'); readout.id = 'ch44-readout'; readout.setAttribute('aria-live', 'off');
    const explain = input('ch44-show-explanation', '显示关系式与条件', 'checkbox'); explain.checked = showExplanation;
    const exp = el('p', which === 'A' ? '匀强场：W=qEₓΔx=qUAB（q≠0可约去）；Δx=Lcosθ。U/Δx只有Δx≠0时定义。交换端点使投影、U、W变号，不改变场方向。' : '初始静止、仅静电力功：qUAB=ΔK；x=½at²，v=at。固定U时E、F、a随1/d变，t_hit=2d/v_hit。非匀强场不能由端点U/d认定局部E或飞行时间。', host, 'ch44-note'); exp.hidden = !showExplanation;
    explain.onchange = () => { showExplanation = explain.checked; exp.hidden = !showExplanation; renderScience(); };
    const hist = el('div'); hist.id = 'ch44-history'; statusArea(); continueButton(observeReady(which));
    renderScience(); controls(); history();
  }
  const rebuildQuestions = {
    A: ['同L却有不同U，凭什么排除总长度决定电势差？请用带符号Δx、90°时0/0未定义而E、F非零来解释，说明不是电场变了。', '135°和180°时U为负，E却仍沿+x，为何不矛盾？用W=qEₓΔx=qU说明正负标量、端点顺序与场方向，写出匀强及q≠0的推导约束。'],
    B: ['借五组d与0.04 m重复对照，为什么E、F、a减小而到板前末速不变？用qU=ΔK及初始静止、仅静电力功解释，不能只看加速路程。', '同末速为什么科学飞行时间不同？用v-t斜率和面积、t_hit=2d/v_hit交叉论证。若换非匀强场或有其他力做功，哪些结论还能用？分清4秒慢放与科学t。']
  };
  function rebuild(which, index) {
    el('h2', `${which} · 重建理由 ${index + 1}`); el('p', rebuildQuestions[which][index]);
    const first = session.learning.predictions[which];
    const original = el('p', first ? '你的首次原理由：' + first.reason : '尚无首次预测；教师跳转未代填。', host, 'ch44-record'); original.id = 'ch44-prediction-original';
    const answer = input('ch44-rebuild-reason', '用完整与重复对照支持你的解释', 'textarea'); statusArea();
    const previous = session.learning.rebuild[which][index]; if (previous) { answer.value = previous.reason; answer.disabled = true; }
    const next = continueButton(!!previous);
    button('ch44-rebuild-save', '保存本条重构', () => {
      if (!answer.value.trim()) { feedback('请写下依据与理由。', false); return; }
      if (!session.learning.rebuild[which][index]) session.learning.rebuild[which][index] = { reason: answer.value, ui_iso: nowISO(), causalVerified: false };
      persist('rebuild-saved', { which, index }); next.disabled = false; answer.disabled = true; feedback('表达已保存；因果解释是否成立，仍须教师与同伴核对。', true);
    }, actions());
  }
  function strictNumber(raw) {
    const s = raw.trim().replace(/−/g, '-');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null;
  }
  function transfer(which) {
    el('h2', which + ' · 新条件双数值迁移');
    el('p', which === 'A' ? '新匀强场Eₓ=+150 N/C，L=0.6 m，θ=120°，cos120°=−0.5。求带符号Δx与UAB。' : '理想电压源改为固定UAB=+50 V，d=0.05 m，q=8×10⁻¹⁵ C、m=2×10⁻¹⁵ kg，初始静止、仅静电力功。求E与到板前末速。');
    const a = input('ch44-transfer-first', which === 'A' ? 'Δx 的数值 / m' : 'E 的数值 / N/C');
    const b = input('ch44-transfer-second', which === 'A' ? 'UAB 的数值 / V' : 'v_hit 的数值 / m/s');
    const reason = input('ch44-transfer-reason', which === 'A' ? '解释投影正负与场方向' : '说明能量关系与适用条件', 'textarea'); statusArea();
    const record = session.learning.transfers[which], next = continueButton(!!record.accepted);
    const count = el('p', `已保存 ${record.attempts.length} 次尝试，错误尝试也保留。`, host, 'ch44-note'); count.id = 'ch44-transfer-attempt-count';
    button('ch44-transfer-check', '检查两数值并保存尝试', () => {
      const av = strictNumber(a.value), bv = strictNumber(b.value), target = which === 'A' ? [-.3, -45] : [1000, 20];
      const numberOK = av !== null && bv !== null && Math.abs(av - target[0]) <= Math.max(1e-14, 1e-12 * Math.abs(target[0])) && Math.abs(bv - target[1]) <= Math.max(1e-14, 1e-12 * Math.abs(target[1]));
      const attempt = { first_raw: a.value, second_raw: b.value, first_value: av, second_value: bv, first_unit: which === 'A' ? 'm' : 'N/C', second_unit: which === 'A' ? 'V' : 'm/s', reason: reason.value, numberOK, reasonPresent: !!reason.value.trim(), causalVerified: false, ui_iso: nowISO() };
      record.attempts.push(attempt); if (numberOK && attempt.reasonPresent && !record.accepted) record.accepted = attempt;
      persist('transfer-attempt', { which, attempt }); next.disabled = !record.accepted;
      count.textContent = `已保存 ${record.attempts.length} 次尝试，错误尝试也保留。`;
      feedback(numberOK && attempt.reasonPresent ? '两数值相符，解释已保存待讨论；此处不认证因果理解。' : !attempt.reasonPresent ? '请补充非空理由；当前尝试已保留。' : '数值尚不相符。请检查投影的正负、单位与能量条件。尝试已保留。', numberOK && attempt.reasonPresent);
    }, actions());
    if (record.accepted) { a.value = record.accepted.first_raw; b.value = record.accepted.second_raw; reason.value = record.accepted.reason; }
  }
  function paperDownload(which) {
    const a = document.createElement('a'); a.href = 'paper-tasks.md'; a.download = 'ch44-paper-tasks.md'; a.click();
    if (which) session.learning.paper[which] = { ...session.learning.paper[which], downloaded: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() };
    persist('paper-download', { which: which || 'both', completionVerified: false });
  }
  function blankDownload() {
    const link = document.createElement('a');
    link.href = link.download = 'observation-blank.csv';
    link.click();
  }
  function paper(which) {
    el('h2', which + ' · 同节离屏纸笔10分钟');
    el('p', '请暂停屏幕，在同一节课完成画图、条件说明、带符号计算与反例解释。A、B各10分钟，合计额外20分钟，由教师核验。');
    el('p', '下载或领取只记录任务已领取，不能证明作答或完成。', host, 'ch44-warning');
    button('ch44-paper-download', '下载纸笔任务', () => paperDownload(which), actions());
    button('ch44-blank-download', '下载手填表 CSV', blankDownload, actions());
    const next = continueButton(!!session.learning.paper[which]?.acknowledged);
    button('ch44-paper-ack', '已领取（仍待教师核验）', () => {
      session.learning.paper[which] = { ...session.learning.paper[which], acknowledged: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() };
      persist('paper-acknowledged', { which, completionVerified: false }); next.disabled = false;
    }, actions());
  }
  function readonly(kind) {
    el('h2', kind === 'nonuniform' ? '只读 · 端点平均不等于处处局部场' : '只读 · 条件与单位');
    const rows = kind === 'nonuniform' ? [
      '给定0≤x≤1 m：Eₓ(x)=100+100x N/C；φ(x)=150−100x−50x² V。',
      'A在0，B在1 m：UAB=150 V。E(0)=100，E(0.5)=150，E(1)=200 N/C。',
      'E-x梯形面积=100×1+½×100×1=150 V。端点U/1 m=150 V/m，只是空间平均场强。',
      '仅静电力功、同初始能量且同qU时，末速仍由能量关系决定；局部F、a及飞行时间不能只用端点平均场强决定。',
      '只读手算反例，不模拟非匀强加速，不改变A或B参数，也不新增对照或CSV。'
    ] : [
      'UAB=EₓΔx只用于匀强场；Δx带符号。仅Δx≠0时才能求UAB/Δx，90°的0/0未定义。',
      '沿场方向电势降低；交换端点使U与投影变号，不使电场反向。1 V/m=1 N/C。',
      '只有相邻等势线的Δφ相同，才可凭疏密比较场强；非等Δφ不能直接比。',
      'B为理想电压源固定电压，初始静止、真空、仅静电力功，忽略重力、边缘和空间电荷；不能换成断电定Q模型。',
      '末端是到负板前一瞬，v仍为40 m/s，不是撞板后速度；科学t与4秒慢放时钟分开。',
      '若有其他力做功，ΔK应计入所有功；非匀强场的局部E不能由端点U/d确定。'
    ]; rows.forEach(text => el('p', text)); continueButton(true, false);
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
    const p = panel(0); p.id = 'ch44-canvas'; p.setAttribute('data-beat', kind);
    textSvg(p, heading, 100, 112, 34);
    lineSvg(p, 1020, 145, 1020, 815, '#d8d4c8', { 'stroke-dasharray': '6 7' });
    lines.forEach((text, i) => textSvg(p, text, 130, 265 + i * 72, i === 0 ? 28 : 24, i === 0 ? '#2f6fd0' : '#53616b'));
    return p;
  }
  function draw(kind) {
    const target = kind.startsWith('b-') ? 'acceleration' : kind.startsWith('a-') ? 'projection' : mode;
    const neutral = /-(predict|fixed|transfer|paper)$/.test(kind);
    const heading = kind.startsWith('a-') ? 'A · 固定端点与带符号投影' : kind.startsWith('b-') ? 'B · 固定电压与板间加速' : kind === 'nonuniform' ? '非匀强电场：局部与端点平均' : '模型边界与等势线疏密';
    const lines = neutral ? ['先保存独立判断，再观察与解释', target === 'projection' ? '固定场强、连线长度和电荷量' : '固定电压、电荷量和质量', target === 'projection' ? '只改变连线夹角；不表示粒子运动' : '只改变板距；分清两种时钟', '屏幕探究15—20分钟', '同节离屏纸笔A10+B10分钟，教师核验'] : [];
    const p = neutralCanvas(kind, heading, lines);
    if (!neutral && !['nonuniform', 'conditions'].includes(kind)) {
      mode = target; parameter = values[mode]; u = mode === 'projection' ? null : 0;
      science = svg('g', { 'data-ch44': 'science' }, p); renderScience();
    } else science = null;
    if (kind === 'nonuniform') {
      science = svg('g', { 'data-ch44': 'nonuniform' }, p);
      const g = plot('nonuniform-E-x', 180, 280, 650, 310, [0,1], [0,200], [{ name: 'Ex_N_per_C', color: '#c8402f', points: [[0,100],[1,200]] }], null, 'x / m', 'Eₓ / (N/C)');
      svg('polygon', { points: '180,590 180,435 830,280 830,590', fill: '#c8402f', opacity: .12 }, g);
      textSvg(science, '面积：100×1 + ½×100×1 = 150 V', 190, 690, 27, '#1f8a5f');
      textSvg(science, '平均150 V/m；局部从100变到200 N/C', 150, 760, 25); science = null;
    }
    if (kind === 'conditions') {
      const g = svg('g', { 'data-ch44': 'equal-potential-spacing' }, p);
      [['等Δφ=20 V，间距0.2 m', 170, 95, 'E=100 N/C'], ['等Δφ=20 V，间距0.1 m', 600, 48, 'E=200 N/C']].forEach(([title, x, gap, label]) => {
        [0,1,2,3].forEach(i => lineSvg(g, x + gap * i, 300, x + gap * i, 550, '#2f6fd0'));
        textSvg(g, title, x - 20, 240, 22); textSvg(g, label, x, 610, 24, '#c8402f');
      });
      textSvg(g, '同相邻Δφ才可直比疏密；Δφ不同，不能只看间距', 120, 735, 25, '#1f8a5f');
    }
  }
  function media(kind, marks) {
    if (kind === 'final1') { const p = panel(0); p.id = 'ch44-canvas'; p.setAttribute('data-beat', kind); science = null; beatId = kind; return; }
    const entries = {
      intro: ['先判断，再做两组对照', ['转动同长连线，你预期会怎样？', '只改板距，记录会怎样？', '先保留判断和理由，再完整观察', '同节还需A10+B10分钟离屏纸笔']],
      formula: ['由电功推导带符号投影关系', ['匀强场：WAB=qEₓΔx=qUAB', 'q≠0：UAB=EₓΔx', 'Δx=Lcosθ，带符号', 'Δx不是任意路径长度']],
      direction: ['场方向、端点顺序与零投影', ['E沿+x，沿场方向电势降低', '交换端点：Δx、U、W变号', 'Δx≠0才可用Eₓ=UAB/Δx', '90°：0/0未定义，E、F仍非零']],
      projection: ['总长不变，带符号投影会改变', ['Δx=Lcosθ；UAB=EₓLcosθ', '90°投影为零；135°、180°为负', 'UAB/L只是连线方向分量', '负功是标量的正负，不表示场反向']],
      unit: ['两种场强单位与加速条件', ['1 V/m = 1 N/C', '固定U：E、F、a随1/d变，t_hit随d变', '初始静止、仅电功：qUAB=ΔK', '同qU与初能可定末速，不能定全部过程']],
      q1: ['快速检查 · 条件与单位', ['题目给定匀强电场与沿场距离', '电压用V，距离用m，场强用V/m', '请在题卡中独立列式作答']],
      q2: ['快速检查 · 先判断几何条件', ['请依据题目给定条件判断', '在题卡中选择并说明依据']],
      methodcard: ['例题精讲', LESSON23.workedExample],
      review: ['本课速查', ['UAB=EₓΔx（匀强场）', 'Δx是带符号投影', '沿场方向，电势降低', '1 N/C=1 V/m']],
      wrap: ['保留证据，带走四点', ['① 匀强场：UAB=EₓΔx', '② 距离取带符号的场向投影', '③ 沿场方向电势降低', '④ N/C与V/m等价']],
      finish: ['屏幕探究结束 · 纸笔待教师核验', ['保存预测、完整与重复的对照', '保留重构理由和全部迁移尝试', '同节离屏纸笔A10+B10分钟', '领取与下载不能代替完成核验']]
    };
    const [heading, rows] = entries[kind], p = neutralCanvas(kind, heading, []); science = null;
    const map = { intro: ['title'], formula: ['go','force'], direction: ['go','combine'], projection: ['go','force'], unit: ['go','combine'], methodcard: ['s1','s2','s3','s4'], review: ['r1','r2','r3','r4'], wrap: ['w1','w2','w3','w4'] };
    rows.forEach((text, i) => {
      const g = svg('g', {}, p); textSvg(g, text, 130, 265 + i * 100, 27, ['#2f6fd0','#c8402f','#1f8a5f','#53616b'][i % 4]);
      if (map[kind]?.[i]) { put(g, { o: 0 }); show(g, marks(map[kind][i])); }
    });
    beatId = kind; makeToolbar(); P.cleanup.push(() => teardown('leave-media'));
  }
  function finish(done) {
    beginPanel('finish', done); el('h2', '屏幕探究结束');
    el('p', '同节离屏纸笔A、B各10分钟，待教师核验。点击、领取与下载均不代表完成。');
    el('p', '保存首次预测、完整与重复对照、重构理由和全部迁移尝试。本机记录不是全班在线统计。', host, 'ch44-note');
    el('p', `已保存完整对照 ${session.trials.filter(t => t.complete === true).length} 次；纸笔仍待教师核验。`);
    button('ch44-paper-download', '下载纸笔任务', () => paperDownload(null), actions());
    button('ch44-blank-download', '下载手填表 CSV', blankDownload, actions());
    button('ch44-finish-review', '回看本课对照', () => { hideCover(); seek(3, false); }, actions());
    // Keep the last ask open: paper receipt never awards whole-lesson completion.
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
    if (document.hidden) { pauseRun('background'); predictionPaused = true; predictionLast = performance.now(); setPlaying(false); }
  });
  document.addEventListener('click', event => {
    if (event.target.closest('#bPlay,#bHelp')) { pauseRun('player-control'); predictionPaused = true; }
  }, true);
  document.addEventListener('keydown', event => {
    if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    if (event.key === ' ' || event.key === '?') { pauseRun('player-keyboard'); predictionPaused = true; }
  }, true);
  root.addEventListener('pagehide', () => cancel('pagehide'));
  root.Ch44UI = Object.freeze({ open, draw, media, finish, snapshot, cancel, guard });
})(typeof window === 'object' ? window : globalThis);
// CH44_UI_APPEND_END
