/* ch52 pure scientific kernel. UI is appended only after independent finite review. */
(() => {
  'use strict';
  const FIELDS = Object.freeze([
    'schema_id','model_id','scope','validity','condition_id','component',
    'U_V','I_A','R_ohm','r_ohm','T_s','t_s','Pin_W','Pheat_W','Pmechanical_W',
    'W_J','Q_J','Emechanical_J','eta','G_S','energy_axis_max_J','reason_code'
  ]);
  const REQUEST_KEYS = Object.freeze(Object.fromEntries(Object.entries({
    'core.A':['scope','R_ohm','t_s'], 'core.B':['scope','T_s','t_s'],
    'transfer.A':['scope','t_s'], 'transfer.B':['scope','t_s'],
    'boundary.open':['scope','t_s'], 'boundary.stalled':['scope','t_s'],
    'boundary.ideal_short':['scope']
  }).map(([scope,keys]) => [scope,Object.freeze(keys)])));
  const own = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
  function validate(request) {
    if (!request || typeof request !== 'object' ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(request))) {
      throw new TypeError('request must be a plain object');
    }
    const descriptors = Object.getOwnPropertyDescriptors(request);
    const keys = Reflect.ownKeys(descriptors);
    for (const key of keys) {
      const d = descriptors[key];
      if (typeof key !== 'string' || !d.enumerable || !own(d,'value')) {
        throw new TypeError('request requires enumerable string data properties');
      }
    }
    if (!own(descriptors,'scope') || typeof descriptors.scope.value !== 'string' ||
      !own(REQUEST_KEYS,descriptors.scope.value)) throw new TypeError('unknown or missing scope');
    const expected = REQUEST_KEYS[descriptors.scope.value];
    if (keys.length !== expected.length || keys.some(k => !expected.includes(k))) {
      throw new TypeError('request keys do not match scope');
    }
    const input = {};
    for (const key of expected) {
      const value = descriptors[key].value;
      if (key !== 'scope' && (typeof value !== 'number' || !Number.isFinite(value))) {
        throw new TypeError(key+' must be a finite number');
      }
      input[key] = value;
    }
    if (input.scope === 'core.A' && ![6,8,12,16,24].includes(input.R_ohm)) {
      throw new RangeError('unsupported core R_ohm');
    }
    if (input.scope === 'core.B' && ![1,2,3,4,5].includes(input.T_s)) {
      throw new RangeError('unsupported core T_s');
    }
    if (own(input,'t_s')) {
      const T = input.scope === 'core.B' ? input.T_s : input.scope.startsWith('transfer.') ? 4 : 5;
      if (input.t_s < 0 || input.t_s > T) throw new RangeError('t_s outside measurement window');
    }
    return input;
  }
  function model(request) {
    const input = validate(request);
    const result = Object.fromEntries(FIELDS.map(key => [key,null]));
    result.schema_id = 'ch52.model.v1';
    result.model_id = 'ch52.science.v1:'+input.scope;
    result.scope = input.scope;
    result.condition_id = 'ch52.conditions.v1:'+input.scope;
    result.validity = 'valid';
    if (input.scope === 'boundary.ideal_short') {
      result.component = 'ideal-short';
      result.validity = 'unsupported';
      result.reason_code = 'no-finite-ideal-solution';
      return Object.freeze(result);
    }
    result.t_s = input.t_s;
    result.T_s = input.scope === 'core.B' ? input.T_s : input.scope.startsWith('transfer.') ? 4 : 5;
    result.energy_axis_max_J = input.scope === 'boundary.stalled' ? 360 : 120;
    if (['core.A','transfer.A','boundary.stalled'].includes(input.scope)) {
      result.component = 'resistor';
      result.U_V = input.scope === 'transfer.A' ? 6 : 12;
      result.R_ohm = input.scope === 'core.A' ? input.R_ohm : input.scope === 'transfer.A' ? 3 : 2;
      result.r_ohm = null;
      result.I_A = result.U_V/result.R_ohm;
      result.Pin_W = result.U_V*result.I_A;
      result.Pheat_W = result.Pin_W;
      result.Pmechanical_W = 0;
      result.G_S = 1/result.R_ohm;
      result.eta = input.scope === 'boundary.stalled' ? 0 : null;
    } else if (['core.B','transfer.B'].includes(input.scope)) {
      result.component = 'motor';
      result.U_V = input.scope === 'core.B' ? 12 : 10;
      result.I_A = input.scope === 'core.B' ? 2 : 1;
      result.r_ohm = 2;
      result.Pin_W = result.U_V*result.I_A;
      result.Pheat_W = result.I_A*result.I_A*result.r_ohm;
      result.Pmechanical_W = result.Pin_W-result.Pheat_W;
      result.eta = result.Pmechanical_W/result.Pin_W;
    } else {
      result.component = 'open';
      result.U_V = 12;
      result.I_A = 0;
      result.Pin_W = 0;
      result.Pheat_W = 0;
      result.Pmechanical_W = 0;
      result.G_S = 0;
    }
    result.W_J = result.Pin_W*result.t_s;
    result.Q_J = result.Pheat_W*result.t_s;
    result.Emechanical_J = result.Pmechanical_W*result.t_s;
    return Object.freeze(result);
  }
  Object.defineProperty(globalThis,'Ch52Lab',{
    value:Object.freeze({model,fields:FIELDS,requestKeys:REQUEST_KEYS}),writable:false,configurable:false
  });
})();
/* CH52_KERNEL_END_v1 */

