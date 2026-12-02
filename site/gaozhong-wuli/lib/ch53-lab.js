/* ch53: static source with a series internal resistance. */
(function () {
  'use strict';

  const rules = {
    'core.A': { E: 6, r: 2, allowed: [1, 2, 4, 6, 10] },
    'core.B': { E: 6, r: 2, allowed: [0.5, 1, 2, 4, 8] },
    'transfer.A': { E: 9, r: 1, R: 2 },
    'transfer.B.power': { E: 8, r: 2, R: 2 },
    'transfer.B.efficiency': { E: 8, r: 2, R: 6 },
    'boundary.open': { E: 6, r: 2, R: null },
    'boundary.short': { E: 6, r: 2, R: 0 }
  };

  function owns(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function model(request) {
    if (request === null || typeof request !== 'object' || Array.isArray(request)) {
      throw new TypeError('Expected a plain request object.');
    }
    const prototype = Object.getPrototypeOf(request);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Expected Object.prototype or null prototype.');
    }
    const descriptors = Object.getOwnPropertyDescriptors(request);
    const keys = Reflect.ownKeys(descriptors);
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || !descriptor.enumerable || !owns(descriptor, 'value')) {
        throw new TypeError('Only enumerable string data properties are accepted.');
      }
    }
    if (!owns(descriptors, 'scope') || typeof descriptors.scope.value !== 'string') {
      throw new TypeError('Expected a scope string.');
    }
    const scope = descriptors.scope.value;
    if (!owns(rules, scope)) {
      throw new TypeError('Unknown scope.');
    }
    const rule = rules[scope];
    const core = scope === 'core.A' || scope === 'core.B';
    if (keys.length !== (core ? 2 : 1) || (core && !owns(descriptors, 'R_ohm'))) {
      throw new TypeError('Request keys do not match this scope.');
    }
    let R = rule.R;
    if (core) {
      R = descriptors.R_ohm.value;
      if (typeof R !== 'number' || !Number.isFinite(R)) {
        throw new TypeError('R_ohm must be a finite number.');
      }
      if (!rule.allowed.includes(R)) {
        throw new RangeError('R_ohm is outside this scope.');
      }
    }

    const E = rule.E;
    const r = rule.r;
    const open = R === null;
    const I = open ? 0 : E / (R + r);
    const U = open ? E : I * R;
    const internalDrop = I * r;
    const sourcePower = E * I;
    const externalPower = U * I;
    const internalPower = I * I * r;
    const efficiency = open ? null : R / (R + r);

    return Object.freeze({
      schema_id: 'ch53.model.v1',
      model_id: 'ch53.science.v1:' + scope,
      scope: scope,
      validity: 'valid',
      condition_id: 'ch53.conditions.v1:' + scope + ';E=' + E + ';r=' + r + ';R=' + (open ? 'open' : R),
      topology: open ? 'open' : (R === 0 ? 'external-short' : 'closed-ohmic'),
      E_V: E,
      r_ohm: r,
      R_ohm: R,
      I_A: I,
      U_V: U,
      Uinternal_V: internalDrop,
      Psource_W: sourcePower,
      Pexternal_W: externalPower,
      Pinternal_W: internalPower,
      eta: efficiency,
      reason_code: null
    });
  }

  globalThis.Ch53Lab = Object.freeze({ model: model });
}());
/* CH53_KERNEL_END_v1 */

