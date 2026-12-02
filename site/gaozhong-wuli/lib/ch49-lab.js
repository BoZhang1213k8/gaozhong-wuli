/* 第49课：冻结合同纯 kernel。所有数据为确定性教学模拟。 */
(function (root) {
  'use strict';
  const models = new WeakSet();
  const scope = 'finite-meter-resistivity; constant-temperature near-uniform circular wire; pi=3.14; simulated-not-apparatus';
  const fields = ['mode','setting','topology','z_use_mm','E_V','Rs_ohm','RA_ohm','RV_ohm','L_m','d_raw_1_mm','d_raw_2_mm','d_raw_3_mm','z0_mm','d_corr_mm','U_V_V','I_A_A','U_wire_V','I_wire_A','I_V_A','R_app_ohm','R_corr_ohm','area_m2','rho_app_ohm_m','rho_corr_ohm_m','validity'];
  const header = ['record_id'].concat(fields.slice(0,24),['validity','reason','data_origin','scope']);
  const curveFields = ['preset_id','U_V_V','I_A_A','RV_ohm','I_wire_A','data_origin','scope'];
  function arity(n, actual) { if (n !== actual) throw new TypeError('Invalid argument count'); }
  function freeze(o) { Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === 'object') freeze(o[k]); }); return Object.freeze(o); }
  function model(mode, setting) {
    arity(2,arguments.length);
    if (mode !== 'topology' && mode !== 'zero') throw new TypeError('Invalid mode');
    if (mode === 'topology' ? setting !== 'outer' && setting !== 'inner' : typeof setting !== 'number' || ![0,0.005,0.010].includes(setting)) throw new TypeError('Invalid discrete setting');
    const topology = mode === 'topology' ? setting : 'outer';
    const z = mode === 'topology' ? .010 : (setting === 0 ? 0 : setting);
    const d = (410 - Math.round(z*1000))/1000;
    const U = topology === 'outer' ? 200/331 : 55/83;
    const I = topology === 'outer' ? 22/331 : 5/83;
    const Iv = U/100, Iw = topology === 'outer' ? I-Iv : I;
    const Uw = topology === 'outer' ? U : U-I;
    const Ra = U/I, Rc = topology === 'outer' ? U/(I-Iv) : U/I-1;
    const area = 3.14*(d*.001)**2/4;
    const result = {mode:mode,setting:mode === 'zero' && setting === 0 ? 0 : setting,topology:topology,z_use_mm:z,E_V:2,Rs_ohm:20,RA_ohm:1,RV_ohm:100,L_m:.500,d_raw_1_mm:.410,d_raw_2_mm:.410,d_raw_3_mm:.410,z0_mm:.010,d_corr_mm:d,U_V_V:U,I_A_A:I,U_wire_V:Uw,I_wire_A:Iw,I_V_A:Iv,R_app_ohm:Ra,R_corr_ohm:Rc,area_m2:area,rho_app_ohm_m:Ra*area/.500,rho_corr_ohm_m:Rc*area/.500,validity:'valid_model_state'};
    models.add(result); return freeze(result);
  }
  function boundary(kind) {
    arity(1,arguments.length);
    if (kind !== 'no-excitation' && kind !== 'empty-jaws') throw new TypeError('Invalid boundary');
    const empty = kind === 'empty-jaws';
    return freeze({kind:kind,E_V:empty?null:0,U_V_V:empty?null:0,I_A_A:empty?null:0,d_raw_mm:empty?.010:.410,z0_mm:.010,z_use_mm:.010,d_corr_mm:empty?0:.400,area_m2:empty?0:1.256e-7,R_app_ohm:null,R_corr_ohm:null,rho_corr_ohm_m:null,validity:'invalid_inference',reason:empty?'not_a_wire_measurement':'zero_excitation'});
  }
  function curve() {
    arity(0,arguments.length);
    return freeze([.2,.4,.6].map((u,i)=>({preset_id:'preset-'+(i+1),U_V_V:u,I_A_A:[.022,.044,.066][i],RV_ohm:100,I_wire_A:[.022,.044,.066][i]-u/100,data_origin:'simulated',scope:'teacher-preset; not fixed-E=2V trials; simulated-not-apparatus'})));
  }
  function cell(value) {
    let s = value === null ? '' : String(value);
    if (typeof value === 'string' && /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@\u2212\uff1d\uff0b\uff0d\uff20]/u.test(s)) s = "'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  function csv(keys, rows) { return '\uFEFF'+[keys].concat(rows).map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'; }
  function toCSV(records) {
    arity(1,arguments.length);
    if (!Array.isArray(records)) throw new TypeError('Expected records array');
    const checked=[];
    for (let i=0;i<records.length;i++) {
      const slot=Object.getOwnPropertyDescriptor(records,String(i));
      if (!slot || !Object.prototype.hasOwnProperty.call(slot,'value')) throw new TypeError('Array holes/accessors forbidden');
      const r=slot.value;
      if (!r || typeof r !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(r))) throw new TypeError('Expected plain record');
      const keys=Reflect.ownKeys(r);
      if (keys.length !== 3 || !['record_id','model','reason'].every(k=>keys.includes(k))) throw new TypeError('Record fields must be exact');
      const d=Object.getOwnPropertyDescriptors(r);
      if (!keys.every(k=>Object.prototype.hasOwnProperty.call(d[k],'value'))) throw new TypeError('Accessors forbidden');
      const id=d.record_id.value, m=d.model.value, reason=d.reason.value;
      if (typeof id !== 'string' || id.length===0 || typeof reason !== 'string' || !models.has(m)) throw new TypeError('Invalid record value or model identity');
      checked.push({id:id,m:m,reason:reason});
    }
    return csv(header,checked.map(r=>[r.id].concat(fields.map(k=>r.m[k]),[r.reason,'simulated',scope])));
  }
  function curveCSV() { arity(0,arguments.length); return csv(curveFields,curve().map(p=>curveFields.map(k=>p[k]))); }
  root.Ch49Lab = Object.freeze({model:model,boundary:boundary,curve:curve,toCSV:toCSV,curveCSV:curveCSV});
}(typeof globalThis === 'object' ? globalThis : this));
/* CH49_KERNEL_END_v1 */
(function (root) {
  'use strict';
  const K=root.Ch49Lab, orders={topology:['outer','inner','outer','inner','outer','inner'],zero:[0,.005,.010,.005,0,.010]};
  const names=['prediction','conditions','six-complete-trials','reconstruct-one','reconstruct-two','transfer','paper-claim'];
  const iso=()=>new Date().toISOString(), el=id=>document.getElementById('ch49-'+id);
  function fresh(mode) { return {parameter:orders[mode][0],locked:false,hideConclusion:false,predictionSeconds:0,prediction:null,conditions:false,revisions:[null,null],transfers:[],paperClaims:[],paperStartedISO:null,drafts:{choice:'',reason:'',one:'',two:'',R:'',rho:'',transferReason:''},teacherQuestions:[],boundaryAttempts:[]}; }
  const session={schema:'ch49-session-v1',modelGenerated:true,measured:false,startedISO:iso(),causalVerified:false,completionVerified:false,modes:{topology:fresh('topology'),zero:fresh('zero')},trials:[],events:[],latestSummary:''};
  let active=null, teacherNavigation=false;
  const complete=mode=>session.trials.filter(t=>t.mode===mode && t.complete);
  const gates=mode=>{const s=session.modes[mode];return [!!s.prediction,s.conditions,complete(mode).length===6,!!s.revisions[0],!!s.revisions[1],s.transfers.some(t=>t.numericVerified&&t.reasonPresent),s.paperClaims.length>0];};
  const permitted=(mode,n)=>!teacherNavigation&&(mode==='topology'||gates('topology').every(Boolean))&&gates(mode).slice(0,n).every(Boolean);
  function log(type,data) { session.events.push({type:type,at:iso(),...data}); }
  function text(tag,value) { const n=document.createElement(tag);n.textContent=value;return n; }
  function download(name,value,type) { const u=URL.createObjectURL(new Blob([value],{type:type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000); }
  function csvDownload() { download('ch49-complete-trials.csv',K.toCSV(session.trials.filter(t=>t.complete).map(t=>({record_id:t.trial_id,model:t.model,reason:t.reason}))),'text/csv;charset=utf-8'); }
  function drafts() { if(!active)return; const d=session.modes[active.mode].drafts; ['choice','reason','one','two','R','rho','transferReason'].forEach((k,i)=>d[k]=el(['prediction-choice','prediction-reason','revision-one','revision-two','transfer-one','transfer-two','transfer-reason'][i]).value);session.latestSummary=el('summary').value; }
  function cancel(reason) { if(!active||!active.running)return;const t=active.running;t.complete=false;t.cancel_reason=reason;t.ui_cancelled_iso=iso();t.ui_observed_seconds=active.elapsed;log('trial-cancelled',{trial_id:t.trial_id,reason:reason});active.running=null;active.elapsed=0; }
  function detach() { if(!active)return;drafts();cancel('leave-beat');cancelAnimationFrame(active.raf);active.observer.disconnect();document.removeEventListener('visibilitychange',active.visibility);window.removeEventListener('blur',active.blur);active.node.remove();active=null;document.body.classList.remove('ch49-lab-open'); }
  function pause(reason) { if(!active)return;if(!active.paused)log('pause',{mode:active.mode,reason:reason});active.paused=true;active.last=performance.now();refresh(); }
  function resume() { if(!active||document.hidden||!document.hasFocus()||!document.getElementById('help').hidden||!el('help').hidden)return;active.paused=false;active.last=performance.now();setPlaying(true);log('explicit-resume',{mode:active.mode});refresh(); }
  function gateHTML() { return `<nav class="ch49-gates" aria-label="七个过程门">${['预测','条件','六次观察','重构一','重构二','迁移','纸笔'].map((n,i)=>`<button data-gate-nav="${i}">${i+1} ${n}</button>`).join('')}</nav>
<section data-gate="prediction"><h3>① 先预测 · 错误也原样保留</h3><p id="ch49-prediction-prompt"></p><p id="ch49-prediction-clock" role="status"></p><label>预测<select id="ch49-prediction-choice"><option value="">请选择</option><option value="same">推定结果相同</option><option value="different">推定结果不同</option><option value="uncertain">暂不确定</option></select></label><label>首次理由<textarea id="ch49-prediction-reason" rows="4"></textarea></label><button id="ch49-predict">保留首次预测</button></section>
<section data-gate="conditions"><h3>② 确认测量条件</h3><p id="ch49-condition-text"></p><label><input type="checkbox" id="ch49-conditions">我已核对固定条件与唯一控制量</label><button id="ch49-confirm">确认条件</button></section>
<section data-gate="six-complete-trials"><h3>③ 六次固定序列</h3><p id="ch49-required-order"></p><p id="ch49-next-setting"></p><button id="ch49-run">开始本次 4 有效秒观察</button><button id="ch49-cancel">取消本次</button><button id="ch49-reset">重置显示</button><p id="ch49-trial-status" role="status"></p><p>选择其它合法状态可查看静态原示数；只有当前要求设置能开始完整试次。观察秒数不属于科学数据。</p></section>
<section data-gate="reconstruct-one"><h3>④ 独立理由重构一</h3><p id="ch49-question-one"></p><label>证据与理由<textarea id="ch49-revision-one" rows="4"></textarea></label><button id="ch49-reconstruct">保存重构一</button></section>
<section data-gate="reconstruct-two"><h3>⑤ 独立理由重构二</h3><p id="ch49-question-two"></p><label>另一条证据链<textarea id="ch49-revision-two" rows="4"></textarea></label><button id="ch49-reconstruct-two">保存重构二</button><p id="ch49-revision-status"></p></section>
<section data-gate="transfer"><h3>⑥ 新条件迁移</h3><p id="ch49-transfer-prompt"></p><label id="ch49-transfer-one-label">R / Ω<input id="ch49-transfer-one" type="text" inputmode="decimal"></label><label id="ch49-transfer-two-label">ρ / Ω·m<input id="ch49-transfer-two" type="text" inputmode="decimal"></label><label>独立理由<textarea id="ch49-transfer-reason" rows="3"></textarea></label><button id="ch49-transfer-submit">保存本次数值与理由</button><p id="ch49-transfer-feedback" role="status"></p><small>数值用非零目标相对容差 1e-6；finite、空输入、理由非空分开核对。只作过程放行，不认证理解。</small></section>
<section data-gate="paper-claim"><h3>⑦ 纸笔任务 · 本段10分钟</h3><a id="ch49-paper" href="paper.html" target="_blank" rel="noopener">打开两张纸笔任务单</a><button id="ch49-paper-claim">领取本段10分钟任务</button><p id="ch49-paper-status"></p><button id="ch49-continue">保存记录并继续导航</button><p>领取与开始均不代表完成，纸笔由教师核验。</p></section>`; }
  function toolsHTML() { return `<section id="ch49-review-tools" hidden><h3>完成六次后的回看工具</h3><label>原完整试次<select id="ch49-replay-trial"></select></label><button id="ch49-replay">回看所选试次</button><div class="ch49-table-scroll"><table id="ch49-record-table"><caption>完整试次；理由为开始时保留的首次预测理由</caption><thead><tr><th>ID</th><th>设置</th><th>UV/V</th><th>IA/A</th><th>Rapp/Ω</th><th>Rcorr/Ω</th><th>d/mm</th><th>ρcorr/Ω·m</th></tr></thead><tbody></tbody></table></div>
<details id="ch49-boundary"><summary>测量失效卡 · 不计试次与gate</summary><label>失效情形<select id="ch49-boundary-kind"><option value="no-excitation">无激励 E=0</option><option value="empty-jaws">空测量面</option></select></label><button id="ch49-boundary-show">① 先观察原始读数</button><div id="ch49-boundary-raw" role="status"></div><label>② 写出推定有效的条件<textarea id="ch49-boundary-condition" rows="3"></textarea></label><button id="ch49-boundary-explain">③ 保存条件并揭示推定</button><div id="ch49-boundary-values" role="status"></div></details>
<details id="ch49-processing"><summary>独立教师预置加工表 · 不是固定E=2V试次</summary><p>另一组教师加工模拟；不加入主CSV，不是第7试次。分别画 UV 对 IA 与 UV 对 Iwire，自由截距拟合。</p><div id="ch49-preset"></div><button id="ch49-preset-csv">单独下载7列3行 preset CSV</button><div class="ch49-science-scroll"><svg id="ch49-preset-geometry" viewBox="0 0 1200 720" role="img" aria-label="独立三点加工的两套U-I坐标"></svg></div></details></section>`; }
  function mount(mode,done) {
    if(!['topology','zero'].includes(mode)||P.i!==(mode==='topology'?2:4)||!P.waiting||!P.audio||!P.audio.ended||P.afail)return;
    detach();const s=session.modes[mode],a=mode==='topology';
    const node=document.createElement('section');node.id='ch49-lab';node.setAttribute('aria-label',a?'A 有限内阻与两种接法':'B 零示值与几何推定');
    node.innerHTML=`<header><div><small>第49课 · 确定性教学模拟，非装置实测</small><h2>${a?'A · 两种接法，读数与推定':'B · 固定尺面，改变采用修正量'}</h2></div><div><label><input id="ch49-teacher" type="checkbox">教师导航预览</label><button id="ch49-help-button">帮助</button><button id="ch49-resume">显式恢复</button></div></header><div class="ch49-layout"><div class="ch49-left"><div class="ch49-controls"><label>模型<select id="ch49-mode"><option value="topology">A 两接法</option><option value="zero">B 采用零修正</option></select></label><label>下一试次参数<select id="ch49-parameter">${a?'<option value="outer">outer 外接</option><option value="inner">inner 内接</option>':'<option value="0">0 mm</option><option value="0.005">0.005 mm</option><option value="0.01">0.010 mm</option>'}</select></label><label><input id="ch49-lock" type="checkbox">本机锁参</label><output id="ch49-parameter-value"></output></div><div class="ch49-science-scroll"><svg id="ch49-geometry" viewBox="0 0 1200 720" role="img" aria-label="静态测量电路或尺面及推定图"></svg></div><p id="ch49-live-status" role="status"></p><details id="ch49-conclusion"><summary>六次完成后的结论</summary><p id="ch49-conclusion-text"></p></details>${toolsHTML()}</div><div class="ch49-right">${gateHTML()}<section id="ch49-reason-history" hidden><h3>首次理由与已保存重构 · 不可覆盖</h3><h4>首次预测理由</h4><pre id="ch49-original-reason"></pre><h4>重构一</h4><pre id="ch49-revision-one-record"></pre><h4>重构二</h4><pre id="ch49-revision-two-record"></pre></section><details id="ch49-teacher-tools" hidden><summary>本机教师工具</summary><label><input id="ch49-hide-conclusion" type="checkbox">隐藏结论</label><label>问题链<textarea id="ch49-teacher-question" rows="2"></textarea></label><button id="ch49-teacher-question-add">保存问题链</button><pre id="ch49-teacher-question-list"></pre><p id="ch49-local-distribution"></p><p>仅本机问题与记录分布。预览不积累有效秒、不生成eligible、试次或完成记录。</p></details></div></div><footer><label>最新会话总结（只存JSON）<textarea id="ch49-summary" rows="2"></textarea></label><button id="ch49-csv">下载完整试次CSV（29列）</button><button id="ch49-json">下载全部留痕JSON</button><span>causalVerified=false · completionVerified=false</span></footer><aside id="ch49-help" role="dialog" aria-modal="true" aria-label="本课帮助" hidden><h3>有效观察与留痕</h3><p>30有效秒后保存首次预测；每个指定状态手动开始4有效秒。后台、失焦、播放器暂停、任一帮助打开会暂停；关闭后须点显式恢复。取消、重置、离拍不计完整，ID不补号。回看只选原trial，没有科学时钟。不同合法设置可静态观察，但不跳过固定序列。</p><p>教师导航只预览。本机锁参与藏结论不是答案安全机制。六次后可回看失效卡与独立预置表，它们不进入主CSV。</p><button id="ch49-help-close">关闭帮助（仍暂停）</button></aside>`;
    document.body.append(node);document.body.classList.add('ch49-lab-open');
    active={mode:mode,node:node,done:done,gate:0,running:null,elapsed:0,model:null,paused:false,last:performance.now(),lastPlaying:P.playing,raf:0,boundaryShown:false};
    el('mode').value=mode;el('parameter').value=String(s.parameter);el('teacher').checked=teacherNavigation;el('lock').checked=s.locked;el('hide-conclusion').checked=s.hideConclusion;el('conditions').checked=s.conditions;el('summary').value=session.latestSummary;
    ['choice','reason','one','two','R','rho','transferReason'].forEach((k,i)=>el(['prediction-choice','prediction-reason','revision-one','revision-two','transfer-one','transfer-two','transfer-reason'][i]).value=s.drafts[k]);
    if(s.prediction){el('prediction-choice').value=s.prediction.choice;el('prediction-reason').value=s.prediction.reason;}
    s.revisions.forEach((r,i)=>{if(r)el(i?'revision-two':'revision-one').value=r.reason;});
    el('prediction-prompt').textContent=a?'同一导线，仅把电流表改成外接/内接，UV/IA和推定电阻率会相同吗？先预测，并说明你认为表测的是哪条支路、哪段电压。':'原始三位置读数均0.410 mm，实际闭合零示值始终+0.010 mm。只改变计算采用的z_use=0、0.005、0.010 mm，推定电阻率如何变化？三次取平均后又如何？';
    el('condition-text').textContent='Rx=10 Ω，L=0.500 m，真实圆丝d=0.400 mm，π=3.14；E=2 V、串联Rs=20 Ω、RA=1 Ω、RV=100 Ω。量程V=1 V、A=0.100 A，丝功率<0.050 W，Rs功率<0.250 W。内阻刻意放大；恒温、忽略引线接触及源内阻，只认证本课两拓扑。近圆近匀，非装置实测。'+(a?'A仅变接法，z_use固定0.010 mm、d_corr=0.400 mm。':'B固定outer及原始三位置0.410 mm，z0固定+0.010 mm；仅变计算采用修正量，不改变真丝与真实仪器。');
    el('required-order').textContent=a?'依次：outer → inner → outer → inner → outer → inner。':'依次：0 → 0.005 → 0.010 → 0.005 → 0 → 0.010 mm。';
    el('question-one').textContent=a?'引用外接与内接原试次ID，画支路，解释两种UV/IA的差别；对照首次理由，明确保留或修正一条判断。':'引用0与0.010 mm采用修正量的原试次ID，区分d_raw、z0、z_use、d_corr。三位置平均为什么不能消除共同零偏？对照首次理由。';
    el('question-two').textContent=a?'再独立推导两接法的校正量，说明为何校正R与ρ一致；写出有限内阻、恒温、近圆近匀边界。不要重复第一份理由。':'再用0.005 mm试次，写直径有限比值与面积/ρ有限比值，解释平方关系及不圆/不匀时局限。不要重复第一份理由。';
    el('transfer-prompt').textContent=(a?'独立新条件：外接UV=0.600 V，IA=0.066 A，RV=100 Ω。':'独立新条件：内接UV=0.660 V，IA=0.060 A，RA=1 Ω。')+'两题均L=0.500 m，已校正d=0.400 mm，π=3.14。求导线R与ρ，并写支路/压降理由。这不是固定E=2 V主试次。';
    node.querySelectorAll('[data-gate-nav]').forEach(b=>b.onclick=()=>showGate(Number(b.dataset.gateNav)));
    el('mode').onchange=()=>seek(guardStep(el('mode').value==='topology'?2:4),true);
    el('parameter').onchange=()=>{if(s.locked||active.running)return;s.parameter=a?el('parameter').value:Number(el('parameter').value);if(s.conditions){active.model=K.model(mode,s.parameter);draw(active.model);}refresh();};
    el('lock').onchange=()=>{if(!teacherNavigation)return;s.locked=el('lock').checked;log('parameter-lock',{mode:mode,value:s.parameter,locked:s.locked});refresh();};
    el('teacher').onchange=()=>{teacherNavigation=el('teacher').checked;pause('teacher-navigation');log('teacher-navigation',{enabled:teacherNavigation});if(!teacherNavigation&&!a&&!gates('topology').every(Boolean)){seek(2,true);return;}refresh();};
    el('hide-conclusion').onchange=()=>{s.hideConclusion=el('hide-conclusion').checked;log('teacher-hide-conclusion',{mode:mode,value:s.hideConclusion});refresh();};
    el('teacher-question-add').onclick=()=>{const q=el('teacher-question').value;if(!teacherNavigation||!q.trim())return;s.teacherQuestions.push({at:iso(),question:q});log('teacher-question',{mode:mode,question:q});refresh();};
    el('predict').onclick=()=>{if(!permitted(mode,0)||s.prediction||active.paused||s.predictionSeconds<30||!el('prediction-choice').value||!el('prediction-reason').value.trim())return;s.prediction=Object.freeze({choice:el('prediction-choice').value,reason:el('prediction-reason').value,active_seconds:s.predictionSeconds,at:iso(),causalVerified:false});log('first-prediction',{mode:mode,...s.prediction});showGate(1);refresh();};
    el('confirm').onclick=()=>{if(!permitted(mode,1)||!el('conditions').checked)return;s.conditions=true;log('conditions',{mode:mode});active.model=K.model(mode,s.parameter);draw(active.model);showGate(2);refresh();};
    el('run').onclick=startTrial;
    el('cancel').onclick=()=>{cancel('cancel');refresh();};
    el('reset').onclick=()=>{drafts();cancel('reset');if(!s.locked)s.parameter=orders[mode][0];el('parameter').value=String(s.parameter);if(s.conditions){active.model=K.model(mode,s.parameter);draw(active.model);}log('reset',{mode:mode,locked:s.locked,parameter:s.parameter});refresh();};
    function reconstruct(i) { const reason=el(i?'revision-two':'revision-one').value;if(!permitted(mode,i+3)||s.revisions[i]||!reason.trim())return;if(i&&reason.trim()===s.revisions[0].reason.trim()){el('revision-status').textContent='请独立写第二条理由，不能原样重复第一份。';return;}s.revisions[i]=Object.freeze({at:iso(),reason:reason,original_reason:s.prediction.reason,previous_revision:i?s.revisions[0].reason:null,trial_ids:complete(mode).map(t=>t.trial_id),causalVerified:false});log(i?'reconstruct-two':'reconstruct-one',{mode:mode,record:s.revisions[i]});showGate(i+4);refresh(); }
    el('reconstruct').onclick=()=>reconstruct(0);el('reconstruct-two').onclick=()=>reconstruct(1);
    el('transfer-submit').onclick=()=>{
      if(!permitted(mode,5))return;const one=el('transfer-one').value,two=el('transfer-two').value,reason=el('transfer-reason').value;
      const parsed=v=>v.trim()!==''&&/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+\-]?\d+)?$/i.test(v.trim())&&Number.isFinite(Number(v));
      const rFinite=parsed(one),rhoFinite=parsed(two),rMatch=rFinite&&Math.abs((Number(one)-10)/10)<=1e-6,rhoMatch=rhoFinite&&Math.abs((Number(two)-2.512e-6)/2.512e-6)<=1e-6;
      const t={at:iso(),input_one:one,input_two:two,reason:reason,R_finite:rFinite,rho_finite:rhoFinite,R_matches:rMatch,rho_matches:rhoMatch,numericVerified:rMatch&&rhoMatch,reasonPresent:!!reason.trim(),relativeTolerance:1e-6,causalVerified:false,completionVerified:false};
      s.transfers.push(t);log('transfer-attempt',{mode:mode,attempt:t});el('transfer-feedback').textContent=t.numericVerified?(t.reasonPresent?'双数值匹配，理由已留痕；因果理解仍未核验。':'双数值匹配，但理由为空，尚不能领取纸笔。'):'数值未匹配；已保留错误。核对Ω、m²与Ω·m及支路条件。';if(t.numericVerified&&t.reasonPresent)showGate(6);refresh();
    };
    el('paper').onclick=e=>{if(!permitted(mode,6)){e.preventDefault();return;}if(!s.paperStartedISO)s.paperStartedISO=iso();log('paper-opened',{mode:mode,completionVerified:false});pause('paper-opened');};
    el('paper-claim').onclick=()=>{if(!permitted(mode,6))return;s.paperClaims.push({at:iso(),minutes_assigned:10,paperStartedISO:s.paperStartedISO,causalVerified:false,completionVerified:false});log('paper-claim',{mode:mode,completionVerified:false});refresh();};
    el('continue').onclick=()=>{if(teacherNavigation||!gates(mode).every(Boolean))return;const cb=active.done;detach();cb();};
    el('resume').onclick=resume;el('help-button').onclick=()=>{el('help').hidden=false;pause('help');};el('help-close').onclick=()=>{el('help').hidden=true;el('resume').focus();};
    el('conclusion').ontoggle=()=>{if(el('conclusion').open&&(!gates(mode)[2]||s.hideConclusion))el('conclusion').open=false;};
    function replay() { if(active.running||!gates(mode)[2])return;const t=complete(mode).find(t=>t.trial_id===el('replay-trial').value);if(!t)return;active.model=t.model;draw(t.model);log('replay',{trial_id:t.trial_id}); }
    el('replay-trial').onchange=replay;el('replay').onclick=replay;
    el('boundary-kind').onchange=()=>{active.boundaryShown=false;el('boundary-raw').replaceChildren();el('boundary-values').replaceChildren();el('boundary-condition').value='';};
    el('boundary-show').onclick=()=>{if(!gates(mode)[2])return;const b=K.boundary(el('boundary-kind').value);active.boundaryShown=true;el('boundary-values').replaceChildren();el('boundary-raw').innerHTML=boundaryRaw(b);log('boundary-raw',{mode:mode,kind:b.kind});};
    el('boundary-explain').onclick=()=>{if(!gates(mode)[2]||!active.boundaryShown)return;const condition=el('boundary-condition').value,kind=el('boundary-kind').value;const rec={at:iso(),kind:kind,condition:condition,conditionPresent:!!condition.trim(),causalVerified:false,completionVerified:false};s.boundaryAttempts.push(rec);log('boundary-condition',{mode:mode,attempt:rec});if(!rec.conditionPresent){el('boundary-values').textContent='请先写出非空的有效条件，再揭示推定。';return;}el('boundary-values').textContent=kind==='no-excitation'?'UV=0 V、IA=0 A；Rapp=null、Rcorr=null、ρcorr=null（未定义）。原因zero_excitation：0/0不能确定电阻。真实Rx仍10 Ω，不是推定0 Ω。':'d_corr=0 mm、area=0 m²；E、UV、IA=null（不适用），Rapp/Rcorr/ρcorr=null（未定义/不适用）。原因not_a_wire_measurement：空夹面不是导线样品，不能画成零直径导线。';};
    el('preset-csv').onclick=()=>{if(gates(mode)[2])download('ch49-teacher-preset.csv',K.curveCSV(),'text/csv;charset=utf-8');};
    el('csv').onclick=()=>{drafts();csvDownload();};el('json').onclick=()=>{drafts();download('ch49-session.json',JSON.stringify(session,null,2),'application/json;charset=utf-8');};
    node.addEventListener('input',drafts);node.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,button,a,summary'))e.stopPropagation();});
    active.visibility=()=>{if(document.hidden)pause('hidden');};active.blur=()=>pause('window-blur');document.addEventListener('visibilitychange',active.visibility);window.addEventListener('blur',active.blur);
    active.observer=new MutationObserver(()=>{if(active&&!document.getElementById('help').hidden)pause('player-help');});active.observer.observe(document.getElementById('help'),{attributes:true,attributeFilter:['hidden']});P.cleanup.push(detach);
    const next=gates(mode).findIndex(g=>!g);showGate(next<0?6:next);if(s.conditions){active.model=K.model(mode,s.parameter);draw(active.model);}else blank();refreshReplay();refresh();active.raf=requestAnimationFrame(loop);
  }
  function showGate(i) { if(!active||(!permitted(active.mode,i)&&!teacherNavigation))return;active.gate=i;active.node.querySelectorAll('[data-gate]').forEach((n,j)=>n.hidden=i!==j);refresh(); }
  function startTrial() {
    if(!active||active.running||active.paused||active.gate!==2)return;const mode=active.mode,s=session.modes[mode],n=complete(mode).length;
    if(!permitted(mode,2)||n>=6||s.parameter!==orders[mode][n])return;
    const m=K.model(mode,s.parameter),t={trial_id:'ch49-'+mode+'-'+(session.trials.length+1),mode:mode,setting:s.parameter,model:m,reason:s.prediction.reason,prediction_choice:s.prediction.choice,ui_started_iso:iso(),complete:false,causalVerified:false,completionVerified:false};
    session.trials.push(t);active.running=t;active.elapsed=0;active.model=m;active.last=performance.now();log('trial-start',{trial_id:t.trial_id,reason:t.reason});draw(m);refresh();
  }
  function loop(now) {
    if(!active)return;const dt=Math.min(.1,Math.max(0,(now-active.last)/1000));active.last=now;
    if(!P.playing&&active.lastPlaying)pause('player');active.lastPlaying=P.playing;
    if(document.hidden||!document.hasFocus()||!document.getElementById('help').hidden)pause('visibility-or-help');
    const s=session.modes[active.mode];
    if(!active.paused&&!teacherNavigation&&P.playing&&!document.hidden&&document.hasFocus()&&document.getElementById('help').hidden&&el('help').hidden&&permitted(active.mode,0)) {
      if(!s.prediction&&active.gate===0)s.predictionSeconds=Math.min(30,s.predictionSeconds+dt);
      if(active.running){active.elapsed=Math.min(4,active.elapsed+dt);if(active.elapsed===4){const t=active.running;t.complete=true;t.ui_completed_iso=iso();t.ui_observed_seconds=4;active.running=null;log('trial-complete',{trial_id:t.trial_id});refreshReplay();draw(active.model);if(complete(active.mode).length===6)showGate(3);}}
    }
    refresh();active.raf=requestAnimationFrame(loop);
  }
  function refreshReplay() { if(!active)return;const select=el('replay-trial'),keep=select.value;select.replaceChildren();complete(active.mode).forEach(t=>{const o=text('option',t.trial_id+' · '+t.setting);o.value=t.trial_id;select.append(o);});if(keep)select.value=keep;if(!select.value&&select.options.length)select.selectedIndex=select.options.length-1;
    const body=el('record-table').querySelector('tbody');body.replaceChildren();complete(active.mode).forEach(t=>{const tr=document.createElement('tr');[t.trial_id,t.setting,t.model.U_V_V,t.model.I_A_A,t.model.R_app_ohm,t.model.R_corr_ohm,t.model.d_corr_mm,t.model.rho_corr_ohm_m].forEach(v=>tr.append(text('td',typeof v==='number'?fmt(v):v)));body.append(tr);});
  }
  function refresh() {
    if(!active)return;const mode=active.mode,s=session.modes[mode],g=gates(mode),n=complete(mode).length;
    el('mode').querySelector('option[value="zero"]').disabled=!teacherNavigation&&!gates('topology').every(Boolean);
    el('parameter').disabled=s.locked||!!active.running;el('lock').disabled=!teacherNavigation;el('parameter-value').textContent='当前设置 '+s.parameter+(mode==='zero'?' mm':'');
    el('predict').disabled=!permitted(mode,0)||!!s.prediction||s.predictionSeconds<30||active.paused;
    el('prediction-choice').disabled=!!s.prediction;el('prediction-reason').readOnly=!!s.prediction;
    el('prediction-clock').textContent='有效预测 '+s.predictionSeconds.toFixed(1)+' / 30 秒'+(active.paused?' · 暂停，需显式恢复':teacherNavigation?' · 教师预览不计时':'');
    el('confirm').disabled=!permitted(mode,1);el('next-setting').textContent=n<6?'下一完整试次必须设置：'+orders[mode][n]+(mode==='zero'?' mm':''):'本段六次完整序列已记录。';
    el('run').disabled=!permitted(mode,2)||n>=6||!!active.running||active.paused||s.parameter!==orders[mode][n];el('cancel').disabled=!active.running;
    el('trial-status').textContent='完整 '+n+' / 6；'+(active.running?'本次有效观察 '+active.elapsed.toFixed(1)+' / 4 秒':'未运行；取消/重置/离拍不计完整');
    el('reconstruct').disabled=!permitted(mode,3)||!!s.revisions[0];el('reconstruct-two').disabled=!permitted(mode,4)||!!s.revisions[1];el('revision-one').readOnly=!!s.revisions[0];el('revision-two').readOnly=!!s.revisions[1];
    el('transfer-submit').disabled=!permitted(mode,5);el('paper-claim').disabled=!permitted(mode,6);el('paper').setAttribute('aria-disabled',String(!permitted(mode,6)));el('continue').disabled=teacherNavigation||!g.every(Boolean);el('paper-status').textContent='已领取 '+s.paperClaims.length+' 次；分配10分钟；完成核验false。';
    el('teacher-tools').hidden=!teacherNavigation;el('teacher-question-list').textContent=s.teacherQuestions.map(q=>q.at+' '+q.question).join('\n');
    const distribution={};session.trials.forEach(t=>{const key=t.mode+'/'+t.setting+'/'+(t.complete?'完整':'未完整');distribution[key]=(distribution[key]||0)+1;});el('local-distribution').textContent='本机会话分布（非全班平台） '+JSON.stringify(distribution);
    el('conclusion').hidden=!g[2]||s.hideConclusion;if(!g[2]||s.hideConclusion)el('conclusion').open=false;
    el('conclusion-text').textContent=g[2]?(mode==='topology'?'外接Rapp=100/11 Ω偏小；Rcorr=UV/(IA−UV/RV)。内接Rapp=11 Ω偏大；Rcorr=UV/IA−RA。两者校正为10 Ω，同一几何得到ρ=2.512e−6 Ω·m。':'z0=+0.010 mm固定；z_use是计算选择，d_corr=0.410−z_use。面积与ρ按直径平方变化：ρ比=(d_corr/0.400)²。平均不消共同零偏；近圆近匀模型不适用于明显不圆/不匀样品。'):'';
    el('reason-history').hidden=!s.prediction;el('original-reason').textContent=s.prediction?s.prediction.reason:'';el('revision-one-record').textContent=s.revisions[0]?s.revisions[0].reason:'尚未保存';el('revision-two-record').textContent=s.revisions[1]?s.revisions[1].reason:'尚未保存';
    el('review-tools').hidden=!g[2];if(g[2]&&!el('preset').hasChildNodes())drawPreset();
    active.node.querySelectorAll('[data-gate-nav]').forEach((b,i)=>{b.disabled=!teacherNavigation&&!permitted(mode,i);b.setAttribute('aria-current',String(i===active.gate));});
  }
  function blank() { el('geometry').innerHTML=st('prediction-only',80,160,'先保留首次预测，再确认模型条件',32)+st('prediction-only-note',80,220,'此时不展示电阻/电阻率推定值或答案图线。',22);el('live-status').textContent='静态测量；未开始科学推定。'; }
  function guardStep(index) { if(!Number.isInteger(index)||index<0||index>11)return 0;if(teacherNavigation)return index;if(index>2&&!gates('topology').every(Boolean))return 2;if(index>4&&!gates('zero').every(Boolean))return 4;return index; }
  const colors={ink:'#1f2427',blue:'#2f6fd0',orange:'#d1741a',green:'#1f8a5f',red:'#c8402f'};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>n===null?'未定义/不适用（null）':n===0?'0':Number(n).toPrecision(8).replace(/0+(?=e)/,'').replace(/(\.\d*?[1-9])0+$/,'$1').replace(/\.0+$/,'');
  function st(id,x,y,value,size=18,color=colors.ink,anchor='start') { return `<text id="ch49-${id}" x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${esc(value)}</text>`; }
  function line(id,x1,y1,x2,y2,color=colors.ink,width=2) { return `<line id="ch49-${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`; }
  function path(id,d,color=colors.ink,width=2) { return `<path id="ch49-${id}" d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`; }
  function circle(id,cx,cy,r,fill='none',stroke=colors.ink) { return `<circle id="ch49-${id}" cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`; }
  function arrow(id,x,y,value,vertical=false) { const length=1000*value,x2=vertical?x:x+length,y2=vertical?y+length:y;if(value===0)return '';return line('current-'+id,x,y,x2,y2,colors.orange,2)+path('current-'+id+'-head',vertical?`M${x-2} ${y2-3}L${x} ${y2}L${x+2} ${y2-3}`:`M${x2-3} ${y-2}L${x2} ${y}L${x2-3} ${y+2}`,colors.orange,2); }
  function meter(id,cx,cy,value,range,unit) {
    let s=circle('dial-'+id,cx,cy,80,'#fffdf6','#a5aaa5');
    for(let i=0;i<6;i++){const a=(-145+110*i/5)*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);s+=line('dial-'+id+'-tick-'+i,cx+61*c,cy+61*sn,cx+78*c,cy+78*sn)+st('dial-'+id+'-label-'+i,cx+96*c,cy+96*sn,range===1?(i/5).toFixed(1):(i*.02).toFixed(2),14,colors.ink,'middle');}
    const a=(-145+110*value/range)*Math.PI/180;
    s+=line('needle-'+id,cx,cy,cx+70*Math.cos(a),cy+70*Math.sin(a),colors.red,3)+circle('needle-'+id+'-pivot',cx,cy,4,colors.ink);
    return s+st('dial-'+id+'-unit',cx,cy+34,unit,22,colors.ink,'middle')+st('dial-'+id+'-reading',cx,cy+105,fmt(value)+' '+unit,20,colors.blue,'middle');
  }
  function circuit(m) {
    const outer=m.topology==='outer';let s='';
    s+=path('wire-source-positive','M90 240V110H170')+path('wire-source-return',outer?'M90 270V405H480':'M90 270V405H330');
    s+=line('source-positive',69,240,111,240,colors.ink,4)+line('source-negative',78,270,102,270,colors.ink,3)+st('source-polarity',55,231,'+',22)+st('source-E',20,316,'E = 2 V',16);
    s+=`<rect id="ch49-resistor-Rs" x="170" y="99" width="70" height="22" fill="#fffdf6" stroke="${colors.ink}" stroke-width="2"/>`+st('Rs-label',170,65,'Rs = 20 Ω',17);
    if(outer){
      s+=path('wire-Rs-A','M240 110H306')+circle('meter-A',330,110,24,'#fbfaf5')+st('meter-A-label',330,117,'A',22,colors.ink,'middle')+path('wire-A-node','M354 110H480');
      s+=path('wire-Rx-upper','M480 110V215')+path('wire-Rx-lower','M480 295V405');
      s+=`<rect id="ch49-resistor-Rx" x="468" y="215" width="24" height="80" fill="#fffdf6" stroke="${colors.ink}" stroke-width="2"/>`;
      s+=path('wire-V-upper','M480 110H620V236')+path('wire-V-lower','M620 284V405H480');
      s+=circle('node-upper',480,110,3,colors.ink)+circle('node-lower',480,405,3,colors.ink);
      s+=st('topology-caption',180,35,'outer：V仅跨Rx；A测分流前总电流',20)+st('Rx-label',365,273,'Rx = 10 Ω',17);
    } else {
      s+=path('wire-Rs-node','M240 110H330')+path('wire-node-A','M330 110H480V151')+circle('meter-A',480,175,24,'#fbfaf5')+st('meter-A-label',480,182,'A',22,colors.ink,'middle')+path('wire-A-Rx','M480 199V265');
      s+=`<rect id="ch49-resistor-Rx" x="468" y="265" width="24" height="70" fill="#fffdf6" stroke="${colors.ink}" stroke-width="2"/>`+path('wire-Rx-lower','M480 335V405');
      // Upper detour avoids a crossing; the common return at y405 has an explicit Rx junction.
      s+=path('wire-V-upper','M330 110V85H620V236')+path('wire-V-lower','M620 284V405H330');
      s+=circle('node-upper',330,110,3,colors.ink)+circle('node-lower',330,405,3,colors.ink)+circle('node-Rx-return',480,405,3,colors.ink);
      s+=st('topology-caption',180,35,'inner：V跨A+Rx；A测导线电流',20)+st('Rx-label',355,315,'Rx = 10 Ω',17);
    }
    s+=circle('meter-V',620,260,24,'#fbfaf5')+st('meter-V-label',620,267,'V',22,colors.ink,'middle');
    const source=outer?m.I_A_A:m.I_A_A+m.I_V_A;
    s+=arrow('total',245,135,source)+st('current-total-label',175,166,(outer?'IA = ':'I源 = ')+fmt(source)+' A',15,colors.orange);
    s+=arrow('wire',516,outer?192:275,m.I_wire_A,true)+st('current-wire-label',345,outer?363:380,'Iwire = '+fmt(m.I_wire_A)+' A',15,colors.orange);
    s+=arrow('voltmeter',651,200,m.I_V_A,true)+st('current-voltmeter-label',540,340,'IV = '+fmt(m.I_V_A)+' A',15,colors.orange);
    s+=st('current-scale',40,465,'正电流方向；同一比例1000 px/A，0.100 A ↔ 100 px',17,colors.orange);
    s+=meter('voltage',820,140,m.U_V_V,1,'V')+meter('current',1040,140,m.I_A_A,.100,'A')+st('meter-magnification',730,285,'同一A/V的读数放大，非新增电表',18);
    return s;
  }
  function plotAxes(id,x,y,w,h,xmax,ymax,xlabel,ylabel) {
    let s=line(id+'-x-axis',x,y,x+w,y)+line(id+'-y-axis',x,y,x,y-h);
    for(let i=0;i<5;i++){const vx=xmax*i/4,vy=ymax*i/4,px=x+w*i/4,py=y-h*i/4;s+=line(id+'-x-tick-'+i,px,y,px,y+5)+st(id+'-x-label-'+i,px,y+23,fmt(vx),13,colors.ink,'middle')+line(id+'-y-tick-'+i,x-5,py,x,py)+st(id+'-y-label-'+i,x-10,py+4,fmt(vy),13,colors.ink,'end');}
    return s+st(id+'-x-title',x+w,y+48,xlabel,17,colors.ink,'end')+st(id+'-y-title',x,y-h-18,ylabel,17);
  }
  function comparison() {
    let s=line('R-x-axis',760,650,1140,650)+line('R-y-axis',760,650,760,475);
    [0,3,6,9,12].forEach((r,i)=>s+=line('R-tick-'+i,755,650-r/12*175,760,650-r/12*175)+st('R-label-'+i,745,655-r/12*175,String(r),15,colors.ink,'end'));
    s+=st('R-y-title',760,450,'R / Ω（固定0—12）',18)+st('R-category-outer',845,680,'outer',18)+st('R-category-inner',1030,680,'inner',18)+st('R-category-note',760,707,'接法是分类轴，不作两接法单线拟合',16);
    complete('topology').forEach(t=>{const m=t.model,x=m.topology==='outer'?860:1050;s+=circle('R-app-'+t.trial_id,x-9,650-m.R_app_ohm/12*175,5,colors.orange,colors.orange)+circle('R-corr-'+t.trial_id,x+9,650-m.R_corr_ohm/12*175,5,colors.blue,colors.blue);});
    return s+st('R-legend',760,417,'橙：Rapp　蓝：Rcorr；只画完整记录，保留重复',15);
  }
  function ruler(prefix,raw,x,y) {
    let s=`<rect id="ch49-${prefix}-sleeve" x="${x}" y="${y}" width="280" height="110" fill="#eeece1" stroke="#555"/><rect id="ch49-${prefix}-thimble" x="${x+280}" y="${y-20}" width="130" height="150" fill="#e4e9ec" stroke="#555"/>`;
    s+=line(prefix+'-reference',x+20,y+55,x+410,y+55,colors.blue);
    s+=line(prefix+'-main-zero',x+55,y+20,x+55,y+55)+st(prefix+'-main-label',x+55,y+82,'0 mm',17,colors.ink,'middle');
    const reading=Math.round(raw*100);
    for(let i=-4;i<=4;i++){const yy=y+55+i*18;s+=line(prefix+'-tick-'+(i+4),x+280,yy,x+310+(i===0?10:0),yy)+st(prefix+'-tick-label-'+(i+4),x+340,yy+5,String(((reading-i)%50+50)%50),14);}
    return s+st(prefix+'-reading',x,y+150,'主尺0 + '+reading+'×0.01 mm = '+raw.toFixed(3)+' mm',19,colors.blue);
  }
  function zeroGeometry(m) {
    let s=st('zero-title',40,35,'固定原尺面与闭合零示值；计算选项不改变真实仪器',23);
    s+=ruler('raw-scale',.410,45,85)+st('raw-three',45,275,'位置1/2/3原始读数：0.410 / 0.410 / 0.410 mm',18);
    s+=ruler('zero-scale',.010,45,325)+st('zero-fixed-label',45,510,'实际闭合零示值 z0 = +0.010 mm（始终固定）',18,colors.green);
    s+=st('zero-use',45,550,'计算采用 z_use = '+fmt(m.z_use_mm)+' mm',21,colors.orange)+st('diameter-corrected',45,585,'d_corr = 0.410 − z_use = '+fmt(m.d_corr_mm)+' mm',20)+st('area-value',45,620,'推定 area = '+fmt(m.area_m2)+' m²',20)+st('rho-value',45,655,'ρcorr = '+fmt(m.rho_corr_ohm_m)+' Ω·m',20,colors.blue);
    s+=circle('section-real',600,280,80,'#edf2e8',colors.green)+st('section-real-caption',600,167,'真实丝固定 d = 0.400 mm',16,colors.green,'middle');
    s+=circle('section-inferred',900,280+10,200*m.d_corr_mm,'#e8eff9',colors.blue)+line('diameter-line',900-200*m.d_corr_mm,290,900+200*m.d_corr_mm,290,colors.orange,3);
    s+=st('section-inferred-caption',900,173,'按采用修正量推定的圆截面',18,colors.blue,'middle')+st('section-inferred-note',900,195,'真实丝未变；近圆、近匀假设',17,colors.ink,'middle');
    s+=line('diameter-scale',800,405,1000,405);
    for(let i=0;i<=5;i++)s+=line('diameter-scale-tick-'+i,800+40*i,400,800+40*i,410)+st('diameter-scale-label-'+i,800+40*i,430,(i/10).toFixed(1),14,colors.ink,'middle');
    s+=st('diameter-scale-unit',1020,410,'mm；400 px/mm',15);
    s+=plotAxes('rho',700,650,440,175,1.8e-7,2.8e-6,'d_corr² / m²','ρcorr / Ω·m');
    const trials=complete('zero'),unique=[];
    trials.forEach(t=>{const m=t.model,x=(m.d_corr_mm*.001)**2,y=m.rho_corr_ohm_m;if(!unique.some(p=>p.x===x))unique.push({x:x,y:y});s+=circle('rho-point-'+t.trial_id,700+x/1.8e-7*440,650-y/2.8e-6*175,5,colors.blue,colors.blue);});
    unique.sort((a,b)=>a.x-b.x);if(unique.length>1)s+=path('rho-curve',unique.map((p,i)=>(i?'L':'M')+(700+p.x/1.8e-7*440)+' '+(650-p.y/2.8e-6*175)).join(' '),colors.blue);
    return s;
  }
  function draw(m) {
    if(!active)return;let s=active.mode==='topology'?circuit(m)+comparison():zeroGeometry(m);
    if(active.mode==='topology')s+=st('app-value',40,520,'表观 Rapp = '+fmt(m.R_app_ohm)+' Ω',23,colors.orange)+st('corr-value',40,558,'推定 Rcorr = '+fmt(m.R_corr_ohm)+' Ω',23,colors.blue)+st('rho-app-value',40,596,'ρapp = '+fmt(m.rho_app_ohm_m)+' Ω·m',21,colors.orange)+st('rho-corr-value',40,634,'ρcorr = '+fmt(m.rho_corr_ohm_m)+' Ω·m',21,colors.blue)+st('wire-voltage-value',730,328,'Uwire = '+fmt(m.U_wire_V)+' V',19)+st('geometry-fixed',730,363,'d_corr = 0.400 mm；L = 0.500 m；π = 3.14',18);
    else s+=st('zero-fixed-circuit',535,62,'固定outer：UV='+fmt(m.U_V_V)+' V，IA='+fmt(m.I_A_A)+' A',18)+st('zero-R-values',535,91,'Rapp='+fmt(m.R_app_ohm)+' Ω；Rcorr='+fmt(m.R_corr_ohm)+' Ω',18);
    el('geometry').innerHTML=s;el('live-status').textContent='当前静态状态 '+m.mode+' / '+m.setting+'；原示数、推定量与几何来自同一模型。图上点只取已完整试次；无时间采样。';
  }
  function boundaryRaw(b) {
    if(b.kind==='no-excitation')return `<p id="ch49-boundary-raw-text">原始：E=0 V，UV=0 V，IA=0 A；d_raw=0.410 mm，z0=+0.010 mm，z_use=0.010 mm。先观察0读数，尚未据此推断R或ρ。</p><svg id="ch49-boundary-geometry" viewBox="0 0 780 170" role="img" aria-label="无激励仪表示数零">${line('boundary-zero-U-scale',80,100,280,100)+line('boundary-zero-U-needle',80,100,80,55,colors.red,3)+st('boundary-zero-U-reading',80,145,'UV = 0 V',22)+line('boundary-zero-I-scale',410,100,610,100)+line('boundary-zero-I-needle',410,100,410,55,colors.red,3)+st('boundary-zero-I-reading',410,145,'IA = 0 A',22)}</svg>`;
    return `<p id="ch49-boundary-raw-text">原始：空测量面闭合，d_raw=0.010 mm，z0=+0.010 mm，采用z_use=0.010 mm。这不是导线样品；电量尚不适用，不画零直径样品。</p><svg id="ch49-boundary-geometry" viewBox="0 0 780 170" role="img" aria-label="没有样品的闭合空夹面">${line('boundary-jaw-left',180,30,180,110,colors.ink,10)+line('boundary-jaw-right',190,30,190,110,colors.ink,10)+line('boundary-jaw-reference',80,130,340,130,colors.blue)+st('boundary-jaw-reading',385,95,'闭合零示值 +0.010 mm',23)}</svg>`;
  }
  function drawPreset() {
    const points=K.curve(),box=el('preset'),table=document.createElement('table');table.id='ch49-preset-table';table.innerHTML='<caption>teacher-preset; not fixed-E=2V trials; simulated-not-apparatus</caption><thead><tr><th>preset_id</th><th>UV/V</th><th>IA/A</th><th>RV/Ω</th><th>Iwire/A</th></tr></thead><tbody></tbody>';
    points.forEach(p=>{const tr=document.createElement('tr');[p.preset_id,p.U_V_V,p.I_A_A,p.RV_ohm,p.I_wire_A].forEach(v=>tr.append(text('td',typeof v==='number'?fmt(v):v)));table.querySelector('tbody').append(tr);});box.append(table);
    let s=st('preset-title',80,55,'独立三点 · 两套自由截距拟合，禁止混入固定E主记录',25);
    s+=plotAxes('preset-IA',110,575,430,350,.070,.700,'IA / A','UV / V')+plotAxes('preset-Iwire',700,575,430,350,.070,.700,'Iwire / A','UV / V');
    ['IA','Iwire'].forEach((name,i)=>{const x0=i?700:110,key=i?'I_wire_A':'I_A_A';s+=path('preset-'+name+'-curve',points.map((p,j)=>(j?'L':'M')+(x0+p[key]/.070*430)+' '+(575-p.U_V_V/.700*350)).join(' '),i?colors.blue:colors.orange);points.forEach(p=>s+=circle('preset-'+name+'-'+p.preset_id,x0+p[key]/.070*430,575-p.U_V_V/.700*350,5,i?colors.blue:colors.orange));});
    s+=st('preset-legend',80,690,'橙：表电流IA；蓝：扣分流后的Iwire。直线仅连接预置点，拟合与残差另用模板计算。',20);el('preset-geometry').innerHTML=s;
  }
  function questionEntry(q) {
    const conditions={
      'c-r':'理想电表与目标导线支路：UV就是导线两端电压，IA就是通过导线的电流。',
      'c-area':'近似圆形截面，直径已校零；π=3.14，面积单位按题目为mm²。',
      'p-1':'近似均匀导体，有效长度与截面积已给出，恒温。',
      'p-2':'近似圆形截面，直径已校零；按mm²作答。',
      'p-3':'基础理想电表模型；所说电流是通过目标导体的支路电流。有限内阻的两接法另由探究讲评。',
      'p-4':'指定机械型号：螺距0.5 mm、每周50格，每格0.01 mm，估读到0.001 mm。',
      'p-5':'近圆近匀、正确校零、测力适当时，多位置/方向取平均可减小偶然波动。平均不能消共同零偏，明显不圆/不匀须改模型。原反馈为基础选择提示，局限另由教师讲评。'
    };
    const c=text('span',conditions[q.id]);c.id='ch49-condition-'+q.id;c.className='ch49-question-condition';
    return {id:q.id,prompt:[c,q.prompt],build:q.type==='choice'?choice(q.options.map(o=>[o]),q.right,q.why,q.wrong||[]):blanks(q.rows)};
  }
  function mediaDiagram(id,g) {
    const svg=mk('svg',{x:100,y:320,width:1360,height:420,viewBox:'0 0 1200 370'},g);
    if(id==='micrometer'){
      let s=st('example-title',20,30,'独立教材读尺例：露出半毫米线，主尺6.5 mm',23);
      s+=`<rect id="ch49-example-sleeve" x="30" y="70" width="570" height="155" fill="#eeece1" stroke="#555"/><rect id="ch49-example-thimble" x="600" y="55" width="240" height="185" fill="#e4e9ec" stroke="#555"/>`+line('example-reference',45,140,830,140,colors.blue);
      for(let i=0;i<=13;i++){const x=65+i*40;s+=line(i===13?'halfmm':'example-main-tick-'+i,x,i%2?140:94,x,i%2?184:140,colors.ink,i===13?4:2);if(i%2===0)s+=st('example-main-label-'+i,x,210,String(i/2),17,colors.ink,'middle');}
      s+=st('example-halfmm-label',510,268,'6.5 mm半毫米线已露出',20,colors.green);
      [20,21,22,23,24,25].forEach((v,i)=>{const y=140+(22.5-v)*24;s+=line('example-thimble-tick-'+i,600,y,648,y)+st('example-thimble-label-'+i,680,y+6,String(v),17);});
      s+=line('example-22half',600,140,725,140,colors.orange,3)+st('example-multiply',20,325,'6.5 mm + (22.5 × 0.01 mm) = 6.725 mm',27,colors.blue)+st('example-estimation',870,150,'22.5格（估读）',22);
      svg.innerHTML=s;
    }else if(id==='error'){
      let s=st('vernier-title',20,25,'10等分游标：23 mm + 7×0.1 mm = 23.7 mm',24);
      s+=line('vernier-main-axis',80,100,530,100)+line('vernier-axis',211,135,481,135,colors.blue);
      for(let i=0;i<=14;i++){const x=100+i*30;s+=line('vernier-main-tick-'+i,x,65,x,100)+st('vernier-main-label-'+i,x,55,String(20+i),15,colors.ink,'middle');}
      for(let i=0;i<=10;i++){const x=211+i*27;s+=line('vernier-tick-'+i,x,135,x,170,i===7?colors.red:colors.blue,i===7?4:2)+st('vernier-label-'+i,x,195,String(i),15,colors.ink,'middle');}
      s+=line('vernier-align-7',400,65,400,170,colors.red,3)+st('vernier-zero',211,230,'游标零在23与24 mm之间',18)+st('accumulation-method',20,290,'累积法：紧密排绕，直径 = 总宽度 / 圈数N',23)+st('effective-length',20,338,'L取接入点之间的有效长度；不量整根丝总长',23);
      svg.innerHTML=s;
    } else svg.remove();
  }
  const mediaLines={
    intro:['测电阻、有效长度、横截面积','静态测量 · 原始记录与推定量分开','两段探究，每段先预测，再用证据重构'],
    principle:['近圆近匀、恒温：ρ = RS/L；S = πd²/4','有效接入点长度；先统一为m与m²','原示数与导线真实电量是否相同？先保留预测'],
    measureR:['辨认电表跨接范围与目标支路','教材：滑动变阻器分压，输出从0开始','本课：固定Rs=20 Ω串联限流；安全口令不能混用','媒体结束后进入A：30有效秒预测'],
    q1:['先看题前理想电表条件，再求R。'],
    micrometer:['主尺 + (可动格数 × 0.01 mm)；乘法仅作用于格数'],
    q2:['先看近圆、校零条件，再求面积。'],
    error:['平均不消共同零偏；明显不圆/不匀需改模型'],
    review:['仪表比值与导线电阻分别标记','实际z0固定；计算采用z_use可变','直径平方与面积单位都要核对','无激励/空夹面推定null；原始0保留'],
    wrap:['ρ = Rcorr·πd_corr²/(4L)，恒温近圆近匀','外接减分流；内接扣串联压降','有限比值：ρ比 = 直径比²（固定R、L）','精确模型值不代表仪器精度，平均不消共同零偏']
  };
  function awaitMedia(mode,done) {
    const gen=P.gen;let raf=0;
    const wait=()=>{if(P.gen!==gen)return;if(P.waiting&&P.audio&&P.audio.ended&&!P.afail){mount(mode,done);return;}raf=requestAnimationFrame(wait);};
    P.cleanup.push(()=>cancelAnimationFrame(raf));raf=requestAnimationFrame(wait);
  }
  root.Ch49UI=Object.freeze({mount:mount,detach:detach,guardStep:guardStep});
  root.Ch49Media=Object.freeze({
    run:function(id,m,D,lesson) {
      const g=panel(0);if(id==='final1'||id==='finish')return lesson.narration_all[id];
      T(g,'实验：导体电阻率的测量 · 第49课',{x:100,y:100,size:25,fill:colors.blue});
      const beat=lesson.beats.find(b=>b.id===id);T(g,beat?beat.title:({methodcard:'例题精讲',review:'静态测量四点核查',wrap:'适用条件与推定边界'}[id]||id),{x:100,y:185,size:40});
      const marks=Object.keys(TIMINGS[id].marks||{});
      (id==='methodcard'?lesson.workedExample:mediaLines[id]||[]).forEach((s,i)=>{const row=T(g,s,{x:110,y:275+i*93,size:27,o:0});show(row,marks[Math.min(i,marks.length-1)]?m(marks[Math.min(i,marks.length-1)]):.3+i*.2,.3);});
      mediaDiagram(id,g);T(g,'确定性教学模拟 · 原7题保留 · 教学/听审/实机/独立验收仍待',{x:100,y:800,size:20,fill:colors.green});return lesson.narration_all[id];
    },
    awaitMedia:awaitMedia,
    askBeat:function(lesson,index,done) {quiz({x:820,y:120,w:720,cls:'side'},[questionEntry(lesson.beats[index].question)],done);},
    askPractice:function(lesson,done) {quiz(SCREEN,lesson.practice.map(questionEntry),done,'课后练习');},
    finish:function() {
      const box=card({x:100,y:160,w:1400,cls:'screen'},'ch49-final');box.id='ch49-finish';box.append(text('h2','第49课 · 保存材料与纸笔核验'),text('p','过程gate记录 '+['topology','zero'].reduce((n,mode)=>n+gates(mode).filter(Boolean).length,0)+' / 14。领取不认证完成；理由与纸笔由教师核查。'),text('p','causalVerified=false · completionVerified=false；无自动done或教学评分。'));
      const csv=text('button','下载完整试次29列CSV');csv.id='ch49-finish-csv';csv.onclick=csvDownload;
      const json=text('button','下载全部留痕JSON');json.id='ch49-finish-json';json.onclick=()=>download('ch49-session.json',JSON.stringify(session,null,2),'application/json;charset=utf-8');
      const paper=text('a','打开两张各10分钟纸笔单');paper.id='ch49-finish-paper';paper.href='paper.html';paper.target='_blank';paper.rel='noopener';box.append(csv,json,paper);
    }
  });
}(typeof globalThis==='object'?globalThis:this));
