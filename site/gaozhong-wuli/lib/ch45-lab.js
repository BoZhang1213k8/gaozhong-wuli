// CH45_KERNEL_BEGIN
(function (root) {
  'use strict';
  const identities = new WeakSet();
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze); Object.freeze(value);
    }
    return value;
  }
  const values = freeze(Array.from({ length: 17 }, (_, index) => (index + 4) / 2000));
  const required = freeze([.002, .004, .006, .008, .010, .004]);
  const configurations = freeze({
    connected: { mode: 'connected', parameter: 'd_m', values, default_value: .004, required, ui_duration_ms: 2000, sample_count: 1, scan_kind: 'static-equilibrium-endpoint', fixed_quantity: 'U_V', fixed_value: 200 },
    isolated: { mode: 'isolated', parameter: 'd_m', values, default_value: .004, required, ui_duration_ms: 2000, sample_count: 1, scan_kind: 'static-equilibrium-endpoint', fixed_quantity: 'Q_C', fixed_value: 8.85e-9 }
  });
  function settings(mode) {
    if (arguments.length !== 1) throw new TypeError('settings requires exactly 1 argument');
    if (typeof mode !== 'string' || !Object.prototype.hasOwnProperty.call(configurations, mode)) throw new TypeError('Unknown mode');
    return configurations[mode];
  }
  function model(mode, d) {
    if (arguments.length !== 2) throw new TypeError('model requires exactly 2 arguments');
    const cfg = settings(mode);
    if (typeof d !== 'number' || !Number.isFinite(d) || !cfg.values.includes(d)) throw new RangeError('d must be one of the 17 discrete SI values');
    const epsilon0 = 8.85e-12, S = .020, d0 = .004, U0 = 200;
    const C0 = 4.425e-11, Q0 = 8.85e-9, E0 = 50000, energy0 = 8.85e-7;
    const connected = mode === 'connected', reference = d === d0;
    const C = reference ? C0 : epsilon0 * S / d;
    const Q = connected ? (reference ? Q0 : C * U0) : Q0;
    const U = connected ? U0 : (reference ? U0 : Q0 / C);
    const E = connected ? (reference ? E0 : U0 / d) : E0;
    const energy = reference ? energy0 : connected ? .5 * C * U0 * U0 : Q0 * Q0 / (2 * C);
    const delta = reference ? 0 : energy - energy0;
    const sourceWork = connected && !reference ? U0 * (Q - Q0) : 0;
    const externalWork = reference ? 0 : delta - sourceWork;
    const attraction = .5 * epsilon0 * S * E * E;
    const m = freeze({
      mode, d_m: d, S_m2: S, epsilon0_F_per_m: epsilon0, epsilon_r: 1,
      d0_m: d0, U0_V: U0, C0_F: C0, Q0_C: Q0,
      C_F: C, Q_C: Q, Q_positive_C: Q, Q_negative_C: -Q, Q_net_C: 0,
      U_V: U, Ex_N_per_C: E, phi_left_V: U, phi_right_V: 0,
      field_energy_J: energy, field_energy0_J: energy0, delta_energy_J: delta,
      W_source_J: sourceWork, W_external_J: externalWork,
      plate_attraction_N: attraction, F_left_x_N: attraction, F_right_x_N: -attraction,
      inverse_d_per_m: 1 / d, C_over_C0: reference ? 1 : C / C0,
      Q_over_Q0: reference ? 1 : Q / Q0, U_over_U0: reference ? 1 : U / U0,
      Ex_over_E0: reference ? 1 : E / E0, field_energy_over_energy0: reference ? 1 : energy / energy0
    });
    identities.add(m); return m;
  }
  function sample(m) {
    if (arguments.length !== 1) throw new TypeError('sample requires exactly 1 argument');
    if (!m || !identities.has(m)) throw new TypeError('Use the original model returned by model()');
    return freeze({ ...m, plate_left_x_m: 0, plate_right_x_m: m.d_m,
      t_s: null, x_m: null, y_m: null, vx_m_per_s: null, vy_m_per_s: null,
      ax_m_per_s2: null, ay_m_per_s2: null, K_J: null, current_A: null });
  }
  function samples(m) {
    if (arguments.length !== 1) throw new TypeError('samples requires exactly 1 argument');
    return freeze([sample(m)]);
  }
  const COLUMNS = freeze(["trial_id", "sequence", "complete", "sample_index", "ui_started_iso", "ui_completed_iso", "prediction_choice", "prediction_reason", "science_applicability", "summary_scope", "learning_summary", "mode", "d_m", "S_m2", "epsilon0_F_per_m", "epsilon_r", "d0_m", "U0_V", "C0_F", "Q0_C", "C_F", "Q_C", "Q_positive_C", "Q_negative_C", "Q_net_C", "U_V", "Ex_N_per_C", "phi_left_V", "phi_right_V", "field_energy_J", "field_energy0_J", "delta_energy_J", "W_source_J", "W_external_J", "plate_attraction_N", "F_left_x_N", "F_right_x_N", "inverse_d_per_m", "C_over_C0", "Q_over_Q0", "U_over_U0", "Ex_over_E0", "field_energy_over_energy0", "plate_left_x_m", "plate_right_x_m", "t_s", "x_m", "y_m", "vx_m_per_s", "vy_m_per_s", "ax_m_per_s2", "ay_m_per_s2", "K_J", "current_A"]);
  function primitiveText(value, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string') throw new TypeError('Teaching text must be a primitive string');
    return value;
  }
  function cell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    let text = String(value);
    // Preserve original text in JSON; shield spreadsheet formulas in text cells only.
    if (/^[\s\p{Cc}\p{Cf}=+\-@−﹣－]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function toCSV(trials, sessionSummaryPrimitiveString) {
    if (arguments.length !== 2) throw new TypeError('toCSV requires exactly 2 arguments');
    if (!Array.isArray(trials)) throw new TypeError('Trials must be an array');
    if (typeof sessionSummaryPrimitiveString !== 'string') throw new TypeError('Summary must be a primitive string');
    const lines = [COLUMNS.map(cell).join(',')];
    trials.forEach((trial, index) => {
      if (!trial || trial.complete !== true) return;
      const m = model(trial.mode, trial.parameter_value);
      const sequence = trial.sequence === undefined ? index + 1 : trial.sequence;
      if (!Number.isSafeInteger(sequence) || sequence < 1) throw new RangeError('sequence must be a positive safe integer');
      const row = {
        ...sample(m), trial_id: primitiveText(trial.id, String(index + 1)), sequence,
        complete: true, sample_index: 0,
        ui_started_iso: primitiveText(trial.ui_started_iso, ''), ui_completed_iso: primitiveText(trial.ui_completed_iso, ''),
        prediction_choice: primitiveText(trial.prediction_choice, ''), prediction_reason: primitiveText(trial.prediction_reason, ''),
        science_applicability: 'static endpoint; t/x/y/v/a/K/current not applicable; no transient model',
        summary_scope: 'latest-session-summary; not contemporaneous per trial', learning_summary: sessionSummaryPrimitiveString
      };
      lines.push(COLUMNS.map(key => cell(row[key])).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }
  const api = freeze({ model, settings, sample, samples, toCSV });
  root.Ch45Lab = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
// CH45_KERNEL_END

// CH45_UI_APPEND_BEGIN
(function (root) {
  'use strict';
  if (typeof document !== 'object') return;
  const K = root.Ch45Lab, NS = 'http://www.w3.org/2000/svg';
  const STORAGE = 'gaozhong-wuli:ch45:inquiry:v1';
  const required = { A: [.002, .004, .006, .008, .010, .004], B: [.002, .004, .006, .008, .010, .004] };
  const session = { schema: 1, sessionId: 'ch45-' + Date.now(), complete: {}, learning: { predictions: {}, rebuild: { A: [], B: [] }, transfers: { A: { attempts: [], accepted: null }, B: { attempts: [], accepted: null } }, paper: {} }, trials: [], events: [] };
  let storageAvailable = true;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (stored && stored.schema === 1 && typeof stored.sessionId === 'string' && stored.learning?.predictions && stored.learning?.rebuild?.A && stored.learning?.rebuild?.B && stored.learning?.transfers?.A && stored.learning?.transfers?.B && stored.learning?.paper && stored.complete && Array.isArray(stored.trials) && Array.isArray(stored.events)) {
      ['sessionId', 'learning', 'complete', 'trials', 'events'].forEach(key => { session[key] = stored[key]; });
    }
  } catch (error) { storageAvailable = false; }
  session.trials.filter(t => t.complete !== true && !t.cancelled).forEach(t => { t.cancelled = true; t.cancel_reason = 'page-reopened'; });
  let beatId = 'intro', mode = 'connected', parameter = .004, viewOnly = true;
  let active = null, paused = false, controlsLocked = false, showE = true, showF = true, showExplanation = false;
  let teacherBypass = false, host = null, science = null, currentDone = null, timer = null, raf = null;
  let predictionElapsed = 0, predictionLast = 0, predictionPaused = false;
  const values = { connected: .004, isolated: .004 };
  const $45 = id => document.getElementById(id);
  const letter = () => mode === 'connected' ? 'A' : 'B';
  const nowISO = () => new Date().toISOString();
  const currentModel = () => K.model(mode, parameter);
  const currentSample = () => K.sample(currentModel());
  const format = value => value === 0 ? '0' : Number(value.toPrecision(8)).toString().replace(/^-/, '−');
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('ch45:' + name, { detail }));
  function snapshot() {
    return JSON.parse(JSON.stringify({ schema: session.schema, sessionId: session.sessionId, beatId, mode, parameter_value: parameter,
      model: currentModel(), sample: currentSample(), science_applicability: 'static endpoint; t/x/y/v/a/K/current not applicable; no transient model',
      viewOnly, running: !!active, paused, predictionPaused, predictionElapsed_ms: predictionElapsed,
      controlsLocked, showE, showF, showExplanation, explanationAvailable: observeReady(letter()),
      complete: session.complete, learning: session.learning, trials: session.trials, events: session.events,
      required, teacherBypass, storageAvailable, completionVerified: false }));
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
  const actions = () => el('div', undefined, host, 'ch45-actions');
  function statusArea() { const f = el('p', ''); f.id = 'ch45-feedback'; f.setAttribute('role', 'status'); f.setAttribute('aria-live', 'polite'); }
  function feedback(text, good) { const f = $45('ch45-feedback'); if (f) { f.textContent = text; f.className = good ? 'ch45-hint' : 'ch45-warning'; } }
  function svg(tag, attrs, parent = science) {
    const n = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([key, value]) => n.setAttribute(key, String(value))); parent.append(n); return n;
  }
  function textSvg(parent, text, x, y, size = 22, color = '#1f2427', extra = {}) {
    const n = svg('text', { x, y, 'font-size': size, fill: color, 'font-family': 'PingFang SC, sans-serif', ...extra }, parent); n.textContent = text; return n;
  }
  function lineSvg(parent, x1, y1, x2, y2, color = '#c5c4bb', extra = {}) { return svg('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 2, ...extra }, parent); }
  function vector(key, x, y, value, scale, unit, color, label, visible) {
    const g = svg('g', { 'data-ch45': key, 'data-value': value, 'data-unit': unit, 'data-px-per-unit': scale, visibility: visible ? 'visible' : 'hidden' });
    const end = x + value * scale, direction = Math.sign(value);
    lineSvg(g, x, y, end, y, color, { 'data-part': 'shaft', 'stroke-width': 4 });
    if (value !== 0) svg('polygon', { points: `${end},${y} ${end - direction * 9},${y - 5} ${end - direction * 9},${y + 5}`, fill: color, 'data-part': 'head' }, g);
    textSvg(g, `${label} ${format(value)} ${unit}`, key === 'F-right' ? 700 : x - 20, y - 16, 17, color, { 'data-part': 'label' });
    textSvg(g, `${format(scale)} px/(${unit})`, key === 'F-right' ? 700 : x - 20, y + 23, 14, '#53616b', { 'data-part': 'scale' });
  }
  function plot(kind, x0, yTop, width, height, xDomain, yDomain, quantity, xQuantity, unitLabel, m) {
    const g = svg('g', { 'data-ch45': kind + '-plot', 'data-x-min': xDomain[0], 'data-x-max': xDomain[1], 'data-y-min': yDomain[0], 'data-y-max': yDomain[1], 'data-x0': x0, 'data-y-top': yTop, 'data-width': width, 'data-height': height, 'data-x-label': xQuantity === 'inverse_d_per_m' ? '1/d / m⁻¹' : 'd / m', 'data-y-label': unitLabel, 'data-trend-visible': observeReady(letter()) });
    const bottom = yTop + height, px = x => x0 + (x - xDomain[0]) * width / (xDomain[1] - xDomain[0]), py = y => bottom - (y - yDomain[0]) * height / (yDomain[1] - yDomain[0]);
    lineSvg(g, x0, yTop, x0, bottom, '#6e777b'); lineSvg(g, x0, bottom, x0 + width, bottom, '#6e777b');
    textSvg(g, unitLabel, x0 - 5, yTop - 16, 18); textSvg(g, xQuantity === 'inverse_d_per_m' ? '1/d / m⁻¹' : 'd / m', x0 + width - 70, bottom + 40, 16);
    for (let i = 0; i <= 2; i++) {
      const x = xDomain[0] + (xDomain[1] - xDomain[0]) * i / 2, y = yDomain[0] + (yDomain[1] - yDomain[0]) * i / 2;
      lineSvg(g, px(x), bottom, px(x), bottom + 5); textSvg(g, format(x), px(x) - 8, bottom + 21, 12, '#53616b');
      lineSvg(g, x0 - 5, py(y), x0, py(y)); textSvg(g, format(y), x0 + 5, py(y) - 5, 12, '#53616b');
    }
    const color = quantity === 'Q_C' ? '#1f8a5f' : '#2f6fd0';
    if (observeReady(letter())) {
      const models = K.settings(mode).values.map(d => K.model(mode, d)).sort((a,b) => a[xQuantity] - b[xQuantity]);
      svg('path', { d: models.map((point, i) => `${i ? 'L' : 'M'}${px(point[xQuantity])},${py(point[quantity])}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2.5, 'data-ch45': kind + '-line', 'data-quantity': quantity }, g);
    }
    session.trials.filter(t => t.complete === true && t.mode === mode).forEach(t => {
      const point = K.model(t.mode, t.parameter_value);
      svg('circle', { cx: px(point[xQuantity]), cy: py(point[quantity]), r: 4, fill: color, 'data-ch45': kind + '-record', 'data-trial-id': t.id, 'data-x-value': point[xQuantity], 'data-value': point[quantity], 'data-quantity': quantity }, g);
    });
    if (observeReady(letter())) svg('circle', { cx: px(m[xQuantity]), cy: py(m[quantity]), r: 6, fill: '#c8402f', 'data-ch45': kind + '-marker', 'data-axis-value': m[xQuantity], 'data-value': m[quantity], 'data-quantity': quantity }, g);
    return g;
  }
  function energyBars(m) {
    const scale = 5e7, zero = 390, visible = showExplanation && observeReady(letter());
    const g = svg('g', { 'data-ch45': 'energy-bars', 'data-zero-x': zero, 'data-px-per-J': scale, visibility: visible ? 'visible' : 'hidden' });
    textSvg(g, '补充能量总账 / J · 统一 5×10⁷ px/J，负功向左', 120, 717, 18);
    const items = [['field_energy_J','E场'],['delta_energy_J','ΔE场'],['W_source_J','W源'],['W_external_J','W外']];
    items.forEach(([key,label],i) => {
      const value = m[key], width = value * scale, y = 735 + i * 27;
      textSvg(g,label,120,y+12,16); lineSvg(g,220,y+5,570,y+5,'#dfdcd1'); lineSvg(g,zero,y-2,zero,y+15,'#53616b');
      svg('rect',{ x:zero+Math.min(0,width), y, width:Math.abs(width), height:12, fill:['#2f6fd0','#d1741a','#c8402f','#1f8a5f'][i], 'data-ch45':'energy-bar','data-quantity':key,'data-value':value,'data-unit':'J','data-px-per-J':scale },g);
      textSvg(g,format(value)+' J',600,y+12,16);
    });
    textSvg(g, 'ΔE场=W源+W外；W外为准静态移动右板的外力功',120,865,18,'#1f8a5f');
  }
  function renderScience() {
    if (!science || !science.isConnected) return;
    const m = currentModel(); science.replaceChildren();
    Object.entries({ mode, 'parameter-value': parameter, 'science-kind': 'static-equilibrium-endpoint', 'view-only': viewOnly }).forEach(([key,value]) => science.setAttribute('data-'+key,value));
    const x0 = 160, scale = 32000, right = x0 + m.d_m * scale;
    svg('rect',{x:110,y:170,width:900,height:280,rx:14,fill:'#f4f2e8',stroke:'#ddd8c9'});
    textSvg(science,'静态平衡端点 · 固定 32000 px/m · 非运动轨迹',125,193,18,'#53616b');
    [['left',x0,0,m.Q_positive_C,'+'],['right',right,m.d_m,m.Q_negative_C,'−']].forEach(([side,x,position,q,sign]) => {
      svg('rect',{x:x-4,y:230,width:8,height:155,fill:side==='left'?'#c8402f':'#2f6fd0','data-ch45':'plate','data-side':side,'data-x-m':position,'data-px-per-m':scale,'data-Q-C':q});
      textSvg(science,sign,x-7,221,23,side==='left'?'#c8402f':'#2f6fd0');
    });
    textSvg(science,`+Q=${format(m.Q_C)} C`,125,430,17,'#c8402f',{'data-ch45':'charge-positive'});
    textSvg(science,`−Q=${format(m.Q_negative_C)} C`,125,454,17,'#2f6fd0',{'data-ch45':'charge-negative'});
    lineSvg(science,x0,390,x0+320,390,'#53616b');
    [0,.002,.004,.006,.008,.010].forEach(x=>{lineSvg(science,x0+x*scale,386,x0+x*scale,395);textSvg(science,format(x),x0+x*scale-10,404,11);});
    textSvg(science,'x / m',490,399,14);
    const sw=svg('g',{'data-ch45':'switch','data-state':mode==='connected'?'closed':'open'});
    lineSvg(sw,520,205,555,205,'#53616b');
    lineSvg(sw,555,205,585,mode==='connected'?205:188,'#53616b',{'data-part':'blade'});
    lineSvg(sw,585,205,625,205,'#53616b');
    svg('circle',{cx:555,cy:205,r:3,fill:'#53616b'},sw); svg('circle',{cx:585,cy:205,r:3,fill:'#53616b'},sw);
    textSvg(sw,mode==='connected'?'接理想源（连接状态示意）':'已断开源（连接状态示意）',650,210,16,'#1f8a5f');
    textSvg(science,`φ左=${format(m.phi_left_V)} V`,520,240,17); textSvg(science,'φ右=0 V；Q净=0 C',520,268,17);
    vector('E',745,310,m.Ex_N_per_C,.002,'N/C','#c8402f','Eₓ',showE);
    vector('F-left',720,370,m.F_left_x_N,160000,'N','#1f8a5f','F左ₓ',showF);
    vector('F-right',945,435,m.F_right_x_N,160000,'N','#1f8a5f','F右ₓ',showF);
    // Arrows are independent fixed scales, identical in the two modes; no integer charge dots.
    textSvg(science,observeReady(letter())?'六次已留齐：趋势线可见；关系解释可选':'先留六次完整记录；图中仅显示已记录点',125,480,18,'#53616b');
    plot('c-inverse-d',140,530,240,120,[0,500],[0,1e-10],'C_F','inverse_d_per_m','C / F',m);
    plot('u-d',440,530,240,120,[0,.010],[0,500],'U_V','d_m','U / V',m);
    plot('q-d',740,530,240,120,[0,.010],[0,2e-8],'Q_C','d_m','Q / C',m);
    energyBars(m);
    if (!(showExplanation && observeReady(letter()))) textSvg(science,'科学时间、粒子位置、v/a/K、电流：不适用；变距瞬态未建模',125,757,21,'#53616b');
    const eq=svg('g',{'data-ch45':'equations',visibility:showExplanation&&observeReady(letter())?'visible':'hidden'});
    textSvg(eq,'C=ε₀S/d；Q=CU；Eₓ=U/d；两板等量异号、相互吸引',125,166,18,'#1f8a5f');
    updateReadout();
  }
  function updateReadout() {
    const r=$45('ch45-readout'); if(!r)return; const m=currentModel();
    const rows=[`d=${format(parameter)} m；静态端点`, `C=${format(m.C_F)} F`,`Q=${format(m.Q_C)} C（正板绝对值）`,`U=${format(m.U_V)} V`,`Eₓ=${format(m.Ex_N_per_C)} N/C`,`φ左=${format(m.phi_left_V)} V；φ右=0 V`,`Q净=0 C；负板=−Q`,`F左ₓ=${format(m.F_left_x_N)} N`,`F右ₓ=${format(m.F_right_x_N)} N`,`E场=${format(m.field_energy_J)} J`];
    if(showExplanation&&observeReady(letter())) rows.push(`ΔE场=${format(m.delta_energy_J)} J`,`W源=${format(m.W_source_J)} J`,`W外=${format(m.W_external_J)} J`);
    rows.push('科学t/x/y/v/a/K/current：不适用（未建模），不是0。','每次从d₀=.004 m、U₀=200 V参考态比较。');r.textContent=rows.join('\n');
    const out=$45('ch45-parameter-value');if(out)out.textContent=format(parameter)+' m';
  }
  function observeReady(which) {
    const target=which==='A'?'connected':'isolated';
    const done=session.trials.filter(t=>t.mode===target&&t.complete===true);
    return done.length===6 && required[which].every((value,index)=>done[index].parameter_value===value);
  }
  function history() {
    const list=$45('ch45-history');if(!list)return;list.replaceChildren();
    const done=session.trials.filter(t=>t.mode===mode&&t.complete===true);
    const summary=el('p',`完整静态记录 ${done.length} / 6；五值+重复：${observeReady(letter())?'已留齐':'尚待完成'}`,list);summary.id='ch45-comparison';
    done.forEach(t=>{const m=K.model(t.mode,t.parameter_value);const row=el('p',`d=${format(m.d_m)} m；C=${format(m.C_F)} F；Q=${format(m.Q_C)} C；U=${format(m.U_V)} V；E=${format(m.Ex_N_per_C)} N/C`,list,'ch45-record');row.dataset.trialId=t.id;});
    const next=$45('ch45-continue');if(next&&/-observe$/.test(beatId))next.disabled=!observeReady(letter());
    const review=$45('ch45-review-trial');if(review){review.replaceChildren();el('option','选择已完成记录复看',review).value='';done.forEach(t=>{const opt=el('option',`${t.sequence} · ${format(t.parameter_value)} m`,review);opt.value=t.id;});}
    const exp=$45('ch45-explanation'); if(exp)exp.hidden=!(showExplanation&&observeReady(letter()));
    controls();
  }
  function controls() {
    const param=$45('ch45-parameter');if(param)param.disabled=controlsLocked||!!active;
    const done=session.trials.filter(t=>t.mode===mode&&t.complete===true).length;
    const run=$45('ch45-run');if(run){run.disabled=!!active||done>=6;run.textContent=done>=6?'六次完整记录已保存':`开始完整对照（本次 ${format(required[letter()][done])} m）`;}
    const pause=$45('ch45-pause');if(pause)pause.disabled=!active||paused;
    const resume=$45('ch45-resume');if(resume)resume.disabled=!active||!paused;
    const explain=$45('ch45-show-explanation');if(explain)explain.disabled=!observeReady(letter());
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
    if(!active)return;
    if(!foreground()||!P.playing)pauseRun(document.hidden?'background':'player-pause-or-help');
    if(!paused){
      if(active.last!==null)active.elapsed+=Math.min(100,Math.max(0,now-active.last));active.last=now;
      if(active.elapsed>=K.settings(mode).ui_duration_ms){
        const trial=active.trial;trial.complete=true;trial.ui_completed_iso=nowISO();trial.samples=K.samples(K.model(trial.mode,trial.parameter_value));
        active=null;paused=false;raf=null;viewOnly=false;history();renderScience();persist('trial-complete',{trial_id:trial.id});emit('trial',JSON.parse(JSON.stringify(trial)));feedback('已保存1行静态端点。2秒仅为界面确认，不是科学过程时间。',true);return;
      }
    }
    raf=requestAnimationFrame(tickRun);
  }
  function startRun() {
    if(active||!/-observe$/.test(beatId)||!foreground())return;
    const which=letter(), done=session.trials.filter(t=>t.mode===mode&&t.complete===true).length;
    if(done>=6)return;
    if(parameter!==required[which][done]){feedback(`请先将板距设为本次指定的 ${format(required[which][done])} m；其他值可自由预览。`,false);return;}
    const first=session.learning.predictions[which];
    if(!first||!session.complete[(which==='A'?'a':'b')+'-fixed']){feedback('尚未保存首次预测或确认条件；教师跳转不代完成。',false);return;}
    const trial={id:session.sessionId+'-t'+(session.trials.length+1),sequence:session.trials.length+1,mode,parameter_value:parameter,complete:false,ui_started_iso:nowISO(),ui_completed_iso:'',prediction_choice:first.choice,prediction_reason:first.reason};
    session.trials.push(trial);active={trial,elapsed:0,last:null};paused=false;viewOnly=false;
    setPlaying(true);controls();renderScience();persist('trial-start',{trial_id:trial.id});raf=requestAnimationFrame(tickRun);
  }
  function continueButton(enabled = true, mark = true) {
    const b = button('ch45-continue', '继续', () => {
      if (b.disabled) return;
      if (mark) { session.complete[beatId] = true; persist('gate-complete', { gate: beatId }); }
      const done = currentDone; teardown('continue'); if (done) done();
    }, actions()); b.className = 'ch45-primary'; b.disabled = !enabled; return b;
  }
  function download(name, value, mime) {
    const url = URL.createObjectURL(new Blob([value], { type: mime })), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function makeToolbar() {
    if ($45('ch45-toolbar')) return;
    const bar = el('div', undefined, $('ui')); bar.id = 'ch45-toolbar';
    const box = input('ch45-teacher', '教师跳转', 'checkbox', bar); box.checked = teacherBypass; box.title = '只跳转，不代完成';
    box.onchange = () => { teacherBypass = box.checked; persist('teacher-navigation', { enabled: teacherBypass }); };
    button('ch45-export-csv', '保存 CSV', () => download('ch45-raw.csv', K.toCSV(session.trials, JSON.stringify({ complete: session.complete, learning: session.learning })), 'text/csv;charset=utf-8'), bar);
    button('ch45-export-json', '保存记录', () => download('ch45-session.json', JSON.stringify(snapshot(), null, 2), 'application/json'), bar);
  }
  function teardown(reason) {
    cancel(reason); if (timer !== null) clearInterval(timer); timer = null;
    host?.remove(); host = null; $45('ch45-toolbar')?.remove(); currentDone = null;
  }
  function beginPanel(kind, done) {
    teardown('leave-beat'); beatId = kind; currentDone = done;
    if (kind.startsWith('a-')) mode = 'connected'; else if (kind.startsWith('b-')) mode = 'isolated';
    parameter = values[mode]; viewOnly = true; if (!observeReady(letter())) showExplanation = false;
    host = el('section', undefined, $('ui')); host.id = 'ch45-panel'; host.dataset.beat = kind; host.setAttribute('aria-label', '电容器两种静态约束探究任务');
    makeToolbar(); P.cleanup.push(() => teardown('leave-beat'));
  }
  const fixedText = {
    A: ['唯一可调：d=0.002—0.010 m，步0.0005 m，共17值；默认0.004 m。', '条件：理想电压源保持连接，设定200 V；不是断开后孤立保存电荷。', '共同参考：每次独立由d₀=.004 m、U₀=200 V比较，C₀=4.425e−11 F、Q₀=8.85e−9 C、E₀=50000 N/C。', '真空εᵣ=1、S=.020 m²，ε₀≈8.85e−12 F/m为教学近似；忽略边缘、漏电、杂散和测量负载。', '仅比较平衡端点，忽略形变/辐射/焦耳损耗，变距瞬态未建模。2秒仅界面确认，不是真实零内阻瞬态。', '左正板在x=0、右负板在x=d，φ右=0，场沿+x；Q指一个极板电荷量绝对值。'],
    B: ['唯一可调：d=0.002—0.010 m，步0.0005 m，共17值；默认0.004 m。', '每次先在d₀=.004 m充至U₀=200 V，再断开电源，无漏电；不是延续上一段末态。', '共同参考：C₀=4.425e−11 F、Q₀=8.85e−9 C、E₀=50000 N/C、E场₀=8.85e−7 J。', '真空εᵣ=1、S=.020 m²，ε₀≈8.85e−12 F/m为教学近似；忽略边缘、漏电、杂散和测量负载。', '只比较平衡端点，忽略形变/辐射/焦耳损耗，变距瞬态与机械运动未建模；2秒仅界面确认。', '左正右负、φ右=0，场沿+x；正负板电荷不可把绝对值相加当2Q。不模拟击穿、接触及板外场。']
  };
  function prediction(which) {
    el('h2', which + ' · 先独立预测');
    el('p', which === 'A' ? '接着设定200 V的电源，板距增大时，电压一定增大、单板电荷量仍和原来一样吗？电容变了能归因为电荷量变化吗？' : '先在4 mm充至200 V后断开电源，再增大板距，还能沿用原电压并判断场强减小吗？若储能增加，它来自哪里？');
    el('p', '独立思考至少30秒，选择判断并写原理由。允许出错，首条提交会永久保留。', host, 'ch45-note');
    const clock = el('p', '独立思考 0 / 30 秒', host, 'ch45-clock'); clock.id = 'ch45-countdown';
    const label = el('label', '你的判断'); label.htmlFor = 'ch45-predict-choice';
    const choice = el('select'); choice.id = 'ch45-predict-choice';
    ['请选择', '会 / 是', '不会 / 否', '暂不能判断'].forEach((text, i) => { const o = el('option', text, choice); o.value = i ? String(i) : ''; });
    const reason = input('ch45-predict-reason', '首次原理由', 'textarea');
    const original = el('p', '', host, 'ch45-record'); original.id = 'ch45-prediction-original'; statusArea();
    const save = button('ch45-predict-save', '保存首次预测', () => {
      if (session.learning.predictions[which]) return;
      if (predictionElapsed < 30000 || !choice.value || !reason.value.trim()) { feedback('请完成30秒思考，选择判断并写下理由。', false); return; }
      session.learning.predictions[which] = { choice: choice.value, reason: reason.value, elapsed_ms: predictionElapsed, ui_iso: nowISO(), causalVerified: false };
      persist('prediction-first', { which }); showSaved();
    }, actions()); save.disabled = true;
    const thinkActions = actions();
    button('ch45-pause', '暂停独立思考', () => { predictionPaused = true; setPlaying(false); }, thinkActions);
    button('ch45-resume', '恢复独立思考', () => { if (foreground()) { predictionPaused = false; predictionLast = performance.now(); setPlaying(true); } }, thinkActions);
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
    const ack = input('ch45-fixed-ack', '我已逐项辨认固定条件与可变参数', 'checkbox');
    const next = continueButton(!!session.complete[beatId]); ack.checked = !!session.complete[beatId]; ack.onchange = () => { next.disabled = !ack.checked; };
  }
  function observation(which) {
    el('h2',which+' · 六次完整静态对照');
    el('p','按0.002、0.004、0.006、0.008、0.010 m，再重复0.004 m。每次从共同参考态独立比较。');
    el('p','17值可预览；完整对照按指定次序留证。2秒仅界面确认，静态1行不是运动采样。复看不新增，离拍/复位取消未完成试次。',host,'ch45-note');
    const range=input('ch45-parameter','板距 d / m','range');const cfg=K.settings(mode);Object.assign(range,{min:.002,max:.010,step:.0005,value:parameter});
    const out=el('output','');out.id='ch45-parameter-value';out.htmlFor=range.id;
    range.oninput=()=>{if(active||controlsLocked)return;const index=Math.max(0,Math.min(16,Math.round(Number(range.value)*2000)-4));parameter=cfg.values[index];values[mode]=parameter;viewOnly=true;renderScience();};
    const lock=input('ch45-lock','锁定当前参数','checkbox');lock.checked=controlsLocked;lock.onchange=()=>{controlsLocked=lock.checked;controls();};
    const toggles=el('div',undefined,host,'ch45-toggles');
    [['e','E：场强 / N/C'],['f','F：两板吸力 / N']].forEach(([key,label])=>{const box=input('ch45-show-'+key,label,'checkbox',toggles);box.checked=key==='e'?showE:showF;box.onchange=()=>{if(key==='e')showE=box.checked;else showF=box.checked;renderScience();};});
    const acts=actions();button('ch45-run','开始完整对照',startRun,acts);button('ch45-pause','暂停',()=>pauseRun('explicit-pause'),acts);
    button('ch45-resume','恢复本次对照',()=>{if(!active||!paused||!foreground())return;paused=false;active.last=null;setPlaying(true);persist('resume',{trial_id:active.trial.id});controls();},acts);
    button('ch45-reset','复位预览',()=>{cancel('reset');if(!controlsLocked)parameter=cfg.default_value;values[mode]=parameter;viewOnly=true;range.value=parameter;renderScience();history();},acts);
    const reviewLabel=el('label','复看已完成静态记录（不新增）');reviewLabel.htmlFor='ch45-review-trial';const review=el('select');review.id='ch45-review-trial';
    review.onchange=()=>{const t=session.trials.find(t=>t.id===review.value&&t.complete===true&&t.mode===mode);if(!t)return;cancel('review');if(controlsLocked&&parameter!==t.parameter_value){feedback('参数已锁定；请先解锁再复看其他板距。',false);review.value='';return;}parameter=t.parameter_value;values[mode]=parameter;viewOnly=true;range.value=parameter;renderScience();};
    const readout=el('div');readout.id='ch45-readout';readout.setAttribute('aria-live','off');
    const explain=input('ch45-show-explanation','六次完成后显示关系式与能量补充','checkbox');explain.checked=showExplanation;explain.disabled=!observeReady(which);
    const exp=el('p','C=ε₀S/d；A接源固定U，Q=CU、E=U/d；B先充电再断开固定Q₀，U=Q₀/C、E=Q₀/(ε₀S)。每次从d₀=.004 m、U₀=200 V比较，ΔE场=W源+W外。W外是准静态移动右板的外力功，忽略机械动能变化；无变距瞬态模型。',host,'ch45-note');exp.id='ch45-explanation';exp.hidden=!(showExplanation&&observeReady(which));
    explain.onchange=()=>{if(!observeReady(which))return;showExplanation=explain.checked;exp.hidden=!showExplanation;renderScience();};
    const hist=el('div');hist.id='ch45-history';statusArea();continueButton(observeReady(which));renderScience();controls();history();
  }
  const rebuildQuestions = {
    A: ['只改d时，C和Q同时变化，能据此说Q决定C吗？请用五个板距和重复参考态说明结构原因、电源约束及Q的响应，保留原理由再修正。', '接着电源拉开板，电压一定升高吗？至少引用两组同标尺数据反证，说明换成断开电源后为何不能照搬。进阶：储能减少与外力做正功是否冲突？说清电源功。'],
    B: ['先充电再断开，为什么不能仍把U固定为200 V？用单板电荷守恒和同d同C的A/B对照解释；不要把两板绝对值加成2Q。', '五值及重复记录里U随d变、E却怎样变化？用C=ε₀S/d和U=Q/C、E=U/d解释约束，说明储能增加的来源和模型边界。']
  };
  function rebuild(which, index) {
    el('h2', `${which} · 重建理由 ${index + 1}`); el('p', rebuildQuestions[which][index]);
    const first = session.learning.predictions[which];
    const original = el('p', first ? '你的首次原理由：' + first.reason : '尚无首次预测；教师跳转未代填。', host, 'ch45-record'); original.id = 'ch45-prediction-original';
    const answer = input('ch45-rebuild-reason', '用完整与重复对照支持你的解释', 'textarea'); statusArea();
    const previous = session.learning.rebuild[which][index]; if (previous) answer.value = previous.reason;
    const next = continueButton(!!previous);
    button('ch45-rebuild-save', '保存本条重构', () => {
      if (!answer.value.trim()) { feedback('请写下依据与理由。', false); return; }
      const saved = session.learning.rebuild[which][index];
      if (!saved) session.learning.rebuild[which][index] = { reason: answer.value, original_prediction_reason: first ? first.reason : null, ui_iso: nowISO(), causalVerified: false, revisions: [] };
      else { saved.revisions = saved.revisions || []; saved.revisions.push({ reason: answer.value, ui_iso: nowISO(), causalVerified: false }); }
      persist('rebuild-saved', { which, index }); next.disabled = false; feedback('表达已保存；因果解释是否成立，仍须教师与同伴核对。', true);
    }, actions());
  }
  function strictNumber(raw) {
    const s = raw.trim().replace(/−/g, '-');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null;
  }
  function transfer(which) {
    el('h2',which+' · 新条件双数值迁移');
    el('p',which==='A'?'同样S和真空介质，原d₀=.004 m充至200 V后，改接保持300 V的理想源，d=.006 m。求C和正板电荷量Q，解释固定量。':'同样S和真空介质，先在d₀=.004 m充至100 V后断开，再改d=.008 m，无漏电。求U和Eₓ，解释Q的依据。');
    const a=input('ch45-transfer-first',which==='A'?'C 的数值 / F（可用科学计数法）':'U 的数值 / V');
    const b=input('ch45-transfer-second',which==='A'?'Q 的数值 / C（可用科学计数法）':'Eₓ 的数值 / N/C');
    const reason=input('ch45-transfer-reason',which==='A'?'解释哪个量由电源固定，Q为何可变':'解释断电后Q为何守恒，U与E如何确定','textarea');statusArea();
    const record=session.learning.transfers[which],next=continueButton(!!record.accepted);
    const count=el('p',`已保存 ${record.attempts.length} 次尝试；错误与空理由均保留。`,host,'ch45-note');count.id='ch45-transfer-attempt-count';
    button('ch45-transfer-check','检查两数值并保存尝试',()=>{
      const av=strictNumber(a.value),bv=strictNumber(b.value),target=which==='A'?[2.95e-11,8.85e-9]:[200,25000];
      const numberOK=av!==null&&bv!==null&&Math.abs(av-target[0])<=Math.abs(target[0])*1e-9&&Math.abs(bv-target[1])<=Math.abs(target[1])*1e-9;
      const attempt={first_raw:a.value,second_raw:b.value,first_value:av,second_value:bv,first_unit:which==='A'?'F':'V',second_unit:which==='A'?'C':'N/C',reason:reason.value,numberOK,reasonPresent:!!reason.value.trim(),causalVerified:false,ui_iso:nowISO()};
      record.attempts.push(attempt);if(numberOK&&attempt.reasonPresent&&!record.accepted)record.accepted=attempt;
      persist('transfer-attempt',{which,attempt});next.disabled=!record.accepted;count.textContent=`已保存 ${record.attempts.length} 次尝试；错误与空理由均保留。`;
      feedback(numberOK&&attempt.reasonPresent?'两数值相符，理由已保存待教师复核，不认证因果理解。':!attempt.reasonPresent?'本次尝试已保留；请补上理由。':'本次尝试已保留；请核对固定条件、SI单位及数量级。',numberOK&&attempt.reasonPresent);
    },actions());
    if(record.accepted){a.value=record.accepted.first_raw;b.value=record.accepted.second_raw;reason.value=record.accepted.reason;}
  }
  function paperLinks() {
    const links = actions();
    const view = el('a', '打开可打印纸笔任务', links); view.id = 'ch45-paper-view'; view.href = 'paper-tasks.html'; view.target = '_blank'; view.rel = 'noopener';
    const sheet = el('a', '下载13列教学手填表', links); sheet.id = 'ch45-observation-download'; sheet.href = 'observation-blank.csv'; sheet.download = 'ch45-observation-blank.csv';
    const guide = el('a', '手填与完整导出字段说明', links); guide.id = 'ch45-observation-guide'; guide.href = 'observation-guide.md'; guide.target = '_blank'; guide.rel = 'noopener';
    el('p', '13列教学手填表与54列完整静态端点CSV不同；完整导出保留原精度和重复试次。', host, 'ch45-note');
  }
  function paperDownload(which) {
    const a = document.createElement('a'); a.href = 'paper-tasks.md'; a.download = 'ch45-paper-tasks.md'; a.click();
    if (which) session.learning.paper[which] = { ...session.learning.paper[which], downloaded: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() };
    persist('paper-download', { which: which || 'both', completionVerified: false });
  }
  function paper(which) {
    el('h2', which + ' · 同节离屏纸笔10分钟');
    el('p', '请暂停屏幕，在同一节课完成两种接线图、条件说明、规范图像、带单位计算与修正理由。A、B各10分钟，合计额外20分钟，由教师核验。');
    el('p', '下载或领取只记录任务已领取，不能证明作答或完成。', host, 'ch45-warning');
    button('ch45-paper-download', '下载纸笔任务', () => paperDownload(which), actions()); paperLinks();
    const next = continueButton(!!session.learning.paper[which]?.acknowledged);
    button('ch45-paper-ack', '已领取（仍待教师核验）', () => {
      session.learning.paper[which] = { ...session.learning.paper[which], acknowledged: true, planned_minutes: 10, completionVerified: false, ui_iso: nowISO() };
      persist('paper-acknowledged', { which, completionVerified: false }); next.disabled = false;
    }, actions());
  }
  function readonly(kind) {
    el('h2',kind==='uncharged'?'只读 · 不带电仍有电容':'拓展 · 面积与介质（非必经）');
    const rows=kind==='uncharged'?['保持参考结构，完全放电后Q=U=0，但C=C₀=4.425e−11 F≠0。','该状态的Q/U是0/0，未定义；不能把它当成零电容。可由同结构有电压的线性状态或结构模型判断电容。','1 μF=1e−6 F；1 pF=1e−12 F。额定电压低于击穿电压；本课不虚构材料击穿阈值。','不新增试次，不改两段d参数，不输出额外CSV。']:['固定其他结构，正对面积S加倍，C加倍；这里仅作文字/图示对照，不开放新参数。','相对介电常数εᵣ无量纲；板间完全充满同一种线性、均匀介质时，C=ε₀εᵣS/d，是真空值的εᵣ倍。','未充满、非线性或非均匀介质不能无条件使用此倍数结论。','能量为补充：固定U时E场=½CU²；固定Q时E场=Q²/(2C)。不能泛说电容大就储能多。','固定电容器、可变电容器都由结构决定电容；不新增变量、试次或CSV行。'];
    rows.forEach(text=>el('p',text));continueButton(true,false);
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
    const p = panel(0); p.id = 'ch45-canvas'; p.setAttribute('data-beat', kind);
    textSvg(p, heading, 100, 112, 34);
    lineSvg(p, 1020, 145, 1020, 815, '#d8d4c8', { 'stroke-dasharray': '6 7' });
    lines.forEach((text, i) => textSvg(p, text, 130, 265 + i * 72, i === 0 ? 28 : 24, i === 0 ? '#2f6fd0' : '#53616b'));
    return p;
  }
  function draw(kind) {
    const target=kind.startsWith('b-')?'isolated':kind.startsWith('a-')?'connected':mode;
    const neutral=/-(predict|fixed|transfer|paper)$/.test(kind), supplemental=['uncharged','area-dielectric'].includes(kind);
    const heading=kind.startsWith('a-')?'A · 接电源的静态端点':kind.startsWith('b-')?'B · 充电后断开的静态端点':kind==='uncharged'?'不带电，结构仍在':'面积与介质 · 只读拓展';
    const rows=neutral?['只改变板距，先保留独立判断和理由','共同参考态：d₀=.004 m，U₀=200 V','真空理想平行板，S=.020 m²','先说依据，再逐组对照','同节纸笔A10+B10分钟，教师核验']:[];
    const p=neutralCanvas(kind,heading,rows);science=null;
    if(!neutral&&!supplemental){mode=target;parameter=values[mode];science=svg('g',{'data-ch45':'science'},p);renderScience();}
    if(kind==='uncharged'){
      const g=svg('g',{'data-ch45':'uncharged'},p);[230,358].forEach((x,i)=>svg('rect',{x:x-4,y:250,width:8,height:210,fill:'#53616b','data-ch45':'uncharged-plate','data-x-m':i*.004,'data-px-per-m':32000},g));
      textSvg(g,'结构保持：d=.004 m，S=.020 m²，真空',130,560,24);textSvg(g,'Q=0 C，U=0 V，C=C₀≠0',130,630,27,'#1f8a5f');textSvg(g,'Q/U=0/0：未定义；不能据此判C=0',130,700,24);
    }
    if(kind==='area-dielectric'){
      const g=svg('g',{'data-ch45':'area-dielectric'},p);textSvg(g,'拓展（非必经）· 其余结构固定',130,260,28);textSvg(g,'S → 2S：C → 2C',130,360,29,'#2f6fd0');textSvg(g,'线性均匀介质完全充满：C → εᵣC真空',130,460,26,'#1f8a5f');textSvg(g,'εᵣ无量纲；不开放新参数，不新增静态记录',130,560,24);textSvg(g,'固定U与固定Q，储能随C的关系不同',130,660,24,'#c8402f');
    }
  }
  function media(kind, marks) {
    beatId=kind;science=null;
    if(kind==='final1'){const p=panel(0);p.id='ch45-canvas';p.setAttribute('data-beat',kind);return;}
    const entries={
      intro:['同一板距变化，两种接线条件',['接着电源与先充电再断开，能混用吗？','先保留判断，再分别做静态对照','每段五值 + 重复参考板距','同节纸笔A10+B10分钟，教师核验']],
      charge:['充放电 · 教材限流电路（只读）',['电阻限流；开关选择充电或经电阻放电','电子经外电路，不穿过板间绝缘层','充电稳态 i=0，不等于Q=0','这里不模拟RC电流，也不新增试次']],
      definition:['电容描述结构的储荷特性',['线性结构不变、U≠0时：C=Q/U','Q取正板电荷量绝对值，负板=−Q','两板总净电荷为0，不是2Q','结构不变而Q=U=0时，C仍存在']],
      q1:['快速检查 · 独立列式',['请在题卡独立作答','Q用C，U用V，电容用F']],
      parallel:['结构关系与两种独立约束',['真空理想平行板：C=ε₀S/d','ε₀≈8.85×10⁻¹² F/m，是教学近似','A接源；B每次先充电再断开','只改板距，每次从同一参考态比较']],
      q2:['快速检查 · 独立判断',['只依据题目给定条件判断','请在题卡选择，不先显示结论']],
      energy:['补充 · 储能必须说明约束',['E场=½QU=½CU²=Q²/(2C)','固定U：储能随C增；固定Q：随C减','ΔE场=W源+W外，可有正负功','每次由参考态比较；无机械动能变化']],
      methodcard: ['例题精讲', LESSON23.workedExample],
      review:['本课速查',['两板等量异号，Q取单板绝对值','C=Q/U：结构决定C','电容由结构决定，与带电状态无关','充电储存电场能，放电释放能量']],
      wrap:['带走四点 · 保留学习证据',['① 两板带等量异号电荷','② C=Q/U，Q取单板绝对值','③ 电容由结构决定','④ 面积增大、板距减小，C增大；充电储能']],
      finish:['屏幕探究结束 · 纸笔待核验',['十二次静态记录，不是运动采样','首次预测、修正理由与迁移尝试均保留','同节纸笔A10+B10分钟，教师核验','下载、领取、旁路均不授予整课完成']]
    };
    const [heading,rows]=entries[kind],p=neutralCanvas(kind,heading,[]);
    const markMap={intro:['title'],charge:['go','force'],definition:['go','combine'],parallel:['go','force'],energy:['go','combine'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
    rows.forEach((text,i)=>{const g=svg('g',{},p);textSvg(g,text,130,kind==='charge'?510+i*70:265+i*100,kind==='charge'?23:26,['#2f6fd0','#c8402f','#1f8a5f','#53616b'][i%4]);if(markMap[kind]?.[i]){put(g,{o:0});show(g,marks(markMap[kind][i]));}});
    if(kind==='charge')chargeCircuit(p,marks);
    makeToolbar();P.cleanup.push(()=>teardown('leave-media'));
  }
  function chargeCircuit(p, marks) {
    const g=svg('g',{'data-ch45':'charge-circuit'},p);
    const drawLine=(x1,y1,x2,y2)=>lineSvg(g,x1,y1,x2,y2,'#53616b');
    drawLine(160,255,285,255);drawLine(160,255,160,310);drawLine(160,350,160,410);drawLine(160,410,620,410);
    drawLine(145,310,175,310);drawLine(151,350,169,350);textSvg(g,'电源',115,385,18);
    svg('circle',{cx:285,cy:255,r:4,fill:'#53616b'},g);svg('circle',{cx:285,cy:340,r:4,fill:'#53616b'},g);drawLine(285,340,240,340);drawLine(240,340,240,410);
    svg('circle',{cx:345,cy:290,r:5,fill:'#53616b'},g);
    const blade=lineSvg(g,345,290,285,255,'#c8402f',{'stroke-width':4,'data-ch45':'charge-switch'});
    // Switch only at the spoken discharge sentence; the steady-charge sentence remains connected.
    const dischargeCue = TIMINGS.charge.cues.find(cue => cue[1].startsWith('切到放电位置后'));
    prog(q=>{blade.setAttribute('y2',q===1?'340':'255');blade.setAttribute('data-state',q===1?'discharge':'charge');},dischargeCue[0],0,lin);
    drawLine(345,290,405,290);svg('rect',{x:405,y:280,width:90,height:20,fill:'none',stroke:'#53616b','stroke-width':2,'data-ch45':'resistor'},g);textSvg(g,'R（限流）',406,265,17);
    drawLine(495,290,620,290);drawLine(620,290,620,330);drawLine(590,330,650,330);drawLine(590,350,650,350);drawLine(620,350,620,410);textSvg(g,'C',666,347,22);
    textSvg(g,'开关：接源充电 / 断源经R放电',370,447,20,'#1f8a5f');
  }
  function finish(done) {
    beginPanel('finish', done); el('h2', '屏幕探究结束');
    el('p', '同节离屏纸笔A、B各10分钟，待教师核验。点击、领取与下载均不代表完成。');
    el('p', '保存首次预测、完整与重复对照、重构理由和全部迁移尝试。本机记录不是全班在线统计。', host, 'ch45-note');
    el('p', `已保存完整对照 ${session.trials.filter(t => t.complete === true).length} 次；纸笔仍待教师核验。`);
    button('ch45-paper-download', '下载纸笔任务', () => paperDownload(null), actions()); paperLinks();
    button('ch45-finish-review', '回看本课对照', () => { hideCover(); seek(LESSON23.interaction_sequence.findIndex(b => b.id === 'a-observe'), false); }, actions());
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
  root.Ch45UI = Object.freeze({ open, draw, media, finish, snapshot, cancel, guard });
})(typeof window === 'object' ? window : globalThis);
// CH45_UI_APPEND_END
