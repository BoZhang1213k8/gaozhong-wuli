/* Chapter-local inquiry controller. Scientific calculations live in Ch55Science. */
(() => {
  'use strict';
  const K = globalThis.Ch55Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[20,40,60,40,100,0],B:[0,2,4,8,9.6,4]};
  const options = {A:[0,20,40,60,80,100],B:[0,2,4,8,9.6,12]};
  const choices = {
    A:[['same','输入不变'],['half','输入减半'],['twice','输入加倍'],['unsure','不确定']],
    B:[['total','日发电多于需求，一定全满足'],['capacity','容量足够大，就能补回首段'],['timing','未必，还要看时序与初始库存'],['unsure','不确定']]
  };
  const baseDay = {initial_kWh:0,charge_efficiency:.8,discharge_efficiency:1,generation_kWh:[0,10,10,0],demand_kWh:[4,4,4,4]};
  const core = (key,setting) => key === 'A' ? K.task({useful_kJ:120,eta_percent:setting}) : K.day({...baseDay,capacity_kWh:setting});
  const transfer = key => key === 'A' ? K.task({useful_kJ:180,eta_percent:75}) : K.day({...baseDay,capacity_kWh:8,initial_kWh:4});
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch55-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:20,history:[]}};
  function section(key) {
    return {core:key,setting:sequence[key][0],continued:false,gates:Object.fromEntries(stages.map(k=>[k,false])),
      prediction:{effective_seconds:0,first_id:null},conditions:{confirmed:false},records:[],
      reconstructions:[{first_id:null,latest_id:null},{first_id:null,latest_id:null}],
      transfer:{first_id:null,reveal_id:null,reference:null,difference:null},paper:{received:false,completed:false,planned_minutes:10},
      drafts:{prediction:{choice:'',reason:''},acknowledged:false,reading:{student_text:'',note:''},revision_target:'',
        reconstructions:[0,1].map(()=>({one:'',two:'',own_estimate:'',reason:''})),transfer:{one:'',two:'',three:'',reason:''},reflection:{one:'',two:'',three:'',reason:''}}};
  }
  function freshRun() { return {run_id:session+'-run-'+runNumber,sections:{A:section('A'),B:section('B')},attempts:[],quiz_done:{},score:{},media:Object.fromEntries(ids.map(id=>[id,[]]))}; }
  let run=freshRun();
  const keyNow = () => P.i===1?'A':P.i===4?'B':null;
  const current = () => keyNow()?run.sections[keyNow()]:null;
  const getAttempt = id => run.attempts.find(a=>a.attempt_id===id);
  const proof = () => !!media && media.beat_id===ids[P.i] && media.generation===P.gen && media.proof;
  const helpOpen = () => !byID('help').hidden;
  const environmentClear = () => !document.hidden && document.hasFocus() && !helpOpen() && !teacher.open;
  const eligible = () => P.started && proof() && P.playing && environmentClear() && !resumeRequired && !reasons.size;
  const learningEligible = () => eligible() && !!current();
  function advance(now) { if(now<lastNow)return;const delta=now-lastNow;lastNow=now;const s=current();if(s && learningEligible() && !s.prediction.first_id)s.prediction.effective_seconds+=delta/1000; }
  function suspend(reason) { advance(performance.now());reasons.add(reason);resumeRequired=true;setPlaying(false);lastNow=performance.now();status='已暂停。关闭面板或回到前台后，请点击“显式恢复”；暂停期间不计预测秒数。'; }
  function resume(event) {
    if(!event.isTrusted || !environmentClear())return;
    if(media?.invalid){status='本代媒体资格失效，请从0重播本拍。';refresh();return;}
    advance(performance.now());reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();setPlaying(true);status='已显式恢复；教师参数锁若仍开启，参数仍不可改。';render();
  }
  function submit(s,kind,raw,extra={},validation=[]) {
    if(!learningEligible())validation.push('当前已暂停或不在本核');
    const a=freeze({attempt_id:session+'-attempt-'+(++attemptSeq),attempt_seq:attemptSeq,core:s.core,kind,raw:clone(raw),...clone(extra),validation:[...validation],accepted:validation.length===0});
    run.attempts.push(a);status=validation.length?validation.join('；'):'原稿已保留；保存不认证解释正确。';return a;
  }
  function maxReachable() {
    for(let i=0;i<ids.length;i++) {
      if(!run.media[ids[i]].at(-1)?.proof)return i;
      if(i===1&&!run.sections.A.continued || i===4&&!run.sections.B.continued)return i;
      if([3,5,10].includes(i)&&!run.quiz_done[ids[i]])return i;
    }return 11;
  }
  const reachable = i => Math.min(Number.isInteger(i)?Math.max(0,Math.min(11,i)):0,maxReachable());
  function blocked(i) { navigation.last_blocked={requested:i,resolved:reachable(i)};status='请先完成当前拍的媒体和过程记录，不跳过预测。';refresh(); }
  CHAPTER.film=false;CHAPTER.minutes=40;
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第55课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch55-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','能源与可持续发展探究任务');
  node('h1','能源 · 先猜一遍，再把账算清',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下均为虚构教学模型，不是电站实测或真实最优方案。',root);
  node('p','本机、本页内存保存，无账号、不上传。刷新或关页会丢失；请及时下载。',root);
  const mediaHost=node('div',null,root,'media-host'),controls=node('div',null,root,'controls');
  const statusNode=node('p',status,root,'status');statusNode.setAttribute('aria-live','polite');
  const content=node('div',null,root,'content'),science=node('div',null,root,'science'),teacherHost=node('div',null,root,'teacher-host');
  function button(parent,id,label,action,disabled=false) { const b=node('button',label,parent,id);b.type='button';b.disabled=disabled;b.addEventListener('click',event=>{if(!event.isTrusted)return;advance(performance.now());action(event);});return b; }
  function input(parent,id,label,value,action,kind='textarea') {
    const l=node('label',null,parent);node('span',label,l);const e=node(kind==='textarea'?'textarea':'input',null,l,id);if(kind!=='textarea')e.type=kind;
    if(kind==='checkbox')e.checked=value;else e.value=value;
    e.addEventListener(kind==='checkbox'?'change':'input',event=>{if(!event.isTrusted)return;action(kind==='checkbox'?e.checked:e.value);refresh();});return e;
  }
  function select(parent,id,label,items,value,action,placeholder=false) {
    const l=node('label',null,parent);node('span',label,l);const e=node('select',null,l,id);
    if(placeholder){const o=node('option','请选择',e);o.value='';o.disabled=true;}
    items.forEach(([v,title],i)=>{const o=node('option',(i+1)+' · '+title,e);o.value=String(v);});e.value=String(value);
    e.addEventListener('change',event=>{if(!event.isTrusted)return;action(e.value);refresh();});return e;
  }
  function solution(parent,text) { return node('p',teacher.hide_solutions?'教师已隐藏程序结果；学生原稿不删。':text,parent); }
  const allRecords = () => Object.values(run.sections).flatMap(s=>s.records);
  function savePrediction(s) {
    const v=[];if(s.prediction.effective_seconds<30)v.push('请累计至少30有效秒');if(!choices[s.core].some(x=>x[0]===s.drafts.prediction.choice))v.push('请选择预测');if(!textPresent(s.drafts.prediction.reason))v.push('请保留原始理由');if(s.prediction.first_id)v.push('首次判断已保留');
    const a=submit(s,'prediction',s.drafts.prediction,{effective_seconds:s.prediction.effective_seconds},v);if(a.accepted){s.prediction.first_id=a.attempt_id;s.gates.prediction=true;}render();
  }
  function saveConditions(s) { const v=[];if(!s.gates.prediction||!s.drafts.acknowledged)v.push('请独立确认固定条件');const a=submit(s,'conditions',{acknowledged:s.drafts.acknowledged},{},v);if(a.accepted){s.conditions.confirmed=true;s.gates.conditions=true;}render(); }
  function saveRecord(s,revision=false) {
    const target=revision?s.records.find(r=>r.record_id===s.drafts.revision_target):null;
    const v=[];if(!s.gates.conditions)v.push('尚未确认固定条件');
    if(revision&&!target)v.push('请选择修订目标');if(!revision&&s.records.length>=6)v.push('六条条件记录已齐');
    if(revision&&target?.setting!==s.setting || !revision&&sequence[s.core][s.records.length]!==s.setting)v.push('请手动选择当前目标条件，不自动代设');
    const model=core(s.core,s.setting),student=number(s.drafts.reading.student_text);
    const a=submit(s,revision?'record_revision':'record',s.drafts.reading,{setting:s.setting,source_kind:model.source_kind,model,student_number:student,target_id:target?.record_id??null},v);
    if(a.accepted){if(target){target.latest_id=a.attempt_id;target.revision_ids.push(a.attempt_id);}else s.records.push({record_id:a.attempt_id,slot:s.records.length+1,setting:s.setting,first_id:a.attempt_id,latest_id:a.attempt_id,revision_ids:[]});s.gates.records=s.records.length===6;}render();
  }
  function saveReconstruction(s,index) {
    const raw=s.drafts.reconstructions[index],v=[],refs=[];
    if(!s.gates.records || index===1&&!s.gates.reconstruction_1)v.push('请先完成前一步');
    if(!raw.one||!raw.two||raw.one===raw.two)v.push('须引用两个不同原ID');if(!textPresent(raw.reason))v.push('请写解释，错误也可保留');
    for(const id of [raw.one,raw.two]){const r=s.records.find(r=>r.record_id===id);if(!r)v.push('原ID不在本核');else refs.push({record_id:r.record_id,entry_id:r.latest_id,setting:r.setting,model:getAttempt(r.latest_id).model});}
    const contrast=refs.length===2&&refs[0].setting!==refs[1].setting;
    const a=submit(s,'reconstruction_'+(index+1),raw,{references:refs,own_estimate:number(raw.own_estimate),distinct_condition:contrast},v);
    if(a.accepted){s.reconstructions[index].first_id??=a.attempt_id;s.reconstructions[index].latest_id=a.attempt_id;s.gates['reconstruction_'+(index+1)]=true;if(!contrast)status='不同原ID、同一条件的对照已保留；还需另存至少一次不同条件的重构。';}render();
  }
  const contrastReady = s => run.attempts.some(a=>a.core===s.core&&a.kind.startsWith('reconstruction_')&&a.accepted&&a.distinct_condition);
  function saveTransfer(s) {
    const raw=s.drafts.transfer,parsed={one:number(raw.one),two:number(raw.two),three:s.core==='B'?number(raw.three):null},v=[];
    if(!s.gates.reconstruction_2||!contrastReady(s))v.push('需两次重构及至少一次不同条件对照');
    if(parsed.one===null||parsed.two===null||s.core==='B'&&parsed.three===null)v.push('请填有限数；可为0或负值，不要求命中');if(!textPresent(raw.reason))v.push('请保留迁移理由');if(s.transfer.first_id)v.push('迁移首猜已保留');
    const a=submit(s,'transfer_prediction',raw,{parsed},v);if(a.accepted)s.transfer.first_id=a.attempt_id;render();
  }
  function revealTransfer(s) {
    const a=submit(s,'transfer_reveal',{}, {},!s.transfer.first_id||s.transfer.reveal_id?['须先保存首猜，且只首次揭示']:[]);
    if(a.accepted){const ref=transfer(s.core),first=getAttempt(s.transfer.first_id),values=s.core==='A'?[ref.input_kJ,ref.environment_kJ]:[ref.totals.served_kWh,ref.totals.unmet_kWh,ref.totals.stock_final_kWh];
      s.transfer.reference=ref;s.transfer.reveal_id=a.attempt_id;s.transfer.difference={first_id:first.attempt_id,sign:'reference-minus-first',values:values.map((v,i)=>{const d=v-first.parsed[['one','two','three'][i]];return Number.isFinite(d)?d:null;})};s.gates.transfer=true;s.drafts.reflection=clone(first.raw);s.drafts.reflection.reason='';}render();
  }
  function transferInputs(parent,s,reflection=false) {
    const raw=reflection?s.drafts.reflection:s.drafts.transfer,prefix=reflection?'reflection':'transfer';
    const labels=s.core==='A'?['Ein / kJ','Q环境 / kJ']:['已满足需求 / kWh','未满足需求 / kWh','日末库存 / kWh'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 同样任务，输入怎样变？':'B · 总量够，为什么还缺电？',content);
    node('p',a?'固定有用机械任务W=120 kJ，仅改变η。η=100%是理想无损记账，不是现实热机；不用于热泵COP。':'四段各6 h，发电量[0,10,10,0] kWh，需求量[4,4,4,4] kWh。S₀=0，η充=80%，η放=100%理想；仅改C。无外网/备用，忽略自放电和功率限制。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'η从20%到40%，同一任务的输入能量会怎样变？':'日发电20 kWh大于需求16 kWh；只加大容量，就一定能满足每段吗？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认固定任务/初始条件和唯一变量；虚构模型不是实测。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+(a?'η=':'C=')+sequence[s.core][s.records.length]+(a?' %':' kWh')+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting',a?'唯一变量η / %（0—100）':'唯一变量C / kWh（0—12）',options[s.core].map(v=>[v,v+(a?' %':' kWh')]),s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=Number(v);drawScience();});
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading',a?'自己的Ein估计 / kJ（保原文）':'自己的未满足需求估计 / kWh（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'比较固定任务下输入与环境能量；解释0%为何不能按有限输入完成，以及100%只是怎样的边界。':'总发电量够，为何首段仍缺？弃电接近0，是否就等于需求全满足？必须说明时段、初始库存与损耗。',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+(a?'%':'kWh')+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'独立新任务：W=180 kJ，η=75%。先猜Ein和Q环境，再另按钮揭示。':'独立新条件：G/D、两效率不变，C=8 kWh，但S₀=4 kWh。先猜已满足、未满足和日末库存，再另按钮揭示。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+(a?' kJ':' kWh')+'；不是对错开门。');
      solution(tr,a?'参考：Ein=240 kJ；Q环境=60 kJ。':'参考：已满足16、未满足0、日末库存4 kWh。须交代最初4 kWh的来源；初末库存相同不是凭空得能。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id});render();});
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#'+s.core;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch55-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    const a=s.core==='A';
    table(parent,['槽/原ID',a?'η / %':'C / kWh','自己的原文',a?'模型Ein / kJ':'模型缺口 / kWh','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id);return [r.slot+' · '+r.record_id,r.setting,e.raw.student_text,teacher.hide_solutions?'已隐藏':a?e.model.input_kJ:e.model.totals.unmet_kWh,r.first_id+' / '+r.latest_id];}),'record-table');
  }

  const ns='http://www.w3.org/2000/svg';
  function svg(parent,tag,attrs,text) { const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;parent.append(e);return e; }
  function label(parent,text,x,y,size=18,color='#263731') { return svg(parent,'text',{x,y,'font-size':size,fill:color},text); }
  function energyChart(parent,key,model,prefix) {
    const wrap=node('div',null,parent);wrap.className='ch55-scroll';wrap.tabIndex=0;
    const drawing=svg(wrap,'svg',{viewBox:'0 0 900 '+(key==='A'?520:850),width:900,height:key==='A'?520:850,role:'img','aria-labelledby':prefix+'-title','data-model-schema':model.schema_id});
    svg(drawing,'title',{id:prefix+'-title'},key==='A'?'固定有用任务的能量账本':'四个时段的发电、需求与库存');
    if(key==='A'){
      label(drawing,'固定任务 W=120 kJ；η='+fmt(model.condition.eta_percent)+' %',30,34,23);
      if(model.input_kJ===null){label(drawing,'η=0：任何有限输入都不能完成这个正任务。',30,100,24,'#b14331');label(drawing,'Ein / Q环境未定义，不画假0柱；原失败条件可保存。',30,150);return;}
      const bars=[['输入',model.input_kJ,'#2f6fd0'],['有用任务',model.delivered_useful_kJ,'#1f8a5f'],['转移到环境',model.environment_kJ,'#d1741a']];
      for(let i=0;i<bars.length;i++){const [name,value,color]=bars[i],y=75+i*70;label(drawing,name,30,y+25);svg(drawing,'rect',{x:180,y,width:value/600*630,height:34,fill:color,'data-energy-kJ':value});label(drawing,fmt(value)+' kJ',190+value/600*630,y+25);}
      label(drawing,'长度尺度：0—600 kJ（跨条件不偷偷缩放）',30,300);
      const x=v=>100+v*6,y=v=>475-v*.24;
      svg(drawing,'path',{d:'M100 325V475H740',fill:'none',stroke:'#263731','stroke-width':2});
      [20,40,60,80,100].forEach(percent=>{const point=core('A',percent);svg(drawing,'circle',{cx:x(percent),cy:y(point.input_kJ),r:5,fill:percent===model.condition.eta_percent?'#b14331':'#2f6fd0','data-eta-percent':percent,'data-input-kJ':point.input_kJ});label(drawing,String(percent),x(percent)-10,500,16);});
      [0,300,600].forEach(value=>label(drawing,String(value),40,y(value)+5,16));label(drawing,'Ein / kJ',30,326);label(drawing,'η / %',770,482);
      label(drawing,'点是模型条件，不是实测；0%不放在假0点。',370,337,17);
    }else{
      label(drawing,'G总=20 kWh；D总=16 kWh；C='+fmt(model.condition.capacity_kWh)+' kWh',30,34,23);
      label(drawing,'每段能量 / kWh（不是kW）',30,66,18);
      const bottom=285,scale=17,centers=[160,345,530,715];
      for(const value of [0,4,8,12]){const y=bottom-value*scale;svg(drawing,'path',{d:'M80 '+y+'H840',stroke:'#d5dacd'});label(drawing,String(value),44,y+6,16);}
      model.rows.forEach((r,i)=>{const x=centers[i];for(const [dx,key,color]of [[-40,'generation_kWh','#2f6fd0'],[0,'demand_kWh','#d1741a']])svg(drawing,'rect',{x:x+dx,y:bottom-r[key]*scale,width:30,height:r[key]*scale,fill:color,'data-period':r.period,'data-field':key,'data-value':r[key]});label(drawing,r.start_h+'—'+r.end_h+' h',x-48,313,17);label(drawing,'缺 '+fmt(r.unmet_kWh),x-40,343,17,'#b14331');});
      label(drawing,'蓝：发电量　橙：需求量；红字缺口不能与未来余电抵消。',100,380,18);
      label(drawing,'库存 S / kWh',30,414);const sx=i=>100+i*185,sy=v=>485-v*6;
      const stocks=[model.totals.stock_initial_kWh,...model.rows.map(r=>r.stock_end_kWh)];
      svg(drawing,'path',{d:'M'+stocks.map((v,i)=>sx(i)+','+sy(v)).join('L'),fill:'none',stroke:'#1f8a5f','stroke-width':3});
      stocks.forEach((value,i)=>{svg(drawing,'circle',{cx:sx(i),cy:sy(value),r:4,fill:'#1f8a5f','data-stock-kWh':value});label(drawing,fmt(value),sx(i)+6,sy(value)-8,16);label(drawing,(i*6)+' h',sx(i)-12,513,16);});
      const totals=model.totals;
      label(drawing,'本日两本账 · 同一长度尺度0—24 kWh',30,555,22);
      [0,6,12,18,24].forEach(v=>{const x=190+v/24*600;svg(drawing,'path',{d:'M'+x+' 578V588',stroke:'#263731'});label(drawing,String(v),x-7,575,16);});
      const bar=(field,value,x,y,color)=>svg(drawing,'rect',{x,y,width:value/24*600,height:30,fill:color,'data-daily-field':field,'data-daily-kWh':value});
      const input=totals.generation_kWh+totals.stock_initial_kWh;
      label(drawing,'发电＋初库存',30,628);bar('input',input,190,607,'#6b7682');label(drawing,fmt(input)+' kWh',800,628,17);
      label(drawing,'能量账分配',30,685);let offset=190;
      [['served_energy',totals.served_kWh,'#1f8a5f'],['curtailed',totals.curtailed_kWh,'#2f6fd0'],['loss',totals.loss_kWh,'#d1741a'],['stock_final',totals.stock_final_kWh,'#7957ad']].forEach(([field,value,color])=>{bar(field,value,offset,664,color);offset+=value/24*600;});
      label(drawing,'需求账分配',30,742);bar('served_demand',totals.served_kWh,190,721,'#1f8a5f');bar('unmet',totals.unmet_kWh,190+totals.served_kWh/24*600,721,'#b14331');label(drawing,fmt(totals.demand_kWh)+' kWh需求',610,742,17);
      label(drawing,'能量账：绿已供 '+fmt(totals.served_kWh)+'；蓝弃电 '+fmt(totals.curtailed_kWh)+'；橙损耗 '+fmt(totals.loss_kWh)+'；紫末库存 '+fmt(totals.stock_final_kWh)+' kWh',30,793,17);
      label(drawing,'需求账：绿已供＋红缺口；缺口不与弃电相抵。显示约数，原数不抹零。',30,831,17);

    }
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    node('h2','同框取证 · 模型原数与自己的原稿分开',science);
    if(teacher.hide_solutions){node('p','教师已隐藏计算图、原数和方程；原记录与学生文本不删。',science);return;}
    const model=core(s.core,s.setting);energyChart(science,s.core,model,'ch55-student-chart');
    if(s.core==='A'){
      node('p','Ein='+fmt(model.input_kJ)+' kJ；W目标='+fmt(model.useful_target_kJ)+' kJ；Q环境='+fmt(model.environment_kJ)+' kJ。状态：'+({finite_input:'可由有限输入完成',ideal_lossless:'理想无损记账',unattainable_finite_input:'有限输入不能完成'}[model.status]),science);
      node('p','环境能量没有消失。这里没有温度信息，不能由Q环境直接算出能回收的有用功；本模型不证明第二定律。',science);
      const details=node('details',null,science);node('summary','切到方程与原始数值',details);node('p','η=W/Ein；η>0时 Ein=W/η，Q环境=Ein−W。η=0且W>0时不能按有限输入完成；不能代入除0。',details);node('pre',JSON.stringify(model,null,2),details);
    }else{
      table(science,['时段 / h','G / kWh','D / kWh','S起 / kWh','直供 / kWh','充入 / kWh','充损 / kWh','放出 / kWh','弃电 / kWh','缺口 / kWh','S末 / kWh'],model.rows.map(r=>[r.start_h+'—'+r.end_h,r.generation_kWh,r.demand_kWh,r.stock_start_kWh,r.direct_kWh,r.charge_input_kWh,r.charge_loss_kWh,r.discharge_output_kWh,r.curtailed_kWh,r.unmet_kWh,r.stock_end_kWh]),'period-table');
      const t=model.totals;node('p','本日：供给需求 '+fmt(t.served_kWh)+'，未满足 '+fmt(t.unmet_kWh)+'，弃电 '+fmt(t.curtailed_kWh)+'，损耗 '+fmt(t.loss_kWh)+'，日末库存 '+fmt(t.stock_final_kWh)+' kWh。显示约数，原二进制小差不抹除。',science);
      const details=node('details',null,science);node('summary','切到两本账的方程与原始数值',details);node('p','G+S起=已供+弃电+充损+放损+S末；D=已供+缺口。库存先有才能放，不借未来；弃电为未分配发电预算，不是能量消失。平均功率=本段能量/6 h。',details);node('pre',JSON.stringify(model,null,2),details);
    }
  }
  function renderTeacher() {
    teacherHost.replaceChildren();if(!teacher.open)return;
    const panel=node('section',null,teacherHost,'teacher-panel');node('h2','教师开关 · 仅本机，不是全班统计',panel);
    button(panel,'teacher-close','关闭教师面板',()=>{teacher.open=false;teacher.demo.enabled=false;reasons.delete('teacher');resumeRequired=true;setPlaying(false);render();});
    input(panel,'teacher-lock','锁定学生唯一参数（不代设）',teacher.parameter_locked,v=>{teacher.parameter_locked=v;refresh();},'checkbox');
    input(panel,'teacher-hide','隐藏模型答案/图/方程（原稿不删）',teacher.hide_solutions,v=>{teacher.hide_solutions=v;render();},'checkbox');
    input(panel,'teacher-chain','本机问题链原文',teacher.question_chain,v=>{teacher.question_chain=v;});
    button(panel,'teacher-chain-save','保存问题链',()=>{teacher.chain_history.push({event_id:session+'-teacher-'+(teacher.chain_history.length+1),text:teacher.question_chain});status='问题链已保留在本页内存，及时导出。';refresh();});
    node('pre',JSON.stringify(SCORE,null,2),panel,'local-distribution');
    input(panel,'demo-enabled','独立示范（不入学生记录/CSV）',teacher.demo.enabled,v=>{teacher.demo.enabled=v;renderTeacher();},'checkbox');
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 固定任务'],['B','B · 时段账本']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting',teacher.demo.core==='A'?'示范效率η / %（0—100）':'示范容量C / kWh（0—12）',options[teacher.demo.core].map(v=>[v,v+(teacher.demo.core==='A'?' %':' kWh')]),teacher.demo.setting,v=>{teacher.demo.setting=Number(v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();energyChart(target,teacher.demo.core,model,'ch55-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch55-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch55-'+id);if(e)e.disabled=value;};
    const counter=byID('ch55-prediction-seconds');if(counter)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('export-periods',run.sections.B.records.length!==6);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch55-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const csvFields='schema_version,session_id,run_id,core,record_id,slot,first_entry_id,latest_entry_id,source_kind,model_schema,setting_name,setting_value,setting_unit,prediction_id,prediction_choice,prediction_reason,record_note,student_text,student_number,useful_target_kJ,eta_percent,input_kJ,environment_kJ,task_status,capacity_kWh,initial_kWh,charge_efficiency,discharge_efficiency,generation_kWh,demand_kWh,served_kWh,unmet_kWh,curtailed_kWh,loss_kWh,stock_final_kWh,balance_residual,model_unit'.split(',');
  const periodFields='session_id,run_id,record_id,entry_id,source_kind,capacity_kWh,initial_kWh,charge_efficiency,discharge_efficiency,period,start_h,end_h,duration_h,generation_kWh,demand_kWh,generation_average_kW,demand_average_kW,stock_start_kWh,direct_kWh,charge_input_kWh,charge_stored_kWh,charge_loss_kWh,discharge_output_kWh,discharge_withdrawal_kWh,discharge_loss_kWh,curtailed_kWh,served_kWh,unmet_kWh,stock_end_kWh,balance_residual_kWh,demand_residual_kWh'.split(',');
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model,p=getAttempt(s.prediction.first_id),a=s.core==='A';return {schema_version:'ch55.main.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:a?'eta_percent':'capacity_kWh',setting_value:r.setting,setting_unit:a?'%':'kWh',prediction_id:p.attempt_id,prediction_choice:p.raw.choice,prediction_reason:p.raw.reason,record_note:e.raw.note,student_text:e.raw.student_text,student_number:e.student_number,useful_target_kJ:a?m.useful_target_kJ:null,eta_percent:a?r.setting:null,input_kJ:a?m.input_kJ:null,environment_kJ:a?m.environment_kJ:null,task_status:a?m.status:null,capacity_kWh:a?null:r.setting,initial_kWh:a?null:m.condition.initial_kWh,charge_efficiency:a?null:m.condition.charge_efficiency,discharge_efficiency:a?null:m.condition.discharge_efficiency,...a?{}:m.totals,balance_residual:a?m.balance_residual_kJ:m.totals.balance_residual_kWh,model_unit:a?'kJ':'kWh'};})); }
  function periodRows() { return run.sections.B.records.flatMap(r=>{const e=getAttempt(r.latest_id),m=e.model;return m.rows.map(row=>({session_id:session,run_id:run.run_id,record_id:r.record_id,entry_id:r.latest_id,source_kind:m.source_kind,...m.condition,...row}));}); }
  function snapshot() { return freeze(clone({schema_id:'ch55.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,period_rows:periodRows().length,period_columns:periodFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch55UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch55-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch55.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch55-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'export-periods','下载B时段CSV（24行）',()=>{if(run.sections.B.records.length===6)download('ch55-'+run.run_id+'-periods.csv',csv(periodFields,periodRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch55-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch55-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const originalRuns=BEATS.map(b=>b.run);
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','固定任务，不等于固定输入'],['r2','能量仍在，不等于会自动全部重新作功'],['r3','总量足够，不等于每个时段都满足'],['r4','容量、初始库存、效率分别控制']],
    9:[['w1','守恒还要注意方向与能量品质'],['w2','固定同一任务，再比较输入与效率'],['w3','按时段记账，初末库存不能省'],['w4','真实方案另需证据，离屏写对方程']]
  };
  function drawSummary(index,marks) {
    const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});
    passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:110,y:260+i*145,size:32,o:0}),marks(mark)));
  }
  function drawSources() {
    const p=panel(0),cfg=LESSON23.beats[2].visual;
    p.setAttribute('data-ch55-categories','parallel-examples');
    T(p,'不同能源各有约束',{x:100,y:130,size:45});
    cfg.nodes.forEach((label,i)=>{
      const x=100+i*495;
      mk('rect',{x,y:250,width:410,height:220,rx:18,fill:'#f4f1e6',stroke:[BLUE,ORAN,GRN][i],'stroke-width':3},p);
      T(p,label,{x:x+205,y:320,size:34,anchor:'middle'});
      T(p,cfg.notes[i],{x:x+205,y:400,size:23,anchor:'middle'});
    });
    T(p,'并列示例：不是互斥分类，也不表示彼此转化',{x:100,y:560,size:31});
    T(p,'评价全生命周期：能量密度、污染、可再生性、安全',{x:100,y:660,size:29});
    T(p,'不能只看单一指标',{x:100,y:750,size:30});
  }
  // Original data keeps one explanation per distractor; engine choice expects absolute option indexes.
  function quizQuestion(q) {
    if(q.type!=='choice'||q.wrong.length!==q.options.length-1)return q;
    let distractor=0;
    return {...q,wrong:q.options.map((_,i)=>i===q.right?q.why:q.wrong[distractor++])};
  }
  const quizLesson={...LESSON23,beats:LESSON23.beats.map(b=>b.question?{...b,question:quizQuestion(b.question)}:b),practice:LESSON23.practice.map(quizQuestion)};
  function mountQuiz() {
    if(quizMounted||!proof()||![3,5,10].includes(P.i))return;
    quizMounted=true;const i=P.i,generation=P.gen;
    const done=()=>{if(P.gen!==generation||!eligible())return;run.quiz_done[ids[i]]=true;run.score=clone(SCORE);continuation?.();};
    if(i===10)V23.askPractice(quizLesson,done);else V23.askBeat(quizLesson,i,done);
  }
  function invalidate() { if(!media)return;media.invalid=true;media.proof=false;suspend('media');render(); }
  function bindMedia(i,done) {
    continuation=done;quizMounted=false;mediaHost.querySelectorAll('audio').forEach(e=>{e.removeAttribute('id');e.remove();});
    const audio=P.audio,generation=P.gen;
    const record={beat_id:ids[i],generation,proof:false,from_start:!!audio&&audio.currentTime<.001,playing_trusted:false,ended_trusted:false,invalid:false,events:[]};media=record;run.media[ids[i]].push(record);
    reasons.delete('media');reasons.delete('manual');reasons.delete('player');resumeRequired=!environmentClear();lastNow=performance.now();
    if(audio){audio.id='ch55-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
      const mine=()=>P.audio===audio&&P.gen===generation&&media===record;
      const on=(type,fn)=>{const handler=event=>{if(!mine())return;record.events.push({type,trusted:event.isTrusted,current_time_s:Number.isFinite(audio.currentTime)?audio.currentTime:null,rate:audio.playbackRate});fn(event);};audio.addEventListener(type,handler);P.cleanup.push(()=>audio.removeEventListener(type,handler));};
      on('playing',event=>{if(event.isTrusted){if(!record.playing_trusted)record.from_start&&=audio.currentTime<=.25;record.playing_trusted=true;}if(resumeRequired||!environmentClear())setPlaying(false);});
      on('pause',()=>{if(!audio.ended&&Number.isFinite(audio.duration)&&audio.currentTime<audio.duration-.001&&P.started){suspend('player');refresh();}});
      on('seeking',()=>{if(record.playing_trusted||audio.currentTime>.001)invalidate();});on('ratechange',()=>{if(audio.playbackRate!==1)invalidate();});on('error',()=>{if(audio.error&&audio.error.code!==1)invalidate();});
      on('ended',event=>{advance(performance.now());record.ended_trusted=event.isTrusted;record.duration_s=Number.isFinite(audio.duration)?audio.duration:null;record.proof=event.isTrusted&&audio.ended&&record.playing_trusted&&record.from_start&&!record.invalid&&audio.playbackRate===1;lastNow=performance.now();status=record.proof?'本拍媒体结束，请先留判断。':'请从0原速重播本拍。';if(record.proof)mountQuiz();render();});
      if(audio.playbackRate!==1||P.rate!==1){record.invalid=true;resumeRequired=true;setPlaying(false);}
    }render();
  }
  BEATS.forEach((beat,i)=>{
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'能源与可持续发展',{x:100,y:180,size:52});T(p,'同样任务，效率变了，输入怎样变？',{x:100,y:310,size:36});T(p,'日发电够，每个时段就一定够吗？',{x:100,y:430,size:36});T(p,'首猜 → 单变量取证 → 保留修订 → 迁移 → 纸笔',{x:100,y:590,size:30});};
    else if([1,4].includes(i)){beat.title=i===1?'A · 同样任务，效率翻倍？':'B · 日总量够，时段也够？';beat.run=()=>{const p=panel(0);T(p,i===1?'同样的有用任务':'同一天的发电与需求',{x:100,y:200,size:52});T(p,i===1?'只改变效率，先判断输入怎样变':'只改变储能容量，先判断会不会缺电',{x:100,y:310,size:36});T(p,'首次判断保存后，才展示模型数值与图像',{x:100,y:420,size:30});};}
    else if(i===2)beat.run=drawSources;
    else if(passiveRows[i])beat.run=m=>drawSummary(i,m);
    else if(i===10||i===11){if(i===11)beat.title='过程记录与纸笔待核';beat.run=()=>{const p=panel(0);T(p,i===10?'课后练习 · 五题':'过程留痕，纸笔仍待核查',{x:100,y:220,size:48});T(p,i===10?'原音结束后作答；题目首分不等于理解':'首猜、误读、修订和迁移都保留',{x:100,y:340,size:34});T(p,'同一节课：交互探究15—20分钟 + 纸笔20分钟',{x:100,y:470,size:30});};}
    else beat.run=(m,D)=>originalRuns[i](m,D);
    beat.ask=done=>bindMedia(i,done);
  });
  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame55() { advance(performance.now());refresh();requestAnimationFrame(frame55); }requestAnimationFrame(frame55);
})();
