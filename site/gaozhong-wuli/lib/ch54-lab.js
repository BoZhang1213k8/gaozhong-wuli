(function () {
  'use strict';

  const aConditions = [14, 6.5, 4, 2.75];
  const bConditions = [9000, 8000, 7000, 5000, 4000, 3000];
  const publishedCards = {
    9000: [9, 92],
    8000: [8, 102],
    7000: [7, 115],
    6000: [6, 131],
    5000: [5, 152],
    4000: [4, 180],
    3000: [3, 220]
  };

  function readObject(value, keys) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('Expected a plain object.');
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Expected Object.prototype or null prototype.');
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const names = Reflect.ownKeys(descriptors);
    if (names.length !== keys.length || names.some(key => typeof key !== 'string' || !keys.includes(key))) {
      throw new TypeError('Unexpected own properties.');
    }
    const result = {};
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (!descriptor || !descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new TypeError('Expected enumerable data properties.');
      }
      result[key] = descriptor.value;
    }
    return result;
  }

  function finiteNumber(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError('Expected a finite Number.');
    }
    return value === 0 ? 0 : value;
  }

  function inSet(value, allowed) {
    if (!allowed.includes(value)) {
      throw new RangeError('Number is outside the allowed conditions.');
    }
  }

  function immutable(value) {
    if (typeof value === 'number') return value === 0 ? 0 : value;
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) value[key] = immutable(value[key]);
      Object.freeze(value);
    }
    return value;
  }

  function model(request) {
    const data = readObject(request, ['scope', 'R_ohm']);
    if (data.scope !== 'core.A' && data.scope !== 'transfer.A') {
      throw new TypeError('Unknown model scope.');
    }
    const R = finiteNumber(data.R_ohm);
    inSet(R, data.scope === 'core.A' ? aConditions : [9]);
    const I = 1.5 / (R + 1);
    return immutable({
      schema_id: 'ch54.model.A.v1',
      model_id: 'ch54.science.A.v1:' + data.scope,
      condition_id: 'ch54.conditions.A.v1:E=1.5;r=1;RA=0;RV=ideal;R=' + String(R),
      source_kind: 'deterministic_model',
      scope: data.scope,
      topology: 'ideal-voltmeter-load-ammeter',
      E_V: 1.5,
      r_ohm: 1,
      R_A_ohm: 0,
      R_V_kind: 'ideal_infinite',
      R_ohm: R,
      I_A: I,
      U_V: I * R
    });
  }

  function card(request) {
    const data = readObject(request, ['R_ohm']);
    const R = finiteNumber(data.R_ohm);
    if (!Object.prototype.hasOwnProperty.call(publishedCards, R)) {
      throw new RangeError('Unknown published card condition.');
    }
    const printed = publishedCards[R];
    return immutable({
      schema_id: 'ch54.card.B.v1',
      card_id: 'book92.table2.R' + String(printed[0]) + 'k',
      source_kind: 'textbook_observation',
      book_page: 92,
      table_number: 2,
      R_print: printed[0],
      R_unit: 'kΩ',
      I_print: printed[1],
      I_unit: 'μA',
      R_ohm: R,
      I_A: printed[1] * 1e-6,
      R_A_ohm: 100,
      measured_quantity: 'series_current'
    });
  }

  function readRow(value, core) {
    const data = readObject(value, core === 'A' ? ['R_ohm', 'I_A', 'U_V'] : ['R_ohm', 'I_A']);
    for (const key of Object.keys(data)) data[key] = finiteNumber(data[key]);
    return data;
  }

  function validateRow(row, core) {
    inSet(row.R_ohm, core === 'A' ? aConditions : bConditions);
    if (core === 'A') {
      if (row.I_A < 0 || row.I_A > 0.6 || row.U_V < 0 || row.U_V > 3) {
        throw new RangeError('A reading is outside the meter ranges.');
      }
    } else if (row.I_A <= 0) {
      throw new RangeError('B requires a positive current.');
    }
  }

  function estimate(request) {
    const data = readObject(request, ['core', 'one', 'two']);
    const core = data.core;
    if (core !== 'A' && core !== 'B') {
      throw new TypeError('Unknown estimate core.');
    }
    const one = readRow(data.one, core);
    const two = readRow(data.two, core);
    validateRow(one, core);
    validateRow(two, core);

    let arithmeticNonfinite = false;
    function checked(value) {
      if (!Number.isFinite(value)) {
        arithmeticNonfinite = true;
        return null;
      }
      return value === 0 ? 0 : value;
    }
    const distinct = one.R_ohm !== two.R_ohm;
    const dR = checked(two.R_ohm - one.R_ohm);
    const dI = checked(two.I_A - one.I_A);
    let dU = null, y1 = null, y2 = null, dy = null;
    let slope = null, intercept = null, E = null, apparent = null, r = null;
    let deltaIZero = false, deltaRZero = false, slopeZero = false;

    if (core === 'A') {
      dU = checked(two.U_V - one.U_V);
      deltaIZero = dI === 0;
      if (dR !== null && dI !== null && dU !== null && !deltaIZero) {
        slope = checked(dU / dI);
        if (slope !== null) {
          const product = checked(slope * one.I_A);
          if (product !== null) intercept = checked(one.U_V - product);
        }
        if (slope !== null && intercept !== null) {
          apparent = checked(-slope);
          r = apparent;
          E = intercept;
        }
      }
    } else {
      // Reciprocals are evaluated even when the selected conditions coincide.
      y1 = checked(1 / one.I_A);
      y2 = checked(1 / two.I_A);
      if (y1 !== null && y2 !== null) dy = checked(y2 - y1);
      deltaRZero = dR === 0;
      if (dR !== null && !deltaRZero && y1 !== null && y2 !== null && dy !== null) {
        slope = checked(dy / dR);
        if (slope !== null) {
          const product = checked(slope * one.R_ohm);
          if (product !== null) intercept = checked(y1 - product);
        }
        slopeZero = slope === 0;
        if (slope !== null && !slopeZero && intercept !== null) {
          E = checked(1 / slope);
          apparent = checked(intercept / slope);
          if (apparent !== null) r = checked(apparent - 100);
        }
      }
    }

    const defined = !arithmeticNonfinite && !deltaIZero && !deltaRZero && !slopeZero &&
      [slope, intercept, E, apparent, r].every(value => value !== null);
    const compatible = defined ? E > 0 && r >= 0 : null;
    const codes = [];
    if (!distinct) codes.push('same_condition');
    if (deltaIZero) codes.push('delta_I_zero');
    if (deltaRZero) codes.push('delta_R_zero');
    if (slopeZero) codes.push('slope_zero');
    if (arithmeticNonfinite) codes.push('arithmetic_nonfinite');
    if (defined && !compatible) codes.push('nonphysical_estimate');

    return immutable({
      schema_id: 'ch54.estimate.v1',
      core: core,
      method: core === 'A' ? 'voltage_current' : 'inverse_current_R',
      defined: defined,
      reason_codes: codes,
      distinct_condition: distinct,
      delta_R_ohm: dR,
      delta_I_A: dI,
      delta_U_V: dU,
      inverse_I1_Ainv: y1,
      inverse_I2_Ainv: y2,
      delta_inverse_I_Ainv: dy,
      slope: defined ? slope : null,
      intercept: defined ? intercept : null,
      E_est_V: defined ? E : null,
      r_apparent_ohm: defined ? apparent : null,
      r_est_ohm: defined ? r : null,
      model_compatible: compatible,
      units: core === 'A' ? { slope: 'Ω', intercept: 'V' } : { slope: 'V⁻¹', intercept: 'A⁻¹' }
    });
  }

  globalThis.Ch54Lab = Object.freeze({ model: model, card: card, estimate: estimate });
}());
/* CH54_KERNEL_END_v1 */