/* ch52-only UI/controller. The sealed scientific prefix above is never edited. */
(() => {
  'use strict';
  if (typeof document === 'undefined') return;
  const K = globalThis.Ch52Lab;
  const ids = ['intro','work','heat','q1','q2','efficiency','motor','methodcard','review','wrap','final1','finish'];
  const gateKeys = ['prediction','conditions','trials','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const csvFields = 'session_id,run_id,attempt_id,attempt_seq,scope,target_slot,completed_slot,prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,setting_unit,condition_id,t_s,T_s,U_V,I_A,R_ohm,r_ohm,Pin_W,Pheat_W,Pmechanical_W,W_J,Q_J,Emechanical_J,eta,G_S,observed_effective_s,wall_elapsed_s,record_state,model_id,sample_index'.split(',');
  const clone = v => JSON.parse(JSON.stringify(v));
  function freeze(v) { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; }
  const session = 'ch52-' + crypto.randomUUID();
  let runNumber = 1, attemptSeq = 0, eventSeq = 0, activeID = null;
  let media = null, continuation = null, quizMounted = false, lastNow = performance.now();
  let resumeRequired = false, status = '原生底栏播放；从头原速听到真实结束，再开始本拍任务。';
  const reasons = new Set(), mediaHistory = Object.fromEntries(ids.map(id => [id, []]));
  const history = [], errors = [];
  const teacher = {open:false,parameter_locked:false,hide_values:false,question_chain:'',preview:{enabled:false,scope:'core.A',setting_value:6,model:null}};
  const byID = id => document.getElementById(id);
  const mode = () => P.i === 1 ? 'A' : P.i === 5 ? 'B' : null;
  const freshBoundary = () => ({available:false,selection:'boundary.open',reason:'',display_model:null,attempts:[]});
  function section(key) {
    return {scope:'core.'+key,beat_index:key === 'A' ? 1 : 5,phase:'media',continued:false,
      gates:Object.fromEntries(gateKeys.map(k => [k,false])),
      prediction:{effective_seconds:0,draft:{choice:'',reason:''},first:null,attempts:[]},
      conditions:{acknowledged:false,confirmed:false},
      setting:{name:key === 'A' ? 'R_ohm' : 'T_s',value:key === 'A' ? 6 : 1,unit:key === 'A' ? 'Ω' : 's',sequence:key === 'A' ? [6,8,12,16,24,12] : [1,2,3,4,5,3],locked:false},
      trials:[],reconstructions:[1,2].map(() => ({reference_id:null,reason:'',accepted:false,draft:{reference_id:'',reason:''},attempts:[]})),
      transfer:{draft:{one:'',two:'',reason:''},attempts:[],matched:false},paper:{received:false,completed:false,planned_minutes:10}};
  }
  let run = {run_id:session+'-r'+runNumber,sections:{A:section('A'),B:section('B')},boundary:freshBoundary(),score:{}};
  const current = () => mode() ? run.sections[mode()] : null;
  const trial = () => activeID ? Object.values(run.sections).flatMap(s => s.trials).find(t => t.attempt_id === activeID) : null;
  const completed = s => s.trials.filter(t => t.state === 'complete');
  const completeList = () => Object.values(run.sections).flatMap(completed);
  const proof = () => !!media && media.beat_index === P.i && media.generation === P.gen && media.proof;
  const helpOpen = () => !byID('help').hidden;
  const environmentClear = () => !document.hidden && document.hasFocus() && !helpOpen() && !teacher.open && !teacher.preview.enabled;
  const eligible = () => P.started && proof() && environmentClear() && !resumeRequired && !reasons.size && P.playing;
  const eventID = kind => session+'-event-'+(++eventSeq)+'-'+kind;
  const nonempty = text => text.trim().length > 0;
  function error(code, detail) { errors.push({event_id:eventID('error'),code,detail:clone(detail)}); status = code; }
  function request(scope, setting, t) {
    if (scope === 'core.A') return K.model({scope,R_ohm:setting,t_s:t});
    if (scope === 'core.B') return K.model({scope,T_s:setting,t_s:t});
    return K.model(scope === 'boundary.ideal_short' ? {scope} : {scope,t_s:t});
  }
  function addSample(t, science) {
    t.samples.push({sample_index:t.samples.length,t_s:science.t_s,model:science,
      observed_effective_s:t.observed_effective_s,wall_elapsed_s:t.wall_elapsed_s});
    t.sample_count = t.samples.length;
  }
  function advance(now) {
    const delta = Math.max(0,now-lastNow)/1000;
    lastNow = now;
    const s = current(), t = trial();
    if (t) t.wall_elapsed_s = Math.max(0,(now-t._wall_start)/1000);
    if (!eligible() || !s || !delta) return;
    if (!s.gates.prediction) s.prediction.effective_seconds += delta;
    if (t && t.state === 'active') {
      t.observed_effective_s += delta;
      t.t_s = Math.min(t.T_s,t.t_s+delta);
      // Only grid points already crossed by the real scientific clock are sampled.
      while (t.samples.length/10 <= t.t_s && t.samples.length/10 <= t.T_s) {
        addSample(t,request(t.scope,t.setting_value,t.samples.length/10));
      }
      t.model = request(t.scope,t.setting_value,t.t_s);
      t.reached_endpoint = t.t_s === t.T_s;
      t.can_complete = t.reached_endpoint && t.observed_effective_s >= 4;
    }
  }
  function suspend(reason) {
    advance(performance.now());
    reasons.add(reason); resumeRequired = true;
    setPlaying(false);
    lastNow = performance.now();
    status = '已暂停：'+reason+'。关闭帮助/教师或回到前台后，须显式恢复。';
  }
  function resume(e) {
    if (!e.isTrusted || !environmentClear()) return;
    if (media?.seek_invalidated || media?.rate_invalidated || media?.error_code) {
      status = '媒体资格已失效，请原生点击“重播本拍”从头听完。'; refresh(); return;
    }
    reasons.clear(); resumeRequired = false; lastNow = performance.now();
    setPlaying(true); status = '已显式恢复；不补暂停期间秒数。'; render();
  }
  function cancel(reason) {
    advance(performance.now());
    const t = trial();
    if (!t) return;
    t.state = 'incomplete'; t.incomplete_reason = reason; t.completed_slot = null; t.can_complete = false;
    delete t._wall_start; activeID = null;
  }
  function phase(s) {
    if (!proof()) return 'media';
    const key = gateKeys.find(k => !s.gates[k]);
    return key === 'paper_received' ? 'paper' : key || 'ready';
  }
  function syncSection(s, isCurrent = s === current()) {
    s.complete_count = completed(s).length;
    s.completed_attempt_ids = completed(s).map(t => t.attempt_id);
    s.target_slot = s.complete_count === 6 ? null : s.complete_count+1;
    s.gate_count = gateKeys.filter(k => s.gates[k]).length;
    s.next_gate = gateKeys.find(k => !s.gates[k]) || null;
    s.setting.locked = teacher.parameter_locked;
    s.phase = isCurrent ? phase(s) : s.next_gate === 'paper_received' ? 'paper' : s.next_gate || 'ready';
  }
  const nav = {max_reachable_index:0,last_blocked:null};
  function maxReachable() {
    for (let i=0;i<ids.length;i++) {
      if (!mediaHistory[ids[i]].at(-1)?.proof) return i;
      if (i === 1 && !run.sections.A.continued) return i;
      if (i === 5 && !run.sections.B.continued) return i;
      if (i === 3 && !run.quiz_done?.q1 || i === 4 && !run.quiz_done?.q2 || i === 10 && !run.quiz_done?.final1) return i;
    }
    return 11;
  }
  CHAPTER.film = false;
  CHAPTER.guardStep = requested => {
    const target = Number.isInteger(requested) ? Math.max(0,Math.min(11,requested)) : 0;
    const limit = maxReachable(), resolved = Math.min(target,limit);
    if (resolved !== requested) nav.last_blocked = {requested_index:requested,resolved_index:resolved,reason:'媒体/本课过程条件尚未完成'};
    cancel('leave');
    return resolved;
  };
  // boot() assigns ?t after seek(); remove it before boot, not after a rendered bypass.
  const url = new URL(location.href);
  if (url.searchParams.has('t')) { url.searchParams.delete('t'); historyReplace(url); }
  function historyReplace(u) { window.history.replaceState(window.history.state,'',u.href); }

  const root = document.createElement('main'); root.id = 'ch52-lab'; root.setAttribute('aria-label','第52课本地探究');
  document.getElementById('lesson-workspace').append(root);
  function node(tag, text, parent, id) {
    const e = document.createElement(tag); if (id) e.id = id;
    if (text !== null && text !== undefined) e.textContent = text;
    if (parent) parent.append(e); return e;
  }
  const top = node('header',null,root,'ch52-heading');
  node('h1','电路中的能量转化 · 本地证据课',top);
  node('p','建议屏幕15–20分钟 + 纸笔20分钟，约40分钟；媒体时长另列。计时、匹配和领取不是理解认证。',top);
  const mediaHost = node('div',null,root,'ch52-media-host');
  const persistent = node('div',null,root,'ch52-persistent-controls');
  const statusNode = node('p',status,root,'ch52-status'); statusNode.setAttribute('aria-live','polite');
  const content = node('div',null,root,'ch52-content');
  const scienceHost = node('div',null,root,'ch52-science-host'); scienceHost.className = 'ch52-scroll'; scienceHost.tabIndex = 0;
  const compactScience = matchMedia('(max-width: 700px)');
  compactScience.addEventListener('change', () => renderScience());
  const teacherHost = node('div',null,root,'ch52-teacher-host');
  let renderedScience = null;
  function button(parent,id,label,action,disabled=false) {
    const b=node('button',label,parent,id); b.type='button'; b.disabled=disabled;
    b.addEventListener('click',e => { if (!e.isTrusted) return; advance(performance.now()); action(e); }); return b;
  }
  function input(parent,id,label,value,type,onInput) {
    const l=node('label',null,parent); node('span',label,l);
    const e=node(type === 'textarea' ? 'textarea' : 'input',null,l,id);
    if (type !== 'textarea') e.type=type;
    if (type === 'number') e.step='any';
    if (type === 'checkbox') e.checked=!!value; else e.value=String(value);
    e.addEventListener(type === 'checkbox' ? 'change' : 'input',ev => {
      if (type === 'checkbox' && !ev.isTrusted) { e.checked=!!value; return; }
      onInput(type === 'checkbox' ? e.checked : e.value,ev); refresh();
    }); return e;
  }
  function select(parent,id,label,options,value,onChange,trusted=false) {
    const l=node('label',null,parent); node('span',label,l); const e=node('select',null,l,id);
    for (const [v,text] of options) { const o=node('option',text,e); o.value=v; }
    e.value=String(value);
    e.addEventListener('change',ev => { if (trusted && !ev.isTrusted) { e.value=String(value); return; } onChange(e.value,ev); refresh(); });
    return e;
  }
  function allowed() { return proof() && eligible() && !!current(); }
  function snapshot() {
    const sectionCopies=clone(run.sections);
    for (const [key,s] of Object.entries(sectionCopies)) syncSection(s,key===mode());
    const a=P.audio, t=trial();
    const result={schema_id:'ch52.ui.snapshot.v1',session_id:session,run_id:run.run_id,attempt_seq:attemptSeq,event_seq:eventSeq,
      beat_id:ids[P.i],beat_index:P.i,active_section:mode(),active_trial_id:activeID,sections:sectionCopies,
      media:{beat_id:ids[P.i],beat_index:P.i,generation:P.gen || 0,element_id:a?.id || null,
        current_time_s:Number.isFinite(a?.currentTime)?a.currentTime:null,duration_s:Number.isFinite(a?.duration)?a.duration:null,
        playback_rate:Number.isFinite(a?.playbackRate)?a.playbackRate:null,paused:a ? a.paused : null,ended:a ? a.ended : null,
        player_playing:P.playing,player_waiting:P.waiting,player_done:P.done,proof:proof(),
        proof_detail:{from_start:!!media?.from_start,ended_event_trusted:!!media?.ended_event_trusted,seek_invalidated:!!media?.seek_invalidated,
          rate_invalidated:!!media?.rate_invalidated,error_code:media?.error_code ?? null,valid_generation:proof()?P.gen:null},by_beat:mediaHistory},
      suspension:{paused:resumeRequired || reasons.size>0,resume_required:resumeRequired,reasons:[...reasons],focused:document.hasFocus(),visible:!document.hidden,help_open:helpOpen(),player_paused:!P.playing},
      teacher:{...teacher,local_distribution:clone(SCORE)},boundary:run.boundary,score:clone(SCORE),history,
      navigation:{...nav,max_reachable_index:maxReachable()},
      export:{csv_ready:completeList().length === 12,csv_data_rows:completeList().reduce((n,row)=>n+row.samples.length,0),csv_columns:33,complete_trials:completeList().length,json_ready:true},
      completed:false,causalVerified:false,completionVerified:false,errors};
    const copy=clone(result);
    // Wall start is internal instrumentation, not an exposed clock mutation surface.
    for (const s of Object.values(copy.sections)) for (const row of s.trials) delete row._wall_start;
    if (t) copy.sections[mode()].trials.find(row=>row.attempt_id===t.attempt_id).can_complete=!!t.can_complete && eligible();
    return freeze(copy);
  }
  Object.defineProperty(globalThis,'Ch52UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() {
    cancel('reset'); run.score=clone(SCORE); history.push(clone(run));
    for (const k of Object.keys(SCORE)) delete SCORE[k];
    runNumber++; run={run_id:session+'-r'+runNumber,sections:{A:section('A'),B:section('B')},boundary:freshBoundary(),score:{}};
    for (const key of ids) mediaHistory[key]=[];
    reasons.clear(); resumeRequired=false; media=null; lastNow=performance.now();
    teacher.preview.enabled=false; teacher.preview.model=null; teacher.open=false;
    hideCover(); seek(0,true);
  }
  button(persistent,'ch52-pause','暂停探究',()=>{suspend('manual');render();});
  button(persistent,'ch52-resume','显式恢复',resume);
  button(persistent,'ch52-media-replay','重播本拍（重新取得媒体资格）',()=>{
    cancel('media-invalidated'); reasons.clear(); resumeRequired=false; setSpeed(1); hideCover(); seek(P.i,true);
  });
  button(persistent,'ch52-teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(persistent,'ch52-export-csv','下载主CSV（完整12条）',exportCSV,true);
  button(persistent,'ch52-export-json','下载全部原始JSON',exportJSON);
  button(persistent,'ch52-new-run','新run（保留旧记录）',newRun);
  root.addEventListener('keydown',e=>{
    if (e.target.closest('input,select,textarea,[contenteditable],audio')) e.stopPropagation();
  });
  // Do not capture native select/textarea keyboard defaults. Only intercept restart outside form fields.
  document.addEventListener('keydown',e=>{
    if (e.key==='Home' && !e.target.closest('input,select,textarea,[contenteditable],audio') && e.isTrusted) {
      e.preventDefault(); e.stopImmediatePropagation(); newRun();
    }
  },true);
  byID('bRestart').onclick=e=>{if(e.isTrusted)newRun();};
  const originalPlay=byID('bPlay').onclick;
  byID('bPlay').onclick=e=>{
    if (!e.isTrusted) return;
    if (resumeRequired) { resume(e); return; }
    if (proof() && mode()) { suspend('player'); render(); return; }
    originalPlay(e);
  };
  function rawAttempt(kind,raw,validation,accepted,extra={}) {
    return {attempt_id:eventID(kind),raw:clone(raw),validation,accepted,...extra};
  }
  function savePrediction(s) {
    if (!allowed()) return;
    const raw={...s.prediction.draft}, validation=[];
    if (s.prediction.effective_seconds<30) validation.push('need-30-effective-seconds');
    if (!raw.choice) validation.push('missing-choice'); if (!nonempty(raw.reason)) validation.push('missing-reason');
    if (s.prediction.first) validation.push('first-already-preserved');
    const saved=rawAttempt('prediction',raw,validation,!validation.length,{effective_seconds:s.prediction.effective_seconds});
    s.prediction.attempts.push(saved);
    if (validation.length) { error('prediction-not-saved',saved); return; }
    s.prediction.first={prediction_id:saved.attempt_id,choice:raw.choice,reason:raw.reason,saved_effective_seconds:s.prediction.effective_seconds};
    s.gates.prediction=true; status='原始预测已保存；不判断对错。请单独确认固定条件。'; render();
  }
  function startTrial(s) {
    if (!allowed() || !s.gates.conditions || activeID || completed(s).length===6) return;
    const slot=completed(s).length+1;
    if (s.setting.value!==s.setting.sequence[slot-1]) { error('off-sequence-setting',{slot,value:s.setting.value}); return; }
    const now=performance.now(), model=request(s.scope,s.setting.value,0);
    const t={attempt_id:session+'-trial-'+(++attemptSeq),attempt_seq:attemptSeq,session_id:session,run_id:run.run_id,scope:s.scope,
      target_slot:slot,completed_slot:null,state:'active',incomplete_reason:null,prediction_id:s.prediction.first.prediction_id,
      reason:s.prediction.first.reason,setting_name:s.setting.name,setting_value:s.setting.value,setting_unit:s.setting.unit,condition_id:model.condition_id,
      t_s:0,T_s:model.T_s,observed_effective_s:0,wall_elapsed_s:0,reached_endpoint:false,can_complete:false,model,samples:[],sample_count:0,_wall_start:now};
    addSample(t,model); s.trials.push(t); activeID=t.attempt_id; lastNow=now;
    status='本次已手动开始；科学到终点且有效观察至少4秒后，请再手动完成。'; render();
  }
  function finishTrial(s) {
    const t=trial();
    if (!allowed() || !t || !t.reached_endpoint || t.observed_effective_s<4) return;
    t.state='complete'; t.completed_slot=t.target_slot; t.can_complete=false; delete t._wall_start; activeID=null;
    if (completed(s).length===6) s.gates.trials=true;
    status='保存完整原记录 '+t.attempt_id+'。重复设置仍是独立身份。'; render();
  }
  function saveReconstruction(s,i) {
    if (!allowed()) return;
    const r=s.reconstructions[i],raw={reference_id:r.draft.reference_id,reason:r.draft.reason},validation=[];
    const ref=s.trials.find(t=>t.attempt_id===raw.reference_id && t.state==='complete');
    if (!ref) validation.push('reference-must-be-current-complete-attempt');
    if (i===1 && s.reconstructions[0].reference_id===raw.reference_id) validation.push('need-different-complete-ID');
    if (!nonempty(raw.reason)) validation.push('missing-reason');
    const a=rawAttempt('reconstruction',raw,validation,!validation.length); r.attempts.push(a);
    if (validation.length) { error('reconstruction-not-saved',a); refresh(); return; }
    r.reference_id=raw.reference_id; r.reason=raw.reason; r.accepted=true; s.gates['reconstruction_'+(i+1)]=true;
    status='原ID与解释已留痕；此门不验证解释真伪。'; render();
  }
  function checkTransfer(s) {
    if (!allowed()) return;
    const raw={...s.transfer.draft},num=v=>nonempty(v)&&Number.isFinite(Number(v))?Number(v):null;
    const parsed={one:num(raw.one),two:num(raw.two)},validation=[];
    if (parsed.one===null) validation.push('one-not-finite'); if (parsed.two===null) validation.push('two-not-finite');
    if (!nonempty(raw.reason)) validation.push('missing-reason');
    const m=request('transfer.'+mode(),null,4),expected=mode()==='A'?[m.I_A,m.Q_J]:[m.Q_J,m.Emechanical_J];
    ['one','two'].forEach((key,i)=>{if(parsed[key]!==null && Math.abs(parsed[key]-expected[i])>Math.max(1e-6,Math.abs(expected[i])*.001))validation.push(key+'-mismatch');});
    const a=rawAttempt('transfer',raw,validation,!validation.length,{parsed}); s.transfer.attempts.push(a);
    if (!validation.length) {s.transfer.matched=true;s.gates.transfer=true;status='数值过程匹配；理由仍需教师审阅，不认证理解。';render();}
    else {error('transfer-not-matched',a);refresh();}
  }
  function link(parent,id,label,href) {
    const a=node('a',label,parent,id); a.href=href; a.target='_blank'; a.rel='noopener';
    a.addEventListener('click',e=>{if(e.isTrusted){suspend('document');refresh();}}); return a;
  }
  function renderCore(s) {
    syncSection(s); node('h2',(mode()==='A'?'A · 恒压改变电阻':'B · 正常稳态改变计量终时')+' · '+s.gate_count+'/7过程条件',content);
    node('p',mode()==='A'?'恒温欧姆电阻、理想源/导线；U=12 V，终时5 s；只改R。':'给定稳态U=12 V/I=2 A/线圈r=2 Ω；忽略其它损耗与净储能变化。t=0是计量起点，不是启动。',content);
    if (!proof()) {node('p','先从头1×播放本拍至真实ended；目前不画能量数值、结果或曲线。',content,'ch52-prediction-notice');return;}
    if (!s.gates.prediction) {
      node('h3','先预测，累计至少30真实有效秒后保存原判断',content);
      const opts=mode()==='A'?[['','请选择'],['increase','R增大时Q增大'],['decrease','R增大时Q减小'],['same','Q不变'],['uncertain','尚不能判断']]:[['','请选择'],['all-heat','输入全部成为线圈热'],['not-all-heat','输入不全部成为线圈热'],['uncertain','尚不能判断']];
      select(content,'ch52-prediction-choice','原始判断',opts,s.prediction.draft.choice,v=>{s.prediction.draft.choice=v;});
      input(content,'ch52-prediction-reason','原始理由（不自动纠错）',s.prediction.draft.reason,'textarea',v=>{s.prediction.draft.reason=v;});
      node('output','',content,'ch52-prediction-seconds');
      button(content,'ch52-prediction-save','保存首次预测',()=>savePrediction(s));
      node('p','预测完成前不展示结果图；有效秒只在实际前台且未暂停时增加。',content,'ch52-prediction-notice'); return;
    }
    node('p','首次判断：'+s.prediction.first.choice+'；原理由：'+s.prediction.first.reason,content,'ch52-first-reason');
    if (!s.gates.conditions) {
      input(content,'ch52-conditions-check','我已独立核对上述固定条件和唯一改变量',s.conditions.acknowledged,'checkbox',v=>{s.conditions.acknowledged=v;});
      button(content,'ch52-conditions-confirm','确认固定条件',()=>{if(allowed()&&s.conditions.acknowledged){s.conditions.confirmed=true;s.gates.conditions=true;render();}});return;
    }
    const n=completed(s).length;
    if (n<6) {
      node('output','下一完整槽 '+(n+1)+' / 6；要求设置 '+s.setting.sequence[n]+' '+s.setting.unit,content,'ch52-target-slot');
      const vals=mode()==='A'?[6,8,12,16,24]:[1,2,3,4,5];
      select(content,'ch52-setting',mode()==='A'?'唯一参数 R / Ω':'唯一参数 T / s',vals.map(v=>[String(v),v+' '+s.setting.unit]),s.setting.value,v=>{
        if(!activeID&&!teacher.parameter_locked){s.setting.value=Number(v);render();}
      });
      button(content,'ch52-trial-start','手动开始本次',()=>startTrial(s));
      button(content,'ch52-trial-complete','手动保存完整本次',()=>finishTrial(s));
      button(content,'ch52-trial-cancel','取消本次（保不完整记录）',()=>{cancel('cancel');status='已取消：原ID与已到样本保留，不填完整槽。';render();});
      node('output','',content,'ch52-trial-status');
    }
    renderTable(s);
    if (n<6) return;
    const i=!s.gates.reconstruction_1?0:!s.gates.reconstruction_2?1:null;
    if(i!==null){
      const r=s.reconstructions[i],prefix='ch52-reconstruction-'+(i+1);
      node('h3','重构 '+(i+1)+'：引用'+(i?'另一条':'一条')+'完整原ID与解释',content);
      select(content,prefix+'-reference','原完整attempt ID',[['','请选择原ID'],...completed(s).map(t=>[t.attempt_id,t.attempt_id+' / 槽'+t.completed_slot+' / '+t.setting_value+t.setting_unit])],r.draft.reference_id,v=>{r.draft.reference_id=v;});
      input(content,prefix+'-reason','用固定条件和该记录解释，保留原话',r.draft.reason,'textarea',v=>{r.draft.reason=v;});
      button(content,prefix+'-save','保存这次重构',()=>saveReconstruction(s,i));return;
    }
    if(!s.gates.transfer){
      node('h3','新条件迁移（与主表分开）',content);
      node('p',mode()==='A'?'新纯电阻恒压U=6 V、R=3 Ω、T=4 s。':'另一给定正常稳态U=10 V、I=1 A、线圈r=2 Ω，计量4 s；忽略其它损耗和净储能变化。',content);
      input(content,'ch52-transfer-one',mode()==='A'?'电流 I / A':'终点线圈热 Q / J',s.transfer.draft.one,'number',v=>{s.transfer.draft.one=v;});
      input(content,'ch52-transfer-two',mode()==='A'?'终点焦耳热 Q / J':'终点机械输出 E / J',s.transfer.draft.two,'number',v=>{s.transfer.draft.two=v;});
      input(content,'ch52-transfer-reason','理由（可保留错误与不确定处）',s.transfer.draft.reason,'textarea',v=>{s.transfer.draft.reason=v;});
      button(content,'ch52-transfer-submit','提交本次迁移（全部尝试留档）',()=>checkTransfer(s));return;
    }
    link(content,'ch52-paper-link','打开学生纸笔单（10分钟）','paper.html#'+mode());
    link(content,'ch52-handfill-link','打开手填留格','handfill.html#'+mode());
    button(content,'ch52-paper-receive',s.paper.received?'已领取（非完成）':'领取本核纸笔单',()=>{
      if(allowed()){s.paper.received=true;s.paper.completed=false;s.gates.paper_received=true;status='纸笔只记领取，请实际用基础6+提升4分钟作答；未认证完成。';render();}
    },s.paper.received);
    button(content,'ch52-core-continue','继续下一拍（不增加第8门）',()=>{
      if(allowed()&&gateKeys.every(k=>s.gates[k])){s.continued=true;continuation?.();}
    },!gateKeys.every(k=>s.gates[k]));
  }
  function renderTable(s) {
    if(!s.trials.length)return;
    const div=node('div',null,content);div.className='ch52-scroll';div.tabIndex=0;
    const table=node('table',null,div,'ch52-trial-table'),head=node('tr',null,node('thead',null,table));
    ['原attempt ID','槽/状态','设置','科学t / s','观察 / s','wall / s','W / J','Q / J','机械 / J'].forEach(v=>node('th',v,head));
    const body=node('tbody',null,table);
    for(const t of s.trials){const row=node('tr',null,body);row.id='ch52-row-'+t.attempt_seq;
      const values=[t.attempt_id,t.target_slot+'/'+t.state,t.setting_value+' '+t.setting_unit,t.t_s.toFixed(2),t.observed_effective_s.toFixed(2),t.wall_elapsed_s.toFixed(2),...['W_J','Q_J','Emechanical_J'].map(k=>teacher.hide_values?'已隐藏':fmt(t.model[k]))];
      values.forEach(v=>node('td',v,row));
    }
  }
  function renderBoundary() {
    const b=run.boundary;
    b.available=run.sections.A.continued&&run.sections.B.continued&&[6,7,8,9].includes(P.i);
    if(!b.available)return;
    node('h3','独立边界卡（不进主表/拟合）',content);
    select(content,'ch52-boundary-scope','独立条件',[['boundary.open','开路'],['boundary.stalled','停转后的纯电阻稳态近似'],['boundary.ideal_short','理想短路：无有限解']],b.selection,v=>{b.selection=v;b.display_model=null;renderScience();});
    input(content,'ch52-boundary-reason','我的边界判断/理由（保原选择、不自动纠错）',b.reason,'textarea',v=>{b.reason=v;});
    node('p','仅虚拟讨论：禁止实物短接或堵转。停转近似是独立条件，5秒不表示安全时长，不模拟温升/启动/转速。',content);
    button(content,'ch52-boundary-submit','提交独立边界判断',()=>{
      if(!proof()||!environmentClear()||resumeRequired)return;
      const valid=nonempty(b.reason),m=valid?request(b.selection,null,5):null;
      const a={attempt_id:eventID('boundary'),scope:b.selection,reason:b.reason,accepted:valid,validation:valid?[]:['missing-reason'],model:m};
      b.attempts.push(a);b.display_model=m;
      if(!valid)error('boundary-missing-reason',a);render();
    });
    button(content,'ch52-boundary-clear','清除边界显示（不删记录）',()=>{b.display_model=null;render();});
  }
  function fmt(v) {return v===null?'—':Number.isInteger(v)?String(v):Number(v.toPrecision(7)).toString();}
  function render() {
    content.replaceChildren(); const s=current();
    document.body.classList.toggle('ch52-core-ready',!!s&&proof());
    if(s)renderCore(s);
    else {
      node('h2',BEATS[P.i].title,content);
      if(!proof())node('p','请使用可达的原生播放器/底栏，从头1×播放到真实结束。',content);
      else if(![3,4,10,11].includes(P.i))button(content,'ch52-beat-continue','继续下一拍',()=>{if(proof()&&environmentClear()&&!resumeRequired)continuation?.();});
      if(P.i===11){node('p','仅过程汇总：'+Object.values(run.sections).reduce((n,x)=>n+gateKeys.filter(k=>x.gates[k]).length,0)+'/14门；completed=false。请继续纸笔与教师讨论，不登记/不授理解。',content);}
      renderBoundary();
    }
    renderTeacher();renderScience();refresh();
  }
  function refresh() {
    const s=current(),t=trial();
    if(statusNode.textContent!==status)statusNode.textContent=status;
    const update=(id,disabled)=>{const e=byID(id);if(e)e.disabled=disabled;};
    update('ch52-pause',!P.started||resumeRequired);
    update('ch52-resume',!resumeRequired||!environmentClear());
    update('ch52-export-csv',completeList().length!==12);
    if(s){
      const seconds=byID('ch52-prediction-seconds');if(seconds)seconds.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 至少30秒';
      update('ch52-prediction-save',!allowed()||s.prediction.effective_seconds<30||!s.prediction.draft.choice||!nonempty(s.prediction.draft.reason));
      update('ch52-conditions-confirm',!allowed()||!s.conditions.acknowledged);
      update('ch52-setting',!!t||teacher.parameter_locked||!allowed());
      update('ch52-trial-start',!allowed()||!!t||s.setting.value!==s.setting.sequence[completed(s).length]);
      update('ch52-trial-complete',!allowed()||!t||!t.can_complete);
      update('ch52-trial-cancel',!t);
      if(t){const row=byID('ch52-row-'+t.attempt_seq);if(row){const values=[t.attempt_id,t.target_slot+'/'+t.state,t.setting_value+' '+t.setting_unit,t.t_s.toFixed(2),t.observed_effective_s.toFixed(2),t.wall_elapsed_s.toFixed(2),...['W_J','Q_J','Emechanical_J'].map(k=>teacher.hide_values?'已隐藏':fmt(t.model[k]))];values.forEach((v,i)=>{row.cells[i].textContent=v;});}}
      const out=byID('ch52-trial-status');if(out)out.textContent=t?'科学t '+t.t_s.toFixed(2)+' / '+t.T_s+' s；有效观察 '+t.observed_effective_s.toFixed(2)+' s；wall '+t.wall_elapsed_s.toFixed(2)+' s。到时不自动完整。':'没有活动试次；请手动开始。';
    }
  }
  function renderTeacher() {
    teacherHost.replaceChildren();if(!teacher.open)return;
    const p=node('section',null,teacherHost,'ch52-teacher-panel');p.setAttribute('role','dialog');p.setAttribute('aria-label','本机教师面板');
    node('h2','教师 · 本机控制与独立预览',p);
    node('p','此处不授学生资格、不代表联网全班或安全权限。关闭后须显式恢复。',p);
    button(p,'ch52-teacher-close','关闭教师面板',()=>{
      teacher.open=false;teacher.preview.enabled=false;teacher.preview.model=null;reasons.delete('teacher');reasons.delete('preview');resumeRequired=true;render();
    });
    input(p,'ch52-teacher-lock','锁定唯一学生参数（不替学生换值）',teacher.parameter_locked,'checkbox',v=>{teacher.parameter_locked=v;render();});
    input(p,'ch52-teacher-hide','隐藏已产科学数值/图/方程（原数据仍保留）',teacher.hide_values,'checkbox',v=>{teacher.hide_values=v;render();});
    input(p,'ch52-teacher-chain','本机问题链（原文保留）',teacher.question_chain,'textarea',v=>{teacher.question_chain=v;});
    button(p,'ch52-teacher-chain-save','保存本机问题链',()=>{status='问题链已在本页本机内存保留；未联网，学生仍暂停。';refresh();});
    node('pre',JSON.stringify(SCORE,null,2),p,'ch52-teacher-distribution');
    input(p,'ch52-preview-toggle','独立教师预览（不写学习记录）',teacher.preview.enabled,'checkbox',v=>{
      teacher.preview.enabled=v;teacher.preview.model=null;if(v)reasons.add('preview');else reasons.delete('preview');render();
    });
    if(teacher.preview.enabled){
      select(p,'ch52-preview-scope','预览scope',[['core.A','A独立预览'],['core.B','B独立预览'],['boundary.open','open 开路'],['boundary.stalled','stalled 停转后纯电阻稳态近似'],['boundary.ideal_short','ideal_short 理想短路无有限解']],teacher.preview.scope,v=>{
        teacher.preview.scope=v;teacher.preview.setting_value=v==='core.A'?6:v==='core.B'?1:null;render();
      },true);
      if(teacher.preview.scope.startsWith('core.')){
        const values=teacher.preview.scope==='core.A'?[6,8,12,16,24]:[1,2,3,4,5];
        select(p,'ch52-preview-setting','预览唯一设置',values.map(v=>[String(v),String(v)]),teacher.preview.setting_value,v=>{teacher.preview.setting_value=Number(v);render();},true);
      }
      const v=teacher.preview;
      v.model=request(v.scope,v.setting_value,v.scope==='core.B'?v.setting_value:5);
      node('p','图中是教师独立终点预览，不是学生证据，也不增加任何有效秒。',p);
    }
  }
  const NS52='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs,parent,text) {
    const n=document.createElementNS(NS52,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,String(v));
    if(text!==undefined)n.textContent=text;if(parent)parent.append(n);return n;
  }
  function stxt(p,id,text,x,y,size=18,fill='#25332e') {return svgNode('text',{id,x,y,'font-size':size,fill},p,text);}
  function drawCircuit(svg,model,which) {
    const g=svgNode('g',{id:'ch52-condition-stage'},svg),stroke={fill:'none',stroke:'#25332e','stroke-width':3};
    const isOpen=model?.component==='open',isShort=model?.component==='ideal-short',motor=model?model.component==='motor':which==='B';
    svgNode('circle',{id:'ch52-circuit-source',cx:120,cy:200,r:34,...stroke},g);
    stxt(g,'ch52-source-symbol','＋',109,190,20);stxt(g,'ch52-source-minus','−',111,218,20);
    stxt(g,'ch52-source-label',isShort?'理想12 V源':model?'U = '+fmt(model.U_V)+' V':'给定 U = 12 V',32,120);
    if(isOpen){
      svgNode('path',{id:'ch52-wire-source-top',d:'M120 166 V140 H230',...stroke},g);
      svgNode('path',{id:'ch52-wire-open-right',d:'M270 140 H394 V270',...stroke},g);
      svgNode('path',{id:'ch52-wire-load-bottom',d:'M394 270 H120 V234',...stroke},g);
      svgNode('line',{id:'ch52-open-gap',x1:230,y1:140,x2:270,y2:140,stroke:'none'},g);
      [230,270].forEach((x,i)=>svgNode('circle',{id:i?'ch52-open-terminal-right':'ch52-open-terminal-left',cx:x,cy:140,r:4,fill:'#fbfaf5',stroke:'#25332e','stroke-width':2},g));
      stxt(g,'ch52-load-label','真实开路断口',265,280);
    } else if(isShort){
      svgNode('path',{id:'ch52-short-wire',d:'M120 166 V140 H394 V270 H120 V234',...stroke},g);
      stxt(g,'ch52-load-label','理想零电阻连接',265,305);
    } else {
      svgNode('path',{id:'ch52-wire-source-top',d:'M120 166 V140 H394 V165',...stroke},g);
      svgNode('path',{id:'ch52-wire-load-bottom',d:'M394 235 V270 H120 V234',...stroke},g);
      if(motor){svgNode('circle',{id:'ch52-circuit-motor',cx:394,cy:200,r:35,...stroke},g);stxt(g,'ch52-motor-symbol','M',382,207,22);}
      else svgNode('rect',{id:'ch52-circuit-resistor',x:370,y:165,width:48,height:70,fill:'#f4e7cf',stroke:'#25332e','stroke-width':3},g);
      stxt(g,'ch52-load-label',motor?'正常稳态；线圈 r = 2 Ω':model?.scope==='boundary.stalled'?'等效 R = 2 Ω':model?'R = '+fmt(model.R_ohm)+' Ω':'只改 R',235,300);
    }
    if(model?.scope==='boundary.stalled'){
      stxt(g,'ch52-stalled-note','停转后纯电阻稳态近似',32,330,17);
      stxt(g,'ch52-stalled-mapping','给定线圈r2作为等效R2 Ω；非启动/堵转过程',32,354,15);
    }
    if(model && !isShort)stxt(g,'ch52-electrical-readout','I = '+fmt(model.I_A)+' A；Pin = '+fmt(model.Pin_W)+' W',32,85,17);
  }
  function renderScience() {
    scienceHost.replaceChildren();renderedScience=null;
    if(P.i===11&&!teacher.preview.enabled)return;
    const s=current(),t=trial(); let m=null,samples=[];
    if(teacher.preview.enabled&&teacher.open){m=teacher.preview.model;if(m&&m.validity==='valid')samples=[request(m.scope,teacher.preview.setting_value,0),m];}
    else if(!s&&run.boundary.display_model&&P.i!==11){m=run.boundary.display_model;if(m.validity==='valid')samples=[request(m.scope,null,0),m];}
    else if(s&&s.gates.conditions){const last=t||s.trials.at(-1);if(last){m=last.model;samples=last.samples.map(x=>x.model);if(samples.at(-1)?.t_s!==m.t_s)samples.push(m);node('p','显示原记录 '+last.attempt_id+'；图属于该次 '+last.setting_value+' '+last.setting_unit+'，尚未开始的新选择不改原图。',scienceHost);}}
    const compact = compactScience.matches;
    const svg=svgNode('svg',{id:'ch52-science-svg',viewBox:compact ? '0 0 470 360' : '0 0 960 840',role:'img','aria-label':teacher.preview.enabled?'教师独立能量预览':'本课电路与能量图'},scienceHost);
    function scienceNote(id, text, y, size) {
      if (compact) node('p', text, scienceHost, id);
      else stxt(svg, id, text, 32, y, size);
    }
    if(!m){
      drawCircuit(svg,null,mode());
      scienceNote('ch52-pre-result-notice','条件示意：预测及首次观察开始前，不展示能量结果或曲线。',460,22);
      return;
    }
    renderedScience=m;
    if(teacher.hide_values){
      if (compact) svg.remove();
      scienceNote('ch52-values-hidden','教师已隐藏科学数值、图与方程；原始记录未删除。',120,22);
      return;
    }
    drawCircuit(svg,m,null);
    if(m.validity==='unsupported'){
      scienceNote('ch52-unsupported','无有限理想解：数值为空，不是0；不自动限流或伪造烧毁。',460,21);
      return;
    }
    const g=svgNode('g',{id:'ch52-science-results'},svg),max=m.energy_axis_max_J;
    const energy = compact ? svgNode('g',{transform:'translate(-480 334)'},g) : g;
    stxt(energy,'ch52-energy-heading','同一能量尺度 / J',540,72,22);
    const axis=svgNode('g',{id:'ch52-energy-axis'},energy);
    svgNode('line',{x1:580,y1:90,x2:900,y2:90,stroke:'#4b5c53'},axis);
    for(let i=0;i<=4;i++){const x=580+i*80;svgNode('line',{x1:x,y1:85,x2:x,y2:95,stroke:'#4b5c53'},axis);stxt(axis,'ch52-energy-tick-'+i,fmt(max*i/4),x-7,112,15);}
    const entries=[['W','W_J',125,'#2f6fd0','W输入'],['Q','Q_J',190,'#c8402f','Q热'],['E','Emechanical_J',255,'#1f8a5f','E机械']];
    for(const [id,key,y,color,label]of entries){
      stxt(energy,'ch52-energy-'+id+'-label',label,500,y+16,16);
      svgNode('rect',{id:'ch52-energy-'+id,x:580,y,width:m[key]/max*320,height:22,fill:color},energy);
      stxt(energy,'ch52-energy-'+id+'-value',fmt(m[key])+' J',580,y+45,17,color);
    }
    const plotWidth = compact ? 335 : 785;
    const plotBottom = compact ? 989 : 650;
    if (compact) svg.setAttribute('viewBox','0 0 470 1039');
    svgNode('path',{id:'ch52-time-x-axis',d:`M90 ${plotBottom} H${90+plotWidth}`,fill:'none',stroke:'#4b5c53'},g);
    svgNode('path',{id:'ch52-time-y-axis',d:`M90 ${plotBottom} V${plotBottom-240}`,fill:'none',stroke:'#4b5c53'},g);
    for(let i=0;i<=5;i++){const x=90+plotWidth*i/5;stxt(g,'ch52-time-x-tick-'+i,String(i),x-5,plotBottom+24,15);}
    for(let i=0;i<=4;i++){const y=plotBottom-240*i/4;stxt(g,'ch52-time-y-tick-'+i,fmt(max*i/4),40,y+5,15);}
    stxt(g,'ch52-time-x-label','t / s',compact ? 405 : 910,plotBottom+42,19);
    stxt(g,'ch52-time-y-label','能量 / J',35,plotBottom-263,18);
    for(const [id,key,,color]of entries){
      const points=samples.map(x=>[90+plotWidth*x.t_s/5,plotBottom-240*x[key]/max]);
      if(points.length){
        svgNode('path',{id:'ch52-time-'+id,d:points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '),fill:'none',stroke:color,'stroke-width':3,'stroke-dasharray':id==='Q'?'6 3':id==='E'?'2 4':'none'},g);
        const end=points.at(-1);svgNode('circle',{id:'ch52-time-'+id+'-point',cx:end[0],cy:end[1],r:id==='W'?6:id==='Q'?4:3,fill:color},g);
      }
    }
    if (compact) scienceNote('ch52-current-time','科学t = '+fmt(m.t_s)+' s（不是观察秒或媒体钟）');
    else stxt(g,'ch52-current-time','科学t = '+fmt(m.t_s)+' s（不是观察秒或媒体钟）',90,728,19);
    scienceNote('ch52-equations',m.component==='open'?'开路：I = 0；W = Q = E机械 = 0；R未定义，不代入I²Rt':m.component==='motor'?'W = UIt；Q线圈 = I²rt；本条件 E机械 = W − Q线圈':'恒定纯电阻：W = Q = UIt = I²Rt',770,21);
    scienceNote('ch52-model-note','模型证据；无温度、转速或负载动力学。',808,18);
  }
  function csvText(v) {
    if(v===null||v===undefined)return '';
    let value=String(v);
    if(typeof v==='string' && (/^[\t\r\n]/.test(v)||/^[\s]*[=+\-@]/.test(v)))value="'"+value;
    return /[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
  }
  function download(name,text,type) {
    const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function exportCSV() {
    const ts=completeList();if(ts.length!==12)return;
    const rows=[];
    for(const t of ts){const s=run.sections[t.scope.endsWith('A')?'A':'B'];
      for(const sample of t.samples){
        const row={session_id:session,run_id:run.run_id,attempt_id:t.attempt_id,attempt_seq:t.attempt_seq,scope:t.scope,target_slot:t.target_slot,completed_slot:t.completed_slot,
          prediction_id:t.prediction_id,prediction_choice:s.prediction.first.choice,prediction_reason:t.reason,setting_name:t.setting_name,setting_value:t.setting_value,setting_unit:t.setting_unit,
          ...sample.model,observed_effective_s:t.observed_effective_s,wall_elapsed_s:t.wall_elapsed_s,record_state:'complete',sample_index:sample.sample_index};
        rows.push(csvFields.map(k=>csvText(row[k])).join(','));
      }
    }
    if(rows.length!==492){error('csv-shape-error',{rows:rows.length});refresh();return;}
    download('ch52-'+session+'-'+run.run_id+'-main.csv',csvFields.join(',')+'\r\n'+rows.join('\r\n')+'\r\n','text/csv;charset=utf-8');
  }
  function exportJSON() {
    run.score=clone(SCORE);
    const state=clone({schema_id:'ch52.records.v1',session_id:session,current_run_id:run.run_id,attempt_seq:attemptSeq,event_seq:eventSeq,
      runs:[...history,run],media:mediaHistory,score:SCORE,teacher:{question_chain:teacher.question_chain,parameter_locked:teacher.parameter_locked,hide_values:teacher.hide_values},errors,completed:false,causalVerified:false,completionVerified:false});
    for(const r of state.runs)for(const s of Object.values(r.sections))for(const t of s.trials)delete t._wall_start;
    download('ch52-'+session+'-'+run.run_id+'-records.json',JSON.stringify(state,null,2),'application/json;charset=utf-8');
  }
  function invalidate(kind) {
    if(!media)return;
    advance(performance.now());media.proof=false;media[kind]=true;
    cancel('media-invalidated');suspend('media-invalidated');render();
  }
  function bindMedia(i,done) {
    cancel('leave');continuation=done;quizMounted=false;
    if(i===11)run.boundary.display_model=null;
    // Same VOICE pool element, exposed with its native controls; no substitute audio.
    for(const a of mediaHost.querySelectorAll('audio')){a.removeAttribute('id');a.remove();}
    const a=P.audio,gen=P.gen;
    media={beat_id:ids[i],beat_index:i,generation:gen,proof:false,from_start:!!a&&a.currentTime<.001,
      ended_event_trusted:false,seek_invalidated:false,rate_invalidated:false,error_code:null,played_trusted:false,started_wall_ms:null,ended_wall_ms:null};
    const record=media;mediaHistory[ids[i]].push(record);
    reasons.delete('media-invalidated');reasons.delete('player');reasons.delete('manual');
    resumeRequired=teacher.open||helpOpen()||document.hidden||!document.hasFocus();
    lastNow=performance.now();
    if(a){
      a.id='ch52-native-audio';a.controls=true;a.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(a);
      const mine=()=>P.audio===a&&P.gen===gen&&media===record;
      const on=(type,fn)=>{a.addEventListener(type,fn);P.cleanup.push(()=>a.removeEventListener(type,fn));};
      on('playing',e=>{if(!mine())return;if(e.isTrusted){record.played_trusted=true;record.started_wall_ms??=performance.now();}if(resumeRequired||!environmentClear())setPlaying(false);else if(e.isTrusted&&!P.playing){hideCover();setPlaying(true);}});
      on('pause',()=>{if(mine()&&!a.ended&&a.currentTime<a.duration-.001&&P.started){suspend('player');refresh();}});
      on('seeking',()=>{if(mine()&&(record.played_trusted||a.currentTime>.001))invalidate('seek_invalidated');});
      on('ratechange',()=>{if(mine()&&a.playbackRate!==1)invalidate('rate_invalidated');});
      on('error',()=>{if(mine()&&a.error&&a.error.code!==1){record.error_code=a.error.code;invalidate('error_invalidated');}});
      on('ended',e=>{
        if(!mine())return;
        record.ended_event_trusted=e.isTrusted;record.ended_wall_ms=performance.now();
        record.proof=e.isTrusted&&a.ended&&record.played_trusted&&record.from_start&&!record.seek_invalidated&&!record.rate_invalidated&&!record.error_code&&a.playbackRate===1;
        if(record.proof){lastNow=performance.now();status='本拍真实媒体结束；下一步仍是过程条件，不认证理解。';mountQuiz();render();}
        else{status='未获得媒体资格，请重播本拍。';render();}
      });
      if(a.playbackRate!==1||P.rate!==1){record.rate_invalidated=true;resumeRequired=true;}
    }
    render();
  }
  function mountQuiz() {
    if(quizMounted||!proof()||![3,4,10].includes(P.i))return;
    quizMounted=true;
    const i=P.i,gen=P.gen;
    const done=()=>{
      if(P.gen!==gen||!proof()||!environmentClear()||resumeRequired)return;
      run.quiz_done??={};run.quiz_done[ids[i]]=true;continuation?.();
    };
    if(i===10){V23.askPractice(LESSON23,done);node('p','按正机械输出、无净储能变化的正常驱动讨论，Q指线圈焦耳热；“大部分”不是所有正常电机效率超过50%的普遍结论。',byID('ui'),'ch52-p4-clarifier');}
    else V23.askBeat(LESSON23,i,done);
  }
  const passiveRows={
    intro:[['title',LESSON23.subtitle]],
    work:[['go','恒温欧姆电阻，理想源/导线；固定U12 V、计量5 s'],['combine','只改R：6 / 8 / 12 / 16 / 24 / 12 Ω；先预测，不看结果']],
    heat:[['go','回看A原记录：同一恒定计量区间，分清输入电功与焦耳热'],['force','比较趋势先问：固定电压，还是能维持给定电流？']],
    efficiency:[['go','同一给定正常稳态：U12 V / I2 A / 线圈r2 Ω'],['combine','只改计量终时：1 / 2 / 3 / 4 / 5 / 3 s；t0不是启动']],
    motor:[['go','回看B原证据：输入 / 线圈热 / 机械输出分别记账'],['force','停转后纯电阻稳态近似独立；不实物短接或堵转']],
    methodcard:V23.workedRows(LESSON23),
    review:[['r1','比较时固定U还是固定I？'],['r2','电功和线圈热是否在同一恒定区间？'],['r3','差额去了哪里？其它损耗/净储能是否忽略？'],['r4','两条不同完整原ID如何支持解释？']],
    wrap:[['w1','恒压/恒流条件不同，趋势不能无条件推广'],['w2','输入电功和焦耳热分账'],['w3','正常稳态计量起点不是启动；差额有适用条件'],['w4','12终点保重复，自由截距；模型不是量热实测']]
  };
  BEATS.forEach((b,i)=>{
    b.run=(m)=>{
      const p=panel(0);
      const title=mk('text',{x:110,y:140,'font-size':48,fill:'#25332e'},p);title.textContent=b.title;
      if(i===3||i===4){
        const q=LESSON23.beats[i].question;
        const t=mk('text',{x:110,y:300,'font-size':30,fill:'#25332e'},p);t.textContent=q.prompt;
      }else{
        const rows=passiveRows[b.id]||[[null,i===10?'原7题完整对象保留；题卡在本拍真实媒体结束后出现。':'过程记录与纸笔：不自动认定学习完成。']];
        rows.forEach(([mark,text],j)=>{
          const g=mk('g',{},p),t=mk('text',{x:110,y:280+j*125,'font-size':31,fill:'#25332e'},g);t.textContent=text;
          if(mark){put(g,{o:0});show(g,m(mark),.15);}
        });
      }
      // run() is passive: engine seek replays earlier runs without calling their ask.
    };
    b.ask=done=>bindMedia(i,done);
  });
  // All twelve ask beats with film=false force seekInto fractions to0, including its stale requested index path.
  // Keep original seven question objects untouched; their original shared builders mount only after media proof.
  const helpObs=new MutationObserver(()=>{
    if(helpOpen()){suspend('help');}
    else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}
    refresh();
  });
  helpObs.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});
  addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();
  });
  function frame52(now) {
    advance(now);
    if(trial()&&eligible())renderScience();
    refresh();requestAnimationFrame(frame52);
  }
  requestAnimationFrame(frame52);
})();
