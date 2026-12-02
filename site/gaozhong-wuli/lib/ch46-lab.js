// CH46_KERNEL_BEGIN
(function (root) {
  'use strict';
  const identities = new WeakSet();
  const zero = n => n === 0 ? 0 : n;
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  function arity(actual, expected) { if (actual !== expected) throw new TypeError('Wrong argument count'); }
  function modeCheck(mode) {
    if (typeof mode !== 'string') throw new TypeError('Mode must be a primitive string');
    if (mode !== 'longitudinal' && mode !== 'transverse') throw new RangeError('Unknown mode');
  }
  const configs = freeze({
    longitudinal: { values: Array.from({ length: 16 }, (_, i) => 2 * (i - 5)), default: 8, unit: 'V' },
    transverse: { values: Array.from({ length: 17 }, (_, i) => (i - 8) / 5), default: .4, unit: 'V' }
  });
  function settings(mode) { arity(arguments.length, 1); modeCheck(mode); return configs[mode]; }
  function model(mode, U) {
    arity(arguments.length, 2); modeCheck(mode);
    if (typeof U !== 'number') throw new TypeError('U must be a primitive number');
    if (!Number.isFinite(U) || !configs[mode].values.includes(U)) throw new RangeError('U is not an exact discrete value');
    U = zero(U);
    const q = 1.6e-19, m = 3.2e-26, v0 = 1e4, L = .10, d = .020, D = .10, K0 = .5 * m * v0 * v0;
    const isA = mode === 'longitudinal', Ex = isA ? zero(-U / L) : 0, Ey = isA ? 0 : zero(U / d);
    const Fx = zero(q * Ex), Fy = zero(q * Ey), ax = zero(Fx / m), ay = zero(Fy / m), tL = L / v0;
    let event, end, tExit = null, tTurn = null, xTurn = null, exitX = null, exitY = null, exitVx = null, exitVy = null;
    let screenY = null, hitX = null, hitY = null, angle = null;
    if (isA) {
      if (U < 10) {
        event = 'exit'; exitVx = Math.sqrt(v0 * v0 - 2 * q * U / m); end = 2 * L / (v0 + exitVx);
        tExit = end; exitX = L; exitY = 0; exitVy = 0; angle = 0;
      } else if (U === 10) {
        event = 'arrive-rest'; end = 2 * L / v0; tTurn = end; xTurn = L;
      } else { event = 'return-entry'; tTurn = -v0 / ax; end = 2 * tTurn; xTurn = -v0 * v0 / (2 * ax); }
    } else if (Math.abs(U) >= .8) {
      event = 'plate-hit'; end = Math.abs(U) === .8 ? tL : Math.sqrt(d / Math.abs(ay));
      hitX = Math.abs(U) === .8 ? L : v0 * end; hitY = Math.sign(U) * d / 2;
    } else {
      event = 'screen'; tExit = tL; end = 2 * tL; exitX = L; exitY = zero(.5 * ay * tL * tL);
      exitVx = v0; exitVy = zero(ay * tL); screenY = zero(exitY + exitVy * D / v0); angle = zero(Math.atan2(exitVy, v0));
    }
    const result = freeze({ mode, U_V: U, q_C: q, m_kg: m, v0_m_per_s: v0, L_m: L, d_m: isA ? null : d, D_m: isA ? null : D,
      K0_J: K0, Ex_N_per_C: Ex, Ey_N_per_C: Ey, Fx_N: Fx, Fy_N: Fy, ax_m_per_s2: ax, ay_m_per_s2: ay,
      Ucrit_V: isA ? 10 : .8, event, t_end_s: end, t_exit_s: tExit, t_turn_s: tTurn, x_turn_m: xTurn,
      exit_x_m: exitX, exit_y_m: exitY, exit_vx_m_per_s: exitVx, exit_vy_m_per_s: exitVy,
      exit_angle_rad: angle, screen_x_m: event === 'screen' ? L + D : null, screen_y_m: screenY, hit_x_m: hitX, hit_y_m: hitY });
    identities.add(result); return result;
  }
  function identity(value) { if (!identities.has(value)) throw new TypeError('Model identity required'); }
  function sample(model, t) {
    arity(arguments.length, 2); identity(model);
    if (typeof t !== 'number') throw new TypeError('Time must be a primitive number');
    if (!Number.isFinite(t) || t < 0 || t > model.t_end_s) throw new RangeError('Time outside the scientific process');
    t = zero(t);
    const a = model, end = t === a.t_end_s, start = t === 0, isA = a.mode === 'longitudinal';
    let x, y = 0, vx = a.v0_m_per_s, vy = 0, ax = a.ax_m_per_s2, ay = a.ay_m_per_s2;
    let Ex = a.Ex_N_per_C, Ey = a.Ey_N_per_C, Fx = a.Fx_N, Fy = a.Fy_N, phi, work, phase;
    if (isA) {
      x = vx * t + .5 * ax * t * t; vx += ax * t;
      if (t === a.t_turn_s) { x = a.x_turn_m; vx = 0; }
      if (end) {
        x = a.event === 'return-entry' ? 0 : a.L_m;
        vx = a.event === 'return-entry' ? -a.v0_m_per_s : a.event === 'arrive-rest' ? 0 : a.exit_vx_m_per_s;
      }
      phi = a.U_V * x / a.L_m; work = -a.q_C * phi; phase = end ? 'inner-limit' : 'inside';
    } else {
      const outside = a.event === 'screen' && t >= a.t_exit_s;
      x = vx * t;
      if (outside) {
        y = a.exit_y_m + a.exit_vy_m_per_s * (t - a.t_exit_s); vy = a.exit_vy_m_per_s;
        ax = 0; ay = 0; Ex = 0; Ey = 0; Fx = 0; Fy = 0; phi = null;
        work = a.q_C * a.Ey_N_per_C * a.exit_y_m; phase = 'outside';
        if (t === a.t_exit_s) { x = a.L_m; y = a.exit_y_m; }
        if (end) { x = a.screen_x_m; y = a.screen_y_m; }
      } else {
        y = .5 * ay * t * t; vy = ay * t;
        if (end) { x = a.hit_x_m; y = a.hit_y_m; }
        phi = -Ey * y; work = a.q_C * Ey * y; phase = end ? 'inside-limit' : 'inside';
      }
    }
    if (start) { x = 0; y = 0; vx = a.v0_m_per_s; vy = 0; work = 0; phi = 0; }
    const speed = Math.hypot(vx, vy), kinetic = .5 * a.m_kg * (vx * vx + vy * vy);
    return freeze({ t_s: t, x_m: zero(x), y_m: zero(y), vx_m_per_s: zero(vx), vy_m_per_s: zero(vy), speed_m_per_s: speed,
      ax_m_per_s2: zero(ax), ay_m_per_s2: zero(ay), Fx_N: zero(Fx), Fy_N: zero(Fy), Ex_N_per_C: zero(Ex), Ey_N_per_C: zero(Ey),
      K_J: kinetic, W_electric_J: zero(work), delta_Ep_J: zero(-work), phi_V: phi === null ? null : zero(phi), phase });
  }
  function samples(model) {
    arity(arguments.length, 1); identity(model);
    const times = Array.from({ length: 101 }, (_, i) => i === 100 ? model.t_end_s : model.t_end_s * (i / 100));
    [model.t_turn_s, model.t_exit_s].forEach(t => { if (t !== null && t > 0 && t < model.t_end_s) times.push(t); });
    return freeze(Array.from(new Set(times)).sort((a, b) => a - b).map(t => sample(model, t)));
  }
  const sampleFields = freeze(['t_s','x_m','y_m','vx_m_per_s','vy_m_per_s','speed_m_per_s','ax_m_per_s2','ay_m_per_s2','Fx_N','Fy_N','Ex_N_per_C','Ey_N_per_C','K_J','W_electric_J','delta_Ep_J','phi_V','phase']);
  const columns = freeze(['trial_id','sequence','mode','parameter_value','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso','event','t_end_s','t_exit_s','t_turn_s','x_turn_m','exit_y_m','exit_angle_rad','screen_y_m','hit_x_m','hit_y_m',...sampleFields,'latest_session_summary','summary_scope']);
  function primitiveText(value) { if (value === undefined) return ''; if (typeof value !== 'string') throw new TypeError('Text must be a primitive string'); return value; }
  function cell(value) {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (typeof value === 'string' && /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@\u2212]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function toCSV(trials, sessionSummaryPrimitiveString) {
    arity(arguments.length, 2);
    if (!Array.isArray(trials)) throw new TypeError('Trials must be an array');
    if (typeof sessionSummaryPrimitiveString !== 'string') throw new TypeError('Session summary must be a primitive string');
    const rows = [columns.map(cell).join(',')];
    trials.forEach(trial => {
      if (!trial || trial.complete !== true) return;
      const m = model(trial.mode, trial.parameter_value);
      const id = primitiveText(trial.id), prediction = primitiveText(trial.prediction_choice), reason = primitiveText(trial.prediction_reason);
      const started = primitiveText(trial.ui_started_iso), completed = primitiveText(trial.ui_completed_iso);
      if (typeof trial.sequence !== 'number' || !Number.isInteger(trial.sequence) || trial.sequence < 1) throw new RangeError('Sequence must be a positive integer');
      samples(m).forEach(s => {
        const row = [id,trial.sequence,m.mode,m.U_V,prediction,reason,started,completed,m.event,m.t_end_s,m.t_exit_s,m.t_turn_s,m.x_turn_m,m.exit_y_m,m.exit_angle_rad,m.screen_y_m,m.hit_x_m,m.hit_y_m,
          ...sampleFields.map(key => s[key]),sessionSummaryPrimitiveString,'latest-session-summary; not contemporaneous per trial'];
        rows.push(row.map(cell).join(','));
      });
    });
    return '\uFEFF' + rows.join('\r\n') + '\r\n';
  }
  root.Ch46Lab = freeze({ model, settings, sample, samples, toCSV });
})(typeof window === 'object' ? window : globalThis);
// CH46_KERNEL_END
// CH46_UI_APPEND_BEGIN
(function (root) {
  'use strict';
  if (typeof document !== 'object') return;
  const K = root.Ch46Lab, $46 = id => document.getElementById(id), ns = 'http://www.w3.org/2000/svg';
  const required = { A: [0,8,10,12,-10,8], B: [-1.6,-.8,-.4,0,.4,.8,1.6,.4] };
  const session = { schema: 1, sessionId: 'ch46-'+Date.now()+'-'+Math.random().toString(36).slice(2,8), complete: {},
    learning: { predictions: {}, rebuild: { A: [], B: [] }, rebuildHistory: { A: [], B: [] }, transfers: { A: { attempts: [], accepted: null }, B: { attempts: [], accepted: null } }, paper: {} }, trials: [], events: [] };
  let beatId = '', mode = 'longitudinal', parameter = 8, u = 0, selectedScientificTime = null, host = null, science = null, currentDone = null;
  let active = null, paused = false, raf = null, timer = null, viewOnly = false, reviewId = null, controlsLocked = false;
  let predictionPaused = false, predictionElapsed = 0, predictionLast = 0, showE = true, showF = true, showV = true, showA = true, showExplanation = false;
  let teacherBypass = false, storageAvailable = true, component = 'both';
  const STORAGE = 'gaozhong-wuli:ch46:inquiry:v1';
  try {
    const saved=JSON.parse(localStorage.getItem(STORAGE)||'null');
    if(saved?.schema===1&&typeof saved.sessionId==='string'&&saved.complete&&saved.learning?.predictions&&Array.isArray(saved.learning?.rebuild?.A)&&Array.isArray(saved.learning?.rebuild?.B)&&saved.learning?.rebuildHistory&&saved.learning?.transfers?.A&&saved.learning?.transfers?.B&&saved.learning?.paper&&Array.isArray(saved.trials)&&Array.isArray(saved.events)){
      ['sessionId','complete','learning','trials','events'].forEach(key=>{session[key]=saved[key];});
      session.trials.filter(t=>t.complete!==true&&!t.cancelled).forEach(t=>{t.cancelled=true;t.cancel_reason='page-reopened';t.ui_cancelled_iso=new Date().toISOString();});
    }
  } catch(error) { storageAvailable=false; }
  const values = { longitudinal: 8, transverse: .4 }, iso = () => new Date().toISOString(), letter = () => mode === 'longitudinal' ? 'A' : 'B';
  const fmt = n => n === null ? '不适用' : n === 0 ? '0' : Number(n.toPrecision(8)).toString().replace(/^-/, '−');
  const currentModel = () => K.model(mode, parameter);
  const scientificBeat = () => /-observe$/.test(beatId);
  const currentSample = () => { const m = currentModel(); return K.sample(m, selectedScientificTime !== null ? selectedScientificTime : u === 1 ? m.t_end_s : u * m.t_end_s); };
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('ch46:'+name, { detail }));
  function snapshot() {
    return JSON.parse(JSON.stringify({ schema: session.schema, sessionId: session.sessionId, beatId, mode, parameter_value: parameter,
      model: scientificBeat() ? currentModel() : null, sample: scientificBeat() ? currentSample() : null,
      u, tau: u, fractionMeaning: 'dimensionless slowplay/review fraction; sample.t_s is scientific SI seconds',
      viewOnly, reviewId, running: !!active, paused, predictionPaused, predictionElapsed_ms: predictionElapsed,
      controlsLocked, showE, showF, showV, showA, component, showExplanation, explanationAvailable: observeReady(letter()),
      complete: session.complete, learning: session.learning, trials: session.trials, events: session.events, required, teacherBypass, storageAvailable,
      ui_duration_ms: 4000, completionVerified: false }));
  }
  function persist(type, detail) {
    session.events.push({ type, beatId, ui_iso: iso(), detail });
    try { localStorage.setItem(STORAGE, JSON.stringify(session)); } catch (error) { storageAvailable = false; }
    emit('session', snapshot());
  }
  function el(tag, text, parent = host, cls) {
    const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; parent.append(n); return n;
  }
  function input(id, label, type = 'text', parent = host) {
    const l = el('label', label, parent); l.htmlFor = id; const n = el(type === 'textarea' ? 'textarea' : 'input', undefined, parent);
    if (type !== 'textarea') n.type = type; n.id = id; return n;
  }
  function button(id, label, fn, parent = host) {
    const n = el('button', label, parent); n.type = 'button'; n.id = id; n.onclick = fn; return n;
  }
  const actions = () => el('div', undefined, host, 'ch46-actions');
  function status() { const n = el('p',''); n.id = 'ch46-feedback'; n.setAttribute('role','status'); }
  function feedback(text) { const n = $46('ch46-feedback'); if (n) n.textContent = text; }
  function svg(tag, attrs, parent = science) {
    const n = document.createElementNS(ns,tag); Object.entries(attrs||{}).forEach(([k,v])=>n.setAttribute(k,String(v))); parent.append(n); return n;
  }
  function textSvg(parent,text,x,y,size=19,color='#1f2427',attrs={}) { const n=svg('text',{x,y,'font-size':size,fill:color,'font-family':'PingFang SC, sans-serif',...attrs},parent);n.textContent=text;return n; }
  function line(parent,x1,y1,x2,y2,color='#c4c4b9',attrs={}) { return svg('line',{x1,y1,x2,y2,stroke:color,'stroke-width':2,...attrs},parent); }
  function vector(key, ox, oy, vx, vy, scale, unit, color, visible) {
    const g=svg('g',{'data-ch46':key,'data-px-per-unit':scale,'data-unit':unit,visibility:visible?'visible':'hidden'});
    textSvg(g,key,ox-25,oy-93,21,color); textSvg(g,fmt(scale)+' px/('+unit+')',ox-88,oy+64,13,'#53616b');
    [['x',vx,ox+vx*scale,oy],['y',vy,ox,oy-vy*scale]].forEach(([axis,v,ex,ey])=>{
      const on=component==='both'||component===axis;
      const c=svg('g',{'data-component':axis,'data-value':v,visibility:on?'inherit':'hidden'},g);
      line(c,ox,oy,ex,ey,color,{'data-part':'shaft','stroke-width':3});
      if(v!==0){const dx=ex-ox,dy=ey-oy,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;svg('polygon',{points:`${ex},${ey} ${ex-ux*8-uy*4},${ey-uy*8+ux*4} ${ex-ux*8+uy*4},${ey-uy*8-ux*4}`,fill:color,'data-part':'head'},c);}
    });
    textSvg(g,`${key}ₓ=${fmt(vx)} ${unit}`,ox-85,oy+87,13,color,{'data-part':'x-label'});
    textSvg(g,`${key}ᵧ=${fmt(vy)} ${unit}`,ox-85,oy+106,13,color,{'data-part':'y-label'});
  }
  function velocityPlot(key,x0,yTop,w,h,visibleSamples,s) {
    const xmax=4e-5,ymin=-15000,ymax=15000,bottom=yTop+h;
    const px=t=>x0+t/xmax*w,py=v=>bottom-(v-ymin)/(ymax-ymin)*h;
    const g=svg('g',{'data-ch46':key+'-plot','data-x0':x0,'data-y-top':yTop,'data-width':w,'data-height':h,'data-t-max-s':xmax,'data-v-min':ymin,'data-v-max':ymax});
    line(g,x0,yTop,x0,bottom,'#6e777b');line(g,x0,py(0),x0+w,py(0),'#6e777b');
    textSvg(g,`${key==='vx_m_per_s'?'vₓ':'vᵧ'} / (m/s)`,x0,yTop-18,18);textSvg(g,'t / s',x0+w-35,bottom+32,14);
    [0,2e-5,4e-5].forEach(v=>{line(g,px(v),bottom,px(v),bottom+5);textSvg(g,fmt(v),px(v)-10,bottom+19,11);});
    [-15000,0,15000].forEach(v=>textSvg(g,String(v),x0+4,py(v)-4,11,'#53616b'));
    svg('path',{d:visibleSamples.map((p,i)=>`${i?'L':'M'}${px(p.t_s)},${py(p[key])}`).join(' '),fill:'none',stroke:'#d1741a','stroke-width':2.5,'data-ch46':key+'-line'},g);
    svg('circle',{cx:px(s.t_s),cy:py(s[key]),r:4,fill:'#c8402f','data-ch46':key+'-marker'},g);
  }
  function renderScience() {
    if(!science?.isConnected||!scientificBeat())return;
    science.replaceChildren();const m=currentModel(),s=currentSample(),all=K.samples(m),visible=all.filter(p=>p.t_s<=s.t_s);
    if(!visible.length||visible[visible.length-1].t_s!==s.t_s)visible.push(s);
    science.dataset.mode=mode;science.dataset.parameterValue=parameter;science.dataset.tS=s.t_s;science.dataset.viewOnly=viewOnly;
    const x0=140,y0=340,scale=3600,px=x=>x0+x*scale,py=y=>y0-y*scale;
    textSvg(science,`${letter()} · U=${fmt(parameter)} V；t=${fmt(s.t_s)} s`,120,160,23);
    textSvg(science,'约4秒慢放显示；科学时间见t。仅画已走轨迹与已走图点。',120,190,17,'#53616b');
    svg('rect',{x:x0,y:215,width:m.L_m*scale,height:250,fill:'#f3f1e7','data-ch46':'field-region'});
    line(science,x0,420,px(.2),420,'#53616b');[0,.05,.10,.15,.20].forEach(x=>{line(science,px(x),415,px(x),425);textSvg(science,fmt(x),px(x)-9,443,13);});
    textSvg(science,'x / m',px(.2)+8,425,16);textSvg(science,'y↑ / m；x/y均为3600 px/m',120,222,14,'#53616b');
    if(mode==='transverse'){
      [-1,1].forEach(sign=>line(science,x0,py(sign*.01),px(.10),py(sign*.01),'#59636a',{'stroke-width':5,'data-ch46':'plate','data-side':sign,'data-y-m':sign*.01}));
      line(science,px(.1),230,px(.1),410,'#a6a49b',{'stroke-dasharray':'5 5','data-ch46':'field-boundary'});
      line(science,px(.2),230,px(.2),410,'#1f8a5f',{'stroke-width':5,'data-ch46':'screen'});
      textSvg(science,'上板 y=+0.010 m',160,py(.01)-14,16);textSvg(science,'下板 y=−0.010 m',160,py(-.01)+25,16);
      textSvg(science,'场外漂移',580,252,17,'#53616b');textSvg(science,'屏',px(.2)-9,220,19,'#1f8a5f');
    }else{line(science,px(.1),240,px(.1),410,'#1f8a5f',{'stroke-dasharray':'5 5','data-ch46':'collector'});textSvg(science,'收集边界 x=0.10 m',390,244,16);}
    svg('path',{d:visible.map((p,i)=>`${i?'L':'M'}${px(p.x_m)},${py(p.y_m)}`).join(' '),fill:'none',stroke:'#2f6fd0','stroke-width':3,'data-ch46':'trajectory','data-px-per-m':scale,'data-x0':x0,'data-y0':y0});
    svg('circle',{cx:px(s.x_m),cy:py(s.y_m),r:7,fill:'#2f6fd0','data-ch46':'particle','data-x-m':s.x_m,'data-y-m':s.y_m,'data-px-per-m':scale,'data-x0':x0,'data-y0':y0});
    textSvg(science,`x=${fmt(s.x_m)} m；y=${fmt(s.y_m)} m`,120,476,17,'#2f6fd0');
    // Four separate diagrams avoid overlap; each uses the same fixed SI scale in every parameter state and mode.
    vector('E',210,558,s.Ex_N_per_C,s.Ey_N_per_C,.45,'N/C','#c8402f',showE);
    vector('F',440,558,s.Fx_N,s.Fy_N,2.8125e18,'N','#1f8a5f',showF);
    vector('v',670,558,s.vx_m_per_s,s.vy_m_per_s,.006,'m/s','#d1741a',showV);
    vector('a',890,558,s.ax_m_per_s2,s.ay_m_per_s2,9e-8,'m/s²','#c8402f',showA);
    velocityPlot('vx_m_per_s',140,715,265,113,visible,s);velocityPlot('vy_m_per_s',445,715,265,113,visible,s);
    const escale=3e19,ex=850,eg=svg('g',{'data-ch46':'energy-bars','data-zero-x':ex,'data-px-per-J':escale});
    textSvg(eg,'能量 / J（负值向左）',755,695,16);textSvg(eg,'固定3×10¹⁹ px/J',755,850,13,'#53616b');
    [['K_J','K','#2f6fd0'],['W_electric_J','W电','#d1741a'],['delta_Ep_J','ΔEp','#1f8a5f']].forEach(([key,label,color],i)=>{
      const y=713+i*41,w=s[key]*escale;textSvg(eg,label,730,y+11,15,color);line(eg,ex,y-4,ex,y+16,'#53616b');
      svg('rect',{x:ex+Math.min(0,w),y,width:Math.abs(w),height:12,fill:color,'data-ch46':'energy-bar','data-quantity':key,'data-value':s[key]},eg);textSvg(eg,fmt(s[key]),777,y+29,12,color);
    });
    const eq=svg('g',{'data-ch46':'equations',visibility:showExplanation&&observeReady(letter())?'visible':'hidden'});
    textSvg(eq,mode==='longitudinal'?'Eₓ=−U/L；W=−qUx/L=K−K₀；ΔEp=−W':'Eᵧ=U/d；场内 y=½aᵧt²；场外 y=yL+vᵧL(t−tL)',120,884,17,'#1f8a5f');
    updateReadout(s,m);const time=$46('ch46-time');if(time){time.max=m.t_end_s;time.value=s.t_s;}
  }
  function updateReadout(s,m) {
    const r=$46('ch46-readout');if(!r)return;
    r.textContent=[`t=${fmt(s.t_s)} s；${s.phase}`,`x=${fmt(s.x_m)} m；y=${fmt(s.y_m)} m`,`vₓ=${fmt(s.vx_m_per_s)} m/s；vᵧ=${fmt(s.vy_m_per_s)} m/s`,`aₓ=${fmt(s.ax_m_per_s2)} m/s²；aᵧ=${fmt(s.ay_m_per_s2)} m/s²`,`Fₓ=${fmt(s.Fx_N)} N；Fᵧ=${fmt(s.Fy_N)} N`,`Eₓ=${fmt(s.Ex_N_per_C)} N/C；Eᵧ=${fmt(s.Ey_N_per_C)} N/C`,`K=${fmt(s.K_J)} J；W电=${fmt(s.W_electric_J)} J`,`ΔEp=${fmt(s.delta_Ep_J)} J；φ=${s.phi_V===null?'不适用（场外）':fmt(s.phi_V)+' V'}`,u===1?`终端：${m.event}`:'本次尚未到终端'].join('\n');
    const out=$46('ch46-parameter-value');if(out)out.textContent=fmt(parameter)+' V';
  }
  function completed(which=letter()) { const target=which==='A'?'longitudinal':'transverse';return session.trials.filter(t=>t.mode===target&&t.complete===true); }
  function observeReady(which) { const ts=completed(which);return ts.length===required[which].length&&required[which].every((v,i)=>ts[i].parameter_value===v); }
  function eligible(id=beatId) {
    const index=LESSON23.interaction_sequence.findIndex(b=>b.id===id);
    return index>=0&&LESSON23.interaction_sequence.slice(0,index).every(b=>b.kind!=='gate'||session.complete[b.id]===true);
  }
  function foreground() { return !document.hidden&&$46('help')?.hidden!==false&&$46('cover')?.hidden!==false; }
  function controls() {
    const par=$46('ch46-parameter');if(par)par.disabled=controlsLocked||!!active;
    const count=completed().length,run=$46('ch46-run');if(run){run.disabled=!!active||count>=required[letter()].length||!eligible();run.textContent=count>=required[letter()].length?'完整指定对照已保存':`开始：本次指定U=${fmt(required[letter()][count])} V`;}
    const pause=$46('ch46-pause'),resume=$46('ch46-resume');if(pause)pause.disabled=!active||paused;if(resume)resume.disabled=!active||!paused;
    const time=$46('ch46-time');if(time)time.disabled=!!active||!viewOnly||!reviewId;
    const explain=$46('ch46-show-explanation');if(explain)explain.disabled=!observeReady(letter());
    const next=$46('ch46-continue');if(next&&scientificBeat())next.disabled=!observeReady(letter())||!eligible();
  }
  function history() {
    const h=$46('ch46-history');if(!h)return;h.replaceChildren();const ts=completed();
    const count=el('p',`完整对照 ${ts.length} / ${required[letter()].length}；顺序含重复，取消不计。`,h);count.id='ch46-comparison';
    ts.forEach(t=>{const m=K.model(t.mode,t.parameter_value),s=K.sample(m,m.t_end_s);const row=el('p',`${t.sequence} · U=${fmt(t.parameter_value)} V · ${m.event} · x=${fmt(s.x_m)} m · y=${fmt(s.y_m)} m`,h,'ch46-record');row.dataset.trialId=t.id;});
    const select=$46('ch46-review-trial');if(select){select.replaceChildren();el('option','选择已完成试次复看',select).value='';ts.forEach(t=>{el('option',`${t.sequence} · ${fmt(t.parameter_value)} V · 已完成`,select).value=t.id;});select.value=reviewId||'';}
    controls();
  }
  function pauseRun(reason) {
    if(!active||paused)return;paused=true;active.last=null;persist('pause',{reason,trial_id:active.trial.id});controls();feedback('已暂停。请显式点击恢复。');
  }
  function cancel(reason) {
    if(!active)return;const t=active.trial;t.cancelled=true;t.cancel_reason=reason;t.ui_cancelled_iso=new Date().toISOString();active=null;paused=false;
    if(raf!==null)cancelAnimationFrame(raf);raf=null;persist('cancel',{reason,trial_id:t.id});controls();
  }
  function tickRun(now) {
    if(!active)return;
    if(!foreground()||!P.playing)pauseRun(document.hidden?'background':'player-pause-or-help');
    if(!paused){
      if(active.last!==null)active.elapsed+=Math.min(100,Math.max(0,now-active.last));active.last=now;u=Math.min(1,active.elapsed/4000);renderScience();
      if(u===1){const t=active.trial;t.complete=true;t.ui_completed_iso=iso();t.samples=K.samples(currentModel());active=null;paused=false;raf=null;viewOnly=true;reviewId=t.id;
        history();persist('trial-complete',{trial_id:t.id});emit('trial',JSON.parse(JSON.stringify(t)));feedback('完整过程已保存；重复对照单独保留。');return;}
    }
    raf=requestAnimationFrame(tickRun);
  }
  function startRun() {
    if(active||!scientificBeat()||!eligible()||!foreground())return;const which=letter(),count=completed().length;
    if(count>=required[which].length)return;
    if(parameter!==required[which][count]){feedback(`请把U设为本次指定的 ${fmt(required[which][count])} V。`);return;}
    const first=session.learning.predictions[which];if(!first)return;
    const t={id:session.sessionId+'-t'+(session.trials.length+1),sequence:session.trials.length+1,mode,parameter_value:parameter,complete:false,
      ui_started_iso:iso(),ui_completed_iso:'',prediction_choice:first.choice,prediction_reason:first.reason};
    session.trials.push(t);active={trial:t,elapsed:0,last:null};u=0;selectedScientificTime=null;paused=false;viewOnly=false;reviewId=null;setPlaying(true);controls();renderScience();persist('trial-start',{trial_id:t.id});raf=requestAnimationFrame(tickRun);
  }
  function continueButton(predicate, mark=true) {
    const n=button('ch46-continue','继续',()=>{
      if(!predicate()||!eligible())return;if(mark){session.complete[beatId]=true;persist('gate-complete',{gate:beatId});}
      const done=currentDone;teardown('continue');if(done)done();
    },actions());n.disabled=!predicate()||!eligible();n.className='ch46-primary';return n;
  }
  function download(name,text,type) { const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
  function toolbar() {
    if($46('ch46-toolbar'))return;const bar=el('div',undefined,$46('ui'));bar.id='ch46-toolbar';
    const teacher=input('ch46-teacher','教师跳转','checkbox',bar);teacher.checked=teacherBypass;teacher.onchange=()=>{teacherBypass=teacher.checked;persist('teacher-navigation',{enabled:teacherBypass});};
    button('ch46-export-csv','保存CSV',()=>download('ch46-raw.csv',K.toCSV(session.trials,JSON.stringify({complete:session.complete,learning:session.learning})),'text/csv;charset=utf-8'),bar);
    button('ch46-export-json','保存记录',()=>download('ch46-session.json',JSON.stringify(snapshot(),null,2),'application/json'),bar);
  }
  function teardown(reason) {
    cancel(reason);if(timer!==null)clearInterval(timer);timer=null;host?.remove();host=null;$46('ch46-toolbar')?.remove();currentDone=null;
  }
  function beginPanel(kind,done) {
    teardown('leave-beat');beatId=kind;currentDone=done;
    if(kind.startsWith('a-'))mode='longitudinal';else if(kind.startsWith('b-'))mode='transverse';
    parameter=values[mode];u=0;selectedScientificTime=null;viewOnly=false;reviewId=null;showExplanation=false;
    host=el('section',undefined,$46('ui'));host.id='ch46-panel';host.dataset.beat=kind;host.setAttribute('aria-label','带电粒子动态探究任务');
    toolbar();P.cleanup.push(()=>teardown('leave-beat'));
  }
  function prediction(which) {
    el('h2',which+' · 先独立预测30秒');
    el('p',which==='A'?'同一正离子沿+x进入。U=φ(L)−φ(0)逐渐增大，粒子会一直减速直至所有U都能到达右侧吗？速度为0时力也一定为0吗？':'正离子沿+x进入平行板。改变U=φ下−φ上，粒子总能穿过吗？成功离场后，竖直速度会归零吗？');
    el('p','保留首次判断与原理由，允许错误；观察之后再修改解释。',host,'ch46-note');
    const clock=el('p','独立思考 0 / 30 秒');clock.id='ch46-countdown';
    const label=el('label','你的判断');label.htmlFor='ch46-predict-choice';const choice=el('select');choice.id='ch46-predict-choice';
    ['请选择','会 / 是','不会 / 否','暂不能判断'].forEach((v,i)=>{el('option',v,choice).value=i?String(i):'';});
    const reason=input('ch46-predict-reason','首次原理由','textarea');const original=el('p','',host,'ch46-record');original.id='ch46-prediction-original';status();
    const save=button('ch46-predict-save','保存首次预测',()=>{
      if(!eligible()||session.learning.predictions[which]||predictionElapsed<30000||!choice.value||!reason.value.trim()){feedback('请完成30秒有效思考并保留判断与理由。');return;}
      session.learning.predictions[which]={choice:choice.value,reason:reason.value,elapsed_ms:predictionElapsed,ui_iso:iso(),causalVerified:false};persist('prediction-first',{which});saved();
    },actions());save.disabled=true;
    const pa=actions();button('ch46-pause','暂停独立思考',()=>{predictionPaused=true;setPlaying(false);},pa);
    button('ch46-resume','恢复独立思考',()=>{if(foreground()){predictionPaused=false;predictionLast=performance.now();setPlaying(true);}},pa);
    const next=continueButton(()=>!!session.learning.predictions[which]);
    function saved(){const p=session.learning.predictions[which];if(!p)return;choice.value=p.choice;reason.value=p.reason;choice.disabled=reason.disabled=save.disabled=true;next.disabled=!eligible();original.textContent='首次判断：'+p.choice+'；原理由：'+p.reason;clock.textContent='首次预测已保存，原记录保留。';}
    predictionElapsed=0;predictionLast=performance.now();predictionPaused=false;
    timer=setInterval(()=>{const now=performance.now();if(!foreground()||!P.playing)predictionPaused=true;if(!predictionPaused)predictionElapsed+=Math.min(500,Math.max(0,now-predictionLast));predictionLast=now;
      if(!session.learning.predictions[which]){clock.textContent=`独立思考 ${Math.min(30,Math.floor(predictionElapsed/1000))} / 30 秒${predictionPaused?'（暂停，请显式恢复）':''}`;save.disabled=predictionElapsed<30000||!eligible();}},100);saved();
  }
  const commonConditions=['正试探离子q=+1.6×10⁻¹⁹ C，m=3.2×10⁻²⁶ kg为教学模型，不代表某实际同位素。','每次独立从x=y=0、vₓ=10⁴ m/s、vᵧ=0出发；L=.10 m。','真空、经典非相对论，无重力、磁场、相互作用、空气阻力或辐射；预设外场不受粒子影响，忽略边缘效应。','只开放带符号U；约4秒为慢放显示，科学时间通常10⁻⁵ s；不能把慢放当作运动计时。'];
  function fixed(which) {
    el('h2',which+' · 固定条件与唯一参数');commonConditions.forEach(t=>el('p',t));
    const rows=which==='A'?['U=φ(L)−φ(0)，φ(0)=0；−10至20 V，步2 V，共16值，默认8 V。','x向右，首程到边界或返抵入口即终止；终端用场内极限。']:['U=φ下−φ上；y向上，d=.020 m，D=.10 m，两板为吸收边界。','−1.6至1.6 V，步.2 V，共17值，默认.4 V；成功离场后硬边界近似为无场直线漂移。','首次接触即终止，记录接触前入射状态；不模拟吸收后停止、反弹或穿板。'];rows.forEach(t=>el('p',t));
    const ack=input('ch46-fixed-ack','我已逐项辨认固定条件与唯一参数','checkbox');ack.checked=session.complete[beatId]===true;
    const next=continueButton(()=>ack.checked);ack.onchange=()=>{next.disabled=!ack.checked||!eligible();};
  }
  function observation(which) {
    el('h2',which+' · 完整动态对照');el('p','指定顺序：'+required[which].map(fmt).join('、')+' V。默认先看初态，不计完整试次。');
    el('p','每次独立出发；离拍、取消与复位不计完整。选择已完成试次才能自由回看科学时间。',host,'ch46-note');
    const cfg=K.settings(mode),range=input('ch46-parameter','带符号电势差 U / V','range');
    Object.assign(range,{min:cfg.values[0],max:cfg.values[cfg.values.length-1],step:which==='A'?2:.2,value:parameter});const out=el('output','');out.id='ch46-parameter-value';out.htmlFor=range.id;
    range.oninput=()=>{if(active||controlsLocked)return;const i=which==='A'?Math.round((Number(range.value)+10)/2):Math.round(Number(range.value)*5)+8;parameter=cfg.values[i];values[mode]=parameter;u=0;selectedScientificTime=null;viewOnly=false;reviewId=null;renderScience();controls();};
    const lock=input('ch46-lock','锁定当前参数（复位保持）','checkbox');lock.checked=controlsLocked;lock.onchange=()=>{controlsLocked=lock.checked;controls();persist('lock',{locked:controlsLocked,parameter_value:parameter});};
    const toggles=el('div',undefined,host,'ch46-toggles');
    [['e','场强 E',()=>showE,v=>showE=v],['f','电场力 F',()=>showF,v=>showF=v],['v','速度 v',()=>showV,v=>showV=v],['a','加速度 a',()=>showA,v=>showA=v]].forEach(([k,label,get,set])=>{const c=input('ch46-show-'+k,label,'checkbox',toggles);c.checked=get();c.onchange=()=>{set(c.checked);renderScience();};});
    const cl=el('label','箭头分量');cl.htmlFor='ch46-component';const comp=el('select');comp.id='ch46-component';[['both','x/y两分量'],['x','仅x分量'],['y','仅y分量']].forEach(([v,l])=>{el('option',l,comp).value=v;});comp.value=component;comp.onchange=()=>{component=comp.value;renderScience();};
    const a=actions();button('ch46-run','开始完整对照',startRun,a);button('ch46-pause','暂停',()=>pauseRun('explicit-pause'),a);
    button('ch46-resume','恢复本次对照',()=>{if(!active||!paused||!foreground())return;paused=false;active.last=null;setPlaying(true);persist('resume',{trial_id:active.trial.id});controls();},a);
    button('ch46-cancel','取消本次（不计完整）',()=>{cancel('explicit-cancel');u=0;selectedScientificTime=null;viewOnly=false;reviewId=null;renderScience();history();},a);
    button('ch46-reset','复位到初态',()=>{cancel('reset');if(!controlsLocked)parameter=cfg.default;values[mode]=parameter;range.value=parameter;u=0;selectedScientificTime=null;viewOnly=false;reviewId=null;renderScience();history();},a);
    const rl=el('label','复看完整试次（不新增记录）');rl.htmlFor='ch46-review-trial';const review=el('select');review.id='ch46-review-trial';
    review.onchange=()=>{const t=completed().find(t=>t.id===review.value);if(!t)return;if(controlsLocked&&parameter!==t.parameter_value){feedback('参数已锁定；请先解锁再复看其他U。');review.value=reviewId||'';return;}cancel('review');parameter=t.parameter_value;values[mode]=parameter;range.value=parameter;u=1;selectedScientificTime=null;viewOnly=true;reviewId=t.id;renderScience();controls();persist('review',{trial_id:t.id});};
    const time=input('ch46-time','复看科学时间 t / s（仅已完成试次可调）','number');Object.assign(time,{min:0,max:currentModel().t_end_s,step:'any',value:0,disabled:true});
    time.oninput=()=>{if(active||!viewOnly||!reviewId)return;const t=Number(time.value),m=currentModel();if(!time.value.trim()||!Number.isFinite(t)||t<0||t>m.t_end_s){feedback('请填合法科学时间，不截断越界输入。');return;}selectedScientificTime=t;u=t===m.t_end_s?1:t/m.t_end_s;renderScience();};
    const readout=el('div');readout.id='ch46-readout';
    const explanation=input('ch46-show-explanation','完整指定对照后显示方程','checkbox');explanation.checked=showExplanation;explanation.onchange=()=>{if(observeReady(which)){showExplanation=explanation.checked;renderScience();}};
    const hist=el('div');hist.id='ch46-history';status();continueButton(()=>observeReady(which));renderScience();history();
  }
  const rebuildQuestions={
    A:['用U=0、8、10、12 V的完整轨迹说明“能到达”“边界恰好停下”“转向后返回”如何区分。转向点速度0时，电场力和加速度是否也为0？引用数据修改原理由。','用U=−10和8 V及重复8 V比较vₓ—t和K/W/ΔEp。若vₓ为负而K为正，是否矛盾？用W=q(φ初−φ末)、ΔK=W解释正负与返回入口的能量账本。'],
    B:['对照±1.6、±.8、±.4和0 V的终端：哪些成功离场、哪些撞板？±.8在板端角点命中为什么不能当作出射屏点？请引用完整记录。','对比.4 V的场内/场界/场外状态及重复.4 V。离场后Fᵧ=0但vᵧ为何不为0？从切线、vᵧ—t及K/W/ΔEp说明场外为何不能继续画抛物线。']
  };
  function rebuild(which,index) {
    el('h2',`${which} · 重建理由 ${index+1}`);el('p',rebuildQuestions[which][index]);
    const first=session.learning.predictions[which];const o=el('p',first?'首次原理由：'+first.reason:'尚无首次预测；教师跳转不代答。',host,'ch46-record');o.id='ch46-prediction-original';
    const reason=input('ch46-rebuild-reason','用完整记录与反例重建理由','textarea');const prev=session.learning.rebuild[which][index];if(prev)reason.value=prev.reason;status();
    const next=continueButton(()=>!!session.learning.rebuild[which][index]);
    button('ch46-rebuild-save','保存本次重构',()=>{if(!eligible()||!observeReady(which)||!reason.value.trim()){feedback('请先完成前置任务，再写下数据依据与解释。');return;}
      const record={reason:reason.value,prompt:rebuildQuestions[which][index],original_reason:first?.reason||'',causalVerified:false,ui_iso:iso()};
      session.learning.rebuild[which][index]=record;session.learning.rebuildHistory[which].push({...record,index});persist('rebuild',{which,index});next.disabled=false;feedback('已保留表达；因果理解待教师核验。');},actions());
  }
  function strictNumber(text) { const t=text.trim();return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t)?Number(t):NaN; }
  function transfer(which) {
    el('h2',which+' · 新条件双数值迁移');
    el('p',which==='A'?'同q/m、L=.10 m，初速改为2×10⁴ m/s，阻滞U=20 V。求临界阻滞电压Ucrit / V和末速vexit / (m/s)，说明能否到达并写理由。':'同q/m/v₀/L/d、U=.4 V，屏后距离改为D=.20 m。求yexit / m与yscreen / m，说明场外F=0但vᵧ不为0。');
    const first=input('ch46-transfer-first',which==='A'?'Ucrit / V':'yexit / m'),second=input('ch46-transfer-second',which==='A'?'vexit / (m/s)':'yscreen / m');
    const reason=input('ch46-transfer-reason','列式与因果理由','textarea');status();const record=session.learning.transfers[which];
    if(record.accepted){first.value=record.accepted.first_raw;second.value=record.accepted.second_raw;reason.value=record.accepted.reason;}
    const next=continueButton(()=>!!record.accepted);
    button('ch46-transfer-save','保存并检查双数值',()=>{if(!eligible()){feedback('请先完成前置任务；教师仅可导航。');return;}
      const a=strictNumber(first.value),b=strictNumber(second.value),target=which==='A'?[40,14142.13562373095]:[.005,.025];
      const numeric=Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-target[0])<=Math.abs(target[0])*1e-5&&Math.abs(b-target[1])<=Math.abs(target[1])*1e-5;
      const attempt={first_raw:first.value,second_raw:second.value,first_value:Number.isFinite(a)?a:null,second_value:Number.isFinite(b)?b:null,reason:reason.value,numericAccepted:numeric,reasonPresent:!!reason.value.trim(),causalVerified:false,ui_iso:iso()};record.attempts.push(attempt);
      if(numeric&&attempt.reasonPresent){record.accepted=attempt;next.disabled=false;feedback('双数值相符，理由已保留；因果解释仍待教师核验。');}else feedback('本次尝试已保留。请分别核对两个数值、单位与理由。');persist('transfer-attempt',{which,attempt});
    },actions());
  }
  function paperDownload(which) {
    const a=document.createElement('a');a.href='resources/paper-tasks.html';a.download='ch46-paper-tasks.html';a.click();
    if(which)session.learning.paper[which]={...session.learning.paper[which],downloaded:true,planned_minutes:10,completionVerified:false,ui_iso:iso()};persist('paper-download',{which,completionVerified:false});
  }
  function paperLinks() { const p=el('p');const a=el('a','打开可打印纸笔任务',p);a.href='resources/paper-tasks.html';a.target='_blank';a.rel='noopener';const b=el('a','下载13列空白记录CSV',el('p'));b.href='resources/observation-blank.csv';b.download='ch46-observation-blank.csv'; }
  function paper(which) {
    el('h2',which+' · 同节离屏纸笔10分钟');el('p','留在同一节课，独立画图、列式与解释，由教师核验。A、B各10分钟，共20分钟。领取和下载不证明作答完成。');
    el('p',which==='A'?'画临界与反射过程，分别用牛顿定律和动能定理求阈值，说明转向处力不为0。':'画成功离场切线与碰板端点，计算新D的两个偏移，解释F=0不等于vᵧ=0。');paperLinks();
    button('ch46-paper-download','下载纸笔任务',()=>paperDownload(which),actions());
    const next=continueButton(()=>!!session.learning.paper[which]?.acknowledged);
    button('ch46-paper-ack','已领取，仍待教师核验',()=>{if(!eligible())return;session.learning.paper[which]={...session.learning.paper[which],acknowledged:true,planned_minutes:10,completionVerified:false,ui_iso:iso()};persist('paper-acknowledged',{which,completionVerified:false});next.disabled=false;},actions());
  }
  function readonly(kind) {
    el('h2',kind==='drift-tubes'?'漂移管：半周期与√n（只读）':'示波管：信号与扫描（只读）');
    const rows=kind==='drift-tubes'?['理想漂移管内无场，电子在管内匀速；加速只发生在管间隙。','忽略过隙时间，每次过隙增加动能eUacc；第n管内vₙ=√(2neUacc/m)。','管内飞行时间匹配交流半周期T/2，所以lₙ=(T/2)vₙ∝√n。此处不新增自由参数或试次。']:['电子枪加速后进入两组偏转板；无偏转电压时打在屏中心。','一组偏转随待测电信号，另一组用扫描电压把时间映射到屏幕水平位置。','周期信号与扫描同步才有稳定图像。这里是原理补充，本课B没有模拟时变扫描场。'];rows.forEach(t=>el('p',t));continueButton(()=>true,false);
  }
  function open(kind,done) {
    beginPanel(kind,done);const which=letter();
    if(kind.endsWith('-predict'))prediction(which);else if(kind.endsWith('-fixed'))fixed(which);else if(kind.endsWith('-observe'))observation(which);
    else if(/-rebuild[12]$/.test(kind))rebuild(which,kind.endsWith('1')?0:1);else if(kind.endsWith('-transfer'))transfer(which);else if(kind.endsWith('-paper'))paper(which);else readonly(kind);
  }
  function neutral(kind,heading,rows,marks,markNames) {
    const p=panel(0);p.id='ch46-canvas';p.dataset.beat=kind;science=p;textSvg(p,heading,120,112,30);
    rows.forEach((t,i)=>{const g=svg('g',{},p);textSvg(g,t,130,260+i*108,23,['#2f6fd0','#c8402f','#1f8a5f','#53616b'][i%4]);if(marks&&markNames?.[i]){put(g,{o:0});show(g,marks(markNames[i]));}});return p;
  }
  function draw(kind) {
    beatId=kind;if(kind.startsWith('a-'))mode='longitudinal';else if(kind.startsWith('b-'))mode='transverse';parameter=values[mode];u=0;selectedScientificTime=null;viewOnly=false;reviewId=null;
    const heading=LESSON23.interaction_sequence.find(b=>b.id===kind)?.title||kind;
    science=neutral(kind,heading,/-(predict|fixed)$/.test(kind)?['先独立判断，保留原理由','条件确认前不显示科学图或跨U结论','完成观察后再重建解释']:[]);
    if(kind.endsWith('-observe'))renderScience();
  }
  function media(kind,marks) {
    beatId=kind;science=null;
    if(kind==='final1'){const p=panel(0);p.id='ch46-canvas';p.dataset.beat=kind;return;}
    const pages={
      intro:['同一套力学方法，两个独立电场探究',['轴向：阻滞、临界、反射与加速','横向：偏转、离场切线与碰板','先预测，再按指定顺序做完整动态对照','同节纸笔A10+B10分钟，教师核验']],
      accelerate:['加速电场 · 先说明符号',['W=q(φ初−φ末)=ΔK，q带正负号','从静止加速且Uacc>0：|q|Uacc=½mv²','电子q=−e，向高电势运动时电功为正','牛顿定律看过程，动能定理看能量']],
      deflect:['偏转电场 · 分方向看',['场内：x方向匀速，y方向匀加速','x=v₀t；y=½aᵧt²；aᵧ=qEᵧ/m','运动必须受板边界约束','下一段自行观察完整轨迹与两方向速度']],
      q1:['快速检查 · 原题独立列式',['电子q=−e；加速电功为正','Uacc是正的加速电压大小','请在题卡计算并保留两位有效数字']],
      q2:['快速检查 · 原题独立判断',['说明初速度方向与场方向','分别检查两个方向的力']],
      gravity:['什么时候要考虑重力',['比较|qE|与mg及具体精度要求','微观粒子不能只凭名称就断言忽略重力','油滴、尘埃、小球也须按情境比较','题目明示“不计重力”时按模型处理']],
      screen:['分段看荧光屏位置',['成功离场后：沿出射切线直线漂移','y屏=y出+vᵧ出D/v₀','场外F=0，但vᵧ不必为0','碰板即终止，没有该试次的屏点']],
      methodcard: ['例题精讲', LESSON23.workedExample],
      review:['本课速查',['一般电功W=q(φ初−φ末)','偏转：两个方向分别看','成功离场沿切线；碰板即终止','重力是否忽略要比较数量级']],
      wrap:['带走四点 · 保留证据',['一般电功带符号；正Uacc配|q|','偏转：两个方向分别看','成功离场沿切线，碰板不延伸','重力是否忽略，要看条件与数量级']],
      finish:['屏幕探究结束 · 纸笔待核验',['首次预测、完整与重复对照已留证','两次重构与全部迁移尝试需教师复核','同节纸笔A10+B10分钟','下载、领取、旁路均不授予整课完成']]
    };
    const map={intro:['title'],accelerate:['go','force'],deflect:['go','combine'],gravity:['go','combine','force'],screen:['go','combine'],methodcard:['s1','s2','s3','s4'],review:['r1','r2','r3','r4'],wrap:['w1','w2','w3','w4']};
    const [heading,rows]=pages[kind];neutral(kind,heading,rows,marks,map[kind]);toolbar();P.cleanup.push(()=>teardown('leave-media'));
  }
  function finish(done) {
    beginPanel('finish',done);el('h2','屏幕探究结束');el('p',`完整动态对照 ${session.trials.filter(t=>t.complete===true).length} 次；首次预测、重构与全部迁移尝试均可导出。`);
    el('p','同节离屏纸笔A、B各10分钟，待教师核验。领取、下载和教师导航都不授予整课完成。');paperLinks();
    button('ch46-paper-download','下载纸笔任务',()=>paperDownload(null),actions());button('ch46-finish-review','回看本课对照',()=>{hideCover();seek(LESSON23.interaction_sequence.findIndex(b=>b.id==='a-observe'),false);},actions());
    // Last ask deliberately stays open; receipt never certifies whole-lesson completion.
  }
  function guard(index) {
    if(teacherBypass)return index;
    for(let i=0;i<index;i++){const b=LESSON23.interaction_sequence[i];if(b?.kind==='gate'&&!session.complete[b.id])return i;}return index;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseRun('background');predictionPaused=true;predictionLast=performance.now();setPlaying(false);}});
  document.addEventListener('click',event=>{if(event.target.closest('#bPlay,#bHelp')){pauseRun('player-control');predictionPaused=true;}},true);
  document.addEventListener('keydown',event=>{if(/INPUT|TEXTAREA|SELECT/.test(event.target.tagName))return;if(event.key===' '||event.key==='?'){pauseRun('player-keyboard');predictionPaused=true;}},true);
  root.addEventListener('pagehide',()=>cancel('pagehide'));
  root.Ch46UI=Object.freeze({open,draw,media,finish,snapshot,cancel,guard});
})(typeof window === 'object' ? window : globalThis);
// CH46_UI_APPEND_END
