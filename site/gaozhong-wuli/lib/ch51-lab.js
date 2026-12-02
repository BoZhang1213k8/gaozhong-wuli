/* ch51 pure science kernel; contract-approved-v2, sealed 2026-11-15. */
globalThis.Ch51Lab = (() => {
  'use strict';

  const FIELDS = [
    'schema_id', 'model_id', 'scope', 'validity', 'reason_code',
    'E_V', 'r_source_ohm', 'RL_ohm', 'S_ohm_per_V', 'F_V',
    'RV_ohm', 'Rp_ohm', 'U_V', 'I_source_A', 'I_load_A', 'I_meter_A',
    'RA_ohm', 'U_RA_V', 'U_r_V', 'multiplier', 'E_ohm_V', 'R0_ohm',
    'Rx_ohm', 'epsilon', 'z', 'Rint_ohm', 'I_test_A', 'I_fs_eq_A',
    'q_raw', 'q_clip', 'q_valid', 'theta_deg', 'needle_x2', 'needle_y2',
    'dc_scale_value', 'apparent_dial_ohm', 'apparent_reading_ohm',
    'valid_reading_value', 'valid_reading_unit', 'dial_state'
  ];
  const REQUEST_KEYS = {
    'core.A': ['scope', 'F_V'],
    'transfer.A': ['scope'],
    'core.B': ['scope', 'Rx_ohm'],
    'transfer.B': ['scope'],
    'boundary.open': ['scope'],
    'boundary.short': ['scope'],
    'readonly.current': ['scope'],
    'calibration.nominal': ['scope', 'multiplier', 'z_step', 'connection'],
    'calibration.low_battery': ['scope', 'multiplier', 'z_step', 'connection'],
    'hazard.ohm_live': ['scope'],
    'hazard.current_parallel': ['scope']
  };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function number(value, field) {
    if (typeof value !== 'number') throw new TypeError(`${field} must be a number`);
    if (!Number.isFinite(value)) throw new RangeError(`${field} must be finite`);
  }

  function validate(request) {
    if (request === null || typeof request !== 'object' || Array.isArray(request)) {
      throw new TypeError('request must be a plain data record');
    }
    // Accept ordinary records from another realm, and null-prototype records.
    const prototype = Object.getPrototypeOf(request);
    if (prototype !== null) {
      const constructor = Object.getOwnPropertyDescriptor(prototype, 'constructor');
      if (Object.getPrototypeOf(prototype) !== null || !constructor
        || typeof constructor.value !== 'function'
        || Function.prototype.toString.call(constructor.value) !== Function.prototype.toString.call(Object)) {
        throw new TypeError('request must be a plain data record');
      }
    }
    const descriptors = Object.getOwnPropertyDescriptors(request);
    const keys = Reflect.ownKeys(descriptors);
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || !descriptor.enumerable || !own(descriptor, 'value')) {
        throw new TypeError('request must contain only enumerable string data properties');
      }
    }
    if (!own(descriptors, 'scope') || typeof descriptors.scope.value !== 'string'
      || !own(REQUEST_KEYS, descriptors.scope.value)) {
      throw new TypeError('unknown or missing scope');
    }
    const input = {};
    const expected = REQUEST_KEYS[descriptors.scope.value];
    if (keys.length !== expected.length || keys.some(key => !expected.includes(key))) {
      throw new TypeError('request keys do not match scope');
    }
    for (const key of expected) input[key] = descriptors[key].value;
    if (input.scope === 'core.A') {
      number(input.F_V, 'F_V');
      if (![500, 250, 50, 10, 2.5].includes(input.F_V)) throw new RangeError('unsupported F_V');
    } else if (input.scope === 'core.B') {
      number(input.Rx_ohm, 'Rx_ohm');
      if (![200, 500, 1000, 2000, 4000].includes(input.Rx_ohm)) throw new RangeError('unsupported Rx_ohm');
    } else if (input.scope === 'calibration.nominal' || input.scope === 'calibration.low_battery') {
      number(input.multiplier, 'multiplier');
      number(input.z_step, 'z_step');
      if (![10, 100].includes(input.multiplier)) throw new RangeError('unsupported multiplier');
      if (!Number.isInteger(input.z_step) || input.z_step < -15 || input.z_step > 15) {
        throw new RangeError('z_step must be an integer from -15 through 15');
      }
      if (!['open', 'short', 'resistor'].includes(input.connection)) {
        throw new TypeError('connection must be open, short or resistor');
      }
    }
    return input;
  }

  function voltage(result, input) {
    result.E_V = input.scope === 'core.A' ? 1.5 : 1.2;
    result.r_source_ohm = 100;
    result.RL_ohm = 1000;
    result.S_ohm_per_V = 5000;
    result.F_V = input.scope === 'core.A' ? input.F_V : 10;
    result.RV_ohm = result.S_ohm_per_V * result.F_V;
    result.Rp_ohm = result.RL_ohm * result.RV_ohm / (result.RL_ohm + result.RV_ohm);
    result.U_V = result.E_V * result.Rp_ohm / (result.r_source_ohm + result.Rp_ohm);
    result.I_source_A = (result.E_V - result.U_V) / result.r_source_ohm;
    result.I_load_A = result.U_V / result.RL_ohm;
    result.I_meter_A = result.U_V / result.RV_ohm;
    result.q_raw = result.U_V / result.F_V;
    result.q_valid = result.q_raw;
    result.dc_scale_value = 10 * result.q_raw;
    result.valid_reading_value = result.U_V;
    result.valid_reading_unit = 'V';
    result.dial_state = 'linear';
  }

  function resistance(result, input) {
    result.multiplier = 100;
    result.E_ohm_V = 1.5;
    result.R0_ohm = 2000;
    result.Rint_ohm = result.R0_ohm;
    result.I_fs_eq_A = result.E_ohm_V / result.R0_ohm;
    result.valid_reading_unit = 'Ω';
    if (input.scope === 'boundary.open') {
      result.I_test_A = 0;
      result.q_raw = 0;
      result.q_valid = 0;
      result.validity = 'boundary';
      result.reason_code = 'open';
      result.dial_state = 'infinity';
      return;
    }
    result.Rx_ohm = input.scope === 'core.B' ? input.Rx_ohm
      : input.scope === 'transfer.B' ? 3000 : 0;
    result.I_test_A = result.E_ohm_V / (result.R0_ohm + result.Rx_ohm);
    result.q_raw = result.R0_ohm / (result.R0_ohm + result.Rx_ohm);
    result.q_valid = result.q_raw;
    result.apparent_dial_ohm = 20 * (1 / result.q_raw - 1);
    result.apparent_reading_ohm = result.multiplier * result.apparent_dial_ohm;
    result.valid_reading_value = result.apparent_reading_ohm;
    result.dial_state = 'finite';
    if (input.scope === 'boundary.short') {
      result.validity = 'boundary';
      result.reason_code = 'short';
      result.dial_state = 'zero';
    }
  }

  function calibration(result, input) {
    const lowBattery = input.scope === 'calibration.low_battery';
    result.multiplier = input.multiplier;
    result.E_ohm_V = lowBattery ? 0.75 : 1.5;
    result.R0_ohm = 20 * result.multiplier;
    result.epsilon = result.multiplier === 10 ? 0.08 : 0.04;
    result.z = input.z_step / 100;
    result.Rint_ohm = result.R0_ohm * (1 + result.epsilon + result.z);
    result.Rx_ohm = input.connection === 'open' ? null : input.connection === 'short' ? 0 : 2000;
    result.I_test_A = input.connection === 'open' ? 0 : result.E_ohm_V / (result.Rint_ohm + result.Rx_ohm);
    result.I_fs_eq_A = 1.5 / result.R0_ohm;
    result.q_raw = result.I_test_A / result.I_fs_eq_A;
    if (result.q_raw > 0 && result.q_raw <= 1) {
      result.apparent_dial_ohm = 20 * (1 / result.q_raw - 1);
      result.apparent_reading_ohm = result.multiplier * result.apparent_dial_ohm;
    }
    result.dial_state = result.q_raw === 0 ? 'infinity'
      : result.q_raw > 1 ? 'mechanical-limit' : 'apparent';
    result.validity = lowBattery ? 'uncalibratable'
      : result.q_raw > 1 ? 'mechanical-limit' : 'apparent-only';
    result.reason_code = lowBattery ? 'low-battery' : 'uncertified-calibration';
  }

  function current(result) {
    result.E_V = 1.5;
    result.r_source_ohm = 100;
    result.RL_ohm = 1000;
    result.RA_ohm = 1;
    result.I_source_A = result.E_V / (result.r_source_ohm + result.RL_ohm + result.RA_ohm);
    result.I_load_A = result.I_source_A;
    result.I_meter_A = result.I_source_A;
    result.U_V = result.I_source_A * result.RL_ohm;
    result.U_RA_V = result.I_source_A * result.RA_ohm;
    result.U_r_V = result.I_source_A * result.r_source_ohm;
    result.valid_reading_value = result.I_source_A;
    result.valid_reading_unit = 'A';
    result.dial_state = 'none';
  }

  function model(request) {
    const input = validate(request);
    const result = {};
    for (const field of FIELDS) result[field] = null;
    result.schema_id = 'ch51.model.v2';
    result.model_id = `ch51.science.v2:${input.scope}`;
    result.scope = input.scope;
    result.validity = 'valid';
    switch (input.scope) {
      case 'core.A':
      case 'transfer.A':
        voltage(result, input);
        break;
      case 'core.B':
      case 'transfer.B':
      case 'boundary.open':
      case 'boundary.short':
        resistance(result, input);
        break;
      case 'calibration.nominal':
      case 'calibration.low_battery':
        calibration(result, input);
        break;
      case 'readonly.current':
        current(result);
        break;
      case 'hazard.ohm_live':
      case 'hazard.current_parallel':
        result.validity = 'unsupported';
        result.dial_state = 'unsupported';
        result.reason_code = input.scope === 'hazard.ohm_live'
          ? 'external-powered-ohms-unsupported' : 'source-parallel-current-unsupported';
        break;
    }
    if (result.q_raw !== null) {
      result.q_clip = Math.max(0, Math.min(1, result.q_raw));
      result.theta_deg = -150 + 120 * result.q_clip;
      const radians = result.theta_deg * Math.PI / 180;
      result.needle_x2 = 780 + 135 * Math.cos(radians);
      result.needle_y2 = 450 + 135 * Math.sin(radians);
    }
    return Object.freeze(result);
  }

  return Object.freeze({ model });
})();
/* CH51_KERNEL_END_v1 */