/* ch53 chapter-local controller: the 3164-byte scientific prefix is immutable. */
(() => {
  'use strict';
  if (typeof document === 'undefined') return;
  const K=globalThis.Ch53Lab;
  const ids=['intro','emf','law','q1','terminal','q2','power','methodcard','review','wrap','final1','finish'];
  const gateKeys=['prediction','conditions','trials','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequences={A:[1,2,4,6,10,4],B:[0.5,1,2,4,8,2]};
  const choices={A:[['u_equals_E','U总等于E'],['u_decreases_as_R_increases','外阻越大U越低'],['u_increases_as_R_increases','外阻越大U越高'],['unsure','不确定']],B:[['efficiency_max_is_power_max','1. 效率最高时输出也最大'],['power_peaks_near_r','2. 输出功率可能在中间取最大'],['unsure','3. 不确定']]};
  const scopes=[['core.A','core.A 核心A'],['core.B','core.B 核心B'],['transfer.A','transfer.A 迁移A'],['transfer.B.power','transfer.B.power 迁移B功率'],['transfer.B.efficiency','transfer.B.efficiency 迁移B效率'],['boundary.open','boundary.open 开路'],['boundary.short','boundary.short 外短路']];
  const csvFields='session_id,run_id,attempt_id,attempt_seq,target_slot,completed_slot,prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,setting_unit,schema_id,model_id,scope,validity,condition_id,topology,E_V,r_ohm,R_ohm,I_A,U_V,Uinternal_V,Psource_W,Pexternal_W,Pinternal_W,eta,reason_code,observed_effective_s,wall_elapsed_s,record_state'.split(',');
  const clone=x=>JSON.parse(JSON.stringify(x));
  function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
  const byID=id=>document.getElementById(id), nonempty=s=>s.trim().length>0;
  const session='ch53-'+crypto.randomUUID();
  let runNumber=1,attemptSeq=0,eventSeq=0,activeID=null,media=null,continuation=null,quizMounted=false;
  let lastNow=performance.now(),resumeRequired=false,renderGeneration=0,status='先从0原速播放本拍，真实结束后开始本地任务。';
  const reasons=new Set(),errors=[],history=[],mediaHistory=Object.fromEntries(ids.map(id=>[id,[]]));
  const trialClocks=new WeakMap();
  const teacher={open:false,parameter_locked:false,hide_values:false,question_chain:'',chain_history:[],preview:{enabled:false,scope:'core.A',setting_value:1,model:null}};
  const freshBoundary=()=>({available:false,selection:'boundary.open',reason:'',display_model:null,attempts:[]});
  function section(key){return {scope:'core.'+key,phase:'media',continued:false,gates:Object.fromEntries(gateKeys.map(k=>[k,false])),
    prediction:{effective_seconds:0,draft:{choice:'',reason:''},first:null,attempts:[]},conditions:{acknowledged:false,confirmed:false},
    setting:{name:'R_ohm',value:sequences[key][0],unit:'Ω',sequence:[...sequences[key]],locked:false},trials:[],
    reconstructions:[1,2].map(()=>({accepted:false,reference_id:null,reason:'',draft:{reference_id:'',reason:''},attempts:[]})),
    transfer:{draft:{one:'',two:'',reason:''},attempts:[],matched:false},paper:{received:false,completed:false,planned_minutes:10}};}
  function freshRun(){return {run_id:session+'-run-'+runNumber,sections:{A:section('A'),B:section('B')},boundary:freshBoundary(),quiz_done:{},score:{}};}
  let run=freshRun();
  const mode=()=>P.i===1?'A':P.i===6?'B':null;
  const current=()=>mode()?run.sections[mode()]:null;
  const trial=()=>activeID?Object.values(run.sections).flatMap(s=>s.trials).find(t=>t.attempt_id===activeID):null;
  const complete=s=>s.trials.filter(t=>t.state==='complete');
  const completeList=()=>Object.values(run.sections).flatMap(complete);
  const proof=()=>!!media&&media.beat_index===P.i&&media.generation===P.gen&&media.proof;
  const helpOpen=()=>!byID('help').hidden;
  const environmentClear=()=>!document.hidden&&document.hasFocus()&&!helpOpen()&&!teacher.open&&!teacher.preview.enabled;
  const eligible=()=>P.started&&proof()&&environmentClear()&&!resumeRequired&&!reasons.size&&P.playing;
  const allowed=()=>eligible()&&!!current();
  const eventID=kind=>session+'-event-'+(++eventSeq)+'-'+kind;
  // The sole scientific source. No science equations are evaluated in this suffix.
  const request=(scope,R)=>K.model(scope==='core.A'||scope==='core.B'?{scope,R_ohm:R}:{scope});
  function advance(now){
    if(now<lastNow)return;
    const delta=now-lastNow;lastNow=now;
    const t=trial(),s=current(),counting=eligible()&&!!s;
    if(t&&t.state==='active'){
      const clock=trialClocks.get(t),elapsed=now-t._wall_start;
      if(!counting)clock.excluded_ms+=now-clock.last_ms;
      clock.last_ms=now;
      t.wall_elapsed_s=elapsed/1000;
      t.observed_effective_s=(elapsed-clock.excluded_ms)/1000;
      t.can_complete=t.observed_effective_s>=4;
    }
    if(counting&&!s.gates.prediction)s.prediction.effective_seconds+=delta/1000;
  }
  const reasonLabels={manual:'手动暂停',player:'播放器暂停',help:'帮助面板',teacher:'教师面板',preview:'教师预览',blur:'窗口失焦',hidden:'页面隐藏','media-invalidated':'媒体资格失效'};
  function suspend(reason){advance(performance.now());reasons.add(reason);resumeRequired=true;setPlaying(false);lastNow=performance.now();status='已暂停：'+(reasonLabels[reason]||'离开当前操作')+'。面板关闭或回到前台后，请点击“显式恢复”。';}
  function resume(e){
    if(!e.isTrusted||!environmentClear())return;
    if(media?.seek_invalidated||media?.rate_invalidated||media?.error_code){status='本拍媒体资格已失效，请点击“从0重播本拍”，不能拖动代替。';refresh();return;}
    advance(performance.now());reasons.clear();resumeRequired=false;hideCover();setPlaying(true);status='已显式恢复，不补暂停期间秒数。';render();
  }
  function cancel(reason){advance(performance.now());const t=trial();if(!t)return;
    t.state='incomplete';t.incomplete_reason=reason;t.completed_slot=null;t.endpoint=null;t.can_complete=false;delete t._wall_start;activeID=null;
  }
  function phase(s,isCurrent=true){if(isCurrent&&!proof())return 'media';const k=gateKeys.find(k=>!s.gates[k]);return k==='paper_received'?'paper':k||'ready';}
  function sync(s,isCurrent){s.phase=phase(s,isCurrent);s.complete_count=complete(s).length;s.completed_attempt_ids=complete(s).map(t=>t.attempt_id);s.target_slot=s.complete_count<6?s.complete_count+1:null;s.gate_count=gateKeys.filter(k=>s.gates[k]).length;s.next_gate=gateKeys.find(k=>!s.gates[k])||null;s.setting.locked=teacher.parameter_locked;}
  const nav={last_blocked:null};
  function maxReachable(){for(let i=0;i<ids.length;i++){
    if(!mediaHistory[ids[i]].at(-1)?.proof)return i;
    if(i===1&&!run.sections.A.continued||i===6&&!run.sections.B.continued)return i;
    if([3,5,10].includes(i)&&!run.quiz_done[ids[i]])return i;
  }return 11;}
  CHAPTER.film=false;CHAPTER.lead=false;
  function targetIndex(requested){return Math.min(Number.isInteger(requested)?Math.max(0,Math.min(11,requested)):0,maxReachable());}
  function refuseNavigation(requested){nav.last_blocked={requested_index:requested,resolved_index:targetIndex(requested),reason:'请先完成当前媒体与本课过程条件'};status='此拍尚不可达；当前画面和原记录保留。';refresh();}
  CHAPTER.guardStep=requested=>{
    const resolved=targetIndex(requested);
    // Global exported seek/start are const. A refused direct engine API call aborts
    // synchronously here, BEFORE stopAudio/clearCards/reset; no shared edits/eval.
    if(P.started&&resolved!==requested){refuseNavigation(requested);throw new RangeError('第53课：目标拍尚不可达，当前画面与记录未改变。');}
    if(P.started&&resolved!==P.i)cancel('leave');
    return resolved;
  };
  // Native navigation is refused without throwing. All other engine entry points
  // still consult the same guard; an explicit blocked API caller receives RangeError.
  document.addEventListener('click',e=>{
    const seg=e.target.closest?.('#segs .seg');if(!seg||!P.started)return;
    const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);
    if(targetIndex(i)!==i){e.preventDefault();e.stopImmediatePropagation();refuseNavigation(i);}
  },true);
  document.addEventListener('keydown',e=>{
    if(!e.isTrusted||!P.started||e.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(e.key==='ArrowRight'&&(!P.keys||e.shiftKey||P.done)&&targetIndex(P.i+1)!==P.i+1){e.preventDefault();e.stopImmediatePropagation();refuseNavigation(P.i+1);}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');window.history.replaceState(window.history.state,'',url.href);}

  function node(tag,text,parent,id){const e=document.createElement(tag);if(id)e.id=id;if(text!==null&&text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;}
  const root=node('main',null,document.getElementById('lesson-workspace'),'ch53-lab');root.setAttribute('aria-label','第53课本地证据课');
  const heading=node('header',null,root);node('h1','闭合电路 · 从原判断到证据',heading);node('p','建议屏幕15–20分钟 + 纸笔20分钟，约40分钟；允许超时，不跳过程门。媒体时长不是整课时长。',heading);
  node('p','数据只在本机本页内存；刷新/关页会丢。及时下载JSON与CSV留存，不联网、不代表全班。',heading);
  const mediaHost=node('div',null,root,'ch53-media-host'),persistent=node('div',null,root,'ch53-persistent-controls');
  const statusNode=node('p',status,root,'ch53-status');statusNode.setAttribute('aria-live','polite');
  const content=node('div',null,root,'ch53-content');
  node('p','图表可在下方局部横向滚动；数值旁保留单位。模型读数不是实测。',root,'ch53-scroll-help');
  const scienceHost=node('div',null,root,'ch53-science-host');scienceHost.className='ch53-scroll';scienceHost.tabIndex=0;
  const teacherHost=node('div',null,root,'ch53-teacher-host');
  function button(parent,id,label,action,disabled=false){const b=node('button',label,parent,id);b.type='button';b.disabled=disabled;b.addEventListener('click',e=>{if(!e.isTrusted)return;advance(performance.now());action(e);});return b;}
  function input(parent,id,label,value,type,fn){const l=node('label',null,parent);node('span',label,l);const e=node(type==='textarea'?'textarea':'input',null,l,id);if(type!=='textarea')e.type=type;if(type==='number')e.step='any';if(type==='checkbox')e.checked=!!value;else e.value=String(value);e.addEventListener(type==='checkbox'?'change':'input',ev=>{if(!ev.isTrusted)return;fn(type==='checkbox'?e.checked:e.value,ev);refresh();});return e;}
  function select(parent,id,label,options,value,fn,placeholder){const l=node('label',null,parent);node('span',label,l);const e=node('select',null,l,id);if(placeholder){const o=node('option',placeholder,e);o.value='';o.disabled=true;}for(const [v,text]of options){const o=node('option',text,e);o.value=String(v);}e.value=String(value);e.addEventListener('change',ev=>{fn(e.value,ev);refresh();});return e;}
  function attempt(kind,raw,validation,accepted,extra={}){return {attempt_id:eventID(kind),raw:clone(raw),validation,accepted,...extra};}
  function feedback(validation,ok){status=validation.length?validation.join('；'):ok;}
  function savePrediction(s){if(!allowed())return;const raw={...s.prediction.draft},v=[];
    if(s.prediction.effective_seconds<30)v.push('请累计至少30真实有效秒');if(!choices[mode()].some(x=>x[0]===raw.choice))v.push('请选择预测');if(!nonempty(raw.reason))v.push('请写原始理由');if(s.prediction.first)v.push('首次理由已保留，不能覆盖');
    const a=attempt('prediction',raw,v,!v.length,{effective_seconds:s.prediction.effective_seconds});s.prediction.attempts.push(a);
    if(!v.length){s.prediction.first={prediction_id:a.attempt_id,choice:raw.choice,reason:raw.reason};s.gates.prediction=true;}
    feedback(v,'首次预测已保存，错误或不确定也可继续。下一步独立确认固定条件。');render();
  }
  function startTrial(s){if(!allowed()||!s.gates.conditions||s.gates.trials||trial())return;
    const slot=complete(s).length+1,expected=s.setting.sequence[slot-1];
    if(s.setting.value!==expected){status='下一槽需要手动选择 '+expected+' Ω；其它合法条件只可预览，不入trial。';render();return;}
    const m=request(s.scope,s.setting.value),seq=++attemptSeq,now=performance.now();
    const t={attempt_id:session+'-trial-'+seq,attempt_seq:seq,run_id:run.run_id,scope:s.scope,target_slot:slot,completed_slot:null,state:'active',incomplete_reason:null,prediction_id:s.prediction.first.prediction_id,reason:s.prediction.first.reason,setting_name:'R_ohm',setting_value:s.setting.value,setting_unit:'Ω',model:m,endpoint:null,observed_effective_s:0,wall_elapsed_s:0,can_complete:false,_wall_start:now};
    trialClocks.set(t,{last_ms:now,excluded_ms:0});
    s.trials.push(t);activeID=t.attempt_id;lastNow=now;status='本次条件已捕获；观察至少4有效秒后手动完成，期间禁止改R。';render();
  }
  function finishTrial(s){const t=trial();if(!allowed()||!t||!t.can_complete||t.observed_effective_s<4)return;
    t.state='complete';t.endpoint=t.model;t.completed_slot=t.target_slot;t.can_complete=false;delete t._wall_start;activeID=null;
    if(complete(s).length===6)s.gates.trials=true;status='已保留1条完整稳态端点；重复条件不覆盖原ID。';render();
  }
  function saveReconstruction(s,index){if(!allowed()||!s.gates.trials||index===1&&!s.reconstructions[0].accepted)return;
    const r=s.reconstructions[index],raw={...r.draft},v=[];
    if(!complete(s).some(t=>t.attempt_id===raw.reference_id))v.push('请选择当前run完整原ID');if(!nonempty(raw.reason))v.push('请写重构理由');if(index===1&&raw.reference_id===s.reconstructions[0].reference_id)v.push('第二次必须引用另一个原ID');if(r.accepted)v.push('该次重构已保留');
    r.attempts.push(attempt('reconstruction',raw,v,!v.length));if(!v.length){r.accepted=true;r.reference_id=raw.reference_id;r.reason=raw.reason;s.gates['reconstruction_'+(index+1)]=true;}
    feedback(v,'已保留原ID与解释；软件不认证理由已理解。');render();
  }
  function transferExpected(key){return key==='A'?[request('transfer.A').I_A,request('transfer.A').U_V]:[request('transfer.B.power').Pexternal_W,request('transfer.B.efficiency').eta];}
  const parseNumber=text=>nonempty(text)&&Number.isFinite(Number(text))?Number(text):null;
  function saveTransfer(s){if(!allowed()||!s.gates.reconstruction_2)return;const raw={...s.transfer.draft},parsed={one:parseNumber(raw.one),two:parseNumber(raw.two)},expected=transferExpected(mode()),v=[];
    for(const [j,k]of ['one','two'].entries()){if(parsed[k]===null)v.push('第'+(j+1)+'数为空或不是有限数');else if(Math.abs(parsed[k]-expected[j])>Math.max(1e-6,Math.abs(expected[j])*.001))v.push('第'+(j+1)+'数与新条件不匹配');}
    if(!nonempty(raw.reason))v.push('请保留迁移理由');const a=attempt('transfer',raw,v,!v.length,{parsed});s.transfer.attempts.push(a);
    if(!v.length){s.transfer.matched=true;s.gates.transfer=true;}
    feedback(v,'新条件两数已匹配，理由与所有旧尝试已保留；不认证理解。');render();
  }
  function renderCore(s,key){sync(s,true);node('h2',key==='A'?'A · 路端电压预判':'B · 输出与效率预判',content);
    node('p','固定 E=6 V、r=2 Ω；恒温欧姆负载、理想导线与无加载测表，只改R。六槽：'+s.setting.sequence.join(' / ')+' Ω。',content);
    node('p','本核过程门 '+s.gate_count+'/7；'+(s.continued?'已继续，原记录保留':'预测错误或不确定也可继续'),content,'ch53-gate-status');
    if(!proof()){node('p','媒体尚未取得资格。请从0原速播放到真实结束；加载失败可点击“从0重播本拍”。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 首次预测（至少30有效秒）',pd);
    select(pd,'ch53-prediction-choice','预测（不以对错开门）',choices[key],s.prediction.draft.choice,v=>{s.prediction.draft.choice=v;},'请选择预测').disabled=!!s.prediction.first;
    input(pd,'ch53-prediction-reason','原始理由（保存后不覆盖）',s.prediction.draft.reason,'textarea',v=>{s.prediction.draft.reason=v;}).disabled=!!s.prediction.first;
    node('output','',pd,'ch53-prediction-seconds');button(pd,'ch53-prediction-save','保存首次预测',()=>savePrediction(s));
    if(s.prediction.first)node('p',s.prediction.first.reason,pd,'ch53-first-reason');
    if(!s.gates.prediction)return;
    const cc=input(content,'ch53-conditions-check','我确认固定E/r、恒温欧姆负载、理想测表，唯一变量R；观察秒不是科学t。',s.conditions.acknowledged,'checkbox',v=>{s.conditions.acknowledged=v;});cc.disabled=s.gates.conditions;
    button(content,'ch53-conditions-confirm','确认固定条件',()=>{if(!allowed()||s.gates.conditions)return;if(!s.conditions.acknowledged){status='请先独立勾选固定条件。';refresh();return;}s.conditions.confirmed=true;s.gates.conditions=true;status='条件已确认；请手动设置下一槽R。';render();},s.gates.conditions);
    if(!s.gates.conditions)return;
    node('h3','2 · 六次手动稳态观察',content);
    node('p',s.target_slot?'下一完整槽 '+s.target_slot+' / 6：R='+s.setting.sequence[s.target_slot-1]+' Ω（不自动替你设置）':'六条完整端点已保留。',content,'ch53-target-slot');
    const opts=[...new Set(s.setting.sequence)].map(v=>[String(v),v+' Ω']);
    const setting=select(content,'ch53-setting','唯一可变参数：外电阻R',opts,s.setting.value,v=>{if(trial()||teacher.parameter_locked){status='当前R被锁定，不能改写已捕获条件。';render();return;}s.setting.value=Number(v);status='已手动设置R；只有下一槽固定条件可start。';renderScience();});setting.disabled=!!trial()||teacher.parameter_locked||s.gates.trials;
    button(content,'ch53-trial-start','手动开始本次',()=>startTrial(s));button(content,'ch53-trial-complete','手动完成本次',()=>finishTrial(s));
    button(content,'ch53-trial-cancel','取消本次（保不完整ID）',()=>{if(!trial())return;cancel('cancel');status='已取消；不完整ID保留，新尝试使用新ID。';render();});
    node('output','',content,'ch53-trial-clocks');renderTable(s);
    if(!s.gates.trials)return;
    node('h3','3 · 引用两个不同完整原ID重构',content);
    for(let i=0;i<2;i++){const r=s.reconstructions[i],n=i+1;const box=node('section',null,content);node('p',key==='A'?(i?'用另一原记录解释内降与路端电压如何分配。':'引用原记录，解释E、U、内降之间的关系。'):(i?'用另一原记录说明输出功率和效率是否同一目标。':'引用一条原记录，说明源功率、外功率和内功率怎样记账。'),box);
      select(box,'ch53-reconstruction-'+n+'-reference','第'+n+'次引用原ID',complete(s).map(t=>[t.attempt_id,t.attempt_id]),r.draft.reference_id,v=>{r.draft.reference_id=v;},'请选择原完整记录').disabled=r.accepted||i===1&&!s.reconstructions[0].accepted;
      input(box,'ch53-reconstruction-'+n+'-reason','第'+n+'次重构理由',r.draft.reason,'textarea',v=>{r.draft.reason=v;}).disabled=r.accepted||i===1&&!s.reconstructions[0].accepted;
      button(box,'ch53-reconstruction-'+n+'-save','保存第'+n+'次重构',()=>saveReconstruction(s,i),r.accepted||i===1&&!s.reconstructions[0].accepted);
    }
    if(!s.gates.reconstruction_2)return;
    node('h3','4 · 独立新条件迁移',content);node('p',key==='A'?'新源E=9 V、r=1 Ω、R=2 Ω，恒温欧姆负载与理想测表：分别填写I / A、U / V。':'两个独立新工况，均E=8 V、r=2 Ω：第一R=2 Ω填写P外 / W；第二R=6 Ω填写η（无量纲）。',content);
    input(content,'ch53-transfer-one',key==='A'?'I / A':'第一工况P外 / W',s.transfer.draft.one,'number',v=>{s.transfer.draft.one=v;});
    input(content,'ch53-transfer-two',key==='A'?'U / V':'第二工况η / 1',s.transfer.draft.two,'number',v=>{s.transfer.draft.two=v;});
    input(content,'ch53-transfer-reason','迁移理由（所有提交原文留存）',s.transfer.draft.reason,'textarea',v=>{s.transfer.draft.reason=v;});button(content,'ch53-transfer-submit','提交新条件两数与理由',()=>saveTransfer(s));
    if(!s.gates.transfer)return;
    node('h3','5 · 纸笔领取，不认证完成',content);
    const link=node('a','打开本核纸笔单（基础6 + 提升4分钟）',content,'ch53-paper-link');link.href='paper.html#'+key;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>{suspend('blur');refresh();});
    button(content,'ch53-paper-receive','已领取本核纸笔单',()=>{if(!allowed())return;s.paper.received=true;s.gates.paper_received=true;status='已记录领取，paper.completed仍为false。';render();},s.paper.received);
    button(content,'ch53-core-continue','本核过程记录就绪 · 继续',()=>{if(!allowed()||!gateKeys.every(k=>s.gates[k]))return;s.continued=true;status='本核七门已留痕，未认证理解。';continuation?.();},!gateKeys.every(k=>s.gates[k]));
  }
  function renderTable(s){const wrap=node('div',null,content);wrap.className='ch53-scroll';wrap.tabIndex=0;const table=node('table',null,wrap,'ch53-trial-table');
    const head=node('tr',null,node('thead',null,table));for(const label of ['原ID','槽/状态','R / Ω','I / A','U / V','内降 / V',...(s.scope==='core.B'?['P源 / W','P外 / W','P内 / W','η / 1']:[])])node('th',label,head);
    const body=node('tbody',null,table);
    for(const t of s.trials){const row=node('tr',null,body);node('td',t.attempt_id,row);node('td',t.target_slot+' / '+({active:'观察中',complete:'完整',incomplete:'不完整'}[t.state]),row);
      for(const k of ['R_ohm','I_A','U_V','Uinternal_V',...(s.scope==='core.B'?['Psource_W','Pexternal_W','Pinternal_W','eta']:[])]){const td=node('td',teacher.hide_values?'教师已隐藏':fmt(t.model[k]),row);td.className='ch53-science-cell';}
    }
  }
  function renderBoundary(){const b=run.boundary;b.available=run.sections.A.continued&&run.sections.B.continued&&[7,8,9].includes(P.i);
    if(!b.available)return;node('h2','独立边界 · 不入主表',content);
    node('p','仅虚拟讨论；禁止实物短接；不模拟温升/损坏，不提供任何安全时长。',content,'ch53-boundary-safety');
    select(content,'ch53-boundary-scope','独立条件',scopes.slice(5),b.selection,v=>{b.selection=v;});input(content,'ch53-boundary-reason','先保留原判断，再读取边界结果',b.reason,'textarea',v=>{b.reason=v;});
    button(content,'ch53-boundary-submit','保留判断并观察边界',()=>{if(!eligible()||!b.available)return;const raw={scope:b.selection,reason:b.reason},v=nonempty(b.reason)?[]:['请先写边界判断'];const m=v.length?null:request(b.selection);b.attempts.push(attempt('boundary',raw,v,!v.length,{model:m}));if(m)b.display_model=m;feedback(v,'边界判断和独立模型已保留；不授实物操作权限。');render();});
  }
  function renderTeacher(){teacherHost.replaceChildren();if(!teacher.open)return;
    const panel=node('section',null,teacherHost,'ch53-teacher-panel');node('h2','教师 · 只限本机',panel);node('p','不是全班/联网统计，不是安全答案权限。预览不授门，不改首次理由、试次和分数。关闭后仍须显式恢复。',panel);
    button(panel,'ch53-teacher-close','关闭教师面板',()=>{teacher.open=false;teacher.preview.enabled=false;teacher.preview.model=null;reasons.delete('teacher');reasons.delete('preview');resumeRequired=true;status='教师面板已关闭，请点击“显式恢复”。';setPlaying(false);render();});
    input(panel,'ch53-teacher-lock','锁定学生R（不替设值）',teacher.parameter_locked,'checkbox',v=>{teacher.parameter_locked=v;render();});
    input(panel,'ch53-teacher-hide','隐藏科学数值、图和方程（不删记录）',teacher.hide_values,'checkbox',v=>{teacher.hide_values=v;render();drawPassive(P.i);});
    input(panel,'ch53-teacher-chain','本机问题链（原文留存）',teacher.question_chain,'textarea',v=>{teacher.question_chain=v;});
    button(panel,'ch53-teacher-chain-save','保存本机问题链原文',()=>{teacher.chain_history.push({event_id:eventID('chain'),text:teacher.question_chain});status='问题链原文已保存在本页内存，及时导出留存。';refresh();});
    node('pre',JSON.stringify(SCORE,null,2),panel,'ch53-local-distribution');
    input(panel,'ch53-preview-toggle','教师独立预览（非学生证据）',teacher.preview.enabled,'checkbox',v=>{teacher.preview.enabled=v;if(v){suspend('preview');updatePreview();}else{teacher.preview.model=null;reasons.delete('preview');resumeRequired=true;}render();});
    if(teacher.preview.enabled){node('p','来源：教师独立预览；不属于学生trial或主CSV。',panel,'ch53-preview-source-notice');
      select(panel,'ch53-preview-scope','独立scope',scopes,teacher.preview.scope,v=>{teacher.preview.scope=v;const list=v==='core.A'?sequences.A:v==='core.B'?sequences.B:null;if(list&&!list.includes(teacher.preview.setting_value))teacher.preview.setting_value=list[0];updatePreview();render();});
      const list=teacher.preview.scope==='core.A'?sequences.A:teacher.preview.scope==='core.B'?sequences.B:null;
      if(list)select(panel,'ch53-preview-setting','仅预览R（不改学生）',[...new Set(list)].map(v=>[String(v),v+' Ω']),teacher.preview.setting_value,v=>{teacher.preview.setting_value=Number(v);updatePreview();renderScience();});
    }
  }
  function updatePreview(){teacher.preview.model=request(teacher.preview.scope,teacher.preview.setting_value);}
  function render(){document.body.classList.toggle('ch53-hide-values',teacher.hide_values);content.replaceChildren();const s=current();if(s)renderCore(s,mode());else{
    node('h2',BEATS[P.i]?.title||'本地证据课',content);node('p',proof()?'本拍真实媒体已结束；过程记录仍不是理解认证。':'上方从开头展示本拍条件与图文；原生媒体结束后开放本拍操作。',content);
    if(![3,5,10,11].includes(P.i))button(content,'ch53-beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!proof());
    if(P.i===11){node('p','A '+run.sections.A.gates.trials+' / B '+run.sections.B.gates.trials+'；七门统计请查看原记录。completed / causalVerified / completionVerified 均为false。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','纸笔两单（领取不等于完成）',content);a.href='paper.html';a.target='_blank';}
    renderBoundary();
  }renderTeacher();renderScience();refresh();}
  function refresh(){statusNode.textContent=status;const s=current(),t=trial();
    if(byID('ch53-prediction-seconds'))byID('ch53-prediction-seconds').textContent='真实有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s';
    const disabled=(id,v)=>{const e=byID(id);if(e)e.disabled=v;};
    disabled('ch53-prediction-save',!allowed()||!!s?.prediction.first);
    disabled('ch53-conditions-confirm',!allowed()||!!s?.gates.conditions);
    disabled('ch53-setting',!allowed()||!!t||teacher.parameter_locked||!!s?.gates.trials);
    disabled('ch53-trial-start',!allowed()||!!t||!s?.gates.conditions||!!s?.gates.trials);
    disabled('ch53-trial-complete',!allowed()||!t?.can_complete);
    disabled('ch53-trial-cancel',!t);
    if(byID('ch53-trial-clocks'))byID('ch53-trial-clocks').textContent=t?'本次有效观察 '+t.observed_effective_s.toFixed(1)+' / 4 s；真实墙钟 '+t.wall_elapsed_s.toFixed(1)+' s。到时仍需手动完成。':'未运行trial；观察秒不是科学t。';
    disabled('ch53-beat-continue',!eligible());disabled('ch53-export-csv',completeList().length!==12);disabled('ch53-export-json',!run.sections.B.prediction.first);
    disabled('ch53-resume',!environmentClear());
    byID('ui').inert=!!teacher.open||resumeRequired||helpOpen()||!proof();
  }
  function snapshot(){const sections=clone(run.sections);for(const [k,s]of Object.entries(sections))sync(s,k===mode());
    const a=P.audio;const result={schema_id:'ch53.ui.snapshot.v1',session_id:session,run_id:run.run_id,attempt_seq:attemptSeq,event_seq:eventSeq,beat_id:ids[P.i],beat_index:P.i,active_section:mode(),active_trial_id:activeID,sections,
      media:{beat_id:ids[P.i],beat_index:P.i,generation:P.gen||0,element_id:a?.id||null,current_time_s:Number.isFinite(a?.currentTime)?a.currentTime:null,duration_s:Number.isFinite(a?.duration)?a.duration:null,playback_rate:Number.isFinite(a?.playbackRate)?a.playbackRate:null,paused:a?a.paused:null,ended:a?a.ended:null,player_playing:P.playing,player_waiting:P.waiting,player_done:P.done,proof:proof(),proof_detail:{from_start:!!media?.from_start,ended_event_trusted:!!media?.ended_event_trusted,seek_invalidated:!!media?.seek_invalidated,rate_invalidated:!!media?.rate_invalidated,error_code:media?.error_code??null,valid_generation:proof()?P.gen:null},by_beat:mediaHistory},
      suspension:{paused:resumeRequired||reasons.size>0,resume_required:resumeRequired,reasons:[...reasons],focused:document.hasFocus(),visible:!document.hidden,help_open:helpOpen(),player_paused:!P.playing},teacher:{...teacher,local_distribution:clone(SCORE)},boundary:run.boundary,score:clone(SCORE),history,navigation:{...nav,max_reachable_index:maxReachable()},
      export:{csv_ready:completeList().length===12,csv_data_rows:completeList().length,csv_columns:32,complete_trials:completeList().length,json_ready:!!run.sections.B.prediction.first},completed:false,causalVerified:false,completionVerified:false,errors};
    const copy=clone(result);for(const s of Object.values(copy.sections))for(const t of s.trials){delete t._wall_start;if(t.state==='active')t.can_complete=t.can_complete&&eligible();}
    return freeze(copy);
  }
  Object.defineProperty(globalThis,'Ch53UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun(){cancel('reset');run.score=clone(SCORE);run.media=clone(mediaHistory);history.push(clone(run));for(const k of Object.keys(SCORE))delete SCORE[k];runNumber++;run=freshRun();for(const k of ids)mediaHistory[k]=[];media=null;reasons.clear();resumeRequired=false;lastNow=performance.now();teacher.open=false;teacher.preview.enabled=false;teacher.preview.model=null;hideCover();seek(0,true);}
  button(persistent,'ch53-pause','暂停探究',()=>{suspend('manual');render();});button(persistent,'ch53-resume','显式恢复',resume);
  button(persistent,'ch53-media-replay','从0重播本拍',()=>{cancel('media-invalidated');reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(persistent,'ch53-teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});button(persistent,'ch53-export-json','下载全部原始JSON（B首次预测后）',exportJSON,true);button(persistent,'ch53-export-csv','下载主CSV（12完整）',exportCSV,true);button(persistent,'ch53-new-run','新run（保留旧记录）',newRun);
  root.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,audio,[contenteditable]')||P.keys&&!eligible())e.stopPropagation();});
  document.addEventListener('keydown',e=>{
    // Teacher select rerenders can leave remaining native typeahead keys on body.
    if(teacher.open&&!e.target.closest('#ch53-lab')&&!['Tab','Escape'].includes(e.key)){e.stopImmediatePropagation();return;}
    // Shared quiz key shortcuts must not write SCORE under a paused/teacher/help state.
    // Do not cancel native form/button defaults or change any question object.
    if(P.keys&&!eligible()&&!helpOpen()&&!e.target.closest('#ch53-lab')&&!['Tab','Escape','?'].includes(e.key))e.stopImmediatePropagation();
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Home'&&!e.target.closest('input,textarea,select,audio,[contenteditable]')&&e.isTrusted){e.preventDefault();e.stopImmediatePropagation();newRun();}},true);
  byID('bRestart').onclick=e=>{if(e.isTrusted)newRun();};
  const originalPlay=byID('bPlay').onclick;
  byID('bPlay').onclick=e=>{if(!e.isTrusted)return;if(resumeRequired){resume(e);return;}if(proof()){suspend('player');render();return;}originalPlay(e);};
  function csvText(v){if(v===null||v===undefined)return '';let text=String(v);if(typeof v==='string'&&(/^[\t\r\n]/.test(v)||/^\s*[=+\-@]/.test(v)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;}
  function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=node('a',null,document.body);a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function exportCSV(){const list=completeList();if(list.length!==12)return;const rows=list.map(t=>{const p=run.sections[t.scope==='core.A'?'A':'B'].prediction.first;const row={session_id:session,run_id:run.run_id,attempt_id:t.attempt_id,attempt_seq:t.attempt_seq,target_slot:t.target_slot,completed_slot:t.completed_slot,prediction_id:t.prediction_id,prediction_choice:p.choice,prediction_reason:t.reason,setting_name:t.setting_name,setting_value:t.setting_value,setting_unit:t.setting_unit,...t.endpoint,observed_effective_s:t.observed_effective_s,wall_elapsed_s:t.wall_elapsed_s,record_state:'complete'};return csvFields.map(k=>csvText(row[k])).join(',');});download('ch53-'+run.run_id+'-main.csv',csvFields.join(',')+'\r\n'+rows.join('\r\n')+'\r\n','text/csv;charset=utf-8');status='已请求下载12×32主CSV；请核对本机文件实际存在。';refresh();}
  function exportJSON(){if(!run.sections.B.prediction.first)return;const data={schema_id:'ch53.records.v1',session_id:session,attempt_seq:attemptSeq,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],media:mediaHistory,teacher,errors,completed:false,causalVerified:false,completionVerified:false};const copy=clone(data);for(const r of copy.runs)for(const s of Object.values(r.sections))for(const t of s.trials)delete t._wall_start;download('ch53-'+run.run_id+'-records.json',JSON.stringify(copy,null,2),'application/json;charset=utf-8');status='已请求下载JSON；原文、错误与旧run保留，请核对文件。';refresh();}

  const ns='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs,parent){const e=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e;}
  function stxt(parent,id,text,x,y,size=17,color='#25332e'){const e=svgNode('text',{id,x,y,'font-size':size,fill:color},parent);e.textContent=text;return e;}
  const fmt=v=>v===null?'未定义':typeof v==='number'?Number(v.toPrecision(7)).toString():String(v);
  function wire(parent,id,d){return svgNode('path',{id,d,fill:'none',stroke:'#344a42','stroke-width':3},parent);}
  function drawCircuit(parent,m,prefix='ch53',arrows=true){
    const p=id=>prefix+'-'+id;
    svgNode('circle',{id:p('source'),cx:140,cy:210,r:30,fill:'#f2f5ec',stroke:'#344a42','stroke-width':3},parent);
    stxt(parent,p('source-plus'),'+',130,202,21);stxt(parent,p('source-minus'),'−',132,225,21);
    stxt(parent,p('source-label'),'E='+m.E_V+' V',40,164,18);
    wire(parent,p('wire-source-top'),'M140 180 V100 H300');
    svgNode('rect',{id:p('internal-r'),x:300,y:85,width:80,height:30,fill:'#f5e3d2',stroke:'#344a42','stroke-width':3},parent);
    stxt(parent,p('internal-r-label'),'r='+m.r_ohm+' Ω',310,74,17);
    if(m.topology==='open'){
      wire(parent,p('wire-load-top'),'M380 100 H440 V180');wire(parent,p('wire-return'),'M440 220 V300 H140 V240');
      const gap=svgNode('g',{id:p('open-gap')},parent);for(const[id,y]of [['top',180],['bottom',220]])svgNode('circle',{id:p('open-terminal-'+id),cx:440,cy:y,r:4,fill:'#fbfaf5',stroke:'#344a42','stroke-width':2},gap);
      stxt(parent,p('open-label'),'真开路',460,209,17);
    }else if(m.topology==='external-short'){
      wire(parent,p('external-short-wire'),'M380 100 H440 V300 H140 V240');stxt(parent,p('short-label'),'外短保r',455,235,15);
    }else{
      wire(parent,p('wire-load-top'),'M380 100 H440 V195');
      svgNode('rect',{id:p('external-R'),x:425,y:195,width:30,height:70,fill:'#e1ecf9',stroke:'#344a42','stroke-width':3},parent);
      stxt(parent,p('external-R-label'),'R='+m.R_ohm+' Ω',462,236,12);
      wire(parent,p('wire-return'),'M440 265 V300 H140 V240');
    }
    if(!arrows)return;
    const I=m.I_A,endX=210+20*I,endY=190+20*I;
    svgNode('line',{id:p('I-top-shaft'),x1:210,y1:100,x2:endX,y2:100,stroke:'#c8402f','stroke-width':3},parent);
    svgNode('line',{id:p('I-load-shaft'),x1:530,y1:190,x2:530,y2:endY,stroke:'#c8402f','stroke-width':3},parent);
    if(I>0){svgNode('polygon',{id:p('I-top-head'),points:endX+',100 '+(endX-6)+',97 '+(endX-6)+',103',fill:'#c8402f'},parent);svgNode('polygon',{id:p('I-load-head'),points:'530,'+endY+' 527,'+(endY-6)+' 533,'+(endY-6),fill:'#c8402f'},parent);}
    stxt(parent,p('I-value'),'I='+fmt(m.I_A)+' A',40,335,18);stxt(parent,p('U-value'),'U='+fmt(m.U_V)+' V',210,335,18);stxt(parent,p('Uinternal-value'),'内降='+fmt(m.Uinternal_V)+' V',355,335,18);
  }
  function horizontalAxis(parent,id,y,max,values,label,tickY=y+20){wire(parent,id,'M600 '+y+' H900');for(let i=0;i<values.length;i++){const x=600+300*values[i]/max;svgNode('line',{id:id+'-tick-line-'+i,x1:x,y1:y-4,x2:x,y2:y+4,stroke:'#344a42'},parent);const tick=stxt(parent,id+'-tick-'+i,String(values[i]),x,tickY,14);tick.setAttribute('text-anchor',i===0?'start':i===values.length-1?'end':'middle');}stxt(parent,id+'-unit',label,905,tickY,16);}
  function drawResults(parent,m){
    if(m.scope==='core.A'||m.scope==='transfer.A'){
      const g=svgNode('g',{id:'ch53-voltage-results'},parent);horizontalAxis(g,'ch53-voltage-axis',50,12,[0,3,6,9,12],'V');
      // Unit ID kept stable separately from the axis tick labels.
      byID('ch53-voltage-axis-unit').id='ch53-voltage-unit';
      for(const[id,key,y,label,color]of [['E','E_V',90,'E','#657e6e'],['U','U_V',165,'U','#2f6fd0'],['internal','Uinternal_V',240,'内降','#c8402f']]){
        stxt(g,'ch53-voltage-'+id+'-label',label,550,y+14,15);svgNode('rect',{id:'ch53-voltage-'+id,x:600,y,width:25*m[key],height:18,fill:color},g);stxt(g,'ch53-voltage-'+id+'-value',fmt(m[key])+' V',600,y+43,17,color);
      }
    }else{
      const g=svgNode('g',{id:'ch53-power-results'},parent);horizontalAxis(g,'ch53-power-axis',40,18,[0,4.5,9,13.5,18],'W');
      for(const[id,key,y,label,color]of [['source','Psource_W',70,'源','#657e6e'],['external','Pexternal_W',135,'外','#2f6fd0'],['internal','Pinternal_W',200,'内','#c8402f']]){
        stxt(g,'ch53-power-'+id+'-label',label,550,y+14,15);svgNode('rect',{id:'ch53-power-'+id,x:600,y,width:300*m[key]/18,height:18,fill:color},g);stxt(g,'ch53-power-'+id+'-value',fmt(m[key])+' W',600,y+43,17,color);
      }
      const eta=svgNode('g',{id:'ch53-efficiency-results'},parent);horizontalAxis(eta,'ch53-efficiency-axis',280,1,[0,.25,.5,.75,1],'1',270);
      if(m.eta!==null)svgNode('rect',{id:'ch53-efficiency-bar',x:600,y:295,width:300*m.eta,height:18,fill:'#1f8a5f'},eta);
      stxt(eta,'ch53-efficiency-value','η源（无量纲） '+(m.eta===null?'未定义（0/0）':fmt(m.eta)),600,340,17);
    }
  }
  function plotAxes(g,prefix,x0,x1,ymax,xmax,xvalues,yvalues,xlabel,ylabel,labelX,labelY,tickX){
    wire(g,prefix+'-x-axis','M'+x0+' 760 H'+x1);wire(g,prefix+'-y-axis','M'+x0+' 760 V440');
    xvalues.forEach((v,i)=>{const x=x0+(x1-x0)*v/xmax;svgNode('line',{x1:x,y1:756,x2:x,y2:764,stroke:'#344a42'},g);stxt(g,prefix+'-x-tick-'+i,String(v),x,785,14);});
    yvalues.forEach((v,i)=>{const y=760-320*v/ymax;svgNode('line',{x1:x0-4,y1:y,x2:x0+4,y2:y,stroke:'#344a42'},g);stxt(g,prefix+'-y-tick-'+i,String(v),tickX,y+5,14);});
    stxt(g,prefix+'-x-label',xlabel,labelX,815,18);stxt(g,prefix+'-y-label',ylabel,labelY,420,18);
  }
  function drawPlots(svg,key,rows){
    const g=svgNode('g',{id:'ch53-'+key+'-plots'},svg);
    if(key==='A'){
      plotAxes(g,'ch53-A',90,880,6,3,[0,.5,1,1.5,2,2.5,3],[0,1,2,3,4,5,6],'I / A','U / V',825,35,42);
      for(const t of rows){const m=t.endpoint;svgNode('circle',{id:'ch53-A-point-'+t.attempt_seq,cx:90+790*m.I_A/3,cy:760-320*m.U_V/6,r:4+t.completed_slot/2,fill:'none',stroke:'#2f6fd0','stroke-width':2},g);}
    }else{
      plotAxes(g,'ch53-B-power',90,440,6,10,[0,2,4,6,8,10],[0,1,2,3,4,5,6],'R / Ω','P外 / W',370,40,42);
      plotAxes(g,'ch53-B-eta',570,920,1,10,[0,2,4,6,8,10],[0,.25,.5,.75,1],'R / Ω','η源 / 1',850,555,525);
      for(const t of rows){const m=t.endpoint;for(const[id,cx,cy,color]of [['power',90+350*m.R_ohm/10,760-320*m.Pexternal_W/6,'#2f6fd0'],['eta',570+350*m.R_ohm/10,760-320*m.eta,'#1f8a5f']])svgNode('circle',{id:'ch53-B-'+id+'-point-'+t.attempt_seq,cx,cy,r:4+t.completed_slot/2,fill:'none',stroke:color,'stroke-width':2},g);}
    }
    stxt(g,'ch53-plot-note','每点一条完整稳态原记录；重复保ID；非实测。',40,855,18);
  }
  const hiddenNotice=node('p','教师已隐藏科学数值、图与方程；原始记录未删除。',null,'ch53-hidden-notice');scienceHost.before(hiddenNotice);hiddenNotice.hidden=true;
  function renderScience(){scienceHost.replaceChildren();hiddenNotice.hidden=!teacher.hide_values;if(teacher.hide_values)return;
    let m=null,plotKey=null,rows=[];
    if(teacher.preview.enabled){m=teacher.preview.model;}
    else if(current()){
      const s=current(),t=trial();m=t?.model||complete(s).at(-1)?.endpoint||null;
      if(m){plotKey=mode();rows=complete(s);}
    }else if(run.boundary.display_model&&[7,8,9].includes(P.i)){m=run.boundary.display_model;}
    else if([2,4].includes(P.i)&&complete(run.sections.A).length){m=complete(run.sections.A).at(-1).endpoint;plotKey='A';rows=complete(run.sections.A);}
    if(!m)return;
    const svg=svgNode('svg',{id:'ch53-science-svg',viewBox:'0 0 960 900',role:'img','aria-label':teacher.preview.enabled?'教师独立scope预览，非学生证据':'原模型电路与完整记录图'},scienceHost);
    if(teacher.preview.enabled)stxt(svg,'ch53-preview-scope-label','教师独立预览 · '+m.scope,40,32,18);
    drawCircuit(svg,m);drawResults(svg,m);if(plotKey)drawPlots(svg,plotKey,rows);
  }
  const passiveRows={
    intro:[['title','先留两个原判断'],[null,'R改变，路端电压U怎样？'],[null,'最大输出 = 最高效率？'],[null,'一次只改R；观察秒不是物理时间']],
    emf:[['go','固定源 E6 V / r2 Ω'],[null,'恒温外阻；理想导线、无加载测表'],['force','先选预测，保留原理由'],[null,'理由 → 条件 → 六次手动完整观察']],
    law:[['go','内外电阻串联：I = E/(R+r)'],['combine','电压账本：E = U + Ir'],[null,'固定E、r时，R增大 → I减小'],[null,'内降减小，路端电压增大']],
    q1:[[null,'新条件：E12 V / r1 Ω / R5 Ω'],[null,'求电流；题卡在媒体结束后开放'],[null,'新条件不混入主源12条记录']],
    terminal:[['go','U(I)点图：自由截距，不强过原点'],['force','同源零残差 ≠ 独立实测验证'],[null,'纸笔：同一静态源、不同恒温负载'],[null,'理想表无加载；两次电流必须不同']],
    q2:[[null,'固定E，r>0；有限正欧姆外阻'],[null,'外阻减小，I和路端U怎样变化？'],[null,'先选择，原题反馈保留首次尝试']],
    power:[['go','仍为 E6 V / r2 Ω；只改R'],[null,'先问：最大输出就是最高效率？'],['combine','保存首次理由；错/不确定也可继续'],[null,'功率用W，效率用独立无量纲刻度']],
    methodcard:V23.workedRows(LESSON23),
    review:[['r1','电压：E = U + Ir'],['r2','最大外功率不等于最高效率'],['r3','真开路：η是0/0，未定义'],['r4','外短保r；仅虚拟，禁止实物短接']],
    wrap:[['w1','① 先定模型与单位，再写关系'],['w2','② 输出与效率分开比较'],['w3','③ 12稳态端点，重复保原ID'],['w4','④ 两张纸笔各10分钟；领取非完成']],
    final1:[[null,'五道原练习；原对象完整保留'],[null,'p3：固定E、r>0、有限正欧姆R'],[null,'p4：E为非静电功/电荷，不是力'],[null,'p5：正内阻、R可跨r、未计额定限制']],
    finish:[[null,'只汇总过程门与本机首次作答'],[null,'保留原判断、原ID及错误迁移'],[null,'及时导出JSON与12×32主CSV'],[null,'不自动宣布理解或纸笔完成']]
  };
  let passive=null;
  function drawPassive(i,markFunction){
    renderGeneration++;const generation=renderGeneration;byID('scene').replaceChildren();
    const group=svgNode('g',{id:'ch53-beat-'+ids[i]},byID('scene'));
    stxt(group,'ch53-passive-heading',BEATS[i].title,650,90,37);
    if(teacher.hide_values){stxt(group,'ch53-passive-hidden','教师已隐藏科学数值、图与方程；原记录保留。',80,300,32);passive={generation,index:i,group,rows:[]};return;}
    // Known conditions only; never calculate results or call controller qualification from passive run.
    const condition=i===3?{E_V:12,r_ohm:1,R_ohm:5,topology:'closed-ohmic'}:{E_V:6,r_ohm:2,R_ohm:i===7?4:'可变',topology:'closed-ohmic'};
    const diagram=svgNode('g',{id:'ch53-passive-circuit-'+ids[i]},group);drawCircuit(diagram,condition,'ch53-passive-'+ids[i],false);
    stxt(group,'ch53-passive-context','理想源 + 串联内阻 + 恒温外阻',65,393,24);
    if([1,6].includes(i))stxt(group,'ch53-passive-prediction','先预测，不展示结果数字/箭头/曲线',65,450,24,'#1f8a5f');
    const rows=passiveRows[ids[i]].map(([mark,text],j)=>{
      const y=175+j*145;const g=svgNode('g',{id:'ch53-passive-'+ids[i]+'-row-'+j},group);const box=svgNode('rect',{x:650,y:y-48,width:870,height:112,rx:14,fill:'#eef1e7',stroke:'#c7cfc0','stroke-width':2},g);
      stxt(g,'ch53-passive-'+ids[i]+'-text-'+j,text,675,y+4,27);
      return {box,at:mark&&markFunction?markFunction(mark):0};
    });
    if([2,4].includes(i)&&complete(run.sections.A).length){const rows=complete(run.sections.A);rows.forEach((t,j)=>{stxt(group,'ch53-passive-A-record-'+j,'槽'+t.completed_slot+'  I '+fmt(t.endpoint.I_A)+' A / U '+fmt(t.endpoint.U_V)+' V',65,500+j*40,21);});}
    if(i===11)stxt(group,'ch53-passive-gate-count','A '+gateKeys.filter(k=>run.sections.A.gates[k]).length+'/7  ·  B '+gateKeys.filter(k=>run.sections.B.gates[k]).length+'/7  ·  completed=false',65,540,25);
    passive={generation,index:i,group,rows};
  }
  function invalidate(kind){if(!media)return;advance(performance.now());media.proof=false;media[kind]=true;cancel('media-invalidated');suspend('media-invalidated');status='媒体资格已失效，活动trial按不完整保留。请点击“从0重播本拍”。';render();}
  function bindMedia(i,done){
    cancel('leave');continuation=done;quizMounted=false;if(i===11)run.boundary.display_model=null;
    for(const old of mediaHost.querySelectorAll('audio')){old.removeAttribute('id');old.remove();}
    const a=P.audio,gen=P.gen;
    media={beat_id:ids[i],beat_index:i,generation:gen,proof:false,from_start:!!a&&a.currentTime<.001,played_trusted:false,ended_event_trusted:false,seek_invalidated:false,rate_invalidated:false,error_code:null,started_wall_ms:null,ended_wall_ms:null};
    const record=media;mediaHistory[ids[i]].push(record);
    reasons.delete('media-invalidated');reasons.delete('player');reasons.delete('manual');resumeRequired=teacher.open||teacher.preview.enabled||helpOpen()||document.hidden||!document.hasFocus();lastNow=performance.now();
    if(a){a.id='ch53-native-audio';a.controls=true;a.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(a);
      const mine=()=>P.audio===a&&P.gen===gen&&media===record;
      const on=(type,fn)=>{a.addEventListener(type,fn);P.cleanup.push(()=>a.removeEventListener(type,fn));};
      on('playing',e=>{if(!mine())return;if(e.isTrusted){if(!record.played_trusted)record.from_start=record.from_start&&a.currentTime<=.25;record.played_trusted=true;record.started_wall_ms??=performance.now();}if(resumeRequired||!environmentClear())setPlaying(false);else if(e.isTrusted&&!P.playing){hideCover();setPlaying(true);}});
      on('pause',()=>{if(mine()&&!a.ended&&Number.isFinite(a.duration)&&a.currentTime<a.duration-.001&&P.started){suspend('player');refresh();}});
      on('seeking',()=>{if(mine()&&(record.played_trusted||a.currentTime>.001))invalidate('seek_invalidated');});
      on('ratechange',()=>{if(mine()&&a.playbackRate!==1)invalidate('rate_invalidated');});
      on('error',()=>{if(mine()&&a.error&&a.error.code!==1){record.error_code=a.error.code;invalidate('error_invalidated');}});
      on('ended',e=>{if(!mine())return;record.ended_event_trusted=e.isTrusted;record.ended_wall_ms=performance.now();record.proof=e.isTrusted&&a.ended&&record.played_trusted&&record.from_start&&!record.seek_invalidated&&!record.rate_invalidated&&!record.error_code&&a.playbackRate===1;
        lastNow=performance.now();status=record.proof?'本拍真实原速媒体已结束；下一步仍是过程条件，不认证理解。':'未获得媒体资格，请点击“从0重播本拍”。';if(record.proof)mountQuiz();render();
      });
      if(a.playbackRate!==1||P.rate!==1){record.rate_invalidated=true;resumeRequired=true;setPlaying(false);status='媒体不是1×，请点击“从0重播本拍”。';}
    }
    render();
  }
  function mountQuiz(){if(quizMounted||!proof()||![3,5,10].includes(P.i))return;quizMounted=true;const i=P.i,gen=P.gen;
    const done=()=>{if(P.gen!==gen||!proof()||!eligible())return;run.quiz_done[ids[i]]=true;continuation?.();};
    if(i===10){V23.askPractice(LESSON23,done);node('p','条件澄清（不改原题）：p3固定E、r>0、有限正欧姆R；p4电动势为每库仑非静电功，开路或r=0可有U=E；p5固定E>0、r>0、恒温欧姆R可跨r且不计额定约束。',byID('ui'),'ch53-question-clarifier');}
    else{V23.askBeat(LESSON23,i,done);if(i===5)node('p','本题按固定E、r>0、有限正欧姆外阻讨论。',byID('ui'),'ch53-question-clarifier');}
  }
  BEATS.forEach((b,i)=>{b.run=m=>drawPassive(i,m);b.ask=done=>bindMedia(i,done);});
  const helpObs=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();status='帮助已关闭，请点击“显式恢复”。';}refresh();});
  helpObs.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  addEventListener('pagehide',()=>cancel('pagehide'));
  function frame53(){advance(performance.now());if(passive&&passive.generation===renderGeneration&&passive.index===P.i&&passive.group.isConnected){for(const row of passive.rows)row.box.setAttribute('stroke',P.t>=row.at?'#1f8a5f':'#c7cfc0');}refresh();requestAnimationFrame(frame53);}
  requestAnimationFrame(frame53);
})();
/* CH53_UI_APPEND_END_v1 */