/* CH54_UI_APPEND_v1 — science is read only through the frozen kernel. */
(function () {
  'use strict';
  const K = globalThis.Ch54Lab;
  const ids = ['intro','principle','circuit','q1','data','q2','safety','methodcard','review','wrap','final1','finish'];
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequences = { A:[14,6.5,4,2.75,6.5], B:[9000,8000,7000,5000,4000,3000,5000] };
  const choices = {
    A:[['ids_always_suffice','A 不同原ID就一定能求内阻'],['distinct_currents_needed','B 还需要不同电流条件'],['axis_changes_r','C 截断电压轴会改变内阻'],['unsure','D 不确定']],
    B:[['ammeter_only_impossible','A 只有电流表不能测E和r'],['RI_design_possible','B 已知R和I可以设计线性化'],['slope_is_r','C 图线斜率绝对值总等于电池r'],['unsure','D 不确定']]
  };
  const csvFields = ['schema_id','session_id','run_id','record_id','record_seq','core','slot','source_kind','source_id','condition_id','R_ohm','R_A_ohm','first_entry_id','latest_entry_id','first_R_raw','first_R_unit','first_I_raw','first_I_unit','first_U_raw','first_U_unit','first_note_raw','current_R_raw','current_R_unit','current_I_raw','current_I_unit','current_U_raw','current_U_unit','current_note_raw','student_R_ohm','student_I_A','student_U_V','student_Ubox_V','student_invI_Ainv','source_I_A','source_U_V','prediction_id','prediction_choice','prediction_reason','revision_count','warnings_json','row_state'];
  const validationOrder = ['ineligible','prerequisite','insufficient_prediction_time','invalid_choice','empty_reason','already_first','not_acknowledged','wrong_slot','no_remaining_slot','invalid_record_target','bad_R','bad_R_unit','bad_I','bad_I_unit','bad_U','bad_U_unit','A_I_out_of_range','A_U_out_of_range','B_I_not_positive','R_not_designated','invalid_reference','same_reference','already_revealed'];
  const warningOrder = ['B_I_out_of_meter_range','derived_nonfinite','own_E_not_finite','own_r_not_finite','same_condition','delta_I_zero','delta_R_zero','slope_zero','arithmetic_nonfinite','nonphysical_estimate'];
  const messages = {
    ineligible:'当前已暂停或媒体未就绪，请从0重播或显式恢复', prerequisite:'请先完成前一过程条件', insufficient_prediction_time:'请累计至少30真实有效秒', invalid_choice:'请选择一个预测', empty_reason:'请保留理由原文', already_first:'首次预测已保留，不能覆盖', not_acknowledged:'请独立勾选固定条件', wrong_slot:'当前R不是下一规定槽，请手动选择', no_remaining_slot:'规定原行已齐，请另存修订', invalid_record_target:'请选择当前核的原记录ID', bad_R:'电阻原文为空或不是有限十进制数', bad_R_unit:'电阻单位不合法', bad_I:'电流原文为空或不是有限十进制数', bad_I_unit:'电流单位不合法', bad_U:'电压原文为空或不是有限十进制数', bad_U_unit:'电压单位不合法', A_I_out_of_range:'A电流须在0—0.6 A内', A_U_out_of_range:'A电压须在0—3 V内', B_I_not_positive:'B抄读电流须为正有限数', R_not_designated:'读数R或当前设置不符合指定原条件', invalid_reference:'请选择本核两个完整原ID', same_reference:'两次引用不能是同一个原ID', already_revealed:'本run已经揭示，不能重新成为盲测', B_I_out_of_meter_range:'抄录超过300 μA量程；保留误抄，不代表实物表能测到', derived_nonfinite:'派生量超出有限数表示，原读数仍保留', own_E_not_finite:'自己的E估计未解析为有限数；允许不确定', own_r_not_finite:'自己的r估计未解析为有限数；允许不确定', same_condition:'重复R不是新的独立条件', delta_I_zero:'电流差为零，不能用这一对唯一求参', delta_R_zero:'电阻差为零，倒数图不能用这一对求参', slope_zero:'倒数图斜率为零，参数估计未定义', arithmetic_nonfinite:'计算发生非有限中间量，相关结果未定义', nonphysical_estimate:'算术有定义，但估计不符合正E、非负r的模型条件'
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const finite = x => Number.isFinite(x) ? (x === 0 ? 0 : x) : null;
  const nonempty = x => typeof x === 'string' && x.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) ? finite(Number(s)) : null; }
  const scale = {'Ω':1,'kΩ':1000,A:1,mA:.001,'μA':.000001,V:1};
  function convert(text,unit) { const n=number(text); return n===null || !Object.hasOwn(scale,unit) ? null : finite(n*scale[unit]); }
  const fmt = value => value===null ? '未定义' : typeof value==='number' ? String(Number(value.toPrecision(8))) : String(value);
  const ordered = (values,order) => order.filter(x=>values.includes(x));
  const byID = id => document.getElementById(id);
  const session = 'ch54-'+crypto.randomUUID();
  let attemptSeq=0, runNumber=1, media=null, continuation=null, quizMounted=false;
  let status='从0原速听本拍；本地内存数据请及时导出。', resumeRequired=false, lastNow=performance.now();
  const reasons=new Set(), history=[], errors=[];
  let acknowledged={A:false,B:false};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',event_seq:0,chain_history:[],demo:{enabled:false,core:'A',R_ohm:14,source:null},qualitative:'finite-RV-paper-only'};
  const readingRaw = key => ({R_text:key==='A'?'14':'',R_unit:key==='A'?'Ω':'kΩ',I_text:'',I_unit:key==='A'?'A':'μA',U_text:'',U_unit:key==='A'?'V':'',note:''});
  const transferRaw = key => ({I_text:'',I_unit:key==='A'?'A':'μA',U_text:'',U_unit:key==='A'?'V':'',reason:''});
  function section(key) { return {core:key,gates:Object.fromEntries(stages.map(k=>[k,false])),continued:false,prediction:{effective_seconds:0,first_id:null},conditions:{confirmed:false,attempt_id:null},setting_R_ohm:sequences[key][0],records:[],reconstructions:[{saved_attempt_id:null},{saved_attempt_id:null}],nondegenerate_attempt_id:null,transfer:{first_prediction_id:null,reveal_id:null,reference:null,difference:null},paper:{received:false,completed:false,planned_minutes:10,attempt_id:null},display:{view:key==='A'?'full':'inverse'},drafts:{prediction:{choice:'',reason:''},reading:readingRaw(key),revision_target:'',reconstructions:[0,1].map(()=>({record_one:'',record_two:'',own_E:'',own_r:'',reason:''})),transfer:transferRaw(key),transfer_reflection:transferRaw(key)}}; }
  function freshRun() { return {run_id:session+'-run-'+runNumber,sections:{A:section('A'),B:section('B')},attempts:[],quiz_done:{q1:false,q2:false,final1:false},score:{},sources:{A:{},B:{}},media:Object.fromEntries(ids.map(id=>[id,[]])),closed:false}; }
  let run=freshRun();
  const coreKey = () => P.i===1?'A':P.i===6?'B':null;
  const current = () => coreKey() ? run.sections[coreKey()] : null;
  const attemptByID = id => run.attempts.find(a=>a.attempt_id===id);
  const proof = () => !!media && media.beat_id===ids[P.i] && media.generation===P.gen && media.proof;
  const helpOpen = () => !byID('help').hidden;
  const environmentClear = () => !document.hidden && document.hasFocus() && !helpOpen() && !teacher.open && !teacher.demo.enabled;
  const eligible = () => P.started && proof() && environmentClear() && !resumeRequired && !reasons.size && P.playing;
  const learningEligible = () => eligible() && !!current();
  function advance(now) { if(now<lastNow)return; const delta=now-lastNow;lastNow=now;const s=current();if(s&&learningEligible()&&!s.prediction.first_id)s.prediction.effective_seconds+=delta/1000; }
  function suspend(reason) { advance(performance.now());reasons.add(reason);resumeRequired=true;setPlaying(false);lastNow=performance.now();status='过程已暂停。关闭面板、回到前台后仍须点击“显式恢复”；不补暂停秒数。'; }
  function resume(event) { if(!event.isTrusted||!environmentClear())return;if(media&&(media.seek_invalidated||media.rate_invalidated||media.error_code)){status='本代媒体失效，请点击“从0重播本拍”。';refresh();return;}advance(performance.now());reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();setPlaying(true);status='已显式恢复。教师锁若仍开启，R仍锁定。';render(); }
  function identity(key,R) { const a=key==='A';return {R_ohm:R,source_kind:a?'deterministic_model':'textbook_observation',source_id:a?'ch54.conditions.A.v1:E=1.5;r=1;RA=0;RV=ideal;R='+R:'book92.table2.R'+(R/1000)+'k',condition_id:a?'ch54.conditions.A.v1:E=1.5;r=1;RA=0;RV=ideal;R='+R:'ch54.conditions.B.v1:RA=100;R='+R,R_A_ohm:a?0:100}; }
  function disclose(key,source) { run.sources[key][key==='A'?source.condition_id:source.card_id]=source; }
  const sourceFor = (key,R,transfer=false) => key==='A'?K.model({scope:transfer?'transfer.A':'core.A',R_ohm:R}):K.card({R_ohm:R});
  function submit(s,kind,raw,parsed={},validation=[],warnings=[],condition=null,references=[],calculation=null,targetSlot=null,targetID=null) {
    const ok=learningEligible();if(!ok)validation.push('ineligible');
    const seq=++attemptSeq;
    const a=freeze({attempt_id:session+'-attempt-'+seq,attempt_seq:seq,core:s.core,kind,target_slot:targetSlot,target_id:targetID,raw:clone(raw),parsed:clone(parsed),references:clone(references),calculation:calculation?clone(calculation):null,validation:ordered(validation,validationOrder),warnings:ordered(warnings,warningOrder),eligible:ok,accepted:ok&&!validation.length,condition:condition?clone(condition):null});
    run.attempts.push(a);status=a.validation.length?a.validation.map(c=>messages[c]).join('；'):a.warnings.length?'已保留。'+a.warnings.map(c=>messages[c]).join('；'):'已保留过程原稿；不认证理解。';return a;
  }
  function savePrediction(s) { const raw=s.drafts.prediction,v=[];if(s.prediction.effective_seconds<30)v.push('insufficient_prediction_time');if(!choices[s.core].some(x=>x[0]===raw.choice))v.push('invalid_choice');if(!nonempty(raw.reason))v.push('empty_reason');if(s.prediction.first_id)v.push('already_first');const a=submit(s,'prediction',raw,{},v);if(a.accepted){s.prediction.first_id=a.attempt_id;s.gates.prediction=true;}render(); }
  function saveConditions(s) { const v=[];if(!s.gates.prediction)v.push('prerequisite');if(!acknowledged[s.core])v.push('not_acknowledged');const a=submit(s,'conditions',{acknowledged:acknowledged[s.core]},{},v);if(a.accepted){s.conditions={confirmed:true,attempt_id:a.attempt_id};s.gates.conditions=true;}render(); }
  function parseReading(key,raw,R) {
    const v=[],w=[],isA=key==='A',Rok=(isA?['Ω']:['Ω','kΩ']).includes(raw.R_unit),Iok=(isA?['A']:['A','mA','μA']).includes(raw.I_unit),Uok=isA?raw.U_unit==='V':raw.U_unit==='';
    if(!Rok)v.push('bad_R_unit');if(!Iok)v.push('bad_I_unit');if(!Uok)v.push('bad_U_unit');
    const r=Rok?convert(raw.R_text,raw.R_unit):null,i=Iok?convert(raw.I_text,raw.I_unit):null,u=isA&&Uok?convert(raw.U_text,raw.U_unit):null;
    if(r===null)v.push('bad_R');else if(r!==R)v.push('R_not_designated');if(i===null)v.push('bad_I');if(isA&&u===null||!isA&&raw.U_text!=='')v.push('bad_U');
    if(isA){if(i!==null&&(i<0||i>.6))v.push('A_I_out_of_range');if(u!==null&&(u<0||u>3))v.push('A_U_out_of_range');}else if(i!==null){if(i<=0)v.push('B_I_not_positive');else if(i>.0003)w.push('B_I_out_of_meter_range');}
    const inv=i!==null&&i>0?finite(1/i):null,box=!isA&&r!==null&&i!==null?finite(r*i):null;
    if(i!==null&&i>0&&inv===null||!isA&&r!==null&&i!==null&&box===null)w.push('derived_nonfinite');
    const inRange=i===null||isA&&u===null?null:isA?i>=0&&i<=.6&&u>=0&&u<=3:i>0&&i<=.0003;
    return {parsed:{R_ohm:r,I_A:i,U_V:u,Ubox_V:box,inverse_I_Ainv:inv,in_meter_range:inRange},validation:v,warnings:w};
  }
  function saveReading(s,revision) {
    const rec=revision?s.records.find(r=>r.record_id===s.drafts.revision_target):null,slot=revision?rec?.slot??null:s.records.length+1,R=rec?rec.R_ohm:s.setting_R_ohm;
    const raw=clone(s.drafts.reading);if(s.core==='A'){raw.R_text=String(s.setting_R_ohm);raw.R_unit='Ω';}
    const p=parseReading(s.core,raw,R),v=p.validation;
    if(!s.gates.conditions)v.push('prerequisite');if(revision&&!rec)v.push('invalid_record_target');if(!revision&&s.records.length>=sequences[s.core].length)v.push('no_remaining_slot');if(!revision&&s.setting_R_ohm!==sequences[s.core][s.records.length])v.push('wrong_slot');if(revision&&rec&&s.setting_R_ohm!==rec.R_ohm)v.push('R_not_designated');
    const c=identity(s.core,R),a=submit(s,revision?'record_revision':'record',raw,p.parsed,v,p.warnings,c,[],null,slot,rec?.record_id??null);
    if(a.accepted){if(revision){rec.revision_ids.push(a.attempt_id);rec.latest_entry_id=a.attempt_id;}else{s.records.push({record_id:a.attempt_id,record_seq:a.attempt_seq,core:s.core,slot,R_ohm:R,source_kind:c.source_kind,source_id:c.source_id,condition_id:c.condition_id,first_entry_id:a.attempt_id,latest_entry_id:a.attempt_id,revision_ids:[],state:'complete'});}disclose(s.core,sourceFor(s.core,R));s.gates.records=s.records.length===sequences[s.core].length;}
    render();
  }
  function saveReconstruction(s,index) {
    const raw=s.drafts.reconstructions[index],v=[],w=[],refs=[];
    if(!s.gates.records||index===1&&!s.gates.reconstruction_1)v.push('prerequisite');
    const records=[raw.record_one,raw.record_two].map(id=>s.records.find(r=>r.record_id===id));
    if(records.some(r=>!r))v.push('invalid_reference');if(raw.record_one===raw.record_two)v.push('same_reference');if(!nonempty(raw.reason))v.push('empty_reason');
    const parsed={own_E_V:number(raw.own_E),own_r_ohm:number(raw.own_r)};if(parsed.own_E_V===null)w.push('own_E_not_finite');if(parsed.own_r_ohm===null)w.push('own_r_not_finite');
    if(records.every(Boolean))for(const r of records){const e=attemptByID(r.latest_entry_id);refs.push({record_id:r.record_id,entry_id:e.attempt_id,source_id:r.source_id,condition_id:r.condition_id,R_ohm:r.R_ohm,I_A:e.parsed.I_A,U_V:e.parsed.U_V});}
    let calculation=null;
    if(!v.length&&learningEligible()){const rows=refs.map(r=>s.core==='A'?{R_ohm:r.R_ohm,I_A:r.I_A,U_V:r.U_V}:{R_ohm:r.R_ohm,I_A:r.I_A});calculation=K.estimate({core:s.core,one:rows[0],two:rows[1]});w.push(...calculation.reason_codes);}
    const a=submit(s,'reconstruction_'+(index+1),raw,parsed,v,w,null,refs,calculation);
    if(a.accepted){s.reconstructions[index].saved_attempt_id=a.attempt_id;if(!s.nondegenerate_attempt_id&&calculation.distinct_condition&&calculation.defined)s.nondegenerate_attempt_id=a.attempt_id;s.gates.reconstruction_1=!!s.reconstructions[0].saved_attempt_id;s.gates.reconstruction_2=!!s.reconstructions[1].saved_attempt_id&&!!s.nondegenerate_attempt_id;}
    render();
  }
  function parseTransfer(key,raw) { const v=[],Iok=(key==='A'?['A']:['A','mA','μA']).includes(raw.I_unit),Uok=key==='A'?raw.U_unit==='V':raw.U_unit==='';if(!Iok)v.push('bad_I_unit');if(!Uok)v.push('bad_U_unit');const i=Iok?convert(raw.I_text,raw.I_unit):null,u=key==='A'&&Uok?convert(raw.U_text,raw.U_unit):null;if(i===null)v.push('bad_I');if(key==='A'&&u===null||key==='B'&&raw.U_text!=='')v.push('bad_U');return {parsed:{I_A:i,U_V:u},validation:v}; }
  function saveTransfer(s) { const raw=s.drafts.transfer,p=parseTransfer(s.core,raw);if(!s.gates.reconstruction_2)p.validation.push('prerequisite');if(!nonempty(raw.reason))p.validation.push('empty_reason');if(s.transfer.first_prediction_id)p.validation.push('already_first');const a=submit(s,'transfer_prediction',raw,p.parsed,p.validation,[],identity(s.core,s.core==='A'?9:6000));if(a.accepted)s.transfer.first_prediction_id=a.attempt_id;render(); }
  function revealTransfer(s) { const v=[];if(!s.transfer.first_prediction_id||!s.gates.reconstruction_2)v.push('prerequisite');if(s.transfer.reveal_id)v.push('already_revealed');const R=s.core==='A'?9:6000,a=submit(s,'transfer_reveal',{}, {},v,[],identity(s.core,R));if(a.accepted){const ref=sourceFor(s.core,R,true),first=attemptByID(s.transfer.first_prediction_id),di=finite(ref.I_A-first.parsed.I_A),du=s.core==='A'?finite(ref.U_V-first.parsed.U_V):null;s.transfer.reference=ref;s.transfer.reveal_id=a.attempt_id;s.transfer.difference={prediction_attempt_id:first.attempt_id,I_A:di,U_V:du,reason_codes:di===null||s.core==='A'&&du===null?['arithmetic_nonfinite']:[]};disclose(s.core,ref);s.gates.transfer=true;s.drafts.transfer_reflection={...clone(first.raw),reason:''};status='已另行揭示参考并保留“参考−首猜”。不要求差值为0。';}render(); }
  function saveReflection(s) { const raw=s.drafts.transfer_reflection,p=parseTransfer(s.core,raw),v=s.transfer.reveal_id?[]:['prerequisite'];submit(s,'transfer_reflection',raw,p.parsed,v,[],identity(s.core,s.core==='A'?9:6000),[],null,null,s.transfer.first_prediction_id);render(); }
  function receivePaper(s) { const a=submit(s,'paper_received',{}, {},s.gates.transfer?[]:['prerequisite']);if(a.accepted){s.paper={received:true,completed:false,planned_minutes:10,attempt_id:a.attempt_id};s.gates.paper_received=true;}render(); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id=id;if(text!==null&&text!==undefined)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'ch54-lab');root.setAttribute('aria-label','第54课本地手读证据课');
  const head=node('header',null,root);node('h1','读表、留稿、选版本 · 电池参数探究',head);node('p','建议屏幕15–20分钟 + 分层纸笔20分钟，约40分钟；允许超时，不跳过程门。旁白时长不是整课用时。',head);
  node('p','数据只在本机本页内存，刷新或关页会丢失；请及时下载JSON与CSV。无导入续课、联网或全班统计。',head,'ch54-memory-notice');
  const mediaHost=node('div',null,root,'ch54-media-host'),controls=node('div',null,root,'ch54-controls');
  const statusNode=node('p',status,root,'ch54-status');statusNode.setAttribute('role','status');
  const content=node('div',null,root,'ch54-content');
  node('p','模型刻度/教材卡与自己的原读数分开；图表可局部横向滚动，保留单位。',root,'ch54-scroll-help');
  const scienceHost=node('div',null,root,'ch54-science-host');scienceHost.className='ch54-scroll';scienceHost.tabIndex=0;
  const teacherHost=node('div',null,root,'ch54-teacher-host');
  function button(parent,id,text,fn,disabled=false) { const b=node('button',text,parent,id);b.type='button';b.disabled=disabled;b.addEventListener('click',e=>{if(!e.isTrusted)return;advance(performance.now());fn(e);});return b; }
  function input(parent,id,label,value,type,fn) { const l=node('label',null,parent);node('span',label,l);const e=node(type==='textarea'?'textarea':'input',null,l,id);if(type!=='textarea')e.type=type;if(type==='text')e.inputMode='decimal';if(type==='checkbox')e.checked=value;else e.value=value;e.addEventListener(type==='checkbox'?'change':'input',ev=>{if(!ev.isTrusted)return;fn(type==='checkbox'?e.checked:e.value);refresh();});return e; }
  function select(parent,id,label,options,value,fn,placeholder) { const l=node('label',null,parent);node('span',label,l);const e=node('select',null,l,id);if(placeholder){const o=node('option',placeholder,e);o.value='';o.disabled=true;}for(const [v,text]of options){const o=node('option',text,e);o.value=String(v);}e.value=String(value);e.addEventListener('change',ev=>{if(!ev.isTrusted)return;fn(e.value);refresh();});return e; }
  const settings = key => [...new Set(sequences[key])].map(R=>[String(R),key==='A'?R+' Ω':(R/1000)+' kΩ']);
  const Iunits = key => (key==='A'?['A']:['μA','mA','A']).map((u,i)=>[u,key==='A'?u:(i+1)+' · '+u]);
  const solution = e => { e.classList.add('ch54-solution');return e; };
  function renderReading(s) {
    const key=s.core,d=s.drafts.reading;
    node('h3',key==='A'?'3 · 五条手读原记录':'3 · 七条教材抄读原记录',content);
    const next=sequences[key][s.records.length];node('output',next===undefined?'本核原行已齐；仍可手动选R另存原ID修订':'下一原记录槽 '+(s.records.length+1)+' / '+sequences[key].length+'：'+(key==='A'?next+' Ω':next/1000+' kΩ'),content,'ch54-target-slot');
    select(content,'ch54-setting','本次外电阻R',settings(key),s.setting_R_ohm,v=>{if(teacher.parameter_locked)return;s.setting_R_ohm=Number(v);if(key==='A')d.R_text=v;renderScience();});
    if(key==='B'){input(content,'ch54-read-R','抄读电阻R（B）',d.R_text,'text',v=>{d.R_text=v;});select(content,'ch54-read-R-unit','电阻输入单位（B）',[['kΩ','1 · kΩ'],['Ω','2 · Ω']],d.R_unit,v=>{d.R_unit=v;});}
    input(content,'ch54-read-I','电流原读数',d.I_text,'text',v=>{d.I_text=v;});select(content,'ch54-read-I-unit','电流输入单位',Iunits(key),d.I_unit,v=>{d.I_unit=v;});
    if(key==='A'){input(content,'ch54-read-U','电压原读数（A）',d.U_text,'text',v=>{d.U_text=v;});select(content,'ch54-read-U-unit','电压输入单位（A）',[['V','V']],d.U_unit,v=>{d.U_unit=v;});}
    input(content,'ch54-read-note','原记录备注（可空）',d.note,'textarea',v=>{d.note=v;});
    button(content,'ch54-record-save','保存本槽原记录',()=>saveReading(s,false));
    if(s.records.length){select(content,'ch54-record-revision-target','选择原ID另存修订',s.records.map(r=>[r.record_id,r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;const r=s.records.find(x=>x.record_id===v);byID('ch54-revision-condition').textContent='该原ID固定R='+r.R_ohm+' Ω；选择目标不会代设R，请手动保持一致。';},'请选择要另存修订的原ID');node('p','修订保留first版本、更新latest；输入仍用上方原读数框，不自动换R。',content,'ch54-revision-condition');button(content,'ch54-record-revision-save','另存读数修订，不覆盖原稿',()=>saveReading(s,true));}
    renderTable(s);
    select(content,'ch54-'+key+'-view',key==='A'?'A电压轴窗口':'B同证据图式',key==='A'?[['full','A 全轴 U / V：0—3'],['truncated','B 截断轴 U / V：1.00—1.60']]:[['inverse','A 1/I—R，同一证据'],['ubox','B U箱—I，同一证据']],s.display.view,v=>{s.display.view=v;renderScience();});
  }
  function renderTable(s) { const wrap=node('div',null,content);wrap.className='ch54-scroll';wrap.tabIndex=0;const table=node('table',null,wrap,'ch54-record-table');const tr=node('tr',null,node('thead',null,table));for(const title of ['原ID / 固定R','first / latest版本','首次原文 I / U / 备注','当前原文 I / U / 备注','当前学生SI读数','来源参考（非实测）','警示'])node('th',title,tr);const body=node('tbody',null,table);
    for(const r of s.records){const first=attemptByID(r.first_entry_id),latest=attemptByID(r.latest_entry_id),row=node('tr',null,body);row.id='ch54-row-'+r.record_seq;node('td',r.record_id+' / '+r.R_ohm+' Ω',row);node('td',r.first_entry_id+' / '+r.latest_entry_id,row);for(const e of [first,latest])node('td',e.raw.I_text+' '+e.raw.I_unit+' / '+e.raw.U_text+' '+e.raw.U_unit+' / '+e.raw.note,row);node('td','R='+fmt(latest.parsed.R_ohm)+' Ω；I='+fmt(latest.parsed.I_A)+' A'+(s.core==='A'?'；U='+fmt(latest.parsed.U_V)+' V':'；U箱='+fmt(latest.parsed.Ubox_V)+' V（IR派生）'),row);const src=run.sources[s.core][r.source_id];solution(node('td',teacher.hide_solutions?'教师已隐藏参考':'源I='+fmt(src?.I_A??null)+' A'+(s.core==='A'?'；源U='+fmt(src?.U_V??null)+' V':'；无V读数'),row));node('td',latest.warnings.map(c=>messages[c]).join('；'),row);}
  }
  function referenceVersions(s,d) { return [d.record_one,d.record_two].map(id=>{const r=s.records.find(r=>r.record_id===id);return r?r.record_id+' 当前latest='+r.latest_entry_id:'尚未选择原ID';}).join('；')+'。保存时钉住这些版本，后续修订不回写。'; }
  function renderReconstruction(s,index) { const n=index+1,d=s.drafts.reconstructions[index],box=node('section',null,content);node('h3',(n+3)+' · 重构'+n,box);
    node('p',index===0?'邀请先比较重复R的两个不同原ID：编号不同是否就能唯一求参？任意合法两ID仍可提交。':'邀请比较不同R的原ID，并追问：截断电压轴会改变按实际单位计算的斜率吗？任意合法两ID仍可提交。',box);
    for(const [tail,k,label]of [['reference-one','record_one','第一个原ID'],['reference-two','record_two','第二个不同原ID']])select(box,'ch54-reconstruction-'+n+'-'+tail,'重构'+n+' · '+label,s.records.map(r=>[r.record_id,r.record_id]),d[k],v=>{d[k]=v;byID('ch54-reconstruction-'+n+'-selected-versions').textContent=referenceVersions(s,d);},'请选择当前原完整记录');
    node('p',referenceVersions(s,d),box,'ch54-reconstruction-'+n+'-selected-versions');
    input(box,'ch54-reconstruction-'+n+'-own-E','重构'+n+' · 自己的E估计 / V（可写不确定）',d.own_E,'text',v=>{d.own_E=v;}).classList.add('ch54-own-estimate');
    input(box,'ch54-reconstruction-'+n+'-own-r','重构'+n+' · 自己的r估计 / Ω（可写不确定）',d.own_r,'text',v=>{d.own_r=v;}).classList.add('ch54-own-estimate');
    input(box,'ch54-reconstruction-'+n+'-reason','重构'+n+' · 原ID重构理由',d.reason,'textarea',v=>{d.reason=v;});button(box,'ch54-reconstruction-'+n+'-save','重构'+n+' · 保存重构与自算对照',()=>saveReconstruction(s,index));
    const a=attemptByID(s.reconstructions[index].saved_attempt_id);if(a){const out=solution(node('div',null,box,'ch54-calculation-'+n));node('p','钉住版本：'+a.references.map(r=>r.record_id+' @ '+r.entry_id).join('；')+'。当前点若修订，旧计算不变。',out);node('p','自己的原估计：E='+a.raw.own_E+' V；r='+a.raw.own_r+' Ω（与程序计算分开）',out);const c=a.calculation;node('p',c.defined?'程序按学生版本计算：斜率 '+fmt(c.slope)+' '+c.units.slope+'；截距 '+fmt(c.intercept)+' '+c.units.intercept+'；E估计 '+fmt(c.E_est_V)+' V；r表观 '+fmt(c.r_apparent_ohm)+' Ω；r估计 '+fmt(c.r_est_ohm)+' Ω':'程序计算未定义：'+c.reason_codes.map(k=>messages[k]).join('；'),out);node('p',a.warnings.map(c=>messages[c]).join('；'),out);}
  }
  function renderTransfer(s) { const key=s.core,revealed=!!s.transfer.reveal_id,d=revealed?s.drafts.transfer_reflection:s.drafts.transfer;node('h3','6 · 新条件先猜后揭',content);node('p',key==='A'?'同一理想源、恒温负载及理想表，改R=9 Ω。先给任意有限I/U预测和理由。':'同一教材电池、电流表RA=100 Ω和接法，改R=6 kΩ。先给任意有限I预测和理由；不是新实测。',content);
    input(content,'ch54-transfer-I',revealed?'揭示后电流修订（不替首猜）':'新条件电流预测',d.I_text,'text',v=>{d.I_text=v;});select(content,'ch54-transfer-I-unit','新条件电流输入单位',Iunits(key),d.I_unit,v=>{d.I_unit=v;});
    if(key==='A'){input(content,'ch54-transfer-U',revealed?'揭示后电压修订（不替首猜）':'新条件电压预测（A）',d.U_text,'text',v=>{d.U_text=v;});select(content,'ch54-transfer-U-unit','新条件电压输入单位（A）',[['V','V']],d.U_unit,v=>{d.U_unit=v;});}
    input(content,'ch54-transfer-reason','先写新条件预测理由',s.drafts.transfer.reason,'textarea',v=>{s.drafts.transfer.reason=v;}).disabled=revealed;
    button(content,'ch54-transfer-predict','保存迁移预测',()=>saveTransfer(s),revealed);button(content,'ch54-transfer-reveal','揭示新条件参考并保留差值',()=>revealTransfer(s));
    if(s.transfer.first_prediction_id){const first=attemptByID(s.transfer.first_prediction_id);node('p','已保首猜 '+first.attempt_id+'：'+first.raw.I_text+' '+first.raw.I_unit+(key==='A'?' / '+first.raw.U_text+' '+first.raw.U_unit:'')+'；原理由：'+first.raw.reason,content,'ch54-transfer-first');}
    if(revealed){const ref=s.transfer.reference,diff=s.transfer.difference,box=solution(node('div',null,content,'ch54-transfer-reference'));node('p',key==='A'?'独立模型参考：I='+fmt(ref.I_A)+' A，U='+fmt(ref.U_V)+' V':'教材书92表2原卡 '+ref.card_id+'：'+ref.I_print+' μA；真E/r仍未知',box);node('p','参考−首次预测：ΔI='+fmt(diff.I_A)+' A'+(key==='A'?'；ΔU='+fmt(diff.U_V)+' V':'')+'；差值无需为0。'+diff.reason_codes.map(c=>messages[c]).join('；'),box);input(content,'ch54-transfer-reflection','揭示后的解释与修订（可空）',d.reason,'textarea',v=>{d.reason=v;});button(content,'ch54-transfer-reflection-save','另存迁移修订',()=>saveReflection(s));}
  }
  function renderCore(s) { const key=s.core;node('h2',key==='A'?'A · 理想模型刻度手读':'B · 教材观测卡抄读',content);node('p',key==='A'?'固定电池状态、恒温欧姆负载、RA=0、RV理想∞，只改R；源参数暂待你的读数估计。序列14 / 6.5 / 4 / 2.75 / 6.5 Ω。':'教材书92表2，RA=100 Ω，量程0—300 μA，电池真E/r未知；只选R，七槽9 / 8 / 7 / 5 / 4 / 3 / 5 kΩ。重复卡不是新独立观测。',content);node('p','过程标记 '+stages.filter(k=>s.gates[k]).length+'/7，领取不等于完成；模型/卡片不是本次实测。',content,'ch54-gate-status');
    if(!proof()){node('p','请用原生播放器从0、1×播放到真实结束。加载/错误时点击“从0重播本拍”，不要拖动代替。',content);return;}
    node('h3','1 · 首次预测（30真实有效秒）',content);select(content,'ch54-prediction-choice','先保留预测，不以对错开门',choices[key],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},'请选择预测').disabled=!!s.prediction.first_id;input(content,'ch54-prediction-reason','首次预测理由（原文保留）',s.drafts.prediction.reason,'textarea',v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;node('output','',content,'ch54-prediction-seconds');button(content,'ch54-prediction-save','保存首次预测',()=>savePrediction(s));
    if(s.prediction.first_id)node('p','首次理由原文：'+attemptByID(s.prediction.first_id).raw.reason,content,'ch54-first-reason');
    if(!s.gates.prediction)return;node('h3','2 · 独立确认固定条件',content);input(content,'ch54-conditions-check','确认本核固定条件与唯一变量R',acknowledged[key],'checkbox',v=>{acknowledged[key]=v;}).disabled=s.gates.conditions;button(content,'ch54-conditions-confirm','确认条件',()=>saveConditions(s));if(!s.gates.conditions)return;
    renderReading(s);if(!s.gates.records)return;renderReconstruction(s,0);if(s.gates.reconstruction_1)renderReconstruction(s,1);if(!s.gates.reconstruction_2){node('p','两次表达可用退化对；要进入迁移，跨两次至少有一对不同R且程序计算有定义。不要求自己的估计命中或为正。可重交，不覆盖旧尝试。',content);return;}
    renderTransfer(s);if(!s.gates.transfer)return;node('h3','7 · 本核纸笔领取10分钟',content);node('p','两核合计20分钟，基础6 / 中档8 / 拓展6；这里只记录领取。',content);const link=node('a','打开20分钟纸笔单',content,'ch54-paper-link');link.href='paper.html#'+key;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>{suspend('blur');refresh();});button(content,'ch54-paper-receive','已领取本核纸笔部分',()=>receivePaper(s));button(content,'ch54-core-continue','本核七阶段已留痕 · 继续',()=>{if(!learningEligible()||!stages.every(k=>s.gates[k]))return;s.continued=true;continuation?.();});
  }

  const ns='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs,parent) { const e=document.createElementNS(ns,tag);for(const [key,v]of Object.entries(attrs))e.setAttribute(key,String(v));if(parent)parent.append(e);return e; }
  function text(parent,id,content,x,y,size=18,anchor='start') { const e=svgNode('text',{id,x,y,'font-size':size,'text-anchor':anchor,fill:'#263731'},parent);e.textContent=content;return e; }
  function path(parent,id,d) { return svgNode('path',{id,d,fill:'none',stroke:'#344a42','stroke-width':3},parent); }
  function circuit(parent,key,R,prefix='ch54-') {
    const p=id=>prefix+id;
    svgNode('circle',{id:p('source'),cx:100,cy:240,r:24,fill:'#faf8ee',stroke:'#344a42','stroke-width':3},parent);text(parent,p('source-plus'),'+',88,232);text(parent,p('source-minus'),'−',88,258);
    svgNode('rect',{id:p('internal-r'),x:180,y:85,width:70,height:30,fill:'#eee8da',stroke:'#344a42','stroke-width':3},parent);text(parent,p('internal-r-label'),'r 待估',175,65);
    path(parent,p('wire-source-top'),'M100 216 V100 H180');path(parent,p('wire-source-out'),'M250 100 H300');path(parent,p('wire-load-top'),'M300 100 H420 V155');
    svgNode('circle',{id:p('ammeter'),cx:420,cy:175,r:20,fill:'#faf8ee',stroke:'#344a42','stroke-width':3},parent);text(parent,p('ammeter-symbol'),'A',420,182,18,'middle');path(parent,p('wire-ammeter-load'),'M420 195 V230');
    svgNode('rect',{id:p('external-R'),x:405,y:230,width:30,height:60,fill:'#eee8da',stroke:'#344a42','stroke-width':3},parent);path(parent,p('wire-return'),'M420 290 V330 H100 V264');text(parent,p('R-label'),R===null?'R 可变':key==='A'?R+' Ω':R/1000+' kΩ',445,264,17);
    text(parent,p('source-condition'),key==='A'?'稳定源，E / r 待读数估计':'教材观测；电池真 E / r 未知',45,365,17);
    text(parent,p('ammeter-condition'),key==='A'?'理想A：RA=0':'A内含 RA=100 Ω',450,158,16);if(key==='B')text(parent,p('ammeter-range'),'量程0—300 μA',450,184,16);
    if(key==='A'){svgNode('circle',{id:p('voltmeter'),cx:300,cy:220,r:20,fill:'#faf8ee',stroke:'#344a42','stroke-width':3},parent);text(parent,p('voltmeter-symbol'),'V',300,227,18,'middle');path(parent,p('wire-V-top'),'M300 100 V200');path(parent,p('wire-V-return'),'M300 240 V330 H100');text(parent,p('voltmeter-condition'),'理想V，RV=∞',180,395,17);}
  }
  function meters(svg,m,prefix) {
    for(const [kind,y,max,value]of [['I',130,.6,m.I_A],['U',260,3,m.U_V]]){
      path(svg,prefix+'meter-'+kind+'-axis','M650 '+y+' H1100');
      for(let j=0;j<=30;j++)svgNode('line',{id:prefix+'meter-'+kind+'-tick-'+j,x1:650+15*j,x2:650+15*j,y1:y-(j%5?5:9),y2:y+(j%5?5:9),stroke:'#344a42','stroke-width':j%5?1:2},svg);
      for(let j=0;j<=6;j++)text(svg,prefix+'meter-'+kind+'-label-'+j,kind==='I'?(j===0?'0':(j/10).toFixed(2)):(j===0?'0':(j/2).toFixed(1)),650+75*j,y+34,16,j===0?'start':j===6?'end':'middle');
      text(svg,prefix+'meter-'+kind+'-unit',kind==='I'?'A':'V',1120,y+34,16);
      const x=650+450*value/max;svgNode('line',{id:prefix+'meter-'+kind+'-indicator',x1:x,x2:x,y1:y-14,y2:y+14,stroke:'#c8402f','stroke-width':4},svg);
    }
    text(svg,prefix+'meter-notice','模型刻度：分度0.02 A / 0.1 V；输入不吸附、不判命中',620,345,17);
  }
  function card(parent,source,prefix) { const card=node('section',null,parent,prefix+'source-card');card.className='ch54-source-card';node('h3','教材原观测卡（非本次实测）',card);node('p',source.R_print+' '+source.R_unit,card,prefix+'card-R');node('p',source.I_print+' '+source.I_unit,card,prefix+'card-I');node('p','书'+source.book_page+' 表'+source.table_number+' · '+source.card_id+'；既有观测，非本次实测。固定RA=100 Ω，量程0—300 μA。',card,prefix+'card-source'); }
  function drawPlot(svg,s,outside) {
    const key=s.core,view=s.display.view,group=svgNode('g',{id:'ch54-record-plot'},svg);
    const truncated=key==='A'&&view==='truncated',inverse=key==='B'&&view==='inverse';
    const xmin=0,xmax=key==='A'?.6:inverse?10:300,ymin=truncated?1:0,ymax=key==='A'?(truncated?1.6:3):inverse?12:1;
    const X=x=>100+1000*(x-xmin)/(xmax-xmin),Y=y=>790-310*(y-ymin)/(ymax-ymin);
    path(group,'ch54-plot-x-axis','M100 790 H1100');path(group,'ch54-plot-y-axis','M100 790 V480');
    const xt=key==='A'?['0','0.10','0.20','0.30','0.40','0.50','0.60']:inverse?['0','2','4','6','8','10']:['0','50','100','150','200','250','300'];
    const yt=key==='A'?(truncated?['1.00','1.10','1.20','1.30','1.40','1.50','1.60']:['0','0.5','1.0','1.5','2.0','2.5','3.0']):inverse?['0','2','4','6','8','10','12']:['0','0.2','0.4','0.6','0.8','1.0'];
    xt.forEach((label,j)=>{const x=X(Number(label));svgNode('line',{id:'ch54-plot-x-tick-'+j,x1:x,x2:x,y1:785,y2:795,stroke:'#344a42'},group);text(group,'ch54-plot-x-tick-label-'+j,label,x,818,16,'middle');});
    yt.forEach((label,j)=>{const y=Y(Number(label));svgNode('line',{id:'ch54-plot-y-tick-'+j,x1:95,x2:105,y1:y,y2:y,stroke:'#344a42'},group);text(group,'ch54-plot-y-tick-label-'+j,label,85,y+5,16,'end');});
    text(group,'ch54-plot-x-label',key==='A'?'I / A':inverse?'R / kΩ':'I / μA',950,850,19);
    text(group,'ch54-plot-y-label',key==='A'?'U / V':inverse?'(1/I) / (10³ A⁻¹)':'U箱 / V（IR派生）',35,450,19);
    text(group,'ch54-plot-note','学生原读数latest版本；同值重复点不抖动。参考/迁移不入本图；所引版本见重构。',100,885,16);
    if(truncated){path(group,'ch54-U-break','M94 772 L100 766 L106 772 M94 783 L100 777 L106 783');text(group,'ch54-U-bottom-notice','底边U=1.00 V，非0',100,465,17);}
    for(const r of s.records){const a=attemptByID(r.latest_entry_id),p=a.parsed;const x=key==='A'?p.I_A:inverse?r.R_ohm/1000:finite(p.I_A*1e6),y=key==='A'?p.U_V:inverse?(p.inverse_I_Ainv===null?null:p.inverse_I_Ainv/1000):p.Ubox_V;
      if(x===null||y===null||!Number.isFinite(x)||!Number.isFinite(y)||x<xmin||x>xmax||y<ymin||y>ymax){node('p',r.record_id+' @ '+a.attempt_id+'：原I='+fmt(p.I_A)+' A；x='+fmt(x)+'，y='+fmt(y)+'；超出当前窗口或派生量未定义，原行仍保留。',outside);continue;}
      const c=svgNode('circle',{id:'ch54-point-'+r.record_seq,cx:X(x),cy:Y(y),r:5,fill:'#2f6fd0',stroke:'#173d70','stroke-width':1},group);const title=svgNode('title',{},c);title.textContent=r.record_id+' @ '+a.attempt_id;
    }
    if(!teacher.hide_solutions)s.reconstructions.forEach((r,index)=>{const a=attemptByID(r.saved_attempt_id),c=a?.calculation;if(!c?.defined)return;
      // Convert the already-computed straight line into displayed axis units.
      const slope=key==='A'?c.slope:inverse?c.slope:-c.r_apparent_ohm/1e6,intercept=key==='A'?c.intercept:inverse?c.intercept/1000:c.E_est_V;
      const points=[];function point(x,y){if(Number.isFinite(x)&&Number.isFinite(y)&&x>=xmin&&x<=xmax&&y>=ymin&&y<=ymax&&!points.some(p=>p[0]===x&&p[1]===y))points.push([x,y]);}
      point(xmin,slope*xmin+intercept);point(xmax,slope*xmax+intercept);if(slope!==0){point((ymin-intercept)/slope,ymin);point((ymax-intercept)/slope,ymax);}
      if(points.length>=2)svgNode('line',{id:'ch54-estimate-line-'+(index+1),x1:X(points[0][0]),y1:Y(points[0][1]),x2:X(points[1][0]),y2:Y(points[1][1]),stroke:index?'#c8402f':'#1f8a5f','stroke-width':2,'stroke-dasharray':index?'8 5':'4 3'},group);
    });
  }
  function renderScience() { scienceHost.replaceChildren();const s=current();if(!s||!s.gates.conditions||!proof())return;
    const canvas=node('div',null,scienceHost);canvas.className='ch54-canvas';const svg=svgNode('svg',{id:'ch54-science-svg',viewBox:'0 0 1200 900',width:1200,height:900,role:'img','aria-label':s.core==='A'?'理想电路、模型刻度与学生原读数点图':'教材观测电路与学生抄读点图'},canvas);
    circuit(svg,s.core,s.setting_R_ohm);const source=sourceFor(s.core,s.setting_R_ohm);
    if(s.core==='A'){meters(svg,source,'ch54-');if(run.sources.A[source.condition_id]&&!teacher.hide_solutions)text(svg,'ch54-reading-reference','模型参考，非测得真值：I='+fmt(source.I_A)+' A；U='+fmt(source.U_V)+' V',620,385,18);}
    else{card(canvas,source,'ch54-');disclose('B',source);}
    const outside=node('div',null,scienceHost,'ch54-plot-outside');outside.setAttribute('aria-label','越轴或未定义原记录（不裁值）');drawPlot(svg,s,outside);
  }
  function updateDemo() { teacher.demo.source=sourceFor(teacher.demo.core,teacher.demo.R_ohm); }
  function renderDemo(host) { if(!teacher.demo.enabled)return;node('div','来源：教师独立示范，不属于学生记录；不改变学生来源、attempt_seq或分数。',host,'ch54-teacher-source-notice');const scroll=node('div',null,host);scroll.className='ch54-scroll';scroll.tabIndex=0;const canvas=node('div',null,scroll);canvas.className='ch54-demo-canvas';const svg=svgNode('svg',{id:'ch54-teacher-science-svg',viewBox:'0 0 1200 430',width:1200,height:430,role:'img','aria-label':'教师独立示范'},canvas);circuit(svg,teacher.demo.core,teacher.demo.R_ohm,'ch54-demo-');if(teacher.demo.core==='A')meters(svg,teacher.demo.source,'ch54-demo-');else card(canvas,teacher.demo.source,'ch54-demo-'); }
  function renderTeacher() { teacherHost.replaceChildren();if(!teacher.open)return;const box=node('section',null,teacherHost,'ch54-teacher-panel');node('h2','教师 · 本机独立面板',box);node('p','不是联网全班统计，不授安全操作权限。教师面板/示范暂停学生预测，关闭后须显式恢复；示范不能授学生门。',box);
    button(box,'ch54-teacher-close','关闭教师面板',()=>{teacher.open=false;teacher.demo.enabled=false;teacher.demo.source=null;reasons.delete('teacher');reasons.delete('demo');resumeRequired=true;setPlaying(false);status='面板已关闭，请点击“显式恢复”。锁/藏设置仍保留。';render();});
    input(box,'ch54-teacher-lock','锁学生R，不代设',teacher.parameter_locked,'checkbox',v=>{teacher.parameter_locked=v;refresh();});
    input(box,'ch54-teacher-hide','隐藏解答与估计，不删原读数',teacher.hide_solutions,'checkbox',v=>{teacher.hide_solutions=v;render();drawPassive(P.i);});
    input(box,'ch54-teacher-chain','本机问题链（原文）',teacher.question_chain,'textarea',v=>{teacher.question_chain=v;});button(box,'ch54-teacher-chain-save','保存本机问题链',()=>{teacher.chain_history.push({event_id:session+'-teacher-'+(++teacher.event_seq),text:teacher.question_chain});status='本机问题链原文已留存，请及时导出JSON。';refresh();});
    node('p','原7题首次本机分布，非全班',box);node('pre',JSON.stringify(SCORE,null,2),box,'ch54-teacher-distribution');
    input(box,'ch54-teacher-demo-toggle','教师独立示范（非学生证据）',teacher.demo.enabled,'checkbox',v=>{teacher.demo.enabled=v;if(v){suspend('demo');updateDemo();}else{teacher.demo.source=null;reasons.delete('demo');resumeRequired=true;}renderTeacher();refresh();});
    if(teacher.demo.enabled){select(box,'ch54-teacher-demo-scope','独立示范来源',[['A','A 理想模型示范'],['B','B 教材观测示范']],teacher.demo.core,v=>{teacher.demo.core=v;if(!sequences[v].includes(teacher.demo.R_ohm))teacher.demo.R_ohm=sequences[v][0];updateDemo();renderTeacher();});select(box,'ch54-teacher-demo-setting','独立示范R',settings(teacher.demo.core),teacher.demo.R_ohm,v=>{teacher.demo.R_ohm=Number(v);updateDemo();renderTeacher();});renderDemo(box);}
    node('div','有限RV只作指定接法的纸笔定性讨论：A电压表跨源端会分流；不能把此偏差方向套到任何表计接法。这里不提供RV数值模拟或实物短接。',box,'ch54-teacher-qualitative');
  }
  function render() { document.body.classList.toggle('ch54-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();if(s)renderCore(s);else{node('h2',BEATS[P.i]?.title||'本地证据课',content);node('p',proof()?'本拍真实媒体已结束；继续仍受原题或本核过程条件约束。':'本拍专属图文随原生旁白展示。加载错误请从0重播；关闭面板后显式恢复。',content);if(![3,5,10,11].includes(P.i))button(content,'ch54-beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();});if(P.i===11){node('p','A '+stages.filter(k=>run.sections.A.gates[k]).length+'/7，B '+stages.filter(k=>run.sections.B.gates[k]).length+'/7；仅统计过程。completed / causalVerified / completionVerified 恒为false；纸笔完成质量待教师核。',content,'ch54-finish-summary');node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开20分钟纸笔单',content);a.href='paper.html#B';a.target='_blank';}}
    renderTeacher();renderScience();refresh();
  }
  function refresh() { if(statusNode.textContent!==status)statusNode.textContent=status;run.score=clone(SCORE);const s=current();const e=byID('ch54-prediction-seconds');if(e&&s){const value='预测真实有效秒 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s';if(e.textContent!==value)e.textContent=value;}const disable=(id,v)=>{const el=byID(id);if(el)el.disabled=v;};
    for(const id of ['prediction-save','conditions-confirm','record-save','record-revision-save','reconstruction-1-save','reconstruction-2-save','transfer-predict','transfer-reveal','transfer-reflection-save','paper-receive'])disable('ch54-'+id,!learningEligible()||id==='transfer-predict'&&!!s?.transfer.reveal_id);
    disable('ch54-core-continue',!learningEligible()||!s||!stages.every(k=>s.gates[k]));disable('ch54-setting',!learningEligible()||teacher.parameter_locked);disable('ch54-beat-continue',!eligible());disable('ch54-resume',!environmentClear());disable('ch54-export-csv',run.sections.A.records.length!==5||run.sections.B.records.length!==7);
    const notice=byID('ch54-hidden-notice');if(notice)notice.hidden=!teacher.hide_solutions;
    byID('ui').inert=teacher.open||resumeRequired||helpOpen()||!proof();
  }

  function maxReachable() { for(let i=0;i<ids.length;i++){if(!run.media[ids[i]].at(-1)?.proof)return i;if(i===1&&!run.sections.A.continued||i===6&&!run.sections.B.continued)return i;if([3,5,10].includes(i)&&!run.quiz_done[ids[i]])return i;}return 11; }
  const navigation={last_blocked:null};
  function resolveIndex(i) { return Math.min(Number.isInteger(i)?Math.max(0,Math.min(11,i)):0,maxReachable()); }
  function blockNavigation(requested) { navigation.last_blocked={requested_index:requested,resolved_index:resolveIndex(requested),reason:'请先完成当前媒体、原题与本核过程条件'};status='目标拍尚不可达；保留当前画面、原文与版本。';refresh(); }
  CHAPTER.film=false;CHAPTER.lead=false;CHAPTER.minutes=40;
  CHAPTER.guardStep=requested=>{const resolved=resolveIndex(requested);if(P.started&&requested!==resolved){blockNavigation(requested);throw new RangeError('第54课：目标拍尚不可达；当前画面与原记录未改变。');}if(P.started&&resolved!==P.i)advance(performance.now());return resolved;};
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url.href);}
  function historyReplace(href) { window.history.replaceState(window.history.state,'',href); }
  function snapshot() { return freeze(clone({schema_id:'ch54.ui.snapshot.v1',session_id:session,attempt_seq:attemptSeq,current_run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,active_core:coreKey(),current_run:{...run,score:clone(SCORE)},history,media,suspension:{reasons:[...reasons],resume_required:resumeRequired,eligible:learningEligible()},teacher,navigation:{max_reachable_index:maxReachable(),last_blocked:navigation.last_blocked},export:{json_available:true,csv_available:run.sections.A.records.length===5&&run.sections.B.records.length===7},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch54UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function csvText(value) { if(value===null||value===undefined)return '';let str=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))str="'"+str;return /[",\r\n]/.test(str)?'"'+str.replaceAll('"','""')+'"':str; }
  function download(name,text,type) { const url=URL.createObjectURL(new Blob([text],{type})),a=node('a',null,document.body);a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000); }
  function exportJSON() { const data={schema_id:'ch54.records.v1',session_id:session,attempt_seq:attemptSeq,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false,errors};download('ch54-'+run.run_id+'-records.json',JSON.stringify(data,null,2),'application/json;charset=utf-8');status='已请求下载原文JSON；请核对本机文件确实存在，刷新前及时留存。';refresh(); }
  function exportCSV() { if(run.sections.A.records.length!==5||run.sections.B.records.length!==7)return;const rows=[];
    for(const key of ['A','B']){const s=run.sections[key],prediction=attemptByID(s.prediction.first_id);for(const r of s.records){const first=attemptByID(r.first_entry_id),latest=attemptByID(r.latest_entry_id),source=run.sources[key][r.source_id];const row={schema_id:'ch54.main.csv.v1',session_id:session,run_id:run.run_id,record_id:r.record_id,record_seq:r.record_seq,core:key,slot:r.slot,source_kind:r.source_kind,source_id:r.source_id,condition_id:r.condition_id,R_ohm:r.R_ohm,R_A_ohm:key==='A'?0:100,first_entry_id:r.first_entry_id,latest_entry_id:r.latest_entry_id};
      for(const [prefix,a]of [['first',first],['current',latest]]){row[prefix+'_R_raw']=a.raw.R_text;row[prefix+'_R_unit']=a.raw.R_unit;row[prefix+'_I_raw']=a.raw.I_text;row[prefix+'_I_unit']=a.raw.I_unit;row[prefix+'_U_raw']=a.raw.U_text;row[prefix+'_U_unit']=a.raw.U_unit;row[prefix+'_note_raw']=a.raw.note;}
      Object.assign(row,{student_R_ohm:latest.parsed.R_ohm,student_I_A:latest.parsed.I_A,student_U_V:latest.parsed.U_V,student_Ubox_V:latest.parsed.Ubox_V,student_invI_Ainv:latest.parsed.inverse_I_Ainv,source_I_A:source.I_A,source_U_V:key==='A'?source.U_V:null,prediction_id:s.prediction.first_id,prediction_choice:prediction.raw.choice,prediction_reason:prediction.raw.reason,revision_count:r.revision_ids.length,warnings_json:JSON.stringify(latest.warnings),row_state:'complete'});rows.push(csvFields.map(k=>csvText(row[k])).join(','));}
    }
    download('ch54-'+run.run_id+'-main.csv',csvFields.join(',')+'\r\n'+rows.join('\r\n')+'\r\n','text/csv;charset=utf-8');status='已请求下载12×41主CSV；保留原ID、首稿与latest版本，请核对实际文件。';refresh();
  }
  function newRun() { advance(performance.now());run.score=clone(SCORE);run.closed=true;history.push(freeze(clone(run)));runNumber++;run=freshRun();for(const k of Object.keys(SCORE))delete SCORE[k];acknowledged={A:false,B:false};media=null;reasons.clear();resumeRequired=true;lastNow=performance.now();teacher.open=false;teacher.parameter_locked=false;teacher.hide_solutions=false;teacher.demo={enabled:false,core:'A',R_ohm:14,source:null};navigation.last_blocked=null;hideCover();seek(0,false);resumeRequired=true;reasons.add('manual');setPlaying(false);status='旧run已完整归档。新run从intro的0开始，点击“显式恢复”；attempt序号不回零。';render(); }
  button(controls,'ch54-pause','暂停本地过程',()=>{suspend('manual');refresh();});button(controls,'ch54-resume','显式恢复',resume);
  button(controls,'ch54-media-replay','从0重播本拍',()=>{advance(performance.now());reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'ch54-teacher-open','教师 · 本机',()=>{suspend('teacher');teacher.open=true;render();});button(controls,'ch54-export-json','下载原文JSON（含未完成与错误）',exportJSON);button(controls,'ch54-export-csv','下载当前12行主CSV',exportCSV,true);button(controls,'ch54-new-run','另开新run并保留旧run',newRun);
  node('p','教师已隐藏解答、数码参考、估计及解答线；原手读、训练卡和原ID仍可见，下载未删改。',controls,'ch54-hidden-notice').hidden=true;
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(resolveIndex(i)!==i){event.preventDefault();event.stopImmediatePropagation();blockNavigation(i);}},true);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,audio,[contenteditable]')||P.keys&&!eligible())event.stopPropagation();});
  document.addEventListener('keydown',event=>{
    if(teacher.open&&!event.target.closest('#ch54-lab')&&!['Tab','Escape'].includes(event.key)){event.stopImmediatePropagation();return;}
    if(P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch54-lab')&&!['Tab','Escape','?'].includes(event.key)){event.stopImmediatePropagation();return;}
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&resolveIndex(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blockNavigation(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  byID('bRestart').onclick=e=>{if(e.isTrusted)newRun();};
  const originalPlay=byID('bPlay').onclick;
  byID('bPlay').onclick=e=>{if(!e.isTrusted)return;if(resumeRequired){resume(e);return;}if(proof()){suspend('player');refresh();return;}originalPlay(e);};

  const passiveRows={
    intro:[['title','本课：实验设计、表计读数、原记录与版本'],['question','不同编号，就一定能求出E和r吗？'],['route','先预测 → 手读/抄读 → 选原ID解释 → 新条件'],[null,'模型刻度和教材观测都不是刚完成的实物测量']],
    principle:[['go','A接法：A串负载，V跨源端；两表理想'],['conditions','唯一变量R；五原行，含一次重复条件'],['question','不同编号是否足够？换轴起点会改变判断吗？'],['record','先保存预测；确认条件后手读，不设逐条等待']],
    circuit:[['go','理想V不分流，A读数才可当源电流'],['relation','稳定线性源：U=E−Ir；两点须有电流差'],['care','先核量程、极性与串联限流，从大外阻开始'],[null,'模型不提供任何持续大电流的实物安全时长']],
    q1:[[null,'原题：U—I图纵轴截距的物理意义'],[null,'限稳定线性源、路端U与源电流I'],[null,'先从单位与所测物理量判断'],[null,'本机首次作答保留；不是实验理解认证']],
    data:[['go','描自己的原读数；修订更新latest，旧引用不动'],['combine','A：截距对应E，斜率相反数对应r'],['boundary','截断底边不是U=0；求斜率要带单位'],[null,'模型零残差不是独立测量验证；多点不消系统误差']],
    q2:[[null,'原题：U—I图斜率绝对值的物理意义'],[null,'限稳定线性源、路端U与源电流I'],[null,'按实际轴刻度和单位，不按画面倾斜角'],[null,'本机首次作答保留；不替换原题对象']],
    safety:[['go','B接法：只有串联A与电阻箱，没有V'],['source','教材已有观测；RA=100 Ω，量程0—300 μA'],['question','仅R/I能否求参？斜率总能直接当电池r吗？'],['record','先保存判断；再抄七行含重复卡，源值与抄读分开']],
    methodcard:V23.workedRows(LESSON23),
    review:[['r1','A截断底边非0；斜率必须按实际单位'],['r2','B的U箱=IR是派生，不是V实测或路端U'],['r3','两图同源，不是独立验证；B真E/r未知'],['r4','有限RV只在指定接法纸笔讨论，不泛化偏差方向']],
    wrap:[['w1','① 先预测、单变量、保原读数，不拿参考替稿'],['w2','② 两次重构留ID和版本；重复条件非独立证据'],['w3','③ 迁移先猜后揭，理由非空不等于理解'],['w4','④ 纸笔20分钟：基础6 / 中档8 / 拓展6']],
    final1:[[null,'五道原练习；原完整对象与首次分数保留'],[null,'p1/2：稳定线性源，I按源电流或已校正'],[null,'p3/4：串联限流；短路仅模型外推，禁止实做'],[null,'p5：多点不消系统误差，模型不验证自己']],
    finish:[['record','屏幕只汇总过程记录与原7题首次分数'],['paper','两核纸笔共20分钟，完成质量交教师核看'],['boundary','A模型不验证自己；B真参数仍未知'],[null,'及时导出原文JSON与12×41主CSV；刷新会丢失']]
  };
  const titles=['先留下两个判断','A · 理想表手读任务','A · 接法与条件','快速检查','A · 原读数与坐标轴','快速检查','B · 只有A表的抄读任务','例题精讲 · 用两组读数求电源参数','两种证据，不混单位','收成四点','课后练习','过程记录与纸笔待核'];
  let passive=null,renderGeneration=0;
  function wrapText(group,id,str,x,y,max=33,size=25) { const lines=[];let line='';for(const ch of str){line+=ch;if(line.length>=max){lines.push(line);line='';}}if(line)lines.push(line);lines.forEach((s,j)=>text(group,id+'-'+j,s,x,y+j*32,size)); }
  function drawPassive(i,marks) { renderGeneration++;const generation=renderGeneration;byID('scene').replaceChildren();const group=svgNode('g',{id:'ch54-beat-'+ids[i]},byID('scene'));text(group,'ch54-passive-'+ids[i]+'-title',titles[i],650,55,34);circuit(group,i===6||i>=8?'B':'A',null,'ch54-passive-'+ids[i]+'-');
    wrapText(group,'ch54-passive-'+ids[i]+'-context',i===1?'先判断、后读数；此处没有E/r真值或结果针位':i===6?'电池真E/r未知；先判断，后读教材训练卡':i===7?'同一电源；电压表测U，电流表测I，换负载取得两组读数':i>=8?'原编号、引用版本、自己估计与程序计算分开':'稳定条件、理想表与单一R；原判断不覆盖',55,470,20,25);
    if(i===11)wrapText(group,'ch54-passive-finish-count','A '+stages.filter(k=>run.sections.A.gates[k]).length+'/7；B '+stages.filter(k=>run.sections.B.gates[k]).length+'/7；完成认证始终为false',55,650,22,24);
    const rows=passiveRows[ids[i]].map(([mark,str],j)=>{const y=155+j*165;const row=svgNode('g',{id:'ch54-passive-'+ids[i]+'-mark-'+(mark||j)},group),box=svgNode('rect',{x:640,y:y-48,width:895,height:140,rx:12,fill:'#eef1e7',stroke:'#c7cfc0','stroke-width':2},row);if(teacher.hide_solutions&&i!==1&&i!==6)str='教师已隐藏解答图文；原手读、教材训练卡及原ID不删。';wrapText(row,'ch54-passive-'+ids[i]+'-text-'+j,str,665,y,32,25);return {box,at:mark?(marks?marks(mark):TIMINGS[ids[i]].marks[mark]??0):0};});passive={generation,index:i,group,rows};
  }
  function invalidate(kind) { if(!media)return;advance(performance.now());media.proof=false;if(kind==='seek')media.seek_invalidated=true;if(kind==='rate')media.rate_invalidated=true;suspend('media_invalid');status='本代媒体已失去资格；旧记录和阶段不擦。请点击“从0重播本拍”，不要拖动或倍速代替。';render(); }
  function sampleMedia() { const a=P.audio;if(!a||!media||media.generation!==P.gen)return;media.duration_s=finite(a.duration);media.current_time_s=finite(a.currentTime)??0;media.playback_rate=finite(a.playbackRate)??1; }
  function bindMedia(i,done) { continuation=done;quizMounted=false;for(const old of mediaHost.querySelectorAll('audio')){old.removeAttribute('id');old.remove();}const a=P.audio,generation=P.gen;
    media={beat_id:ids[i],generation,proof:false,from_start:!!a&&a.currentTime<.001,playing_trusted:false,ended_trusted:false,seek_invalidated:false,rate_invalidated:false,error_code:null,duration_s:a?finite(a.duration):null,current_time_s:a?finite(a.currentTime)??0:0,playback_rate:a?finite(a.playbackRate)??1:1,started_wall_ms:null,ended_wall_ms:null};const record=media;run.media[ids[i]].push(record);
    reasons.delete('media_invalid');reasons.delete('player');reasons.delete('manual');resumeRequired=teacher.open||teacher.demo.enabled||helpOpen()||document.hidden||!document.hasFocus();lastNow=performance.now();
    if(a){a.id='ch54-native-audio';a.controls=true;a.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(a);const mine=()=>P.audio===a&&P.gen===generation&&media===record;const on=(type,fn)=>{a.addEventListener(type,fn);P.cleanup.push(()=>a.removeEventListener(type,fn));};
      on('playing',event=>{if(!mine())return;sampleMedia();if(event.isTrusted){if(!record.playing_trusted)record.from_start=record.from_start&&a.currentTime<=.25;record.playing_trusted=true;record.started_wall_ms??=performance.now();}if(resumeRequired||!environmentClear())setPlaying(false);else if(event.isTrusted&&!P.playing){hideCover();setPlaying(true);}});
      on('pause',()=>{if(mine()&&!a.ended&&Number.isFinite(a.duration)&&a.currentTime<a.duration-.001&&P.started){suspend('player');refresh();}});
      on('seeking',()=>{if(mine()&&(record.playing_trusted||a.currentTime>.001))invalidate('seek');});on('ratechange',()=>{if(mine()&&a.playbackRate!==1)invalidate('rate');});
      on('error',()=>{if(mine()&&a.error&&a.error.code!==1){record.error_code=a.error.code;invalidate('error');}});
      on('ended',event=>{if(!mine())return;advance(performance.now());sampleMedia();record.ended_trusted=event.isTrusted;record.ended_wall_ms=performance.now();record.proof=event.isTrusted&&a.ended&&record.playing_trusted&&record.from_start&&!record.seek_invalidated&&!record.rate_invalidated&&!record.error_code&&a.playbackRate===1;lastNow=performance.now();status=record.proof?'本拍真实原速媒体已结束；继续独立过程操作，不认证理解。':'未获得媒体资格，请从0重播本拍。';if(record.proof)mountQuiz();render();});
      if(a.playbackRate!==1||P.rate!==1){record.rate_invalidated=true;resumeRequired=true;setPlaying(false);status='不是1×媒体，请点击“从0重播本拍”。';}
    }render();
  }
  function mountQuiz() { if(quizMounted||!proof()||![3,5,10].includes(P.i))return;quizMounted=true;const i=P.i,generation=P.gen;const done=()=>{if(P.gen!==generation||!proof()||!eligible())return;run.quiz_done[ids[i]]=true;run.score=clone(SCORE);continuation?.();};if(i===10)V23.askPractice(LESSON23,done);else V23.askBeat(LESSON23,i,done);node('p',i===10?'条件澄清（原题不改）：p1稳定线性源、路端U与源I；p2的2 A是源电流；p3正确串联限流；p4仅U真0、r>0的模型外推，禁止实物短接；p5多点不消系统误差/漂移，模型零残差不是独立验证。':'条件澄清（原题不改）：稳定线性源，U为路端电压，I为源电流或已作相应校正；斜率按实际单位而非画面倾角。',byID('ui'),'ch54-question-clarifier'); }
  BEATS.forEach((beat,i)=>{beat.title=titles[i];beat.run=marks=>drawPassive(i,marks);beat.ask=done=>bindMedia(i,done);});
  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();status='帮助已关闭，请点击“显式恢复”。';}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame54() { advance(performance.now());sampleMedia();if(passive&&passive.generation===renderGeneration&&passive.index===P.i&&passive.group.isConnected)for(const row of passive.rows){const stroke=P.t>=row.at?'#1f8a5f':'#c7cfc0';if(row.box.getAttribute('stroke')!==stroke)row.box.setAttribute('stroke',stroke);}refresh();requestAnimationFrame(frame54); }
  requestAnimationFrame(frame54);
}());
/* CH54_UI_APPEND_END_v1 */