/* CH51_UI_CONTROLLER_v1 — append-only after the independently sealed kernel. */
(() => {
  'use strict';
  const GATES = ['prediction','conditions','trials','reconstruction_1','reconstruction_2','transfer','paper'];
  const SEQ = { A: [500,250,50,10,2.5,10], B: [200,500,1000,2000,4000,2000] };
  const $id = id => document.getElementById(id);
  const session = crypto.randomUUID();
  let runSeq = 1, attemptSeq = 0, eventSeq = 0, predictionSeq = 0;
  let context = null, active = null, priorNow = null, priorEligible = false;
  let runLatch = false, pauseReason = '尚未播放', localHelp = false, calCard = false;
  let viewModel = null, message = '', selected = null, studentBeat = 0;
  let previewScope = 'core.A', lastExport = null;
  const teacher = { preview: false, locked: false, hide_conclusions: false, chain_open: false };
  const dangerDraft = {kind:'hazard.ohm_live',reason:''};
  const trials = [], independent = [], errors = [], runs = [];
  const calibration = { state:'detached', scene:'nominal', multiplier:null, z_step:0,
    generation:1, dirty:false, token_id:null, context:null, connection:'open', events:[], registry:[] };
  const blank = key => ({ key, gates:Object.fromEntries(GATES.map(g => [g,false])),
    prediction:{id:null,direction:'',secondary:'',reason:'',effective_seconds:0},
    prediction_draft:{direction:'',secondary:'',reason:''}, reconstruction:[null,null],
    reconstruction_drafts:[{attempt_id:'',reason:''},{attempt_id:'',reason:''}],
    transfer_attempts:[], transfer_draft:{one:'',two:'',reason:''},
    reading_draft:{status:'not-recorded',value:'',note:''}, latestSummary:'',
    paper_received:false, continued:false });
  let sections = { A:blank('A'), B:blank('B') };
  const runId = () => session + '/r/' + runSeq;
  const coreKey = () => P.i === 1 ? 'A' : P.i === 4 ? 'B' : null;
  const currentRows = key => trials.filter(t => t.run_id === runId() && t.scope === 'core.'+key && t.record_state === 'complete');
  const gateName = key => GATES.find(g => !sections[key].gates[g]) || 'ready';
  const both = () => sections.A.continued && sections.B.continued;
  const nonblank = s => typeof s === 'string' && s.trim().length > 0;
  const finiteInput = s => nonblank(s) && Number.isFinite(Number(s));
  function detached(value) {
    const copy = JSON.parse(JSON.stringify(value));
    function freeze(v) { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; }
    return freeze(copy);
  }
  function mediaSnapshot() {
    const a = context?.audio;
    return { generation:context?.gen ?? null, beat_id:context?.id ?? null,
      src:context?.src ?? null, currentTime:Number.isFinite(a?.currentTime) ? a.currentTime : null,
      duration:Number.isFinite(a?.duration) ? a.duration : null, ended:!!a?.ended,
      proof:!!context?.proof, valid_start:!!context?.valid_start,
      error:context?.error ?? null };
  }
  function snapshot() {
    const ss = {};
    for (const key of ['A','B']) ss[key] = { ...sections[key], current_gate:gateName(key), trials:currentRows(key) };
    return detached({ version:'ch51.ui.v1', session_id:session, run_id:runId(), attempt_seq:attemptSeq,
      beat_index:P.i, beat_id:BEATS[P.i]?.id ?? null, mode:teacher.preview ? 'teacher-preview' : 'student',
      teacher, paused:!eligible(), pause_reason:pauseReason, sections:ss,
      gates:{count:Object.values(sections).reduce((n,s) => n+GATES.filter(g => s.gates[g]).length,0),total:14},
      trials, independent_attempts:independent, runs, calibration, media:mediaSnapshot(), view_model:viewModel,
      last_export:lastExport, error_log:errors, danger_draft:dangerDraft, original_first_attempts:SCORE,
      completed:false, causalVerified:false, completionVerified:false });
  }
  Object.defineProperty(globalThis,'Ch51UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function logError(action, reason, detail = null) {
    const row = {event_id:session+'/e/'+(++eventSeq),run_id:runId(),beat_id:BEATS[P.i]?.id,
      action,reason,detail};
    errors.push(row); message = reason; updateStatus(); return false;
  }
  function user(event) { return !!event?.isTrusted; }
  function stop(reason) {
    runLatch = false; priorNow = null; priorEligible = false; pauseReason = reason;
    updateStatus();
  }
  function helpOpen() { return localHelp || teacher.chain_open || !$id('help')?.hidden; }
  function eligible() {
    return !!(context?.proof && !teacher.preview && runLatch && P.playing &&
      !document.hidden && document.hasFocus() && !helpOpen() && !calCard);
  }
  function resume(event) {
    if (!user(event) || teacher.preview || !context?.proof || helpOpen() || document.hidden || !document.hasFocus()) return;
    runLatch = true; pauseReason = ''; priorNow = performance.now(); priorEligible = true;
    setPlaying(true); updateStatus();
  }
  function newRecord(scope, model, extra = {}) {
    return {session_id:session,run_id:runId(),attempt_id:session+'/a/'+(++attemptSeq),
      attempt_seq:attemptSeq,target_slot:null,completed_slot:null,scope,
      setting_name:null,setting_value:null,setting_unit:null,prediction_id:null,reason:'',calibration_id:null,
      record_state:'complete',observed_effective_s:0,wall_elapsed_s:0,model,
      student_reading:{status:'not-recorded',value:null,unit:null,note:''},...extra};
  }
  function cancelActive(reason) {
    if (!active) return;
    active.wall_elapsed_s = (performance.now()-active.started_monotonic_ms)/1000;
    active.record_state = 'incomplete'; active.incomplete_reason = reason;
    active.completed_slot = null; active = null; priorNow = null; priorEligible = false;
  }
  function calEvent(name, detail, accepted, reason = null) {
    const ev = {event_id:session+'/e/'+(++eventSeq),run_id:runId(),generation:calibration.generation,
      name,detail,accepted,reason,state:calibration.state};
    calibration.events.push(ev); return ev;
  }
  function invalidateCalibration(reason) {
    const token = calibration.registry.find(t => t.calibration_id === calibration.token_id);
    if (token) token.revoked = true;
    calibration.token_id = null; calibration.generation++; calibration.dirty = false;
    calibration.state = 'detached'; calibration.context = null; calibration.connection = 'open';
    if (!teacher.preview) calEvent(reason,null,true);
  }
  function verifiedToken(multiplier = null) {
    const t = calibration.registry.find(t => t.calibration_id === calibration.token_id);
    if (!t || t.revoked || t.session_id !== session || t.generation !== calibration.generation ||
      t.scene !== 'nominal' || calibration.scene !== 'nominal' || t.multiplier !== calibration.multiplier ||
      t.z_step !== calibration.z_step || (multiplier !== null && t.multiplier !== multiplier)) return null;
    const events = t.ordered_event_ids.map(id => calibration.events.find(e => e.event_id === id));
    return events.length === 4 && events.every(e => e?.accepted && e.generation === t.generation) &&
      events.map(e => e.name).join(',') === 'select_multiplier,short_probes,adjust_zero_step,confirm_zero' ? t : null;
  }
  function mainBReady() {
    return !!(verifiedToken(100) && calibration.state === 'measuring' && calibration.context === 'core.B');
  }
  function calModel(record = true) {
    if (!calibration.multiplier) { viewModel = null; draw(); return; }
    const model = Ch51Lab.model({scope:'calibration.'+calibration.scene,multiplier:calibration.multiplier,
      z_step:calibration.z_step,connection:calibration.connection});
    viewModel = model;
    if (record && !teacher.preview) independent.push(newRecord(model.scope,model,{reason:'独立校零操作',
      calibration_id:calibration.token_id,calibration_state:calibration.state,
      event_ref:calibration.events.at(-1)?.event_id ?? null}));
    draw();
  }
  function calibrationAction(name, detail, event) {
    if (!user(event) || teacher.preview) return;
    const c = calibration;
    let accepted = false, reason = null;
    if (name === 'scene_change') {
      invalidateCalibration('scene_change'); c.scene = detail; accepted = true;
    } else if (name === 'select_multiplier' && ['detached','range_selected','calibrated_open'].includes(c.state)) {
      const old = c.registry.find(t => t.calibration_id === c.token_id); if (old) old.revoked = true;
      c.token_id = null; c.generation++; c.multiplier = detail; c.state = 'range_selected';
      c.dirty = false; c.context = null; c.connection = 'open'; accepted = true;
    } else if (name === 'short_probes' && c.state === 'range_selected') {
      c.state = 'shorted_adjusting'; c.connection = 'short'; c.dirty = false; accepted = true;
    } else if (name === 'adjust_zero_step' && c.state === 'shorted_adjusting' && Number.isInteger(detail) &&
      detail >= -15 && detail <= 15 && detail !== c.z_step) {
      c.z_step = detail; c.dirty = true; accepted = true;
    } else if (name === 'confirm_zero' && c.state === 'shorted_adjusting') {
      const recent = c.events.filter(e => e.generation === c.generation && e.accepted);
      const selection = recent.find(e => e.name === 'select_multiplier');
      const short = recent.find(e => e.name === 'short_probes');
      const adjust = recent.findLast(e => e.name === 'adjust_zero_step');
      if (c.scene === 'nominal' && c.dirty && c.z_step === (c.multiplier === 10 ? -8 : -4) &&
        selection && short && adjust && c.events.indexOf(selection) < c.events.indexOf(short) && c.events.indexOf(short) < c.events.indexOf(adjust)) {
        c.state = 'calibrated_shorted'; accepted = true;
        const ev = calEvent(name,detail,true);
        const id = session+'/cal/'+c.generation+'/'+ev.event_id.split('/').at(-1);
        c.registry.push({calibration_id:id,session_id:session,generation:c.generation,multiplier:c.multiplier,
          z_step:c.z_step,scene:c.scene,ordered_event_ids:[selection.event_id,short.event_id,adjust.event_id,ev.event_id],revoked:false});
        c.token_id = id; message = '本代人工校零事件已记录；请分开表笔，再主动接入。';
        calModel(); render(); return;
      }
      reason = c.scene === 'low_battery' ? '低电池下不能校准；满偏限位不等于校准。' : '尚未完成本代换挡—短接—实际调钮—确认链，或旋钮未到欧姆零。';
    } else if (name === 'open_probes' && ['shorted_adjusting','calibrated_shorted'].includes(c.state)) {
      c.state = c.state === 'calibrated_shorted' ? 'calibrated_open' : 'range_selected';
      c.connection = 'open'; c.dirty = false; accepted = true;
    } else if (name === 'attach_fixture' && c.state === 'calibrated_open' && verifiedToken(detail === 'calibration' ? null : 100)) {
      c.state = 'measuring'; c.context = detail; c.connection = 'resistor'; accepted = true;
    } else if (name === 'detach_fixture' && c.state === 'measuring') {
      c.state = 'calibrated_open'; c.context = null; c.connection = 'open'; accepted = true;
    }
    calEvent(name,detail,accepted,reason || (accepted ? null : '当前状态不接受该操作；未自动改接线。'));
    if (!accepted) logError(name,reason || '当前状态不接受该操作；请按阶段操作。',detail);
    else message = '操作已记录：'+name;
    calModel();
    if(name==='adjust_zero_step'){
      const status=$id('ch51-cal-status'); if(status)status.textContent=c.state+' · z_step '+c.z_step+' · 无本代校零资格';
      const value=$id('ch51-cal-zero-value');if(value)value.textContent='旋钮格 '+c.z_step+'；模型epsilon和z由kernel派生。';
      updateStatus();
    }else render();
  }
  function startTrial(key, event) {
    if (!user(event) || teacher.preview || !context?.proof) return;
    const s = sections[key], rows = currentRows(key), n = rows.length;
    if (!s.gates.conditions || active || n >= 6 || selected !== SEQ[key][n]) return logError('trial-start','请选择当前固定序列要求的唯一参数值。');
    if (!eligible()) return logError('trial-start','当前暂停；请先显式恢复。');
    if (key === 'B' && !mainBReady()) return logError('trial-start','本代100倍校零与主动接入资格缺失；请在独立校零卡完成。');
    const model = Ch51Lab.model(key === 'A' ? {scope:'core.A',F_V:selected} : {scope:'core.B',Rx_ohm:selected});
    const now = performance.now();
    active = newRecord(model.scope,model,{target_slot:n+1,setting_name:key === 'A' ? 'F_V' : 'Rx_ohm',
      setting_value:selected,setting_unit:key === 'A' ? 'V' : 'Ω',prediction_id:s.prediction.id,
      reason:s.prediction.reason,calibration_id:key === 'B' ? calibration.token_id : null,
      record_state:'active',started_monotonic_ms:now,
      student_reading:{status:'not-recorded',value:null,unit:key === 'A' ? 'V' : 'Ω',note:''}});
    trials.push(active); viewModel = model; priorNow = performance.now(); priorEligible = eligible();
    s.reading_draft = {status:'not-recorded',value:'',note:''}; message = '正在观察；满4有效秒后仍须手动提交。';
    draw(); render();
  }
  function completeTrial(key,event) {
    if (!user(event) || teacher.preview || !active || active.scope !== 'core.'+key) return;
    if (!eligible() || active.observed_effective_s < 4 || (key === 'B' && !mainBReady())) return logError('trial-complete','尚不足4真实有效秒，或本代条件已失效。');
    const d = sections[key].reading_draft;
    let value = null;
    if (d.status === 'reliable') {
      if (!finiteInput(d.value) || Number(d.value) < 0) return logError('student-reading','可靠估读须是非负有限数；也可如实选无法可靠估读。');
      value = Number(d.value);
    } else if (d.status === 'unreliable' && !nonblank(d.note)) return logError('student-reading','无法可靠估读时，请保留原因。');
    active.student_reading = {status:d.status,value,unit:key === 'A' ? 'V' : 'Ω',note:d.note};
    active.wall_elapsed_s = (performance.now()-active.started_monotonic_ms)/1000;
    active.record_state = 'complete'; active.completed_slot = active.target_slot; active = null;
    sections[key].gates.trials = currentRows(key).length === 6;
    selected = SEQ[key][Math.min(currentRows(key).length,5)];
    message = '完整原记录已保留；估读不等于理解认证。'; draw(); render();
  }
  function checkTransfer(key,event) {
    if (!user(event) || teacher.preview || !context?.proof) return;
    const s = sections[key], d = s.transfer_draft;
    if (!s.gates.reconstruction_2) return;
    const model = Ch51Lab.model({scope:'transfer.'+key});
    const values = [d.one,d.two].map(v => finiteInput(v) ? Number(v) : null);
    const validation = [];
    if(values[0] === null) validation.push('first-number-required-finite');
    if(values[1] === null) validation.push('second-number-required-finite');
    if(!nonblank(d.reason)) validation.push('nonblank-reason-required');
    if(key === 'B' && !mainBReady()) validation.push('current-generation-calibration-required');
    const expected = key === 'A' ? [model.U_V,model.q_valid] : [model.q_valid,model.apparent_dial_ohm];
    // Fixed precision tolerance. Even invalid native submissions get their own immutable input trace.
    const matched = validation.length === 0 && values.every((v,i) =>
      Math.abs(v-expected[i]) <= Math.max(1e-6,Math.abs(expected[i])*0.001));
    if(!validation.length && !matched) validation.push('numeric-mismatch');
    const record = newRecord(model.scope,model,{reason:d.reason,
      calibration_id:key === 'B' ? calibration.token_id : null,
      input:{first_raw:d.one,second_raw:d.two,reason_raw:d.reason,values,
        units:key === 'A' ? ['V','1'] : ['1','Ω']},
      validation_errors:validation,numeric_match:matched,understanding_verified:false});
    s.transfer_attempts.push(record); independent.push(record);
    if (matched) s.gates.transfer = true;
    else logError('transfer-check','本次输入无效或数值不匹配；原输入、理由与验证原因全部保留。',
      {attempt_id:record.attempt_id,input:record.input,validation_errors:validation});
    message = matched ? '数值匹配；仅开放纸笔领取，不认证理解。' :
      '本次未开放门：'+validation.join('，')+'；所有原输入已保留。';
    render();
  }
  function newRun(event) {
    if (!user(event) || teacher.preview) return;
    cancelActive('reset'); invalidateCalibration('reset');
    runs.push({run_id:runId(),sections:detached(sections),reason:'reset'});
    runSeq++; sections = {A:blank('A'),B:blank('B')}; selected = null;
    viewModel = null; calCard = false; localHelp = false; stop('新run等待真实媒体');
    hideCover(); seek(0,true); refreshTeacher();
  }
  function csvCell(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return String(value);
    let s = String(value);
    if (/^[\t\r\n]/.test(s) || /^[\s]*[=+\-@]/.test(s)) s = "'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  const CSV = 'attempt_id,scope,completed_slot,setting_name,setting_value,setting_unit,E_V,r_source_ohm,RL_ohm,S_ohm_per_V,F_V,RV_ohm,Rp_ohm,U_V,I_source_A,I_load_A,I_meter_A,multiplier,E_ohm_V,R0_ohm,Rx_truth_ohm,I_test_A,I_fs_eq_A,q,theta_deg,dial_state,scale_value,reading_value,calibration_id,prediction_id,reason,student_reading_status,student_reading_value,student_reading_unit,student_reading_note,record_state,observed_effective_s,wall_elapsed_s,model_id'.split(',');
  function csvRow(t) {
    const m = t.model, a = t.scope === 'core.A', r = t.student_reading;
    return [t.attempt_id,m.scope,t.completed_slot,t.setting_name,t.setting_value,t.setting_unit,
      ...['E_V','r_source_ohm','RL_ohm','S_ohm_per_V','F_V','RV_ohm','Rp_ohm','U_V','I_source_A','I_load_A','I_meter_A'].map(k => a ? m[k] : null),
      ...['multiplier','E_ohm_V','R0_ohm','Rx_ohm','I_test_A','I_fs_eq_A'].map(k => a ? null : m[k]),
      m.q_valid,m.theta_deg,m.dial_state,a ? m.dc_scale_value : m.apparent_dial_ohm,m.valid_reading_value,
      a ? null : t.calibration_id,t.prediction_id,t.reason,r.status,r.value,r.unit,r.note,
      t.record_state,t.observed_effective_s,t.wall_elapsed_s,m.model_id];
  }
  function download(kind,event) {
    if (!user(event) || teacher.preview) return;
    const rows = [...currentRows('A'),...currentRows('B')];
    if (kind === 'csv' && rows.length !== 12) return logError('export','主CSV仅在当前run两组各6完整行后开放。');
    const filename = 'ch51-'+(kind === 'csv' ? 'main-12x39.csv' : 'session.json');
    lastExport = {kind,filename,run_id:runId(),rows:kind === 'csv' ? rows.length : null,
      columns:kind === 'csv' ? CSV.length : null,string_shield:'ASCII apostrophe before every dangerous text cell; JSON keeps original text'};
    const text = kind === 'csv' ? CSV.join(',')+'\r\n'+rows.map(t => csvRow(t).map(csvCell).join(',')).join('\r\n')+'\r\n' : JSON.stringify(snapshot(),null,2)+'\n';
    const url = URL.createObjectURL(new Blob([text],{type:kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'}));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000); updateStatus();
  }
  // Native DOM helpers: no learner text enters innerHTML.
  function el(tag,text,attrs = {},parent = null) {
    const e = document.createElement(tag); if (text !== null) e.textContent = text;
    for (const [k,v] of Object.entries(attrs)) { if (k in e) e[k] = v; else e.setAttribute(k,String(v)); }
    if (parent) parent.append(e); return e;
  }
  function button(parent,id,label,fn,disabled = false) {
    const b = el('button',label,{id,type:'button',disabled},parent); b.addEventListener('click',fn); return b;
  }
  function input(parent,id,label,value,oninput,type = 'text') {
    const l = el('label',label,{},parent), e = el(type === 'textarea' ? 'textarea' : 'input',null,{id},l);
    if (type !== 'textarea') e.type = type;
    e.value = value; e.addEventListener('input',event => oninput(e.value,event)); return e;
  }
  function select(parent,id,label,options,value,change) {
    const l = el('label',label,{},parent), e = el('select',null,{id},l);
    for (const [v,t] of options) el('option',t,{value:String(v)},e);
    e.value = String(value); e.addEventListener('change',event => change(e.value,event)); return e;
  }
  function checkbox(parent,id,label,checked,change) {
    const l = el('label',null,{className:'ch51-check'},parent), e = el('input',null,{id,type:'checkbox',checked},l);
    l.append(document.createTextNode(label)); e.addEventListener('change',event => change(e.checked,event)); return e;
  }
  function text(parent,value,cls = '') { return el('p',value,{className:cls},parent); }
  function openHelp(event) {
    if (!user(event)) return;
    stop('帮助暂停，关闭后须显式恢复'); localHelp = true; setPlaying(false); render();
  }
  function updateStatus() {
    const s = $id('ch51-gate-status');
    if (s) s.textContent = snapshotGateText();
    const m = $id('ch51-message'); if (m) m.textContent = message;
    const p = $id('ch51-pause-status'); if (p) p.textContent = eligible() ? '有效观察中' : '暂停：'+(pauseReason || '请显式恢复');
    const key = coreKey();
    if (key) {
      const section = sections[key], time = $id('ch51-effective-time');
      if (time) time.textContent = active ? active.observed_effective_s.toFixed(2)+' / 4 有效秒' :
        '预测 '+section.prediction.effective_seconds.toFixed(2)+' / 30 有效秒';
      const next = $id('ch51-prediction-continue'); if (next) next.disabled = !section.prediction.id || section.prediction.effective_seconds < 30 || !context?.proof || teacher.preview;
      const complete = $id('ch51-trial-complete'); if (complete) complete.disabled = !active || active.observed_effective_s < 4 || !eligible();
    }
  }
  function snapshotGateText() {
    const count = Object.values(sections).reduce((n,s) => n+GATES.filter(g => s.gates[g]).length,0);
    return count+'/14 过程条件；不代表理解/纸笔完成';
  }
  function gateBox(parent,name,title) {
    const box = el('section',null,{id:'ch51-gate-'+name,className:'ch51-gate'},parent);
    el('h3',title,{},box); return box;
  }
  function renderPrediction(root,key) {
    const s = sections[key], d = s.prediction.id ? s.prediction : s.prediction_draft;
    const box = gateBox(root,'prediction','1 · 先预测（至少30有效秒）');
    text(box,key === 'A' ? '只将F从500 V换到10 V，针往哪边？实际端压是否不变？' : '固定×100，只把Rx从2000 Ω换到4000 Ω：针往哪边？q恰好减半吗？');
    const a = select(box,'ch51-prediction-direction','针位判断',[['','请选择'],['left','向左'],['right','向右'],['same','不变'],['uncertain','不确定']],d.direction,v => {s.prediction_draft.direction=v;});
    const b = select(box,'ch51-prediction-secondary',key === 'A' ? '实际端压是否不变' : 'q是否恰减半',[['','请选择'],['yes','是'],['no','否'],['uncertain','不确定']],d.secondary,v => {s.prediction_draft.secondary=v;});
    const c = input(box,'ch51-prediction-reason','理由（保留原文）',d.reason,v => {s.prediction_draft.reason=v;},'textarea');
    for (const e of [a,b,c]) e.disabled = !!s.prediction.id;
    button(box,'ch51-prediction-save','保存首次预测',event => {
      if (!user(event) || teacher.preview || s.prediction.id) return;
      const d = s.prediction_draft;
      if (!d.direction || !d.secondary || !nonblank(d.reason)) return logError('prediction','请填两个判断和理由。');
      Object.assign(s.prediction,{id:session+'/p/'+(++predictionSeq),direction:d.direction,secondary:d.secondary,reason:d.reason});
      message = '首次判断与理由已锁定；有效思考时间继续累计。'; render();
    },!!s.prediction.id);
    button(box,'ch51-prediction-continue','时间足够，进入条件',event => {
      if (!user(event) || teacher.preview || !s.prediction.id || s.prediction.effective_seconds < 30 || !eligible()) return;
      s.gates.prediction = true; render(); draw();
    });
  }
  function renderConditions(root,key) {
    const s = sections[key], box = gateBox(root,'conditions','2 · 确认固定条件');
    text(box,key === 'A' ? 'E=1.5 V，r=100 Ω，RL=1000 Ω，S=5000 Ω/V；并联节点、极性固定，仅F变化。' : '隔离、断外源及残余储能；主B固定×100、额定1.5 V、R0=2000 Ω，只换参比Rx。需本代手动校零并主动接入。');
    if (key === 'B') button(box,'ch51-cal-open-card','打开独立校零卡',event => {
      if (!user(event)) return; stop('校零卡暂停主计时'); calCard=true; render(); calModel(false);
    });
    let checked = false;
    checkbox(box,'ch51-condition-check','我确认上述本地模型条件（不是实机安全授权）',false,v => {checked=v;});
    button(box,'ch51-conditions-confirm','确认条件',event => {
      if (!user(event) || teacher.preview || !checked) return logError('conditions','请主动确认固定条件。');
      if (key === 'B' && !mainBReady()) return logError('conditions','请在独立校零卡完成本代×100手动校零、分开表笔并主动接入主B。');
      s.gates.conditions=true; selected=SEQ[key][Math.min(currentRows(key).length,5)];
      viewModel=Ch51Lab.model(key === 'A' ? {scope:'core.A',F_V:selected} : {scope:'core.B',Rx_ohm:selected});
      message='仅以下固定六次可进入主记录。'; draw(); render();
    });
  }
  function renderTrials(root,key) {
    const s=sections[key], rows=currentRows(key), box=gateBox(root,'trials','3 · 六次手动观察');
    text(box,'固定顺序：'+SEQ[key].join(' → ')+(key === 'A' ? ' V' : ' Ω')+'；重复也保留。');
    text(box,rows.length < 6 ? '待做slot '+(rows.length+1)+'：'+SEQ[key][rows.length] : '六个完整slot已记录。');
    const param = select(box,'ch51-parameter',key === 'A' ? '唯一参数 F / V' : '唯一参数 Rx / Ω',
      [...new Set(SEQ[key])].map(n => [n,String(n)]),selected,v => {
        if (teacher.locked || active) return;
        selected=Number(v); viewModel=Ch51Lab.model(key === 'A' ? {scope:'core.A',F_V:selected} : {scope:'core.B',Rx_ohm:selected}); draw();
      });
    param.disabled=teacher.locked || !!active;
    button(box,'ch51-trial-start','开始本次观察',event => startTrial(key,event),!!active || rows.length===6);
    button(box,'ch51-trial-cancel','取消并保留不完整ID',event => {
      if (!user(event)) return; cancelActive('cancel'); invalidateCalibration('cancel'); message='不完整尝试已保留，新尝试会分配新ID；取消已撤销本代校零资格。'; render();
    },!active);
    const d=s.reading_draft;
    select(box,'ch51-reading-status','人工估读状态',[['not-recorded','未记录'],['reliable','可可靠估读'],['unreliable','无法可靠估读']],d.status,v=>{d.status=v;});
    const value=input(box,'ch51-reading-value','手抄估读 / '+(key==='A'?'V':'Ω'),d.value,v=>{d.value=v;},'number'); value.min='0'; value.step='any';
    input(box,'ch51-reading-note','估读备注（无法可靠读时必填）',d.note,v=>{d.note=v;},'textarea');
    button(box,'ch51-trial-complete','满4秒后手动完成本次',event=>completeTrial(key,event));
    const details=el('details',null,{},box);el('summary','完整原记录 '+rows.length+'/6',{},details);
    const table=el('table',null,{},details),head=el('tr',null,{},table);
    ['slot / attempt','设置','q / 1','模型读数','手抄状态'].forEach(t=>el('th',t,{},head));
    rows.forEach(t=>{const tr=el('tr',null,{},table);[t.completed_slot+' / '+t.attempt_id,t.setting_value,t.model.q_valid,
      t.model.valid_reading_value+' '+t.model.valid_reading_unit,t.student_reading.status].forEach(v=>el('td',String(v),{},tr));});
    if(key==='B') button(box,'ch51-cal-open-card','校零卡 / 本代资格',event=>{
      if(!user(event))return;cancelActive('calibration-card');stop('校零卡暂停');calCard=true;render();calModel(false);
    });
  }
  function renderReconstruction(root,key,index) {
    const s=sections[key], d=s.reconstruction_drafts[index], box=gateBox(root,'reconstruction_'+(index+1),'4'+(index?'b':'a')+' · 独立证据重构');
    text(box,'引用本核本run的一条完整原attempt，写明观察、原预测与修正；两份必须引用不同ID。');
    select(box,'ch51-reconstruction-'+(index+1)+'-id','原完整attempt ID',[['','请选择'],...currentRows(key).map(t=>[t.attempt_id,'slot '+t.completed_slot+' · '+t.attempt_id])],d.attempt_id,v=>{d.attempt_id=v;});
    input(box,'ch51-reconstruction-'+(index+1)+'-reason','独立留痕',d.reason,v=>{d.reason=v;},'textarea');
    button(box,'ch51-reconstruction-'+(index+1)+'-save','保存这份重构',event=>{
      if(!user(event)||teacher.preview)return;
      if(!currentRows(key).some(t=>t.attempt_id===d.attempt_id)||!nonblank(d.reason)||
        (index===1 && s.reconstruction[0]?.attempt_id===d.attempt_id))return logError('reconstruction','须引用两个不同的原完整ID，各自保留书面理由。');
      s.reconstruction[index]={attempt_id:d.attempt_id,reason:d.reason};s.gates['reconstruction_'+(index+1)]=true;render();
    });
  }
  function renderTransfer(root,key) {
    const s=sections[key],d=s.transfer_draft,box=gateBox(root,'transfer','5 · 新条件迁移（两数值 + 理由）');
    text(box,key==='A'?'新条件：E=1.2 V，F=10 V；r、RL、S不变。求实际端压U和q。':'新条件：×100已校准，R0=2000 Ω，Rx=3000 Ω。求q与基础Ω盘值（未乘倍率）。');
    const a=input(box,'ch51-transfer-1',key==='A'?'U / V':'q / 1',d.one,v=>{d.one=v;},'number');a.step='any';
    const b=input(box,'ch51-transfer-2',key==='A'?'q / 1':'基础盘值 / Ω',d.two,v=>{d.two=v;},'number');b.step='any';
    input(box,'ch51-transfer-reason','列式和理由（原文保留）',d.reason,v=>{d.reason=v;},'textarea');
    text(box,'数值容差：相对0.1%或绝对10⁻⁶，取较大；只核数字，不认证理解。');
    button(box,'ch51-transfer-check','提交本次迁移，保留所有尝试',event=>checkTransfer(key,event));
    text(box,'已保留 '+s.transfer_attempts.length+' 次迁移尝试。');
  }
  function renderPaper(root,key) {
    const s=sections[key],box=gateBox(root,'paper','6 · 领取10分钟纸笔');
    text(box,'基础6分钟 + 提升4分钟；领取不是写完。请在纸上画接法、列式、引用记录。');
    el('a','打开本核纸笔任务',{href:'paper.html#'+key,target:'_blank',rel:'noopener'},box);
    el('a','打开可打印手填表',{href:'handfill.html#'+key,target:'_blank',rel:'noopener'},box);
    button(box,'ch51-paper-receive','我已领取本核10分钟纸笔',event=>{
      if(!user(event)||teacher.preview)return;s.paper_received=true;s.gates.paper=true;render();
    });
  }
  function renderCore(root,key) {
    const s=sections[key];
    if(calCard){ renderCalibration(root);return; }
    const current=gateName(key);
    if(current==='prediction')renderPrediction(root,key);
    else if(current==='conditions')renderConditions(root,key);
    else {
      // Completed gates remain visible as short labels, not editable replacements.
      text(root,'首次预测：'+s.prediction.reason,'ch51-original');
      if(current==='trials')renderTrials(root,key);
      else if(current==='reconstruction_1'||current==='reconstruction_2')renderReconstruction(root,key,current.endsWith('1')?0:1);
      else if(current==='transfer')renderTransfer(root,key);
      else if(current==='paper')renderPaper(root,key);
      else {
        text(root,'本核7项过程条件已留痕；纸笔尚待教师核验。');
        input(root,'ch51-latest-summary','最新总结（另存JSON，不覆盖首次理由）',s.latestSummary,v=>{s.latestSummary=v;},'textarea');
        button(root,'ch51-continue',s.continued?'继续回看':'显式继续下一拍',event=>{
          if(!user(event)||teacher.preview||!context?.proof)return;
          s.continued=true;context.done();
        });
      }
    }
  }
  function renderCalibration(root) {
    const c=calibration, box=el('section',null,{className:'ch51-cal-card'},root);
    el('h3','独立校零卡 · 不混主六次',{},box);
    text(box,'机械零：无输入基准；欧姆零：短接时基准。先脱离→选倍率→短接→实际调钮→确认→分开→主动接入。');
    select(box,'ch51-cal-scene','电池情景',[['nominal','额定电池 1.5 V'],['low_battery','低电池 0.75 V']],c.scene,(v,e)=>calibrationAction('scene_change',v,e));
    const range=select(box,'ch51-cal-range','选择倍率（保留旧旋钮值）',[['','请选择'],[10,'×10'],[100,'×100']],c.multiplier??'',(v,e)=>{if(v)calibrationAction('select_multiplier',Number(v),e);});
    range.disabled=!['detached','range_selected','calibrated_open'].includes(c.state);
    button(box,'ch51-cal-reselect','重新选择当前倍率',e=>{if(c.multiplier)calibrationAction('select_multiplier',c.multiplier,e);},!c.multiplier||range.disabled);
    button(box,'ch51-cal-short','短接表笔',e=>calibrationAction('short_probes',null,e),c.state!=='range_selected');
    const zero=input(box,'ch51-cal-zero','欧姆调零旋钮 z_step（整数）',String(c.z_step),(v,e)=>calibrationAction('adjust_zero_step',Number(v),e),'range');
    zero.min='-15';zero.max='15';zero.step='1';zero.value=String(c.z_step);zero.disabled=c.state!=='shorted_adjusting';
    el('p','旋钮格 '+c.z_step+'；模型epsilon和z由kernel派生，非自由科学参数。',{id:'ch51-cal-zero-value'},box);
    button(box,'ch51-cal-confirm','确认本次人工调零',e=>calibrationAction('confirm_zero',null,e),c.state!=='shorted_adjusting');
    button(box,'ch51-cal-open','分开表笔',e=>calibrationAction('open_probes',null,e),!['shorted_adjusting','calibrated_shorted'].includes(c.state));
    button(box,'ch51-cal-attach','接入校零卡2000 Ω参比',e=>calibrationAction('attach_fixture','calibration',e),c.state!=='calibrated_open');
    button(box,'ch51-cal-detach','脱离被测物',e=>calibrationAction('detach_fixture',null,e),c.state!=='measuring');
    button(box,'ch51-cal-use-core','主动接入主B / 迁移B',e=>calibrationAction('attach_fixture','core.B',e),c.state!=='calibrated_open'||coreKey()!=='B');
    text(box,c.state+' · gen '+c.generation+' · '+(verifiedToken()?'本代事件链有效':'无本代校零资格'),'');
    el('output',c.token_id??'无token',{id:'ch51-cal-status'},box);
    button(box,'ch51-cal-close-card','关闭校零卡（不自动恢复）',e=>{
      if(!user(e))return;calCard=false;stop('校零卡已关闭，请显式恢复');
      const key=coreKey();viewModel=key&&sections[key].gates.conditions?Ch51Lab.model(key==='A'?{scope:'core.A',F_V:selected??500}:{scope:'core.B',Rx_ohm:selected??200}):null;
      render();draw();
    });
  }
  function boundary(kind,event) {
    if(!user(event)||teacher.preview)return;
    if(!verifiedToken(100)||!['calibrated_open','measuring'].includes(calibration.state))return logError('boundary','边界卡需要本代100倍校零，先脱离参比后主动选择。');
    if(calibration.state==='measuring'&&calibration.context!=='boundary')return logError('boundary','先主动脱离被测物；不自动改接线。');
    calibration.state='measuring';calibration.context='boundary';calibration.connection=kind==='open'?'open':'short';
    calEvent('attach_fixture','boundary.'+kind,true);
    const model=Ch51Lab.model({scope:'boundary.'+kind});viewModel=model;
    independent.push(newRecord(model.scope,model,{calibration_id:calibration.token_id,reason:'独立边界；不混主CSV'}));
    draw();render();
  }
  function renderIndependent(root) {
    if(calCard){renderCalibration(root);return;}
    button(root,'ch51-cal-open-card','独立换挡 / 校零 / 电池卡',e=>{
      if(!user(e))return;stop('独立卡暂停');calCard=true;render();calModel(false);
    });
    button(root,'ch51-boundary-open','独立边界：开路',e=>boundary('open',e));
    button(root,'ch51-boundary-short','独立边界：短接',e=>boundary('short',e));
    const draft=dangerDraft;
    select(root,'ch51-danger-kind','只在模拟中选择危险状态',[['hazard.ohm_live','欧姆挡接带电对象'],['hazard.current_parallel','电流挡并源']],draft.kind,v=>{draft.kind=v;});
    input(root,'ch51-danger-reason','判断后果/处置理由（不实接）',draft.reason,v=>{draft.reason=v;},'textarea');
    button(root,'ch51-danger-try','记录危险选择（禁止实做）',e=>{
      if(!user(e)||teacher.preview)return;
      if(!nonblank(draft.reason))return logError('hazard','请写理由；只允许在模型里留痕。');
      const model=Ch51Lab.model({scope:draft.kind});viewModel=model;
      independent.push(newRecord(model.scope,model,{reason:draft.reason,selected_state:draft.kind,live_action_authorized:false}));
      message='unsupported：保留危险选择和理由，不输出虚构电流或损坏结果；禁止实机试错。';draw();render();
    });
  }
  function renderPreview(root) {
    text(root,'教师预览隔离：不写学生门、尝试、token、题目分布。不是实机安全权限。');
    select(root,'ch51-preview-scope','只读预览scope',[['core.A','电压模型'],['core.B','电阻模型'],['readonly.current','独立电流示意']],previewScope,v=>{previewScope=v;selected=null;render();previewModel();});
    if(previewScope!=='readonly.current') {
      const key=previewScope==='core.A'?'A':'B'; if(!SEQ[key].includes(selected))selected=SEQ[key][0];
      select(root,'ch51-parameter',key==='A'?'F / V':'Rx / Ω',[...new Set(SEQ[key])].map(v=>[v,String(v)]),selected,v=>{selected=Number(v);previewModel();});
    }
  }
  function previewModel() {
    viewModel=Ch51Lab.model(previewScope==='readonly.current'?{scope:previewScope}:previewScope==='core.A'?{scope:previewScope,F_V:selected??500}:{scope:previewScope,Rx_ohm:selected??200});draw();
  }
  function render() {
    if(!context)return;
    $id('ch51-lab')?.remove();
    const root=el('div',null,{id:'ch51-lab',className:'ch51-sidebar'},$id('ui'));
    el('h2',teacher.preview?'教师隔离预览':'本地交互实验',{},root);
    el('p',teacher.preview?'teacher-preview':'student',{id:'ch51-mode'},root);
    el('p',snapshotGateText(),{id:'ch51-gate-status'},root);
    el('p','',{id:'ch51-message',role:'status'},root);
    el('p','',{id:'ch51-pause-status'},root);
    if(teacher.preview)renderPreview(root);
    else if(!context.proof){
      text(root,'请用底栏播放本拍原生旁白。仅当前真实源ended后开放；拖到尾、预载或失败不算。');
      button(root,'ch51-media-replay','从0重播当前源',replay);
    }else{
      const key=coreKey();
      if(key){
        el('output','',{id:'ch51-effective-time'},root);renderCore(root,key);
        if(key==='B' && sections.B.gates.prediction && !calCard && !$id('ch51-cal-open-card')){
          button(root,'ch51-cal-open-card','独立校零卡 / 重新取得本代资格',e=>{
            if(!user(e))return;cancelActive('calibration-card');stop('校零卡暂停');calCard=true;render();calModel(false);
          });
        }
      }
      else if(P.i===11){
        text(root,'十四项只是过程统计；不自动认定教学完成、授分或授等级。');
        text(root,'当前完整主行：A '+currentRows('A').length+'/6，B '+currentRows('B').length+'/6。');
      }else if(!context.quiz_started){
        if(P.i===2)text(root,'独立current：成表RA=1 Ω已计入，不再串一个RA；图为闭合稳态，实机换接先断电。');
        if(P.i>=6){
          text(root,'有OFF优先按说明关闭；无OFF遵从该仪器说明，AC最高挡不是通用安全保证。');
          if(P.i===6)renderIndependent(root);
        }
        button(root,'ch51-continue','继续下一拍',e=>{if(user(e)&&context?.proof)context.done();});
      }
      button(root,'ch51-resume','显式恢复有效观察',resume);
      button(root,'ch51-media-replay','从0重播当前源',replay);
    }
    if(!teacher.preview){
      button(root,'ch51-main-export','导出当前run主12×39 CSV',e=>download('csv',e),currentRows('A').length!==6||currentRows('B').length!==6);
      button(root,'ch51-json-export','导出全部本机原始JSON',e=>download('json',e));
      button(root,'ch51-reset','新run（保留旧ID与错误）',newRun);
    }
    button(root,'ch51-local-help','本课帮助（暂停）',openHelp);
    if(localHelp){
      text(root,'有效秒只计前台、焦点、真实媒体资格且显式运行的片段。关帮助后请恢复。真值不是估读；无效不是零。');
      button(root,'ch51-local-help-close','关闭帮助，不自动恢复',e=>{if(!user(e))return;localHelp=false;stop('帮助已关闭，请显式恢复');render();});
    }
    if(teacher.chain_open){
      const p=el('pre',null,{id:'ch51-local-chain'},root);
      p.textContent=JSON.stringify({scope:'本机本会话，非全班',questions:SCORE,
        predictions:{A:sections.A.prediction,B:sections.B.prediction},reconstructions:{A:sections.A.reconstruction,B:sections.B.reconstruction},
        errors,distribution:{complete:trials.filter(t=>t.record_state==='complete').length,incomplete:trials.filter(t=>t.record_state==='incomplete').length,
          transfer_match:independent.filter(t=>t.numeric_match===true).length,transfer_mismatch:independent.filter(t=>t.numeric_match===false).length}},null,2);
    }
    updateStatus();
  }
  function refreshTeacher() {
    let bar=$id('ch51-teacher-tools');
    if(!bar)bar=el('div',null,{id:'ch51-teacher-tools'},$id('frame'));
    bar.replaceChildren();
    checkbox(bar,'ch51-teacher-preview','教师预览（隔离）',teacher.preview,(v,e)=>{
      if(!user(e))return;
      cancelActive('teacher-preview');invalidateCalibration('leave');stop('切换教师预览');
      if(v)studentBeat=P.i;
      teacher.preview=v;calCard=false;localHelp=false;viewModel=null;selected=null;
      seek(v?P.i:studentBeat,false);refreshTeacher();
    });
    checkbox(bar,'ch51-teacher-lock','锁主参数',teacher.locked,(v,e)=>{if(user(e)){teacher.locked=v;render();}});
    checkbox(bar,'ch51-teacher-hide-conclusions','藏结论/答案',teacher.hide_conclusions,(v,e)=>{
      if(!user(e))return;teacher.hide_conclusions=v;$id('frame').classList.toggle('ch51-hide-conclusions',v);draw();render();
    });
    button(bar,'ch51-teacher-chain',teacher.chain_open?'关闭本机问题链':'本机问题链 / 分布',e=>{
      if(!user(e))return;stop('问题链暂停，关闭后显式恢复');teacher.chain_open=!teacher.chain_open;render();
    });
  }
  // Science drawing maps only kernel outputs. No physical calculation is duplicated here.
  const NS='http://www.w3.org/2000/svg', ink='#253945', blue='#236b91', red='#b74337', faint='#9aabae';
  function svg(tag,attrs,parent) {
    const e=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));parent.append(e);return e;
  }
  function label(parent,id,value,x,y,size=22,anchor='start',fill=ink) {
    const e=svg('text',{id,x,y,'font-size':size,'text-anchor':anchor,fill},parent);e.textContent=value;return e;
  }
  function pathLine(p,id,d,color=ink) {return svg('path',{id,d,fill:'none',stroke:color,'stroke-width':3},p);}
  function straight(p,id,x1,y1,x2,y2,color=ink,width=3){return svg('line',{id,x1,y1,x2,y2,stroke:color,'stroke-width':width},p);}
  function rect(p,id,x,y,w,h){return svg('rect',{id,x,y,width:w,height:h,fill:'#fffaf0',stroke:ink,'stroke-width':3},p);}
  function circle(p,id,cx,cy,r,fill='#fffaf0'){return svg('circle',{id,cx,cy,r,fill,stroke:ink,'stroke-width':3},p);}
  const fmt=v=>v===null?'不适用 / 无有效值':typeof v==='number'?String(Number(v.toPrecision(7))):String(v);
  function base(index = P.i) {
    scene.replaceChildren();
    svg('rect',{x:35,y:35,width:1530,height:825,rx:20,fill:'#fffdf7',stroke:'#d5d7cf','stroke-width':2},scene);
    label(scene,'ch51-scene-title',BEATS[index]?.title || '多用电表',85,100,34);
    label(scene,'ch51-scene-subtitle','课堂45分钟（含探究与20分钟纸笔）；媒体时长另计 · 本机模型不授实机安全权限',85,145,19,'start','#657476');
  }
  function passiveBeat(index, m = null) {
    base(index);
    const id=BEATS[index].id;
    function row(mark,txt,y,size=29,color=ink) {
      const e=label(scene,'ch51-passive-'+id+'-'+mark,txt,110,y,size,'start',color);
      const time=TIMINGS[id].marks[mark] ?? 0;
      if(m) { e.setAttribute('opacity','0');prog(q=>e.setAttribute('opacity',String(q)),m(mark),.25); }
      else e.setAttribute('opacity',String((context?.proof || P.t >= time) ? 1 : 0));
      return e;
    }
    if(index===0){
      row('title','同一表盘，换挡后：针位和读数还是一回事吗？',285,38);
      label(scene,'ch51-passive-intro-a','A · 只改电压量程 F，电源与接法固定',110,410,30);
      label(scene,'ch51-passive-intro-b','B · 只改参比电阻 Rx，倍率与电池固定',110,480,30);
      label(scene,'ch51-passive-intro-paper','先押判断 → 手动观察 → 引原记录重构 → 迁移 → 各10分钟纸笔',110,590,26);
      label(scene,'ch51-passive-intro-safety','只在确定性模型中探究；实机必须服从仪器说明与教师安全指导。',110,705,24,'start',red);
    } else if(index===1){
      row('go','固定 E=1.5 V / r=100 Ω / RL=1000 Ω / S=5000 Ω/V',285,30);
      label(scene,'ch51-passive-voltage-topology','表笔始终跨接同一对端点；红高、黑低；唯一变量 F / V',110,385,29);
      row('force','F：500 V → 10 V。针往哪边？实际端压是否不变？',500,32,blue);
      label(scene,'ch51-passive-voltage-no-answer','先存预测与原始理由；真实旁白结束后再进30有效秒预测。',110,620,26);
    } else if(index===2){
      const model=Ch51Lab.model({scope:'readonly.current'});
      const g=svg('g',{id:'ch51-passive-current-circuit'},scene);drawCurrent(g,model);readouts(g,model);
      if(m){g.setAttribute('opacity','0');prog(q=>g.setAttribute('opacity',String(q)),m('go'),.25);}
      row('combine','低内阻表跨有电势差两点可能形成低阻旁路；禁止实接试错。',690,26,red);
      label(scene,'ch51-passive-current-isolated','换接前先断电；此图是固定闭合串联成表模型，不进入A的六条主数据。',110,750,24);
    } else if(index===4){
      row('go','固定 ×100 / EΩ=1.5 V / R0=2000 Ω；仅改变参比 Rx',285,30);
      label(scene,'ch51-passive-resistance-condition','已隔离、断外源及残余储能；模型有效值还需本代人工校零。',110,385,28);
      row('force','Rx：2000 Ω → 4000 Ω。针往哪边？q恰好减半吗？',500,32,blue);
      label(scene,'ch51-passive-resistance-no-answer','先留下判断，不预揭针向、刻度关系或模型结果。',110,620,26);
    } else if(index===6){
      row('go','脱离被测物 → 选倍率 → 短接 → 手调 → 确认 → 分开 → 主动接入',285,26);
      label(scene,'ch51-passive-safety-two-zero','机械零：无输入基准；欧姆零：两笔短接基准。不是同一操作。',110,405,29);
      row('combine','短接调不到欧姆零：先检查电池与仪器，不硬填“Rx=∞”。',520,29,red);
      label(scene,'ch51-passive-safety-off','有OFF优先按说明关闭；无OFF按具体说明，AC最高不是通用安全保证。',110,640,25);
    } else if(index===7){
      V23.workedRows(LESSON23).forEach(([mark, text], i) => row(mark, text, 280 + 110 * i));
      label(scene,'ch51-passive-method-reading','模型真值与手抄估读分开；无法可靠估读也如实写明。',110,735,25);
    } else if(index===8 || index===9){
      const review=index===8;
      const rows=review?[
        '① 直流挡针位结合满量程；换量程可能改变加载。',
        '② 电压看两端节点；电流看串入支路，不照搬同图。',
        '③ 欧姆盘左∞右0，非均匀；基础盘值再乘倍率。',
        '④ 换倍率重做短接调零；开路、短接、未校准不同。'
      ]:[
        '① 针更靠右不等于实际电压必然更大；看量程与电路。',
        '② 固定倍率，阻值与偏转分数不是正比关系。',
        '③ 满足隔离、断电与本代校准，才谈有效测阻。',
        '④ 导出记录 → 各10分钟纸笔 → 请教师核验论证。'
      ];
      if(both()&&!teacher.hide_conclusions)rows.forEach((txt,j)=>row((review?'r':'w')+(j+1),txt,280+110*j,29));
      else label(scene,'ch51-passive-conclusion-lock','两核显式继续后才开放结论；教师可隐藏展示，不授实机权限。',110,330,28);
    } else if(index===3 || index===5 || index===10){
      label(scene,'ch51-passive-question-wait',index===10?'五道原练习，原对象和首次错误保留。':LESSON23.beats[index].question.prompt,110,300,29);
      label(scene,'ch51-passive-question-note','先听完本拍真实原音，再回答。条件澄清附在题外，不改原题。',110,420,25);
    } else if(index===11){
      label(scene,'ch51-passive-finish-process','14项过程条件、数值匹配与停留时长，都不认证理解。',110,295,32);
      label(scene,'ch51-passive-finish-paper','把原预测、原记录和修正解释放一起；纸笔由教师另核。',110,415,29);
      label(scene,'ch51-passive-finish-flags','这里只提供记录与导出，不自动授分、授级或认定教学完成。',110,535,28);
    }
  }
  function drawSource(p,prefix,model,voltage) {
    const a=prefix==='ch51-a-';
    circle(p,prefix+'source',120,390,30);label(p,prefix+'source-label',voltage,120,215,19,'middle');
    label(p,prefix+'polarity-plus','+',120,378,20,'middle',red);label(p,prefix+'polarity-minus','−',120,411,20,'middle',blue);
    rect(p,prefix+(a||prefix==='ch51-current-'?'r-source':'rint'),108,280,24,50);
    const rr=model.r_source_ohm??model.Rint_ohm??model.R0_ohm;
    label(p,prefix+'r-label',(model.r_source_ohm!==null?'r=':model.scope.startsWith('calibration.')?'Rint=':'R0=')+fmt(rr)+' Ω',148,310,17);
    pathLine(p,prefix+'wire-source-top',a?'M120 280V240H270':'M120 280V240');
    pathLine(p,prefix+'wire-source-mid','M120 330V360');
    pathLine(p,prefix+'wire-source-bottom',a?'M120 420V550H270':'M120 420V550');
  }
  function drawA(p,m) {
    drawSource(p,'ch51-a-',m,'E='+fmt(m.E_V)+' V');
    rect(p,'ch51-a-rload',258,350,24,90);label(p,'ch51-a-load-label','RL=1000 Ω',294,485,18);
    straight(p,'ch51-a-wire-load-top',270,240,270,350);straight(p,'ch51-a-wire-load-bottom',270,440,270,550);
    circle(p,'ch51-a-meter-rv',420,395,40);label(p,'ch51-a-v-symbol','V',420,391,26,'middle');label(p,'ch51-a-rv-symbol','RV',420,413,17,'middle');
    pathLine(p,'ch51-a-lead-red','M270 240H420V355',red);pathLine(p,'ch51-a-lead-black','M270 550H420V435',blue);
    circle(p,'ch51-a-node-high',270,240,4,ink);circle(p,'ch51-a-node-low',270,550,4,ink);
  }
  function drawB(p,m) {
    drawSource(p,'ch51-b-',m,'EΩ='+fmt(m.E_ohm_V)+' V');
    const open=m.dial_state==='infinity', short=m.Rx_ohm===0;
    pathLine(p,'ch51-b-lead-top',open?'M120 240H420V370':'M120 240H420V350',red);
    pathLine(p,'ch51-b-lead-bottom',open?'M120 550H420V420':'M120 550H420V440',blue);
    circle(p,'ch51-b-node-high',420,240,4,ink);circle(p,'ch51-b-node-low',420,550,4,ink);
    if(open){circle(p,'ch51-b-open-top',420,370,3);circle(p,'ch51-b-open-bottom',420,420,3);}
    else if(short)straight(p,'ch51-b-short',420,350,420,440);
    else{rect(p,'ch51-b-rx',408,350,24,90);label(p,'ch51-b-rx-label','Rx='+fmt(m.Rx_ohm)+' Ω',446,396,18);}
  }
  function drawCurrent(p,m) {
    drawSource(p,'ch51-current-',m,'E='+fmt(m.E_V)+' V');
    pathLine(p,'ch51-current-wire-top-left','M120 240H310');
    circle(p,'ch51-current-ammeter',340,240,30);label(p,'ch51-current-a-symbol','A',340,239,22,'middle');label(p,'ch51-current-ra-label','RA=1Ω',340,256,12,'middle');
    pathLine(p,'ch51-current-wire-top-right','M370 240H440V350');rect(p,'ch51-current-rload',428,350,24,90);
    pathLine(p,'ch51-current-wire-bottom','M440 440V550H120');label(p,'ch51-current-load-label','RL=1000 Ω',470,400,18);
    label(p,'ch51-current-no-needle','独立只读闭路 · 无针位模型',660,520,27);
  }
  function dial(p,m) {
    circle(p,'ch51-meter-dial',780,450,160);
    const a=m.F_V!==null;
    const ticks=a?Array.from({length:11},(_,j)=>[j/10,String(j),String(j)]):[[0,'inf','∞'],[1/6,'100','100'],[2/7,'50','50'],[.5,'20','20'],[2/3,'10','10'],[.8,'5','5'],[1,'0','0']];
    for(const[q,id,value]of ticks){
      const angle=(-150+120*q)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),prefix=a?'ch51-dc-':'ch51-ohm-';
      straight(p,prefix+'tick-'+id,780+156*c,450+156*s,780+170*c,450+170*s,ink,2);
      label(p,prefix+'label-'+id,value,780+190*c,450+190*s+5,19,'middle');
    }
    circle(p,'ch51-meter-pivot',780,450,5,ink);
    if(m.needle_x2!==null&&m.needle_y2!==null)straight(p,'ch51-meter-needle',780,450,m.needle_x2,m.needle_y2,red,4);
    label(p,'ch51-meter-range',a?'量程 F='+fmt(m.F_V)+' V':'倍率 ×'+fmt(m.multiplier),780,505,22,'middle');
    label(p,'ch51-meter-kind',a?'直流基础格 0—10':'基础Ω盘 · 左∞右0',780,540,22,'middle');
    if(m.scope.startsWith('calibration.'))label(p,'ch51-meter-cal-warning','表观针位 ≠ 有效测量值',780,580,19,'middle',red);
  }
  function readouts(p,m) {
    let fields;
    if(m.scope==='readonly.current')fields=[['I_source_A','I','A'],['U_V','U_RL','V'],['U_RA_V','U_RA','V'],['U_r_V','U_r','V'],['RA_ohm','成表RA','Ω']];
    else if(m.scope.startsWith('calibration.'))fields=[['E_ohm_V','EΩ','V'],['epsilon','epsilon','1'],['z','z','1'],['Rint_ohm','Rint','Ω'],['q_raw','q_raw','1'],['q_clip','q_clip','1'],['apparent_reading_ohm','表观R','Ω'],['valid_reading_value','有效值','']];
    else if(m.F_V!==null)fields=[['F_V','F','V'],['RV_ohm','RV','Ω'],['U_V','U','V'],['I_source_A','I源','A'],['I_load_A','IL','A'],['I_meter_A','IV','A'],['q_raw','q','1'],['dc_scale_value','基础格','格']];
    else fields=[['multiplier','倍率','1'],['R0_ohm','R0','Ω'],['Rx_ohm','Rx','Ω'],['I_test_A','I测','A'],['I_fs_eq_A','I满偏','A'],['q_raw','q','1'],['apparent_dial_ohm','基础Ω','Ω'],['valid_reading_value','有效R','Ω']];
    fields.forEach(([key,name,unit],j)=>label(p,'ch51-readout-'+key,name+' = '+fmt(m[key])+(m[key]===null?'':' '+unit),1000,260+34*j,19));
    label(p,'ch51-readout-validity',m.validity+' / '+m.scope,1000,570,16);
    label(p,'ch51-readout-precision','教学真值精度 ≠ 实物估读精度',1000,605,16);
  }
  function plot(p,key) {
    straight(p,'ch51-plot-x-axis',160,790,1100,790);straight(p,'ch51-plot-y-axis',160,790,160,665);
    const max=key==='A'?500:4000, ticks=key==='A'?[0,100,200,300,400,500]:[0,1000,2000,3000,4000];
    ticks.forEach((v,j)=>{const x=160+940*v/max;straight(p,'ch51-plot-x-tick-'+j,x,790,x,797,ink,2);label(p,'ch51-plot-x-tick-label-'+j,String(v),x,816,18,'middle');});
    [0,.5,1].forEach((v,j)=>{const y=790-125*v;straight(p,'ch51-plot-y-tick-'+j,153,y,160,y,ink,2);label(p,'ch51-plot-y-tick-label-'+j,String(v),144,y+5,18,'end');});
    label(p,'ch51-plot-x-label',key==='A'?'F / V':'Rx / Ω',1180,838,22,'end');label(p,'ch51-plot-y-label','q / 1',130,650,22);
    currentRows(key).forEach(t=>circle(p,'ch51-plot-point-'+t.attempt_id,160+940*t.setting_value/max,790-125*t.model.q_valid,4,blue));
  }
  function draw() {
    base();const m=viewModel,key=coreKey();
    if(!m){
      if(!key){passiveBeat(P.i);return;}
      label(scene,'ch51-neutral-prompt',key?'先判断，再拿证据；预测前不显示科学图。':'用原生底栏播放，真实源结束后再操作。',110,285,32);
      label(scene,'ch51-neutral-note','模型真值 / 手抄估读 / 过程条件分开保存。',110,355,26);
      if(P.i>=7 && both() && !teacher.hide_conclusions){
        label(scene,'ch51-conclusion-a','电压核：RV=SF，Rp=RL∥RV，U=E Rp/(r+Rp)，q=U/F',110,445,26);
        label(scene,'ch51-conclusion-b','电阻核：q=R0/(R0+Rx)，基础Ω=20(1/q−1)，R=倍率×基础Ω',110,500,26);
        label(scene,'ch51-conclusion-condition','适用前提：固定模型与有效校准；真实表含负载、内阻、电池与读数误差。',110,555,24);
      }
      return;
    }
    const p=svg('g',{id:'ch51-science'},scene);
    if(m.validity==='unsupported'){
      label(p,'ch51-hazard-title',m.scope==='hazard.ohm_live'?'危险状态：欧姆挡接有源对象':'危险状态：电流挡跨有源两点',110,280,30,'start',red);
      label(p,'ch51-hazard-state','保留所选状态；未自动断源、改线或修正输入。',110,345,27);
      label(p,'ch51-hazard-null','unsupported：全部科学数值为null；不预测烧表或虚构电流。',110,410,27);
      label(p,'ch51-hazard-warning','仅屏幕模型可留错；禁止以实接电源来验证。',110,480,29,'start',red);return;
    }
    if(m.scope==='readonly.current')drawCurrent(p,m);
    else{if(m.F_V!==null)drawA(p,m);else drawB(p,m);dial(p,m);}
    readouts(p,m);
    if(key && sections[key].gates.conditions && !calCard && !teacher.preview && m.scope==='core.'+key)plot(p,key);
  }
  function replay(event) {
    if(!user(event))return;stop('从0重新取得本代媒体资格');hideCover();seek(P.i,true);
  }
  function attachMedia(done) {
    const audio=P.audio, gen=P.gen, id=BEATS[P.i].id;
    const src=audio?.src || '';
    if(audio)audio.id='ch51-media-current';
    const ctx={audio,gen,id,src,proof:false,valid_start:!!audio&&audio.currentTime<=.1,error:null,
      quiz_started:false,disposed:false,done};context=ctx;
    selected=coreKey()?SEQ[coreKey()][Math.min(currentRows(coreKey()).length,5)]:null;
    viewModel=null;calCard=false;localHelp=false;stop('等待本拍真实媒体结束');
    if(teacher.preview){previewModel();render();}
    else{render();}
    const mine=()=>!ctx.disposed&&context===ctx&&P.gen===gen&&P.audio===audio&&
      audio.src===src;
    const listen=(name,fn)=>{audio?.addEventListener(name,fn);return()=>audio?.removeEventListener(name,fn);};
    const onSeeking=()=>{
      if(!mine())return;ctx.proof=false;ctx.valid_start=audio.currentTime<=.1;
      stop('媒体seek使本代资格失效；必须从0真实重播');viewModel=null;render();draw();
    };
    const onEnded=event=>{
      if(!mine()||!event.isTrusted||!audio.ended||audio.error||audio.currentSrc!==src||!ctx.valid_start||teacher.preview)return;
      ctx.proof=true;P.waiting=true;
      // Initial grant is a media lifecycle event, not a numerical or seek shortcut.
      if(pauseReason==='等待本拍真实媒体结束'&&!document.hidden&&document.hasFocus()&&!helpOpen()){
        runLatch=true;pauseReason='';priorNow=performance.now();priorEligible=eligible();
      }
      const key=coreKey();
      if(!key&&P.i===2){viewModel=Ch51Lab.model({scope:'readonly.current'});independent.push(newRecord('readonly.current',viewModel,{reason:'独立只读电流示意'}));}
      if(P.i===11)viewModel=null;
      draw();render();
      if([3,5,10].includes(P.i)){
        ctx.quiz_started=true;render();
        if(P.i===10){
          const clarifier=el('div',null,{id:'ch51-question-clarifiers',className:'ch51-clarifier'},$id('ui'));
          text(clarifier,'原题条件澄清：p1所说低阻旁路须低内阻电流挡跨有电势差两点；禁止实接。p5有OFF优先OFF，无OFF依本机说明；理想开路欧姆外测支路不持续放电，闭路耗电取决于结构，不能无条件推广原wrong句。');
          V23.askPractice(LESSON23,()=>{if(mine()&&ctx.proof&&!teacher.preview)done();});
        }else V23.askBeat(LESSON23,P.i,()=>{if(mine()&&ctx.proof&&!teacher.preview)done();});
      }
    };
    const clean=[listen('seeking',onSeeking),listen('ended',onEnded),
      listen('pause',()=>{if(mine()&&!audio.ended)stop('播放器暂停；请显式恢复');}),
      listen('error',()=>{if(mine()){ctx.error=audio.error?.code??'media-error';ctx.proof=false;stop('媒体错误，未授资格');render();}})];
    P.cleanup.push(()=>{
      if(ctx.disposed)return;ctx.disposed=true;clean.forEach(f=>f());
      cancelActive('leave');invalidateCalibration('leave');stop('离拍/代际已变');
      if(context===ctx)context=null;
    });
  }
  // Native navigation adapter. All asks remain truthy so seekInto's original-index fraction branch is zero.
  CHAPTER.film=false;CHAPTER.minutes=45;
  CHAPTER.guardStep=i=>{
    if(!Number.isInteger(i)||i<0||i>=BEATS.length)throw new RangeError('ch51 beat index must be integer 0..11');
    if(teacher.preview)return i;
    if(!sections.A.continued&&i>1)return 1;
    if(!sections.B.continued&&i>4)return 4;
    return i;
  };
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');history.replaceState(history.state,'',url);}
  BEATS.forEach((b,i)=>{
    b.run=(m,D)=>passiveBeat(i,m);
    b.ask=done=>attachMedia(done);
  });
  const isForm=e=>!!e.target.closest?.('input,textarea,select,button,a,[contenteditable=true]');
  document.addEventListener('keydown',e=>{
    if(e.target.matches?.('textarea,select,[contenteditable=true]')){e.stopImmediatePropagation();return;}
    if(e.key==='Home'&&!isForm(e)&&user(e)){e.preventDefault();e.stopImmediatePropagation();newRun(e);return;}
    if(e.key===' '&&!isForm(e)&&context?.proof&&user(e)){
      e.preventDefault();e.stopImmediatePropagation();
      if(runLatch&&P.playing){stop('底栏/空格暂停');setPlaying(false);}else resume(e);
    }
  },true);
  $id('bPlay').addEventListener('click',e=>{
    if(!context?.proof||!user(e))return;e.preventDefault();e.stopImmediatePropagation();
    if(runLatch&&P.playing){stop('底栏暂停');setPlaying(false);}else resume(e);
  },true);
  $id('bRestart').addEventListener('click',e=>{if(!user(e))return;e.preventDefault();e.stopImmediatePropagation();newRun(e);},true);
  $id('bHelp').addEventListener('click',()=>stop('原生帮助暂停，关闭后显式恢复'),true);
  addEventListener('blur',()=>stop('窗口失焦，返回后显式恢复'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('页面隐藏，返回后显式恢复');});
  const obs=new MutationObserver(()=>{if(helpOpen())stop('帮助暂停，关闭后显式恢复');});
  obs.observe($id('help'),{attributes:true,attributeFilter:['hidden']});
  function tickClock(now) {
    const ok=eligible(),key=coreKey();
    if(ok&&priorEligible&&priorNow!==null){
      const dt=(now-priorNow)/1000;
      // Discontinuous/long unsampled intervals are never backfilled.
      if(dt>=0&&dt<=.25){
        if(active)active.observed_effective_s+=dt;
        else if(key&&!sections[key].gates.prediction)sections[key].prediction.effective_seconds+=dt;
      }
    }
    if(active)active.wall_elapsed_s=(now-active.started_monotonic_ms)/1000;
    priorNow=ok?now:null;priorEligible=ok;updateStatus();requestAnimationFrame(tickClock);
  }
  refreshTeacher();requestAnimationFrame(tickClock);
})();
