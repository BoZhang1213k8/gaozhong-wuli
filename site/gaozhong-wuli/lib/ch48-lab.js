/* CH48 pure scientific kernel v1; frozen contract, no DOM or session state. */
(function (root) {
  'use strict';
  const identities = new WeakSet();
  const modelFields = ["mode","parameter_value","parameter_unit","event","t_end_s","sample_count","rho_ohm_m","L_m","S_m2","n_per_m3","e_C","carrier_q_C","voltage_V","resistance_material_ohm","conductance_S","current_A","E_x_V_per_m","drift_vx_m_per_s","F_electric_x_N","F_collision_x_N","F_net_x_N","ax_mean_m_per_s2","power_W"];
  const sampleFields = ["sample_index","t_s","phase","U_V","I_A","R_material_ohm","R_from_UI_ohm","G_S","E_x_V_per_m","Q_signed_C","W_dissipated_J","x_mean_m","vx_mean_m_per_s","ax_mean_m_per_s2","F_electric_x_N","F_collision_x_N","F_net_x_N"];
  const csvFields = ["trial_id","sequence","mode","parameter_value","parameter_unit","prediction_choice","prediction_reason","ui_started_iso","ui_completed_iso","event","t_end_s","sample_step_s"].concat(sampleFields, ["latest_session_summary","summary_scope"]);
  const scope = 'latest-session-summary; not contemporaneous per trial';
  const voltageValues = Object.freeze([-12,-9,-6,-3,0,3,6,9,12]);
  const sectionValues = Object.freeze([0,0.5,1,1.5,2,2.5,3,3.5,4]);
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) { freeze(value[key]); });
      Object.freeze(value);
    }
    return value;
  }
  function zero(value) { return value === 0 ? 0 : value; }
  function arity(actual, expected) { if (actual !== expected) throw new TypeError('Invalid arity'); }
  function modeCheck(mode) {
    if (typeof mode !== 'string' || (mode !== 'voltage' && mode !== 'section')) throw new TypeError('Invalid mode');
  }
  function parameterCheck(mode, value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || !(mode === 'voltage' ? voltageValues : sectionValues).includes(value)) throw new TypeError('Invalid canonical parameter');
  }
  function identityCheck(value) { if (!identities.has(value)) throw new TypeError('Unknown model identity'); }
  function settings(mode) {
    arity(arguments.length, 1); modeCheck(mode);
    const a = mode === 'voltage';
    return freeze({mode:mode,label:a ? '电压 U' : '截面积 S',unit:a ? 'V' : 'mm^2',min:a ? -12 : 0,max:a ? 12 : 4,step:a ? 3 : 0.5,defaultValue:a ? 6 : 1,values:a ? voltageValues : sectionValues});
  }
  function model(mode, parameter) {
    arity(arguments.length, 2); modeCheck(mode); parameterCheck(mode, parameter);
    parameter = zero(parameter);
    const a = mode === 'voltage', present = a || parameter > 0;
    const u = a ? parameter : 6, area = a ? 1 : parameter;
    const electric = present ? zero(-1.6e-19 * (u / 2)) : null;
    const value = {
      mode:mode,parameter_value:parameter,parameter_unit:a ? 'V' : 'mm^2',event:a ? 'ohmic' : present ? 'steady' : 'open-gap',
      t_end_s:20,sample_count:101,rho_ohm_m:5e-6,L_m:2,S_m2:area * 1e-6,n_per_m3:6.25e28,e_C:1.6e-19,carrier_q_C:-1.6e-19,
      voltage_V:u,resistance_material_ohm:present ? 10 / area : null,conductance_S:a ? 0.1 : zero(0.1 * area),
      current_A:a ? zero(u / 10) : zero(0.6 * area),E_x_V_per_m:present ? zero(u / 2) : null,
      drift_vx_m_per_s:present ? zero(-u * 1e-5) : null,F_electric_x_N:electric,F_collision_x_N:present ? zero(-electric) : null,
      F_net_x_N:present ? 0 : null,ax_mean_m_per_s2:present ? 0 : null,power_W:a ? zero(u * u / 10) : zero(3.6 * area)
    };
    identities.add(value); return freeze(value);
  }
  function sample(value, index) {
    arity(arguments.length, 2); identityCheck(value);
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > 100) throw new TypeError('Invalid sample index');
    index = zero(index);
    const t = index / 5, present = value.mode === 'voltage' || value.parameter_value > 0;
    return freeze({
      sample_index:index,t_s:t,phase:value.event,U_V:value.voltage_V,I_A:value.current_A,R_material_ohm:value.resistance_material_ohm,
      R_from_UI_ohm:value.current_A === 0 ? null : value.voltage_V / value.current_A,G_S:value.conductance_S,E_x_V_per_m:value.E_x_V_per_m,
      Q_signed_C:zero(value.current_A * t),W_dissipated_J:zero(value.power_W * t),x_mean_m:present ? zero(value.drift_vx_m_per_s * t) : null,
      vx_mean_m_per_s:value.drift_vx_m_per_s,ax_mean_m_per_s2:value.ax_mean_m_per_s2,
      F_electric_x_N:value.F_electric_x_N,F_collision_x_N:value.F_collision_x_N,F_net_x_N:value.F_net_x_N
    });
  }
  function samples(value) {
    arity(arguments.length, 1); identityCheck(value);
    const points = [];
    for (let j = 0; j <= 100; j += 1) points.push(sample(value,j));
    return freeze(points);
  }
  function textCheck(value) { if (typeof value !== 'string') throw new TypeError('Expected primitive text'); return value; }
  function cell(value) {
    let text;
    if (value === null) text = '';
    else if (typeof value === 'number') text = String(value);
    else {
      text = textCheck(value);
      if (/^[\s\x00-\x1f\x7f-\x9f]*[=+\-@\u2212\uff1d\uff0b\uff0d\uff20]/u.test(text)) text = "'" + text;
    }
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function toCSV(trials, sessionSummaryPrimitiveString) {
    arity(arguments.length, 2);
    if (!Array.isArray(trials)) throw new TypeError('Expected trials array');
    textCheck(sessionSummaryPrimitiveString);
    const rows = [csvFields.map(cell).join(',')];
    trials.forEach(function (trial) {
      if (trial === null || typeof trial !== 'object' || Array.isArray(trial)) throw new TypeError('Invalid trial entry');
      if (trial.complete !== true) return;
      const value = model(trial.mode,trial.parameter_value);
      const sequence = trial.sequence;
      if (!Number.isSafeInteger(sequence) || sequence <= 0) throw new TypeError('Invalid sequence');
      const texts = ['trial_id','prediction_choice','prediction_reason','ui_started_iso','ui_completed_iso'].map(function (key) { return textCheck(trial[key]); });
      if (texts[0].length === 0) throw new TypeError('Empty trial id');
      samples(value).forEach(function (point) {
        const row = [texts[0],sequence,value.mode,value.parameter_value,value.parameter_unit,texts[1],texts[2],texts[3],texts[4],value.event,20,0.2];
        sampleFields.forEach(function (key) { row.push(point[key]); });
        row.push(sessionSummaryPrimitiveString,scope); rows.push(row.map(cell).join(','));
      });
    });
    return '\ufeff' + rows.join('\r\n') + '\r\n';
  }
  const api = freeze({model:model,settings:settings,sample:sample,samples:samples,toCSV:toCSV,modelFields:modelFields,sampleFields:sampleFields,csvFields:csvFields,summary_scope:scope});
  root.Ch48Lab = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
}(typeof globalThis === 'object' ? globalThis : this));
/* CH48_KERNEL_END_v1 */
/* CH48 UI suffix; scientific prefix above is immutable. */
(function (root) {
  'use strict';
  if (!root.document) return;
  const K = root.Ch48Lab;
  const orders = {voltage:[-6,0,3,6,12,6],section:[0,0.5,1,2,4,1]};
  const gateNames = ['prediction', 'conditions', 'six-complete-trials', 'reconstruct-one', 'reconstruct-two', 'transfer', 'paper-claim'];
  function freshMode(mode) { return {parameter:mode === 'voltage' ? 6 : 1, locked:false, prediction:null, predictionSeconds:0, predictionDraft:{choice:'',reason:''}, conditions:false, revisions:[], revisionDrafts:['',''], transfers:[], transferDraft:{one:'',two:'',reason:''}, paperClaims:[], paperStartedISO:null, conclusionOpen:false,teacherQuestions:[],teacherQuestionDraft:'',hideConclusion:false}; }
  const session = {schema:'ch48-session-v1', modelGenerated:true, measured:false, startedISO:new Date().toISOString(), causalVerified:false, completionVerified:false, modes:{voltage:freshMode('voltage'),section:freshMode('section')}, trials:[], latestSummary:'', events:[]};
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
    s.predictionDraft = {choice:el('ch48-prediction-choice').value,reason:el('ch48-prediction-reason').value};
    s.revisionDrafts = [el('ch48-revision-one').value,el('ch48-revision-two').value];
    s.transferDraft = {one:el('ch48-transfer-one').value,two:el('ch48-transfer-two').value,reason:el('ch48-transfer-reason').value};
    session.latestSummary = el('ch48-summary').value;
    s.teacherQuestionDraft = el('ch48-teacher-question').value;
  }
  function cancel(reason) {
    if (!active || !active.running) return;
    active.running.complete = false;
    active.running.ui_cancelled_iso = iso();
    active.running.cancel_reason = reason;
    active.running.last_scientific_t_s = active.scientificT / 5;
    log('trial-cancelled',{trial_id:active.running.trial_id,reason:reason});
    active.running = null; active.elapsed = 0;
  }
  function detach() {
    if (!active) return;
    preserveDrafts(); cancel('leave-beat');
    cancelAnimationFrame(active.raf); active.observer.disconnect();
    document.removeEventListener('visibilitychange',active.visibility);
    active.node.remove(); active = null;
    document.body.classList.remove('ch48-lab-open');
  }
  function pause(reason) { if (!active) return; active.paused = true; active.pauseReason = reason; log('pause',{mode:active.mode,reason:reason}); refresh(); }
  function resume() {
    if (!active || document.hidden || !el('help').hidden || !el('ch48-help').hidden) return;
    active.paused = false; active.pauseReason = ''; active.lastFrame = performance.now();
    if (!P.playing) setPlaying(true);
    log('explicit-resume',{mode:active.mode}); refresh();
  }
  function appendGateHTML() {
    return `<nav class="ch48-gates" aria-label="本段七步">${['① 预测','② 条件','③ 六次对照','④ 重构一','⑤ 重构二','⑥ 迁移','⑦ 纸笔'].map((s,i)=>`<button type="button" data-gate-nav="${i}">${s}</button>`).join('')}</nav>
      <section data-gate="prediction"><h3>① 先预测 · 允许预测错误</h3><p id="ch48-prediction-prompt"></p><p id="ch48-prediction-clock" role="status"></p><label>预测选择<select id="ch48-prediction-choice"><option value="">请选择</option><option value="same">都保持不变</option><option value="proportional">都按参数成比例变化</option><option value="different">两个量需要分别判断</option><option value="unsure">尚不确定</option></select></label><label>写出理由（可错，首次不可覆盖）<textarea id="ch48-prediction-reason" rows="3"></textarea></label><button id="ch48-predict">保存第一次预测</button><pre id="ch48-first-prediction"></pre></section>
      <section data-gate="conditions"><h3>② 确认条件</h3><p id="ch48-condition-text"></p><label><input type="checkbox" id="ch48-conditions">我区分了给定条件、唯一参数和未模拟过程</label><button id="ch48-confirm">确认条件</button></section>
      <section data-gate="six-complete-trials"><h3>③ 完整动态对照</h3><p><span id="ch48-required-order"></span>每次完整演示 4 有效秒，对应科学窗20秒。两次重复都保留；取消、重置、离拍不计完整试次。</p><p id="ch48-trial-progress"></p><button id="ch48-run">开始完整试次</button><button id="ch48-cancel">取消本次</button><button id="ch48-reset">重置画面</button><div class="ch48-replay"><label>已完成试次<select id="ch48-replay-trial"></select></label><label>回看样本序号 j / 0–100（Δt=.2 s）<input id="ch48-replay-time" type="number" min="0" max="100" step="1" value="0"></label><output id="ch48-replay-t-label">j=0 · t=0 s</output><button id="ch48-replay">回看所选时刻</button></div></section>
      <section data-gate="reconstruct-one"><h3>④ 重构一 · 回到原理由</h3><pre class="ch48-original-reason"></pre><p id="ch48-question-one"></p><label>指出原说法需保留或修正的部分，引用两个试次<textarea id="ch48-revision-one" rows="4"></textarea></label><button id="ch48-reconstruct">保存第一次重构</button><pre id="ch48-revision-one-record"></pre></section>
      <section data-gate="reconstruct-two"><h3>⑤ 重构二 · 再检验边界</h3><pre class="ch48-original-reason"></pre><pre id="ch48-previous-revision"></pre><p id="ch48-question-two"></p><label>再给一条证据，并写明模型边界<textarea id="ch48-revision-two" rows="4"></textarea></label><button id="ch48-reconstruct-two">保存第二次重构</button><pre id="ch48-revision-two-record"></pre></section>
      <section data-gate="transfer"><h3>⑥ 新条件双数值迁移</h3><p id="ch48-transfer-prompt"></p><label id="ch48-transfer-one-label">数值一<input id="ch48-transfer-one" type="text" inputmode="decimal"></label><label id="ch48-transfer-two-label">数值二<input id="ch48-transfer-two" type="text" inputmode="decimal"></label><label>说明条件、方向和理由<textarea id="ch48-transfer-reason" rows="3"></textarea></label><button id="ch48-transfer-submit">保存迁移尝试</button><p id="ch48-transfer-feedback" role="status"></p></section>
      <section data-gate="paper-claim"><h3>⑦ 同节纸笔 · 本段 10 分钟</h3><p>打开手填单并在纸上画图、计算和解释。开始及领取留痕不认证教学完成，纸笔另由教师核验。</p><a id="ch48-paper" href="paper.html" target="_blank" rel="noopener">打开本节纸笔任务单</a><button id="ch48-paper-claim">领取并记录纸笔任务</button><p id="ch48-paper-status"></p><button id="ch48-continue">保存本段记录并继续导航</button></section>`;
  }
  function mount(mode, done) {
    detach();
    const node = document.createElement('section'); node.id = 'ch48-lab';
    node.setAttribute('aria-label',mode === 'voltage' ? 'A 电压与电阻实验' : 'B 截面与平均漂移实验');
    node.innerHTML = `<header><div><small>第48课 · 模型生成数据，非实测</small><h2>${mode === 'voltage' ? 'A · 电压与电阻的定义' : 'B · 导体截面与平均漂移'}</h2></div><div class="ch48-header-actions"><label><input id="ch48-teacher" type="checkbox">教师导航</label><button id="ch48-help-button">帮助</button><button id="ch48-resume">显式恢复</button></div></header><div class="ch48-layout"><div class="ch48-left"><div class="ch48-controls"><label>模式<select id="ch48-mode"><option value="voltage">A 电压</option><option value="section">B 截面</option></select></label><label id="ch48-parameter-label">下一试次设置：${mode === 'voltage' ? '电压 U / V（−12—12，步长3）' : '截面积 S / mm²（0—4，步长0.5）'}<input id="ch48-parameter" name="${mode === 'voltage' ? 'U_V' : 'S_mm2'}" type="range" min="${mode === 'voltage' ? -12 : 0}" max="${mode === 'voltage' ? 12 : 4}" step="${mode === 'voltage' ? 3 : .5}" value="${mode === 'voltage' ? 6 : 1}"></label><output id="ch48-parameter-value"></output><label><input id="ch48-lock" type="checkbox">锁定参数</label></div><div class="ch48-vectors"><label><input id="ch48-vector-v" type="checkbox" checked>电子平均 v</label><label><input id="ch48-vector-electric" type="checkbox" checked>电场力 / 碰撞力</label><label><input id="ch48-vector-net" type="checkbox" checked>平均合力</label><label><input id="ch48-vector-a" type="checkbox" checked>平均 a</label></div><svg id="ch48-geometry" viewBox="0 0 1200 700" role="img" aria-label="科学时间同步的示意、向量和图线"></svg><p id="ch48-live-status" role="status"></p><details id="ch48-conclusion"><summary>查看本段结论（完整对照后开放）</summary><p id="ch48-conclusion-text"></p></details></div><div class="ch48-right">${appendGateHTML()}<details id="ch48-teacher-tools" hidden><summary>本机教师问题链与记录分布</summary><label><input id="ch48-hide-conclusion" type="checkbox">隐藏本段结论</label><label>插入问题（仅本机会话）<textarea id="ch48-teacher-question" rows="2"></textarea></label><button id="ch48-teacher-question-add">保存问题链</button><pre id="ch48-teacher-question-list"></pre><p id="ch48-local-distribution"></p><small>这里只显示当前本机记录；不是全班平台，不认证学习效果。教师导航仅预览，不生成预测或试次。</small></details></div></div><footer><label>最新会话总结（并非各试次当时的总结）<input id="ch48-summary" type="text"></label><button id="ch48-csv">下载完整试次 CSV（31列）</button><button id="ch48-json">下载全部留痕 JSON</button><span>理解核验 false · 教学完成核验 false</span></footer><aside id="ch48-help" role="dialog" aria-modal="true" aria-label="本课帮助" hidden><h3>本课操作</h3><p>仅当前可见、未暂停的时间计入预测或慢放。帮助、播放器暂停、切到后台会暂停；关闭帮助后点“显式恢复”。回看只能选择已完成试次，不会新增完成记录。参数锁定后重置仍保留锁与数值。</p><p>矢量使用固定 SI 比例；零向量不画方向箭头，微观量不适用时不画电子。回看输入整数样本序号 j，科学时间 t=j/5 s。位置是统计平均位移局部视窗，不是全长缩尺图。</p><button id="ch48-help-close">关闭帮助（仍暂停）</button></aside>`;
    document.body.append(node); document.body.classList.add('ch48-lab-open');
    const s = session.modes[mode];
    active = {mode:mode,node:node,done:done,running:null,elapsed:0,scientificT:0,displayModel:null,paused:false,pauseReason:'',lastFrame:performance.now(),gate:0,lastPlaying:P.playing,raf:0};
    el('ch48-teacher').checked = teacherNavigation;
    el('ch48-mode').value = mode; el('ch48-parameter').value = s.parameter; el('ch48-lock').checked = s.locked;
    el('ch48-prediction-choice').value = s.prediction ? s.prediction.choice : s.predictionDraft.choice;
    el('ch48-prediction-reason').value = s.prediction ? s.prediction.reason : s.predictionDraft.reason;
    el('ch48-revision-one').value = s.revisionDrafts[0]; el('ch48-revision-two').value = s.revisionDrafts[1];
    el('ch48-transfer-one').value = s.transferDraft.one; el('ch48-transfer-two').value = s.transferDraft.two; el('ch48-transfer-reason').value = s.transferDraft.reason;
    el('ch48-summary').value = session.latestSummary;
    el('ch48-conditions').checked = s.conditions;
    el('ch48-hide-conclusion').checked = s.hideConclusion;
    el('ch48-teacher-question').value = s.teacherQuestionDraft;
    el('ch48-hide-conclusion').onchange = () => { s.hideConclusion=el('ch48-hide-conclusion').checked; log('teacher-hide-conclusion',{mode:mode,value:s.hideConclusion}); refresh(); };
    el('ch48-teacher-question-add').onclick = () => { const value=el('ch48-teacher-question').value; if (!teacherNavigation || !value.trim()) return; const item={at:iso(),question:value};s.teacherQuestions.push(item);log('teacher-question',{mode:mode,record:item});refresh(); };
    el('ch48-prediction-prompt').textContent = mode === 'voltage' ? '同一恒温欧姆导体：改变 U 的大小和正负，I 与材料电阻 R 怎样变化？U=0 时该怎样判断？请预测并解释。' : '固定材料、温度、长度和两端电压：只增大整个导体 S，I 与电子平均漂移速度怎样变化？S=0 时怎样表达？';
    el('ch48-required-order').textContent = mode === 'voltage' ? '依次手动设 U：−6、0、3、6、12、6 V。' : '依次手动设 S：0、0.5、1、2、4、1 mm²。';
    el('ch48-condition-text').textContent = '理想外界保持恒温，匀质欧姆导体；ρ=5×10⁻⁶ Ω·m（教学设定）、L=2 m、n=6.25×10²⁸ m⁻³、e=1.6×10⁻¹⁹ C，电子电荷−e。+x向右，U=φ左−φ右；在既有稳态中开始累计，观察20 s，j=0…100，t=j/5 s。' + (mode === 'voltage' ? '仅变U，固定S=1 mm²。' : '仅变整个导体S，固定U=6 V；材料、温度、长度及平均散射统计固定。') + '不模拟暂态、热运动、随机散射、温升、内阻、超导或隙场；W传给晶格并由恒温环境带走。';
    el('ch48-question-one').textContent = mode === 'voltage' ? '引用−6、6和12 V试次：R=U/I是定义还是U造成R改变的因果律？比较I-U斜率的单位，再对照首次理由，保留或修正一处。' : '引用0.5与2 mm²试次的I、Q和平均v：电流增大是否说明每个电子漂移更快？结合I=n e S |v|说明载流子通量，再对照首次理由。';
    el('ch48-question-two').textContent = mode === 'voltage' ? '再用U0与负U试次重构：材料电阻、仪表U/I和有向Q各如何表达？平均a=0是否等于电场力0？W为什么不成为漂移动能或无限温升？写模型边界。' : '再用S0与两次S1重构：微观null为何不能画成静止电子？固定材料/T/S仅改L，与恒体积拉伸有什么不同？用L和S联动解释，并写出适用边界。';
    el('ch48-transfer-prompt').textContent = mode === 'voltage' ? '新恒温欧姆导体R=20 Ω，U=−8 V，科学观察20 s。求有向电流I（A）和通过电荷Q（C），说明正方向及适用条件。' : '新恒温匀质欧姆导体ρ=1×10⁻⁵ Ω·m，L=3 m，S=2 mm²，U=6 V。求R（Ω）、I（A），写出面积换算和理由。';
    el('ch48-transfer-one-label').firstChild.textContent = mode === 'voltage' ? '有向电流 I / A' : '材料电阻 R / Ω';
    el('ch48-transfer-two-label').firstChild.textContent = mode === 'voltage' ? '有向通过电荷 Q / C' : '电流 I / A';
    // Conclusions are inserted only after six complete observations.
    el('ch48-conclusion-text').textContent = '';
    node.querySelectorAll('[data-gate-nav]').forEach(b => b.onclick = () => showGate(Number(b.dataset.gateNav)));
    el('ch48-mode').onchange = () => { const target = el('ch48-mode').value; seek(guardStep(target === 'voltage' ? 1 : 2),true); };
    el('ch48-parameter').oninput = () => { if (s.locked || active.running) return; s.parameter = Number(el('ch48-parameter').value); active.displayModel = null; active.scientificT = 0; drawBlank(); refresh(); };
    el('ch48-lock').onchange = () => { s.locked = el('ch48-lock').checked; log('parameter-lock',{mode:mode,value:s.parameter,locked:s.locked}); refresh(); };
    el('ch48-predict').onclick = () => {
      if (!active || s.prediction || active.paused || s.predictionSeconds < 30 || !el('ch48-prediction-choice').value || !el('ch48-prediction-reason').value.trim()) return;
      s.prediction = Object.freeze({choice:el('ch48-prediction-choice').value,reason:el('ch48-prediction-reason').value,active_seconds:s.predictionSeconds,at:iso(),causalVerified:false});
      log('first-prediction',{mode:mode,...s.prediction}); showGate(1); refresh();
    };
    el('ch48-confirm').onclick = () => { if (!eligible(mode,'conditions') || !el('ch48-conditions').checked) return; s.conditions = true; log('conditions',{mode:mode}); showGate(2); refresh(); };
    el('ch48-run').onclick = startTrial;
    el('ch48-cancel').onclick = () => { cancel('cancel'); active.displayModel = null; drawBlank(); refresh(); };
    el('ch48-reset').onclick = () => { preserveDrafts(); cancel('reset'); if (!s.locked) s.parameter = K.settings(mode).defaultValue; el('ch48-parameter').value = s.parameter; active.displayModel = null; active.scientificT = 0; drawBlank(); log('reset',{mode:mode,locked:s.locked,parameter:s.parameter}); refresh(); };
    function reconstruct(index) {
      const gate = index === 0 ? 'reconstruct-one' : 'reconstruct-two';
      const value = el(index === 0 ? 'ch48-revision-one' : 'ch48-revision-two').value;
      if (!eligible(mode,gate) || s.revisions[index] || !value.trim()) return;
      s.revisions[index] = Object.freeze({at:iso(),original_reason:s.prediction.reason,previous_revision:index ? s.revisions[0].reason : null,reason:value,trial_ids:completed(mode).map(t=>t.trial_id),causalVerified:false});
      log(gate,{mode:mode,record:s.revisions[index]}); showGate(index + 4); refresh();
    }
    el('ch48-reconstruct').onclick = () => reconstruct(0); el('ch48-reconstruct-two').onclick = () => reconstruct(1);
    el('ch48-transfer-submit').onclick = () => {
      if (!eligible(mode,'transfer')) return;
      const one = el('ch48-transfer-one').value, two = el('ch48-transfer-two').value, reason = el('ch48-transfer-reason').value;
      const validNumber = v => /^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+\-]?\d+)?$/i.test(v.trim()) && Number.isFinite(Number(v));
      const correct = validNumber(one) && validNumber(two) && Number(one) === (mode === 'voltage' ? -0.4 : 15) && Number(two) === (mode === 'voltage' ? -8 : 0.4);
      const record = {at:iso(),input_one:one,input_two:two,reason:reason,numericVerified:correct && !!reason.trim(),causalVerified:false};
      s.transfers.push(record); log('transfer-attempt',{mode:mode,attempt:record});
      el('ch48-transfer-feedback').textContent = record.numericVerified ? '双数值匹配；理由仅留痕，因果理解尚未核验。' : '已保留本次尝试。请检查单位换算、条件与两个数值，补全理由；首次错误不会覆盖。';
      if (record.numericVerified) showGate(6); refresh();
    };
    el('ch48-paper').onclick = e => { if (!eligible(mode,'paper-claim')) { e.preventDefault(); return; } if (!s.paperStartedISO) s.paperStartedISO = iso(); log('paper-opened',{mode:mode}); pause('paper-opened'); refresh(); };
    el('ch48-paper-claim').onclick = () => { if (!eligible(mode,'paper-claim')) return; s.paperClaims.push({at:iso(),minutes_assigned:10,paperStartedISO:s.paperStartedISO,completionVerified:false}); log('paper-claim',{mode:mode,completionVerified:false}); refresh(); };
    el('ch48-continue').onclick = () => { if (!gates(mode).every(Boolean)) return; const cb = active.done; detach(); cb(); };
    el('ch48-resume').onclick = resume;
    el('ch48-help-button').onclick = () => { el('ch48-help').hidden = false; pause('help'); el('ch48-help-close').focus(); };
    el('ch48-help-close').onclick = () => { el('ch48-help').hidden = true; el('ch48-resume').focus(); };
    el('ch48-teacher').onchange = () => { teacherNavigation = el('ch48-teacher').checked; log('teacher-navigation',{enabled:teacherNavigation}); if (!teacherNavigation && mode === 'section' && !gates('voltage').every(Boolean)) { seek(1,true); return; } refresh(); };
    el('ch48-conclusion').ontoggle = () => { if (el('ch48-conclusion').open && !gates(mode)[2]) el('ch48-conclusion').open = false; };
    ['ch48-vector-v','ch48-vector-electric','ch48-vector-net','ch48-vector-a'].forEach(id => { el(id).onchange = () => { if (active.displayModel) draw(active.displayModel,active.scientificT); }; });
    function replay() {
      if (active.running) return;
      const trial = completed(mode).find(t=>t.trial_id === el('ch48-replay-trial').value);
      const raw = el('ch48-replay-time').value;
      if (!trial || raw.trim() === '') return;
      const j = Number(raw);
      if (!Number.isInteger(j) || j < 0 || j > 100) { el('ch48-replay-t-label').textContent = '请输入整数j：0–100'; return; }
      active.displayModel = K.model(trial.mode,trial.parameter_value); active.scientificT = j;
      el('ch48-replay-t-label').textContent = 'j='+j+' · t='+(j/5)+' s';
      draw(active.displayModel,j); log('replay',{trial_id:trial.trial_id,sample_index:j,t_s:j/5}); refresh();
    }
    el('ch48-replay-trial').onchange = () => { el('ch48-replay-time').value = 0; replay(); };
    el('ch48-replay-time').oninput = replay;
    el('ch48-replay').onclick = replay;
    el('ch48-csv').onclick = () => { preserveDrafts(); download('ch48-complete-trials.csv',K.toCSV(session.trials,session.latestSummary),'text/csv;charset=utf-8'); };
    el('ch48-json').onclick = () => { preserveDrafts(); download('ch48-session.json',JSON.stringify(session,null,2),'application/json;charset=utf-8'); };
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
    if (!permitted && !el('ch48-teacher').checked) return;
    active.gate = index;
    active.node.querySelectorAll('[data-gate]').forEach((n,i) => { n.hidden = i !== index; });
    refresh();
  }
  function startTrial() {
    if (!active || active.running || active.paused) return;
    const mode = active.mode, s = session.modes[mode], complete = completed(mode);
    if (!eligible(mode,'six-complete-trials') || complete.length >= 6 || s.parameter !== orders[mode][complete.length]) return;
    const m = K.model(mode,s.parameter);
    const trial = {trial_id:'ch48-'+mode+'-'+(session.trials.length+1),sequence:session.trials.length+1,mode:mode,parameter_value:s.parameter,prediction_choice:s.prediction.choice,prediction_reason:s.prediction.reason,ui_started_iso:iso(),ui_completed_iso:'',complete:false,modelGenerated:true,causalVerified:false};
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
    if (!active.paused && P.playing && !document.hidden && el('help').hidden && el('ch48-help').hidden && document.hasFocus()) {
      if (!s.prediction && active.gate === 0) s.predictionSeconds = Math.min(30,s.predictionSeconds+dt);
      if (active.running) {
        active.elapsed = Math.min(4,active.elapsed+dt);
        active.scientificT = active.elapsed === 4 ? 100 : Math.floor(100*active.elapsed/4);
        draw(active.displayModel,active.scientificT);
        if (active.elapsed === 4) {
          active.running.complete = true; active.running.ui_completed_iso = iso(); active.running.active_playback_s = 4;
          active.running.last_scientific_t_s = 20; active.running.last_sample_index = 100;
          log('trial-complete',{trial_id:active.running.trial_id}); active.running = null; refreshReplay();
          draw(active.displayModel,100);
          if (completed(active.mode).length === 6) showGate(3);
        }
      }
    }
    refresh(); active.raf = requestAnimationFrame(loop);
  }
  function refreshReplay() {
    if (!active) return;
    const select = el('ch48-replay-trial'), keep = select.value;
    select.replaceChildren();
    completed(active.mode).forEach(t => { const n = text('option',t.trial_id+' · '+t.parameter_value); n.value = t.trial_id; select.append(n); });
    if (keep) select.value = keep;
    if (!select.value && select.options.length) select.selectedIndex = select.options.length-1;
    el('ch48-replay-time').max = 100;
  }
  function refresh() {
    if (!active) return;
    const mode = active.mode, s = session.modes[mode], gs = gates(mode), count = completed(mode).length;
    el('ch48-mode').querySelector('option[value=section]').disabled = !teacherNavigation && !gates('voltage').every(Boolean);
    el('ch48-parameter').disabled = s.locked || !!active.running;
    el('ch48-lock').disabled = !!active.running;
    el('ch48-parameter-value').textContent = s.parameter + (mode === 'voltage' ? ' V' : ' mm²');
    el('ch48-prediction-clock').textContent = '有效预测 '+s.predictionSeconds.toFixed(1)+' / 30.0 s'+(active.paused ? ' · 暂停：'+active.pauseReason : '');
    el('ch48-predict').disabled = !!s.prediction || s.predictionSeconds < 30 || active.paused;
    el('ch48-prediction-choice').disabled = el('ch48-prediction-reason').disabled = !!s.prediction;
    el('ch48-confirm').disabled = !eligible(mode,'conditions') || s.conditions;
    el('ch48-conditions').disabled = s.conditions || !eligible(mode,'conditions');
    el('ch48-first-prediction').textContent = s.prediction ? '首次选择：'+s.prediction.choice+'\n首次理由：'+s.prediction.reason : '';
    active.node.querySelectorAll('.ch48-original-reason').forEach(n => { n.textContent = '首次理由：'+(s.prediction ? s.prediction.reason : '尚未保存'); });
    el('ch48-previous-revision').textContent = s.revisions[0] ? '第一次重构：'+s.revisions[0].reason : '';
    el('ch48-trial-progress').textContent = '已完整 '+count+' / 6'+(count<6 ? '；下一次请设置 '+orders[mode][count]+(mode === 'voltage' ? ' V' : ' mm²') : '；重复试次已保留');
    el('ch48-run').disabled = !eligible(mode,'six-complete-trials') || count>=6 || s.parameter!==orders[mode][count] || active.paused || !!active.running;
    el('ch48-cancel').disabled = !active.running;
    el('ch48-reconstruct').disabled = !eligible(mode,'reconstruct-one') || !!s.revisions[0];
    el('ch48-reconstruct-two').disabled = !eligible(mode,'reconstruct-two') || !!s.revisions[1];
    el('ch48-revision-one').disabled = !eligible(mode,'reconstruct-one') || !!s.revisions[0];
    el('ch48-revision-two').disabled = !eligible(mode,'reconstruct-two') || !!s.revisions[1];
    el('ch48-revision-one-record').textContent = s.revisions[0] ? '已留痕：'+s.revisions[0].reason+'\n因果核验 false' : '';
    el('ch48-revision-two-record').textContent = s.revisions[1] ? '已留痕：'+s.revisions[1].reason+'\n因果核验 false' : '';
    ['ch48-transfer-one','ch48-transfer-two','ch48-transfer-reason','ch48-transfer-submit'].forEach(id=>{el(id).disabled=!eligible(mode,'transfer');});
    el('ch48-paper-claim').disabled = !eligible(mode,'paper-claim');
    el('ch48-paper').setAttribute('aria-disabled',String(!eligible(mode,'paper-claim')));
    el('ch48-continue').disabled = !gs.every(Boolean);
    el('ch48-paper-status').textContent = s.paperClaims.length ? '已领取，安排10分钟。completionVerified=false；教师待核。' : '尚未领取。';
    active.node.querySelectorAll('[data-gate-nav]').forEach((b,i)=>{b.disabled=!eligible(mode,gateNames[i])&&!el('ch48-teacher').checked;b.setAttribute('aria-current',active.gate===i?'step':'false');b.dataset.complete=String(gs[i]);});
    const micro = active.displayModel && (mode === 'voltage' || active.displayModel.parameter_value>0);
    ['ch48-vector-v','ch48-vector-electric','ch48-vector-net','ch48-vector-a'].forEach(id=>{el(id).disabled=!micro;});
    el('ch48-teacher-tools').hidden = !teacherNavigation;
    el('ch48-teacher-question-list').textContent = s.teacherQuestions.map((q,i)=>(i+1)+'. '+q.question).join('\n');
    el('ch48-local-distribution').textContent = '本机两段预测：'+['voltage','section'].map(m=>m+':'+(session.modes[m].prediction?session.modes[m].prediction.choice:'未提交')).join('；')+'。完整试次 '+session.trials.filter(t=>t.complete).length+'；取消 '+session.trials.filter(t=>t.cancel_reason).length+'；迁移尝试 '+['voltage','section'].reduce((n,m)=>n+session.modes[m].transfers.length,0)+'。';
    el('ch48-conclusion').hidden = !gs[2] || s.hideConclusion;
    if (gs[2]) el('ch48-conclusion-text').textContent = mode === 'voltage' ? '本模型R材料=10 Ω；U0的U/I未定义，不能说R=0。I-U斜率G=.1 A/V=1/R。负U使I、均漂、电场及两平均力反向，电子仍与I反向；W≥0并由恒温环境带走，不是漂移动能。' : '正S：I随S增大，平均vx=−6×10⁻⁵ m/s相同；E=3 V/m，电场力与碰撞力平衡。S0无该导体微观域，x/v/E/F/a为null。恒体积拉伸L翻倍则S减半、R四倍，涉及两个几何量联动。';
    el('ch48-resume').disabled = !active.paused;
    el('ch48-replay').disabled = !!active.running || count===0;
    if (el('ch48-replay-trial').options.length !== count) refreshReplay();
    if (active.paused) el('ch48-live-status').textContent = '已暂停：'+active.pauseReason+'；请显式恢复。';
  }
  // Fixed SI scales. These SVG primitives, not metadata, carry scientific geometry.
  const colors = {ink:'#1f2427',blue:'#2f6fd0',orange:'#d1741a',red:'#c8402f',green:'#1f8a5f'};
  function fmt(v) { return v === null ? 'null（不适用）' : String(Number(v.toPrecision(6))); }
  function svgText(id,x,y,value,color,size,anchor) { return `<text id="ch48-${id}" x="${x}" y="${y}" fill="${color||colors.ink}" font-size="${size||19}" text-anchor="${anchor||'start'}">${value}</text>`; }
  function arrow(id,x,y,dx,color) {
    if (dx === 0 || dx === null) return '';
    const end=x+dx, direction=Math.sign(dx), head=Math.min(9,Math.abs(dx)/3);
    return `<line id="ch48-${id}-shaft" x1="${x}" y1="${y}" x2="${end}" y2="${y}" stroke="${color}" stroke-width="3"/><path id="ch48-${id}-head" d="M${end-direction*head} ${y-head*.65}L${end} ${y}L${end-direction*head} ${y+head*.65}Z" fill="${color}"/>`;
  }
  function plot(id,x,y,w,h,xMin,xMax,yMin,yMax,xLabel,yLabel,xTicks,yTicks) {
    const px=v=>x+w*(v-xMin)/(xMax-xMin), py=v=>y-h*(v-yMin)/(yMax-yMin);
    let svg=`<g id="ch48-${id}-axes"><rect x="${x}" y="${y-h}" width="${w}" height="${h}" fill="none" stroke="#c4c9c7"/><line id="ch48-${id}-x-axis" x1="${x}" y1="${py(0)}" x2="${x+w}" y2="${py(0)}" stroke="#646e73" stroke-width="2"/><line id="ch48-${id}-y-axis" x1="${px(0)}" y1="${y}" x2="${px(0)}" y2="${y-h}" stroke="#646e73" stroke-width="2"/>`;
    xTicks.forEach((v,i)=>{svg+=`<line id="ch48-${id}-x-tick-${i}" x1="${px(v)}" y1="${y}" x2="${px(v)}" y2="${y+5}" stroke="#646e73"/>`+svgText(id+'-x-label-'+i,px(v),y+23,String(v),null,15,'middle');});
    yTicks.forEach((v,i)=>{svg+=`<line id="ch48-${id}-y-tick-${i}" x1="${x-5}" y1="${py(v)}" x2="${x}" y2="${py(v)}" stroke="#646e73"/>`+svgText(id+'-y-label-'+i,x-12,py(v)+5,String(v),null,15,'end');});
    svg+=svgText(id+'-x-unit',x+w,y+45,xLabel,null,18,'end')+svgText(id+'-y-unit',x,y-h-14,yLabel,null,19)+'</g>';
    return {svg:svg,px:px,py:py};
  }
  function drawBlank() {
    if (!active) return;
    el('ch48-geometry').innerHTML='<rect width="1200" height="700" fill="#fbfaf5"/>'+svgText('blank',45,85,'先预测 → 确认条件 → 六次完整对照',colors.blue,28)+svgText('blank-two',45,145,'尚未观察：不显示读数、向量或预先补齐图线。',null,24)+svgText('blank-three',45,210,active.mode==='voltage'?'A · 同一恒温欧姆导体，唯一改变U':'B · 恒温、材料/L/U固定，唯一改变整个导体S',null,23);
    el('ch48-live-status').textContent='尚未展示科学结果。顶栏只表示下一试次设置。';
  }
  function draw(model,j) {
    if (!active) return;
    const p=K.sample(model,j), a=model.mode==='voltage', present=a||model.parameter_value>0;
    let svg='<rect width="1200" height="700" fill="#fbfaf5"/>';
    svg+=svgText('context',40,34,a?'同一恒温欧姆导体 · 统计平均位移':'同一材料 / 恒温 / L与U固定',null,23);
    svg+=svgText('sample-time',650,34,'j='+j+' · t='+p.t_s+' s · '+(a?'U='+model.parameter_value+' V':'S='+model.parameter_value+' mm²'),colors.blue,23);
    svg+=svgText('macro-values',40,70,'U='+fmt(p.U_V)+' V；I='+fmt(p.I_A)+' A；E='+fmt(p.E_x_V_per_m)+' V/m',null,19);
    svg+=svgText('resistance-values',40,101,'R材料='+fmt(p.R_material_ohm)+' Ω；U/I='+(p.R_from_UI_ohm===null?'未定义（null）':fmt(p.R_from_UI_ohm)+' Ω'),null,19);
    svg+=svgText('current-label',40,131,'有向 I / A（向右为正）',colors.orange,17)+arrow('current',320,128,p.I_A*50,colors.orange);
    if (present) {
      const area=model.S_m2/1e-6,h=24*area,x=320+100000*p.x_mean_m;
      svg+=`<rect id="ch48-section-body" x="65" y="${190-h/2}" width="510" height="${h}" fill="#e6eef8" stroke="${colors.blue}"/><ellipse id="ch48-cross-section" cx="560" cy="190" rx="12" ry="${h/2}" fill="#e5e9c9" stroke="${colors.green}"/><path id="ch48-mean-track" d="M320 190H${x}" fill="none" stroke="${colors.blue}" stroke-width="3"/><circle id="ch48-mean-electron" cx="${x}" cy="190" r="6" fill="${colors.blue}"/>`;
      svg+=svgText('section-caption',40,259,'带宽∝S；截面积示意，非圆直径实尺',null,16);
      svg+=svgText('mean-position',40,320,'平均 x='+fmt(p.x_mean_m)+' m；S='+fmt(area)+' mm²',colors.blue,19);
      svg+=svgText('mean-note',40,343,a&&model.parameter_value===0?'平均量为+0；导体仍有热运动（本图未画）':'统计平均轨迹，不是单电子热运动',null,17);
      svg+=svgText('window-note',40,366,'局部位移视窗；非全长L=2 m缩尺；+x向右',null,17);
      if (el('ch48-vector-v').checked) svg+=svgText('velocity-value',650,75,'平均 vx='+fmt(p.vx_mean_m_per_s)+' m/s',colors.orange,19)+arrow('velocity',920,95,p.vx_mean_m_per_s*1e6,colors.orange);
      if (el('ch48-vector-electric').checked) {
        svg+=svgText('electric-value',650,132,'电场力 Fx='+fmt(p.F_electric_x_N)+' N',colors.red,19)+arrow('electric-force',920,155,p.F_electric_x_N*1.25e20,colors.red);
        svg+=svgText('collision-value',650,193,'平均碰撞力 Fx='+fmt(p.F_collision_x_N)+' N',colors.green,19)+arrow('collision-force',920,215,p.F_collision_x_N*1.25e20,colors.green);
      }
      if (el('ch48-vector-net').checked) svg+=svgText('net-value',650,257,'平均合力 = 0 N（零向量，无箭头）',colors.red,18);
      if (el('ch48-vector-a').checked) svg+=svgText('acceleration-value',650,282,'平均 ax = 0 m/s²（零向量）',colors.red,18);
    } else {
      svg+=`<path id="ch48-open-gap" d="M65 190H255 M385 190H575 M285 165L355 215 M355 165L285 215" fill="none" stroke="${colors.red}" stroke-width="3"/>`;
      svg+=svgText('open-label',40,248,'S=0：无该导体截面 / open-gap',colors.red,20)+svgText('open-null',40,320,'x / v / a / E / 三F：null（不适用）',colors.blue,19)+svgText('open-note',40,349,'不画电子；未建模隙场，不能解释成静止或零场',null,17);
      svg+=svgText('null-vectors',650,132,'微观矢量均为null；开路X不是力箭头',colors.blue,19)+svgText('open-macro',650,193,'U=6 V；I=G=P=Q=W=0',null,20);
    }
    svg+=`<line id="ch48-position-axis" x1="80" y1="275" x2="560" y2="275" stroke="#646e73"/>`;
    [-.0024,-.0012,0,.0012,.0024].forEach((v,i)=>{const x=320+v*100000;svg+=`<line id="ch48-position-tick-${i}" x1="${x}" y1="270" x2="${x}" y2="280" stroke="#646e73"/>`+svgText('position-label-'+i,x,295,String(v),null,14,'middle');});
    svg+=svgText('position-unit',574,275,'x / m',null,15);
    svg+=svgText('energy-label',650,312,'耗散 W='+fmt(p.W_dissipated_J)+' J（固定0–288 J）',colors.orange,19);
    svg+=`<rect id="ch48-energy-scale" x="650" y="325" width="470" height="20" fill="#ece9e1" stroke="#b8bdb9"/><rect id="ch48-energy-dissipated" x="650" y="325" width="${470*p.W_dissipated_J/288}" height="20" fill="${colors.orange}"/>`;
    svg+=svgText('energy-note',650,369,'晶格 → 恒温环境；W不是漂移动能K',null,18);
    const param=plot('parameter',85,620,450,190,a?-12:0,a?12:4,a?-1.2:0,a?1.2:2.4,a?'U / V':'S / mm²','I / A',a?[-12,-6,0,6,12]:[0,1,2,3,4],a?[-1.2,-.6,0,.6,1.2]:[0,.6,1.2,1.8,2.4]);
    svg+=param.svg;
    const observed=completed(model.mode).map((t,i)=>({x:t.parameter_value,y:K.model(t.mode,t.parameter_value).current_A,key:'trial-'+i}));
    observed.push({x:model.parameter_value,y:p.I_A,key:'current'});
    const sorted=observed.slice().sort((l,r)=>l.x-r.x);
    if(sorted.length>1) svg+=`<path id="ch48-parameter-curve" d="${sorted.map((q,i)=>(i?'L':'M')+param.px(q.x)+' '+param.py(q.y)).join(' ')}" fill="none" stroke="${colors.orange}" stroke-width="2"/>`;
    observed.forEach(q=>{svg+=`<circle id="ch48-parameter-${q.key}" cx="${param.px(q.x)}" cy="${param.py(q.y)}" r="${q.key==='current'?6:4}" fill="${q.key==='current'?'#fbfaf5':colors.orange}" stroke="${colors.orange}" stroke-width="2"/>`;});
    svg+=svgText('parameter-note',85,391,'散点：已完成试次＋当前观察；重复记录保留',null,16);
    const charge=plot('charge',695,620,420,190,0,20,a?-24:0,a?24:48,'t / s','有向 Q / C',[0,5,10,15,20],a?[-24,-12,0,12,24]:[0,12,24,36,48]);
    svg+=charge.svg;
    const commands=[];
    for(let k=0;k<=j;k++){const q=K.sample(model,k);commands.push((k?'L':'M')+charge.px(q.t_s)+' '+charge.py(q.Q_signed_C));}
    svg+=`<path id="ch48-charge-curve" d="${commands.join(' ')}" fill="none" stroke="${colors.blue}" stroke-width="3"/><circle id="ch48-charge-current" cx="${charge.px(p.t_s)}" cy="${charge.py(p.Q_signed_C)}" r="4" fill="${colors.blue}"/>`;
    svg+=svgText('charge-note',695,391,'本次 Q='+fmt(p.Q_signed_C)+' C；只画j=0…'+j,null,16);
    svg+=svgText('footer-note',40,685,'Δt=.2 s；演示4有效秒 ≠ 科学观察20秒；空白/null ≠ 0。',null,14);
    el('ch48-geometry').innerHTML=svg;
    el('ch48-live-status').textContent='图内真实参数 '+model.parameter_value+' '+model.parameter_unit+'；j='+j+'；t='+p.t_s+' s；I='+fmt(p.I_A)+' A；Q='+fmt(p.Q_signed_C)+' C；'+(active.running?'演示中，未计完整试次':'已观察时刻；顶栏用于下一试次设置');
  }
  function guardStep(index) {
    if (!Number.isInteger(index) || index<0 || index>11) return 0;
    if (teacherNavigation) return index;
    if (index>1 && !gates('voltage').every(Boolean)) return 1;
    if (index>2 && !gates('section').every(Boolean)) return 2;
    return index;
  }
  root.Ch48UI=Object.freeze({mount:mount,detach:detach,guardStep:guardStep});
  const titles={intro:'导体的电阻 · 用证据修订预测',definition:'A · 先预测电压与电阻',factors:'B · 先预测截面与平均漂移',q1:'用定义式求电阻',ohm:'欧姆定律与图像斜率',q2:'长度题先固定材料、温度、截面',temperature:'温度与模型边界',methodcard:'例题精讲',review:'回到自己的试次',wrap:'定义、本构、斜率与适用条件',final1:'五道原题 · 每题先看固定条件',finish:'保存记录，转入纸笔核验'};
  const mediaLines={intro:['A：U、I与材料电阻','B：截面积、通量与平均漂移','先保留首次预测，再观察和重构'],definition:['非零电流时：仪表比值 R = U/I','恒温匀质欧姆导体；只改变U','先预测；结果由完整观察展示'],factors:['均匀导体：R = ρL/S','ρ与材料和温度有关','固定材料、T、L、U；只变S','拉伸时L与S联动，不能只看长度'],q1:['U = 6 V；I = 2 A','非零电流下，R = U/I'],ohm:['恒温欧姆导体：I = U/R','本课横U纵I：斜率G=1/R，单位A/V','教材横I纵U：斜率R，单位Ω','非线性元件不能一概当恒定U/I'],q2:['题前条件：固定材料 / 温度T / 横截面S','只增大长度L，判断R','除题目明确改变外，其它条件固定'],temperature:['金属电阻率通常随温度升高而增大','灯丝只作定性辨析，不造经验曲线','恒温耗散W传给环境；不是无限温升','暂态 / 热运动 / 超导不在本模型内'],review:['U0：仪表比值与材料电阻怎样区分？','负U：I、均漂、两力与有向Q如何变？','截面改变是否说明漂移更快？','恒体积拉伸为何不是单变量对照？'],wrap:['R=U/I先看I是否非零与模型条件','R=ρL/S：材料、温度与几何共同决定','I-U斜率是G；U-I斜率才是R','平均a=0不等于电场力0；W≥0传给环境'],final1:['通用约定：除题目明确改变外，其它条件固定','长度题固定材料 / T / S','截面题p-3固定材料 / T / L'],finish:['causalVerified = false','completionVerified = false','领取、非空理由与数值匹配不认证理解','本页保存记录，不颁教学完成或等级']};
  function questionEntry(q) {
    const condition=text('span',q.id==='c-length'?'题前条件：固定材料、温度T、横截面积S，只改长度L。':q.id==='p-3'?'题前条件：固定材料、温度T、长度L，只改横截面积S。':'题前约定：除题目明确改变外，材料、温度及其它几何条件固定。','ch48-question-condition');
    const build=q.type==='choice'?choice(q.options.map(o=>[o]),q.right,q.why,q.wrong||[]):blanks(q.rows);
    return {id:q.id,prompt:[condition,q.prompt],build:build};
  }
  root.Ch48Media=Object.freeze({
    run:function(id,m,D,lesson) {
      const g=panel(0);
      T(g,'导体的电阻 · 第48课',{x:100,y:100,size:25,fill:colors.blue});
      T(g,titles[id],{x:100,y:175,size:41});
      const marks=Object.keys(TIMINGS[id].marks||{});
      (id==='methodcard'?lesson.workedExample:mediaLines[id]||[]).forEach((line,i)=>{const row=T(g,line,{x:120,y:280+i*90,size:28,o:0});show(row,marks[i]?m(marks[i]):.4+i*.2,.35);});
      T(g,'模型生成数据 · 本机留痕 · 科学 / 浏览器 / 教学验收待独立核查',{x:100,y:785,size:21,fill:colors.green});
      // Pre-prediction media has no scientific readouts, vectors or answer curves.
      if(id==='definition'||id==='factors') {
        const schematic=mk('rect',{x:1120,y:335,width:230,height:70,fill:'#e6eef8',stroke:colors.blue},g);
        show(schematic,m('go'),.4);T(g,id==='definition'?'只变 U':'只变 S',{x:1150,y:460,size:26,fill:colors.blue});
      }
      if(id==='methodcard') {
        mk('image',{href:'img/wires-3d.png',x:1150,y:230,width:390,height:224,preserveAspectRatio:'xMidYMid meet'},g);
        T(g,'3D 示意：左甲、右乙；乙 2L、2d、4S',{x:1145,y:490,size:19,fill:colors.green});
      }
      return lesson.narration_all[id];
    },
    askBeat:function(lesson,index,done) { quiz({x:820,y:120,w:720,cls:'side'},[questionEntry(lesson.beats[index].question)],done); },
    askPractice:function(lesson,done) { quiz(SCREEN,lesson.practice.map(questionEntry),done,'课后练习'); },
    finish:function() {
      const box=card({x:160,y:195,w:1280,cls:'screen'},'ch48-final');
      box.append(text('h2','第48课材料记录'),text('p','已记录过程gate：'+['voltage','section'].reduce((n,mode)=>n+gates(mode).filter(Boolean).length,0)+' / 14。纸笔与理由仍待教师核查。'),text('p','causalVerified=false · completionVerified=false；不颁教学等级。'));
      const save=text('button','下载全部留痕 JSON');save.id='ch48-finish-json';save.onclick=()=>download('ch48-session.json',JSON.stringify(session,null,2),'application/json');box.append(save);
      const csv=text('button','下载完整试次 CSV');csv.id='ch48-finish-csv';csv.onclick=()=>download('ch48-complete-trials.csv',K.toCSV(session.trials,session.latestSummary),'text/csv;charset=utf-8');box.append(csv);
      const paper=text('a','打开两张纸笔任务单');paper.href='paper.html';paper.target='_blank';paper.rel='noopener';box.append(paper);
    }
  });
}(typeof globalThis==='object'?globalThis:this));
