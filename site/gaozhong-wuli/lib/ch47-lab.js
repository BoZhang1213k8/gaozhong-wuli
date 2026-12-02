/* CH47 PURE KERNEL v2 — immutable prefix; UI may only follow the end marker. */
(function (root) {
  'use strict';
  const identities = new WeakSet();
  const modelFields = ['mode','parameter_value','parameter_unit','t_end_s','t_cutoff_s','cutoff_in_window','event','source_voltage_V','capacity_C','commanded_current_A','n_per_m3','S_m2','e_C','carrier_q_C','drift_vx_m_per_s','L_m','E_x_V_per_m','electron_electric_Fx_N','electron_collision_Fx_N','mean_net_Fx_N','mean_ax_m_per_s2'];
  const sampleFields = ['t_s','phase','I_A','Q_passed_C','N_passed','Q_remaining_C','voltage_V','W_delivered_J','E_remaining_J','x_mean_m','vx_mean_m_per_s','ax_mean_m_per_s2','E_x_V_per_m','F_electric_x_N','F_collision_x_N','F_net_x_N','carrier_displacement_volume_m3'];
  const csvFields = ['trial_id','sequence','mode','parameter_value','parameter_unit','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso','event','t_end_s','t_cutoff_s'].concat(sampleFields, ['latest_session_summary','summary_scope']);
  const scope = 'latest-session-summary; not contemporaneous per trial';
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) { freeze(value[key]); });
      Object.freeze(value);
    }
    return value;
  }
  function arity(actual, expected) { if (actual !== expected) throw new TypeError('Invalid arity'); }
  function modeCheck(mode) { if (typeof mode !== 'string' || (mode !== 'capacity' && mode !== 'section')) throw new TypeError('Invalid mode'); }
  function parameterCheck(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 4 || !Number.isInteger(value * 2)) throw new TypeError('Invalid canonical parameter');
  }
  function identityCheck(value) { if (!value || !identities.has(value)) throw new TypeError('Unknown model identity'); }
  function settings(mode) {
    arity(arguments.length, 1); modeCheck(mode);
    return freeze({mode:mode, parameter_key:mode === 'capacity' ? 'commanded_current_A' : 'S_mm2', parameter_unit:mode === 'capacity' ? 'A' : 'mm^2', min:0, max:4, step:0.5, default:1, values:[0,0.5,1,1.5,2,2.5,3,3.5,4], required_trials:[0,0.5,1,2,4,1], t_end_s:mode === 'capacity' ? 7200 : 20, prediction_active_s:30, playback_active_s:4, paper_minutes:10});
  }
  function model(mode, parameter) {
    arity(arguments.length, 2); modeCheck(mode); parameterCheck(parameter);
    parameter = parameter === 0 ? 0 : parameter;
    const a = mode === 'capacity', connected = !a && parameter > 0;
    const cut = a && parameter > 0 ? 7200 / parameter : null;
    const value = {
      mode:mode, parameter_value:parameter, parameter_unit:a ? 'A' : 'mm^2', t_end_s:a ? 7200 : 20,
      t_cutoff_s:cut, cutoff_in_window:a && cut !== null && cut <= 7200,
      event:a ? (parameter === 0 ? 'no-load' : cut <= 7200 ? 'cutoff' : 'still-powered') : connected ? 'steady-transport' : 'open-gap',
      source_voltage_V:a ? 6 : 0.01, capacity_C:a ? 7200 : null, commanded_current_A:a ? parameter : null,
      n_per_m3:a ? null : 6.25e28, S_m2:a ? null : parameter * 1e-6, e_C:1.6e-19, carrier_q_C:a ? null : -1.6e-19,
      drift_vx_m_per_s:connected ? -1e-4 : null, L_m:a ? null : 0.01, E_x_V_per_m:connected ? 1 : null,
      electron_electric_Fx_N:connected ? -1.6e-19 : null, electron_collision_Fx_N:connected ? 1.6e-19 : null,
      mean_net_Fx_N:connected ? 0 : null, mean_ax_m_per_s2:connected ? 0 : null
    };
    identities.add(value); return freeze(value);
  }
  function sample(value, t) {
    arity(arguments.length, 2); identityCheck(value);
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > value.t_end_s) throw new TypeError('Invalid SI time');
    const a = value.mode === 'capacity', connected = !a && value.parameter_value > 0;
    const cutoff = a && value.t_cutoff_s !== null && t >= value.t_cutoff_s;
    const q = t === 0 ? 0 : a ? (cutoff ? 7200 : value.commanded_current_A * t) : value.parameter_value * t;
    const current = a ? (cutoff ? 0 : value.commanded_current_A) : value.parameter_value;
    const wholeSeconds = a ? Math.floor(t) : 0;
    const remaining = a ? (cutoff ? 0 : (7200 - value.commanded_current_A * wholeSeconds) - value.commanded_current_A * (t - wholeSeconds)) : null;
    return freeze({
      t_s:t === 0 ? 0 : t, phase:a ? (value.commanded_current_A === 0 ? 'no-load' : cutoff ? 'cutoff-right-limit' : 'active') : connected ? 'steady' : 'open-gap',
      I_A:current, Q_passed_C:q, N_passed:t === 0 || value.parameter_value === 0 ? 0 : a && cutoff ? 7200 / value.e_C : (value.parameter_value / value.e_C) * t, Q_remaining_C:remaining,
      voltage_V:a ? (cutoff ? 0 : 6) : 0.01, W_delivered_J:a ? (t === 0 || value.commanded_current_A === 0 ? 0 : cutoff ? 43200 : (6 * value.commanded_current_A) * t) : q === 0 ? 0 : value.source_voltage_V * q,
      E_remaining_J:a ? 6 * remaining : null,
      x_mean_m:connected ? (t === 0 ? 0 : -1e-4 * t) : null, vx_mean_m_per_s:connected ? -1e-4 : null,
      ax_mean_m_per_s2:connected ? 0 : null, E_x_V_per_m:connected ? 1 : null,
      F_electric_x_N:connected ? -1.6e-19 : null, F_collision_x_N:connected ? 1.6e-19 : null, F_net_x_N:connected ? 0 : null,
      carrier_displacement_volume_m3:a ? null : connected ? (t === 0 ? 0 : value.S_m2 * 1e-4 * t) : 0
    });
  }
  function samples(value) {
    arity(arguments.length, 1); identityCheck(value);
    const times = [];
    for (let i = 0; i <= 100; i += 1) times.push(i === 100 ? value.t_end_s : value.t_end_s * (i / 100));
    if (value.mode === 'capacity' && value.t_cutoff_s > 0 && value.t_cutoff_s < value.t_end_s && !times.includes(value.t_cutoff_s)) times.push(value.t_cutoff_s);
    times.sort(function (a, b) { return a - b; });
    return freeze(times.map(function (t) { return sample(value, t); }));
  }
  function textCheck(value) { if (typeof value !== 'string') throw new TypeError('Expected primitive text'); return value; }
  function cell(value) {
    if (value === null) return '';
    if (typeof value === 'number') return String(value);
    let text = textCheck(value);
    if (/^[\s\x00-\x1f\x7f-\x9f]*[=+\-@\u2212]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function toCSV(trials, sessionSummaryPrimitiveString) {
    arity(arguments.length, 2);
    if (!Array.isArray(trials)) throw new TypeError('Expected trials array');
    textCheck(sessionSummaryPrimitiveString);
    const rows = [csvFields.join(',')];
    trials.forEach(function (trial) {
      if (!trial || typeof trial !== 'object') throw new TypeError('Invalid trial');
      if (trial.complete !== true) return;
      const value = model(trial.mode, trial.parameter_value);
      if (!Number.isSafeInteger(trial.sequence) || trial.sequence <= 0) throw new TypeError('Invalid sequence');
      ['trial_id','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso'].forEach(function (key) { textCheck(trial[key]); });
      samples(value).forEach(function (point) {
        const row = [trial.trial_id,trial.sequence,value.mode,value.parameter_value,value.parameter_unit,trial.prediction_choice,trial.prediction_reason,trial.ui_started_iso,trial.ui_completed_iso,value.event,value.t_end_s,value.t_cutoff_s];
        sampleFields.forEach(function (key) { row.push(point[key]); });
        row.push(sessionSummaryPrimitiveString, scope); rows.push(row.map(cell).join(','));
      });
    });
    return '\ufeff' + rows.join('\r\n') + '\r\n';
  }
  const api = freeze({model:model,settings:settings,sample:sample,samples:samples,toCSV:toCSV,modelFields:modelFields,sampleFields:sampleFields,csvFields:csvFields,summary_scope:scope});
  root.Ch47Lab = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
}(typeof globalThis === 'object' ? globalThis : this));
/* CH47_KERNEL_END_v3 */
/* CH47 UI — appended after the frozen v2 prefix; no initialization in Node. */
(function (root) {
  'use strict';
  if (!root.document) return;
  const K = root.Ch47Lab;
  const order = [0, 0.5, 1, 2, 4, 1];
  const gateNames = ['prediction', 'conditions', 'six-complete-trials', 'reconstruct-one', 'reconstruct-two', 'transfer', 'paper-claim'];
  function freshMode() { return {parameter:1, locked:false, prediction:null, predictionSeconds:0, predictionDraft:{choice:'',reason:''}, conditions:false, revisions:[], revisionDrafts:['',''], transfers:[], transferDraft:{one:'',two:'',reason:''}, paperClaims:[], paperStartedISO:null, conclusionOpen:false}; }
  const session = {schema:'ch47-session-v2', modelGenerated:true, measured:false, startedISO:new Date().toISOString(), causalVerified:false, completionVerified:false, modes:{capacity:freshMode(),section:freshMode()}, trials:[], latestSummary:'', events:[]};
  let active = null;
  let teacherNavigation = false;
  const el = id => document.getElementById(id);
  const iso = () => new Date().toISOString();
  function log(type, data) { session.events.push({type:type,at:iso(),...data}); }
  function completed(mode) { return session.trials.filter(t => t.mode === mode && t.complete === true); }
  function gates(mode) {
    const s = session.modes[mode];
    return [!!s.prediction,s.conditions,completed(mode).length >= 6,!!s.revisions[0],!!s.revisions[1],s.transfers.some(t => t.numericVerified),s.paperClaims.length > 0];
  }
  function eligible(mode, gate) {
    const i = gateNames.indexOf(gate);
    return i >= 0 && gates(mode).slice(0,i).every(Boolean);
  }
  function text(tag, value, cls) { const n = document.createElement(tag); n.textContent = value; if (cls) n.className = cls; return n; }
  function preserveDrafts() {
    if (!active) return;
    const s = session.modes[active.mode];
    s.predictionDraft = {choice:el('ch47-prediction-choice').value,reason:el('ch47-prediction-reason').value};
    s.revisionDrafts = [el('ch47-revision-one').value,el('ch47-revision-two').value];
    s.transferDraft = {one:el('ch47-transfer-one').value,two:el('ch47-transfer-two').value,reason:el('ch47-transfer-reason').value};
    session.latestSummary = el('ch47-summary').value;
  }
  function cancel(reason) {
    if (!active || !active.running) return;
    active.running.complete = false;
    active.running.ui_cancelled_iso = iso();
    active.running.cancel_reason = reason;
    active.running.last_scientific_t_s = active.scientificT;
    log('trial-cancelled',{trial_id:active.running.trial_id,reason:reason});
    active.running = null; active.elapsed = 0;
  }
  function detach() {
    if (!active) return;
    preserveDrafts(); cancel('leave-beat');
    cancelAnimationFrame(active.raf); active.observer.disconnect();
    document.removeEventListener('visibilitychange',active.visibility);
    active.node.remove(); active = null;
    document.body.classList.remove('ch47-lab-open');
  }
  function pause(reason) { if (!active) return; active.paused = true; active.pauseReason = reason; log('pause',{mode:active.mode,reason:reason}); refresh(); }
  function resume() {
    if (!active || document.hidden || !el('help').hidden || !el('ch47-help').hidden) return;
    active.paused = false; active.pauseReason = ''; active.lastFrame = performance.now();
    if (!P.playing) setPlaying(true);
    log('explicit-resume',{mode:active.mode}); refresh();
  }
  function appendGateHTML() {
    return `<nav class="ch47-gates" aria-label="本段七步">${['① 预测','② 条件','③ 六次对照','④ 重构一','⑤ 重构二','⑥ 迁移','⑦ 纸笔'].map((s,i)=>`<button type="button" data-gate-nav="${i}">${s}</button>`).join('')}</nav>
      <section data-gate="prediction"><h3>① 先预测 · 允许预测错误</h3><p id="ch47-prediction-prompt"></p><p id="ch47-prediction-clock" role="status"></p><label>预测选择<select id="ch47-prediction-choice"><option value="">请选择</option><option value="same">都保持不变</option><option value="proportional">都按参数成比例变化</option><option value="different">两个量需要分别判断</option><option value="unsure">尚不确定</option></select></label><label>写出理由（可错，首次不可覆盖）<textarea id="ch47-prediction-reason" rows="3"></textarea></label><button id="ch47-predict">保存第一次预测</button><pre id="ch47-first-prediction"></pre></section>
      <section data-gate="conditions"><h3>② 确认条件</h3><p id="ch47-condition-text"></p><label><input type="checkbox" id="ch47-conditions">我区分了给定条件、唯一参数和未模拟过程</label><button id="ch47-confirm">确认条件</button></section>
      <section data-gate="six-complete-trials"><h3>③ 完整动态对照</h3><p>依次手动设为 0、0.5、1、2、4、1。每次完整慢放约 4 秒，两个 1 都保留。取消、重置、离拍不计。</p><p id="ch47-trial-progress"></p><button id="ch47-run">开始完整试次</button><button id="ch47-cancel">取消本次</button><button id="ch47-reset">重置画面</button><div class="ch47-replay"><label>已完成试次<select id="ch47-replay-trial"></select></label><label>回看科学时间 / s<input id="ch47-replay-time" type="number" min="0" max="7200" step="any" value="0"></label><output id="ch47-replay-t-label">0 s</output><button id="ch47-replay">回看所选时刻</button></div></section>
      <section data-gate="reconstruct-one"><h3>④ 重构一 · 回到原理由</h3><pre class="ch47-original-reason"></pre><p id="ch47-question-one"></p><label>指出原说法需保留或修正的部分，引用两个试次<textarea id="ch47-revision-one" rows="4"></textarea></label><button id="ch47-reconstruct">保存第一次重构</button><pre id="ch47-revision-one-record"></pre></section>
      <section data-gate="reconstruct-two"><h3>⑤ 重构二 · 再检验边界</h3><pre class="ch47-original-reason"></pre><pre id="ch47-previous-revision"></pre><p id="ch47-question-two"></p><label>再给一条证据，并写明模型边界<textarea id="ch47-revision-two" rows="4"></textarea></label><button id="ch47-reconstruct-two">保存第二次重构</button><pre id="ch47-revision-two-record"></pre></section>
      <section data-gate="transfer"><h3>⑥ 新条件双数值迁移</h3><p id="ch47-transfer-prompt"></p><label id="ch47-transfer-one-label">数值一<input id="ch47-transfer-one" type="text" inputmode="decimal"></label><label id="ch47-transfer-two-label">数值二<input id="ch47-transfer-two" type="text" inputmode="decimal"></label><label>说明条件、方向和理由<textarea id="ch47-transfer-reason" rows="3"></textarea></label><button id="ch47-transfer-submit">保存迁移尝试</button><p id="ch47-transfer-feedback" role="status"></p></section>
      <section data-gate="paper-claim"><h3>⑦ 同节纸笔 · 本段 10 分钟</h3><p>打开手填单并在纸上画图、计算和解释。开始及领取留痕不认证教学完成，纸笔另由教师核验。</p><a id="ch47-paper" href="paper.html" target="_blank" rel="noopener">打开本节纸笔任务单</a><button id="ch47-paper-claim">领取并记录纸笔任务</button><p id="ch47-paper-status"></p><button id="ch47-continue">保存本段记录并继续导航</button></section>`;
  }
  function mount(mode, done) {
    detach();
    const node = document.createElement('section'); node.id = 'ch47-lab';
    node.setAttribute('aria-label',mode === 'capacity' ? 'A 容量与恒流负载实验' : 'B 截面与平均漂移实验');
    node.innerHTML = `<header><div><small>第47课 · 模型生成数据，非实测</small><h2>${mode === 'capacity' ? 'A · 容量预算与受控恒流负载' : 'B · 导体截面与平均漂移'}</h2></div><div class="ch47-header-actions"><label><input id="ch47-teacher" type="checkbox">教师导航</label><button id="ch47-help-button">帮助</button><button id="ch47-resume">显式恢复</button></div></header><div class="ch47-layout"><div class="ch47-left"><div class="ch47-controls"><label>模式<select id="ch47-mode"><option value="capacity">A 容量</option><option value="section">B 截面</option></select></label><label id="ch47-parameter-label">${mode === 'capacity' ? '负载要求电流 Icmd / A（0—4，步长0.5）' : '截面积 S / mm²（0—4，步长0.5）'}<input id="ch47-parameter" name="${mode === 'capacity' ? 'commanded_current_A' : 'S_mm2'}" type="range" min="0" max="4" step="0.5" value="1"></label><output id="ch47-parameter-value"></output><label><input id="ch47-lock" type="checkbox">锁定参数</label></div><div class="ch47-vectors"><label><input id="ch47-vector-v" type="checkbox" checked>电子平均 v</label><label><input id="ch47-vector-electric" type="checkbox" checked>电场力 / 碰撞力</label><label><input id="ch47-vector-net" type="checkbox" checked>平均合力</label><label><input id="ch47-vector-a" type="checkbox" checked>平均 a</label></div><svg id="ch47-geometry" viewBox="0 0 1200 700" role="img" aria-label="科学时间同步的示意、向量和图线"></svg><p id="ch47-live-status" role="status"></p><details id="ch47-conclusion"><summary>查看本段结论（完整对照后开放）</summary><p id="ch47-conclusion-text"></p></details></div><div class="ch47-right">${appendGateHTML()}</div></div><footer><label>最新会话总结（并非各试次当时的总结）<input id="ch47-summary" type="text"></label><button id="ch47-csv">下载完整试次 CSV（31列）</button><button id="ch47-json">下载全部留痕 JSON</button><span>理解核验 false · 教学完成核验 false</span></footer><aside id="ch47-help" role="dialog" aria-modal="true" aria-label="本课帮助" hidden><h3>本课操作</h3><p>仅当前可见、未暂停的时间计入预测或慢放。帮助、播放器暂停、切到后台会暂停；关闭帮助后点“显式恢复”。回看只能选择已完成试次，不会新增完成记录。参数锁定后重置仍保留锁与数值。</p><p>四个开关仅对 B 非零截面适用。A 示意包不代表自由粒子，不可量屏幕距离推速度。</p><button id="ch47-help-close">关闭帮助（仍暂停）</button></aside>`;
    document.body.append(node); document.body.classList.add('ch47-lab-open');
    const s = session.modes[mode];
    active = {mode:mode,node:node,done:done,running:null,elapsed:0,scientificT:0,displayModel:null,paused:false,pauseReason:'',lastFrame:performance.now(),gate:0,lastPlaying:P.playing,raf:0};
    el('ch47-teacher').checked = teacherNavigation;
    el('ch47-mode').value = mode; el('ch47-parameter').value = s.parameter; el('ch47-lock').checked = s.locked;
    el('ch47-prediction-choice').value = s.prediction ? s.prediction.choice : s.predictionDraft.choice;
    el('ch47-prediction-reason').value = s.prediction ? s.prediction.reason : s.predictionDraft.reason;
    el('ch47-revision-one').value = s.revisionDrafts[0]; el('ch47-revision-two').value = s.revisionDrafts[1];
    el('ch47-transfer-one').value = s.transferDraft.one; el('ch47-transfer-two').value = s.transferDraft.two; el('ch47-transfer-reason').value = s.transferDraft.reason;
    el('ch47-summary').value = session.latestSummary;
    el('ch47-conditions').checked = s.conditions;
    el('ch47-prediction-prompt').textContent = mode === 'capacity' ? '增大负载要求的电流，7200 s 内的电流图与通过电荷量图会怎样变？零负载呢？' : '只增大截面，20 s 内通过电荷量和电子平均漂移速度会怎样变？截面为零时哪些量还能定义？';
    el('ch47-condition-text').textContent = mode === 'capacity' ? '给定 6 V、2 Ah=7200 C、观察 7200 s；唯一可变 Icmd 0—4 A，步长0.5 A。负载理想受控恒流。未模拟真实电池化学、单电子轨迹或电磁建立过程。' : '给定 n=6.25×10²⁸ m⁻³，e=1.6×10⁻¹⁹ C，平均 vx=−1×10⁻⁴ m/s，L=.01 m，稳态 E=+1 V/m，观察20 s；只变整个导体 S 0—4 mm²，步长0.5。固定材料、温度和平均散射统计；不模拟开路隙场、热运动或暂态。';
    el('ch47-question-one').textContent = mode === 'capacity' ? '对照零负载和1 A：有端电压是否一定有电流？容量预算减少是否表示电子被用完？用图和预算说明。' : '对照0.5与2 mm²：通过的电荷量变了，单电子平均漂移是否加快？把截面、通过体积、载流子数串成理由。';
    el('ch47-question-two').textContent = mode === 'capacity' ? '对照1、2、4 A：截止前电流、7200 s末态电流与全窗平均电流能混为一谈吗？解释I竖跳与Q连续平台，并说明本模型不适用于什么。' : '对照有截面与零截面：有平均漂移为何a=0却电场力不为0？零截面能否写电子静止或电场为零？用平均碰撞力与null边界修订理由。';
    el('ch47-transfer-prompt').textContent = mode === 'capacity' ? '换为3 Ah、受控恒流1.5 A。求容量截止时间（s），以及供电1.5 h后剩余电荷量（C），并说明预算关系。' : '换为n=1.25×10²⁹ m⁻³、S=1.5 mm²，其余正截面条件不变、观察20 s。求电流大小（A）、通过电荷量（C），并说明电流和电子漂移的方向。';
    el('ch47-transfer-one-label').firstChild.textContent = mode === 'capacity' ? '截止时间 / s' : '电流大小 / A';
    el('ch47-transfer-two-label').firstChild.textContent = mode === 'capacity' ? '剩余电荷量 / C' : '通过电荷量 / C';
    el('ch47-conclusion-text').textContent = mode === 'capacity' ? '容量是可输出电荷和能量的预算。零负载6 V而0 A；截止采用右极限I/U=0，Q/W连续平台。I=Q/Δt在变流过程给区间平均；Q=It只直接用于恒流段。示意载流子循环不是电子耗尽。' : '正截面下I随S变化，电子平均vx恒为负值；电流向右，电子均漂向左。电场力左、平均碰撞力右，合力与平均a为0。S=0是缺少导体截面的开路，微观量null，不能画成静止电子或零场。';
    node.querySelectorAll('[data-gate-nav]').forEach(b => b.onclick = () => showGate(Number(b.dataset.gateNav)));
    el('ch47-mode').onchange = () => { const target = el('ch47-mode').value; seek(guardStep(target === 'capacity' ? 2 : 4),true); };
    el('ch47-parameter').oninput = () => { if (s.locked || active.running) return; s.parameter = Number(el('ch47-parameter').value); active.displayModel = null; active.scientificT = 0; drawBlank(); refresh(); };
    el('ch47-lock').onchange = () => { s.locked = el('ch47-lock').checked; log('parameter-lock',{mode:mode,value:s.parameter,locked:s.locked}); refresh(); };
    el('ch47-predict').onclick = () => {
      if (!active || s.prediction || active.paused || s.predictionSeconds < 30 || !el('ch47-prediction-choice').value || !el('ch47-prediction-reason').value.trim()) return;
      s.prediction = Object.freeze({choice:el('ch47-prediction-choice').value,reason:el('ch47-prediction-reason').value,active_seconds:s.predictionSeconds,at:iso(),causalVerified:false});
      log('first-prediction',{mode:mode,...s.prediction}); showGate(1); refresh();
    };
    el('ch47-confirm').onclick = () => { if (!eligible(mode,'conditions') || !el('ch47-conditions').checked) return; s.conditions = true; log('conditions',{mode:mode}); showGate(2); refresh(); };
    el('ch47-run').onclick = startTrial;
    el('ch47-cancel').onclick = () => { cancel('cancel'); active.displayModel = null; drawBlank(); refresh(); };
    el('ch47-reset').onclick = () => { preserveDrafts(); cancel('reset'); if (!s.locked) s.parameter = 1; el('ch47-parameter').value = s.parameter; active.displayModel = null; active.scientificT = 0; drawBlank(); log('reset',{mode:mode,locked:s.locked,parameter:s.parameter}); refresh(); };
    function reconstruct(index) {
      const gate = index === 0 ? 'reconstruct-one' : 'reconstruct-two';
      const value = el(index === 0 ? 'ch47-revision-one' : 'ch47-revision-two').value;
      if (!eligible(mode,gate) || s.revisions[index] || !value.trim()) return;
      s.revisions[index] = Object.freeze({at:iso(),original_reason:s.prediction.reason,previous_revision:index ? s.revisions[0].reason : null,reason:value,trial_ids:completed(mode).map(t=>t.trial_id),causalVerified:false});
      log(gate,{mode:mode,record:s.revisions[index]}); showGate(index + 4); refresh();
    }
    el('ch47-reconstruct').onclick = () => reconstruct(0); el('ch47-reconstruct-two').onclick = () => reconstruct(1);
    el('ch47-transfer-submit').onclick = () => {
      if (!eligible(mode,'transfer')) return;
      const one = el('ch47-transfer-one').value, two = el('ch47-transfer-two').value, reason = el('ch47-transfer-reason').value;
      const validNumber = v => /^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+\-]?\d+)?$/i.test(v.trim()) && Number.isFinite(Number(v));
      const correct = validNumber(one) && validNumber(two) && Number(one) === (mode === 'capacity' ? 7200 : 3) && Number(two) === (mode === 'capacity' ? 2700 : 60);
      const record = {at:iso(),input_one:one,input_two:two,reason:reason,numericVerified:correct && !!reason.trim(),causalVerified:false};
      s.transfers.push(record); log('transfer-attempt',{mode:mode,attempt:record});
      el('ch47-transfer-feedback').textContent = record.numericVerified ? '双数值匹配；理由仅留痕，因果理解尚未核验。' : '已保留本次尝试。请检查单位换算、条件与两个数值，补全理由；首次错误不会覆盖。';
      if (record.numericVerified) showGate(6); refresh();
    };
    el('ch47-paper').onclick = e => { if (!eligible(mode,'paper-claim')) { e.preventDefault(); return; } if (!s.paperStartedISO) s.paperStartedISO = iso(); log('paper-opened',{mode:mode}); pause('paper-opened'); refresh(); };
    el('ch47-paper-claim').onclick = () => { if (!eligible(mode,'paper-claim')) return; s.paperClaims.push({at:iso(),minutes_assigned:10,paperStartedISO:s.paperStartedISO,completionVerified:false}); log('paper-claim',{mode:mode,completionVerified:false}); refresh(); };
    el('ch47-continue').onclick = () => { if (!gates(mode).every(Boolean)) return; const cb = active.done; detach(); cb(); };
    el('ch47-resume').onclick = resume;
    el('ch47-help-button').onclick = () => { el('ch47-help').hidden = false; pause('help'); el('ch47-help-close').focus(); };
    el('ch47-help-close').onclick = () => { el('ch47-help').hidden = true; el('ch47-resume').focus(); };
    el('ch47-teacher').onchange = () => { teacherNavigation = el('ch47-teacher').checked; log('teacher-navigation',{enabled:teacherNavigation}); if (!teacherNavigation && mode === 'section' && !gates('capacity').every(Boolean)) { seek(2,true); return; } refresh(); };
    el('ch47-conclusion').ontoggle = () => { if (el('ch47-conclusion').open && !gates(mode)[2]) el('ch47-conclusion').open = false; };
    ['ch47-vector-v','ch47-vector-electric','ch47-vector-net','ch47-vector-a'].forEach(id => { el(id).onchange = () => { if (active.displayModel) draw(active.displayModel,active.scientificT); }; });
    el('ch47-replay-trial').onchange = () => { const t = completed(mode).find(t=>t.trial_id === el('ch47-replay-trial').value); if (t) { el('ch47-replay-time').max = t.mode === 'capacity' ? 7200 : 20; el('ch47-replay-time').value = 0; el('ch47-replay-t-label').textContent = '0 s'; } };
    el('ch47-replay-time').oninput = () => { el('ch47-replay-t-label').textContent = el('ch47-replay-time').value + ' s'; };
    el('ch47-replay').onclick = () => {
      if (active.running) return;
      const t = completed(mode).find(t=>t.trial_id === el('ch47-replay-trial').value);
      if (!t) return;
      const rawScientificT = el('ch47-replay-time').value;
      if (rawScientificT.trim() === '') return;
      const model = K.model(t.mode,t.parameter_value), scientificT = Number(rawScientificT);
      if (!Number.isFinite(scientificT) || scientificT < 0 || scientificT > model.t_end_s) return;
      active.displayModel = model; active.scientificT = scientificT;
      draw(model,scientificT); log('replay',{trial_id:t.trial_id,t_s:scientificT}); refresh();
    };
    el('ch47-csv').onclick = () => { preserveDrafts(); download('ch47-complete-trials.csv',K.toCSV(session.trials,session.latestSummary),'text/csv;charset=utf-8'); };
    el('ch47-json').onclick = () => { preserveDrafts(); download('ch47-session.json',JSON.stringify(session,null,2),'application/json;charset=utf-8'); };
    node.addEventListener('keydown',e => { if (e.target.closest('input,textarea,select')) e.stopPropagation(); });
    node.addEventListener('input',preserveDrafts);
    active.visibility = () => { if (document.hidden) pause('hidden'); };
    document.addEventListener('visibilitychange',active.visibility);
    active.observer = new MutationObserver(() => { if (active && !el('help').hidden) pause('player-help'); });
    active.observer.observe(el('help'),{attributes:true,attributeFilter:['hidden']});
    P.cleanup.push(detach);
    const firstIncomplete = gates(mode).findIndex(g => !g); showGate(firstIncomplete < 0 ? 6 : firstIncomplete);
    drawBlank(); refresh(); active.raf = requestAnimationFrame(loop);
  }
  function download(name,content,type) {
    const url = URL.createObjectURL(new Blob([content],{type:type})); const a = document.createElement('a');
    a.href = url; a.download = name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function showGate(index) {
    if (!active) return;
    const permitted = eligible(active.mode,gateNames[index]);
    if (!permitted && !el('ch47-teacher').checked) return;
    active.gate = index;
    active.node.querySelectorAll('[data-gate]').forEach((n,i) => { n.hidden = i !== index; });
    refresh();
  }
  function startTrial() {
    if (!active || active.running || active.paused) return;
    const mode = active.mode, s = session.modes[mode], complete = completed(mode);
    if (!eligible(mode,'six-complete-trials') || complete.length >= 6 || s.parameter !== order[complete.length]) return;
    const m = K.model(mode,s.parameter);
    const trial = {trial_id:'ch47-'+mode+'-'+(session.trials.length+1),sequence:session.trials.length+1,mode:mode,parameter_value:s.parameter,prediction_choice:s.prediction.choice,prediction_reason:s.prediction.reason,ui_started_iso:iso(),ui_completed_iso:'',complete:false,modelGenerated:true,causalVerified:false};
    session.trials.push(trial); active.running = trial; active.elapsed = 0; active.scientificT = 0; active.displayModel = m;
    active.lastFrame = performance.now(); log('trial-start',{trial_id:trial.trial_id}); draw(m,0); refresh();
  }
  function loop(now) {
    if (!active) return;
    const dt = Math.min(0.1,Math.max(0,(now-active.lastFrame)/1000)); active.lastFrame = now;
    if (!P.playing && active.lastPlaying) pause('player');
    active.lastPlaying = P.playing;
    if (document.hidden && !active.paused) pause('hidden');
    const s = session.modes[active.mode];
    if (!active.paused && P.playing && !document.hidden && el('help').hidden && el('ch47-help').hidden && document.hasFocus()) {
      if (!s.prediction && active.gate === 0) s.predictionSeconds = Math.min(30,s.predictionSeconds+dt);
      if (active.running) {
        active.elapsed = Math.min(4,active.elapsed+dt);
        active.scientificT = active.elapsed === 4 ? active.displayModel.t_end_s : active.displayModel.t_end_s*(active.elapsed/4);
        draw(active.displayModel,active.scientificT);
        if (active.elapsed === 4) {
          active.running.complete = true; active.running.ui_completed_iso = iso(); active.running.active_playback_s = 4;
          active.running.last_scientific_t_s = active.displayModel.t_end_s;
          log('trial-complete',{trial_id:active.running.trial_id}); active.running = null; refreshReplay();
          if (completed(active.mode).length === 6) showGate(3);
        }
      }
    }
    refresh(); active.raf = requestAnimationFrame(loop);
  }
  function refreshReplay() {
    if (!active) return;
    const select = el('ch47-replay-trial'), keep = select.value;
    select.replaceChildren();
    completed(active.mode).forEach(t => { const n = text('option',t.trial_id+' · '+t.parameter_value); n.value = t.trial_id; select.append(n); });
    if (keep) select.value = keep;
    if (!select.value && select.options.length) select.selectedIndex = select.options.length-1;
    el('ch47-replay-time').max = active.mode === 'capacity' ? 7200 : 20;
  }
  function refresh() {
    if (!active) return;
    const mode = active.mode, s = session.modes[mode], gs = gates(mode), count = completed(mode).length;
    el('ch47-mode').querySelector('option[value=section]').disabled = !teacherNavigation && !gates('capacity').every(Boolean);
    el('ch47-parameter').disabled = s.locked || !!active.running;
    el('ch47-lock').disabled = !!active.running;
    el('ch47-parameter-value').textContent = s.parameter + (mode === 'capacity' ? ' A' : ' mm²');
    el('ch47-prediction-clock').textContent = '有效预测 '+s.predictionSeconds.toFixed(1)+' / 30.0 s'+(active.paused ? ' · 暂停：'+active.pauseReason : '');
    el('ch47-predict').disabled = !!s.prediction || s.predictionSeconds < 30 || active.paused;
    el('ch47-prediction-choice').disabled = el('ch47-prediction-reason').disabled = !!s.prediction;
    el('ch47-confirm').disabled = !eligible(mode,'conditions') || s.conditions;
    el('ch47-conditions').disabled = s.conditions || !eligible(mode,'conditions');
    el('ch47-first-prediction').textContent = s.prediction ? '首次选择：'+s.prediction.choice+'\n首次理由：'+s.prediction.reason : '';
    active.node.querySelectorAll('.ch47-original-reason').forEach(n => { n.textContent = '首次理由：'+(s.prediction ? s.prediction.reason : '尚未保存'); });
    el('ch47-previous-revision').textContent = s.revisions[0] ? '第一次重构：'+s.revisions[0].reason : '';
    el('ch47-trial-progress').textContent = '已完整 '+count+' / 6'+(count<6 ? '；下一次请设置 '+order[count]+(mode === 'capacity' ? ' A' : ' mm²') : '；重复试次已保留');
    el('ch47-run').disabled = !eligible(mode,'six-complete-trials') || count>=6 || s.parameter!==order[count] || active.paused || !!active.running;
    el('ch47-cancel').disabled = !active.running;
    el('ch47-reconstruct').disabled = !eligible(mode,'reconstruct-one') || !!s.revisions[0];
    el('ch47-reconstruct-two').disabled = !eligible(mode,'reconstruct-two') || !!s.revisions[1];
    el('ch47-revision-one').disabled = !eligible(mode,'reconstruct-one') || !!s.revisions[0];
    el('ch47-revision-two').disabled = !eligible(mode,'reconstruct-two') || !!s.revisions[1];
    el('ch47-revision-one-record').textContent = s.revisions[0] ? '已留痕：'+s.revisions[0].reason+'\n因果核验 false' : '';
    el('ch47-revision-two-record').textContent = s.revisions[1] ? '已留痕：'+s.revisions[1].reason+'\n因果核验 false' : '';
    ['ch47-transfer-one','ch47-transfer-two','ch47-transfer-reason','ch47-transfer-submit'].forEach(id=>{el(id).disabled=!eligible(mode,'transfer');});
    el('ch47-paper-claim').disabled = !eligible(mode,'paper-claim');
    el('ch47-paper').setAttribute('aria-disabled',String(!eligible(mode,'paper-claim')));
    el('ch47-continue').disabled = !gs.every(Boolean);
    el('ch47-paper-status').textContent = s.paperClaims.length ? '已领取，安排10分钟。completionVerified=false；教师待核。' : '尚未领取。';
    active.node.querySelectorAll('[data-gate-nav]').forEach((b,i)=>{b.disabled=!eligible(mode,gateNames[i])&&!el('ch47-teacher').checked;b.setAttribute('aria-current',active.gate===i?'step':'false');b.dataset.complete=String(gs[i]);});
    const micro = mode === 'section' && active.displayModel && active.displayModel.parameter_value>0;
    ['ch47-vector-v','ch47-vector-electric','ch47-vector-net','ch47-vector-a'].forEach(id=>{el(id).disabled=!micro;});
    el('ch47-resume').disabled = !active.paused;
    el('ch47-replay').disabled = !!active.running || count===0;
    if (el('ch47-replay-trial').options.length !== count) refreshReplay();
    if (active.paused) el('ch47-live-status').textContent = '已暂停：'+active.pauseReason+'；请显式恢复。';
  }
  // SVG coordinates are fixed for all trials in a mode. No user text is interpolated.
  const colors = {ink:'#1f2427',blue:'#2f6fd0',orange:'#d1741a',red:'#c8402f',green:'#1f8a5f'};
  function svgText(x,y,value,color,size) { return `<text x="${x}" y="${y}" fill="${color||colors.ink}" font-size="${size||20}">${value}</text>`; }
  function arrow(x,y,dx,color,label) { const end=x+dx,sgn=Math.sign(dx); return `<path d="M${x} ${y}H${end} M${end-sgn*10} ${y-6}L${end} ${y}L${end-sgn*10} ${y+6}" stroke="${color}" fill="none" stroke-width="3"/>`+svgText(50,y-12,label,color,18); }
  function axes(x,y,w,h,xMax,yMax,xLabel,yLabel) {
    let result = `<path d="M${x} ${y-h}V${y}H${x+w}" stroke="#6e7475" fill="none" stroke-width="2"/>`+svgText(x,y-h-25,yLabel,colors.ink,20)+svgText(x+w-75,y+48,xLabel,colors.ink,18);
    for(let i=0;i<=4;i++) { const px=x+w*i/4,py=y-h*i/4; result+=`<path d="M${px} ${y}v6M${x-6} ${py}h6" stroke="#6e7475"/>`+svgText(px-12,y+26,String(xMax*i/4),colors.ink,16)+svgText(x-43,py+5,String(yMax*i/4),colors.ink,16); }
    return result;
  }
  function graph(model,t,field,x,y,w,h,yMax,color) {
    const times=K.samples(model).filter(p=>p.t_s<=t).map(p=>p.t_s);
    if (!times.includes(t)) times.push(t);
    const commands=[];
    times.forEach(time=>{
      const p=K.sample(model,time),px=x+w*time/model.t_end_s,py=y-h*p[field]/yMax;
      if(field==='I_A'&&model.mode==='capacity'&&model.t_cutoff_s!==null&&time===model.t_cutoff_s) {
        const left=y-h*model.commanded_current_A/yMax;
        commands.push((commands.length?'L':'M')+px+' '+left,'L'+px+' '+py);
      } else commands.push((commands.length?'L':'M')+px+' '+py);
    });
    return `<path data-graph="${field}" d="${commands.join(' ')}" fill="none" stroke="${color}" stroke-width="3"/>`;
  }
  function drawBlank() {
    if (!active) return;
    el('ch47-geometry').innerHTML = `<rect width="1200" height="700" fill="#fbfaf5"/>`+svgText(50,80,'先预测，再确认条件，随后开始完整试次。',colors.blue,27)+svgText(50,135,'图线只显示已经走过的科学过程；结果暂不展示。',colors.ink,23)+svgText(50,200,active.mode==='capacity'?'给定：6 V · 7200 C · 7200 s · 受控恒流负载':'给定材料 / 平均漂移 / 稳态场；只改变导体截面',colors.ink,23);
    el('ch47-live-status').textContent='尚未展示过程。';
  }
  function draw(model,t) {
    if (!active) return;
    const p=K.sample(model,t),a=model.mode==='capacity',good=!a&&model.parameter_value>0;
    let svg=`<rect width="1200" height="700" fill="#fbfaf5"/>`;
    svg+=svgText(40,36,a?'理想源—受控负载 · 宏观预算':'匀质导体 · 统计平均轨迹',colors.ink,25);
    svg+=svgText(650,36,'科学时间 t = '+t.toPrecision(6)+' s',colors.blue,24);
    if(a) {
      svg+=`<path d="M160 140H460V285H160Z" stroke="#6e7475" stroke-width="4" fill="none"/><rect x="90" y="155" width="145" height="95" rx="8" fill="#e6eef8" stroke="${colors.blue}"/><rect x="375" y="160" width="180" height="88" rx="8" fill="#f3e7da" stroke="${colors.orange}"/>`;
      svg+=svgText(104,187,'理想电池',colors.blue,22)+svgText(104,223,'U='+p.voltage_V+' V',colors.blue,20)+svgText(390,190,'受控恒流负载',colors.orange,19)+svgText(390,225,'Icmd='+model.parameter_value+' A',colors.orange,20);
      svg+=svgText(42,85,'实际 I='+p.I_A+' A · '+p.phase,colors.ink,21);
      // Packets indicate circulating existing carriers, not a microscopic length or speed scale.
      if(p.I_A>0) for(let i=0;i<8;i++) { const u=((i/8+p.Q_passed_C/1800)%1+1)%1;const perimeter=890,d=u*perimeter;let x,y;if(d<300){x=160+d;y=140;}else if(d<445){x=460;y=140+d-300;}else if(d<745){x=460-(d-445);y=285;}else{x=160;y=285-(d-745);}svg+=`<circle cx="${x}" cy="${y}" r="5" fill="${colors.blue}"/>`; }
      svg+=svgText(40,330,'示意电子包：非实尺度；无 x / v / F / a 模型',colors.blue,18);
      svg+=svgText(650,90,'能量预算 / J（固定 0—43200）',colors.ink,23);
      svg+=`<rect x="650" y="115" width="470" height="38" fill="#ece9e1"/><rect id="ch47-energy-delivered" x="650" y="115" width="${470*p.W_delivered_J/43200}" height="38" fill="${colors.orange}"/><rect id="ch47-energy-remaining" x="${650+470*p.W_delivered_J/43200}" y="115" width="${470*p.E_remaining_J/43200}" height="38" fill="${colors.green}"/>`;
      svg+=svgText(650,185,'已交付 W='+p.W_delivered_J.toPrecision(6)+' J',colors.orange,21)+svgText(650,224,'剩余 E='+p.E_remaining_J.toPrecision(6)+' J',colors.green,21)+svgText(650,265,'剩余电荷 '+p.Q_remaining_C.toPrecision(6)+' C',colors.ink,21)+svgText(650,305,'容量是输出预算，不是电子被用完',colors.ink,21);
    } else {
      const h=good?24*model.parameter_value:0;
      if(good) {
        svg+=`<rect id="ch47-section-body" x="70" y="${170-h/2}" width="470" height="${h}" fill="#e6eef8" stroke="${colors.blue}"/><ellipse id="ch47-cross-section" cx="535" cy="170" rx="16" ry="${h/2}" fill="#e5e9c9" stroke="${colors.green}"/>`;
        const x=510+p.x_mean_m*200000;
        svg+=`<path id="ch47-mean-track" d="M510 170H${x}" stroke="${colors.blue}" stroke-width="3"/><circle id="ch47-mean-electron" cx="${x}" cy="170" r="7" fill="${colors.blue}"/>`;
        // Larger cross sections have more parallel carrier lanes, equal mean speed in every lane.
        const lanes=Math.max(1,Math.round(model.parameter_value*4));
        for(let i=0;i<lanes;i++) {const yy=170-h/2+8+(h-16)*(i+.5)/lanes;for(let j=0;j<5;j++){const xx=75+((j*92+(-p.vx_mean_m_per_s*t*200000))%450);svg+=`<circle cx="${525-(xx-75)}" cy="${yy}" r="2.5" fill="#2f6fd077"/>`;}}
        svg+=svgText(50,85,'S='+model.parameter_value+' mm²；I='+p.I_A+' A 向右；E=+1 V/m',colors.ink,21);
        svg+=`<path d="M110 245H510 M110 239v12 M310 239v12 M510 239v12" stroke="#6e7475"/>`+svgText(88,274,'−.002',colors.ink,17)+svgText(290,274,'−.001',colors.ink,17)+svgText(492,274,'0',colors.ink,17)+svgText(50,310,'位移 x / m（固定标尺）；x='+p.x_mean_m.toPrecision(5),colors.blue,18);
        svg+=svgText(50,342,'平均轨迹；非单电子热运动。画面未显示全长 L=.01 m。',colors.ink,17);
        if(el('ch47-vector-v').checked) svg+=arrow(920,112,-130,colors.orange,'v̄x = −1×10⁻⁴ m/s（固定箭长）').replace('x="50"','x="650"');
        if(el('ch47-vector-electric').checked) {
          svg+=arrow(920,177,-110,colors.red,'电场力 Fx = −1.6×10⁻¹⁹ N').replace('x="50"','x="650"');
          svg+=arrow(920,242,110,colors.green,'平均碰撞力 Fx = +1.6×10⁻¹⁹ N').replace('x="50"','x="650"');
        }
        if(el('ch47-vector-net').checked) svg+=svgText(650,290,'平均合力 = 0 N（零向量，无方向箭头）',colors.red,19);
        if(el('ch47-vector-a').checked) svg+=svgText(650,328,'平均 ax = 0 m/s²（零向量）',colors.red,19);
      } else {
        svg+=`<path d="M70 170H250 M370 170H540" stroke="#6e7475" stroke-width="4"/><path d="M278 145L342 195M342 145L278 195" stroke="${colors.red}" stroke-width="3"/>`;
        svg+=svgText(50,90,'S=0：无该导体截面 · 两端开路电压 .01 V',colors.ink,22)+svgText(50,260,'I=Q=W=0；无电子轨迹与微观向量',colors.ink,21)+svgText(650,150,'x / v / a / E / F = null',colors.blue,25)+svgText(650,205,'未建模隙场，不能解释为静止或零场',colors.ink,21);
      }
      svg+=svgText(650,360,'W='+p.W_delivered_J.toPrecision(5)+' J · 能量交给晶格/负载',colors.ink,19);
    }
    svg+=axes(85,620,450,205,model.t_end_s,4,'t / s','I / A');
    svg+=graph(model,t,'I_A',85,620,450,205,4,colors.orange);
    svg+=axes(695,620,420,205,model.t_end_s,a?7200:80,'t / s','Q / C');
    svg+=graph(model,t,'Q_passed_C',695,620,420,205,a?7200:80,colors.blue);
    svg+=svgText(50,685,'只画已走过程；空白≠零；慢放时间不用于科学计算。',colors.ink,18);
    el('ch47-geometry').innerHTML=svg;
    el('ch47-live-status').textContent='t='+t+' s；I='+p.I_A+' A；Q='+p.Q_passed_C+' C；'+(active.running?'慢放进行中，尚未计入完整试次':'当前显示已走过的时刻');
  }
  function guardStep(index) {
    if (!Number.isInteger(index) || index < 0 || index > 11) return 0;
    if (teacherNavigation) return index;
    if (index > 2 && !gates('capacity').every(Boolean)) return 2;
    if (index > 4 && !gates('section').every(Boolean)) return 4;
    return index;
  }
  root.Ch47UI = Object.freeze({mount:mount,detach:detach,guardStep:guardStep});
  root.Ch47Media = Object.freeze({run:function(id,m,D,lesson) {
    const g=panel(0);
    const n=lesson.narration_all[id];
    T(g,'电源和电流 · 第47课',{x:100,y:100,size:25,fill:colors.blue});
    const titles={intro:'从持续电流到两条证据链',definition:'区间平均与恒流段',source:'A · 先预测容量预算',micro:'B · 先预测截面与平均漂移',constant:'恒流是过程条件',methodcard:'例题精讲',review:'用自己的试次回答',wrap:'电流、方向、电源与模型条件',q1:'电荷量与时间要对应',q2:'方向按正电荷约定',final1:'保留原七题 · 五道课后练习',finish:'保存记录，继续纸笔核验'};
    T(g,titles[id]||id,{x:100,y:175,size:43});
    const lines={intro:[lesson.subtitle,'A：输出电荷 / 能量预算','B：截面 / 平均漂移 / 平均力'],definition:['平均 I = ΔQ / Δt','恒流段：Q = It','电流大小用 |q|；金属载流子用正的 e','电子平均漂移方向与电流方向相反'],source:['给定：6 V、2 Ah、7200 s','唯一参数：受控恒流负载要求的 Icmd','先写预测，再看完整过程；不模拟电池化学'],micro:['固定材料、平均漂移与稳态场','唯一参数：整个匀质导体的 S','轨迹只表示统计平均；零截面微观量不适用'],constant:['方向和大小都不随时间改变：恒流','容量截止的全观察窗需要分段','平均漂移稳定，不等于电场力为零'],methodcard:lesson.workedExample,review:['零负载：电压与电流必须同时为零吗？','截止前 / 末态 / 全窗平均怎样区分？','截面增大是否等于电子漂移加快？','平均a=0是否说明电场力为零？'],wrap:['I=ΔQ/Δt：区间平均；恒流段用Q=It','电流按正电荷，电子平均漂移相反','电源提供能量并维持电势差','null是不适用；0是有定义的零值'],q1:['2 s 内通过6 C','区间平均 I = 6 / 2 A'],q2:['金属载流子：负电子','电流方向：正电荷定向移动的约定'],final1:['完成原五道练习后，保存证据与纸笔单'],finish:['过程记录 ≠ 教学成效核验','causalVerified = false','completionVerified = false','本课不自动颁发完成或教学等级']};
    const marks=Object.keys(TIMINGS[id].marks||{});
    (lines[id]||[]).forEach((line,i)=>{const at=marks[i]?m(marks[i]):.4+i*.15;const row=T(g,line,{x:120,y:280+i*90,size:29,o:0});show(row,at,.35);});
    T(g,'模型生成数据 · 本机留痕 · 正式科学 / 浏览器 / 教学验收待主核查',{x:100,y:775,size:21,fill:colors.green});
    // Each explanatory scene has its own diagram; never call the V23 mixed-state circuit source.
    if(id==='source') { const b=mk('rect',{x:1100,y:290,width:230,height:160,rx:12,fill:'#e6eef8',stroke:colors.blue},g);T(g,'理想源 → 受控负载',{x:1090,y:490,size:24});show(b,m('go')); }
    if(id==='micro') {const b=mk('rect',{x:1090,y:320,width:250,height:100,fill:'#e6eef8',stroke:colors.blue},g);T(g,'S 为唯一参数',{x:1110,y:490,size:24});show(b,m('go'));}
    return n;
  },finish:function() {
    const box=card({x:160,y:195,w:1280,cls:'screen'},'ch47-final');
    box.append(text('h2','第47课材料记录'),text('p','已完成过程 gate：'+['capacity','section'].reduce((n,mode)=>n+gates(mode).filter(Boolean).length,0)+' / 14。纸笔与理由仍待教师核查。'),text('p','causalVerified=false · completionVerified=false；不颁教学等级。'));
    const save=text('button','下载全部留痕 JSON');save.onclick=()=>download('ch47-session.json',JSON.stringify(session,null,2),'application/json');box.append(save);
  }});
}(typeof globalThis==='object'?globalThis:this));
