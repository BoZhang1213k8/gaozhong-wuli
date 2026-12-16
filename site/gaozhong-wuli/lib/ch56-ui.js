/* Chapter-local inquiry controller. Scientific calculations live in Ch56Science. */
(() => {
  'use strict';
  const K = globalThis.Ch56Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[-4,-2,0,2,4,2],B:[0,1,2,3,4,1]};
  const options = {A:[-4,-2,0,2,4],B:[0,1,2,3,4]};
  const choices = {
    A:[['same','P处磁场方向就是电流方向'],['orbit','磁针会沿圆形磁感线绕导线跑'],['tangent','N极稳定方向沿P处磁感线切向，支点不动'],['unsure','不确定']],
    B:[['off','I=0时一定没有磁场'],['gone','合场为零就是两个场源都消失'],['sum','须把背景与导线场按方向合成'],['unsure','不确定']]
  };
  const core = (key,setting) => K.field({current_A:setting,x_m:0,y_m:.1,background_uT:[key==='A'?0:4,0]});
  const transfer = key => K.field(key==='A'?{current_A:-2,x_m:.1,y_m:0,background_uT:[0,0]}:{current_A:2,x_m:0,y_m:.1,background_uT:[6,0]});
  const directionName = m => !m.direction_defined?'未定义（B=0）':({right:'向右',left:'向左',up:'向上',down:'向下',oblique:'斜向'}[m.direction]);
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch56-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:-4,history:[]}};
  function section(key) {
    return {core:key,setting:sequence[key][0],continued:false,gates:Object.fromEntries(stages.map(k=>[k,false])),
      prediction:{effective_seconds:0,first_id:null},conditions:{confirmed:false},records:[],
      reconstructions:[{first_id:null,latest_id:null},{first_id:null,latest_id:null}],
      transfer:{first_id:null,reveal_id:null,reference:null,difference:null,reflection_ids:[]},paper:{received:false,completed:false,planned_minutes:10},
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
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第56课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch56-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','磁场方向与合场探究任务');
  node('h1','磁场 · 先辨方向，再辨合场',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下为给定校准的准静态模型，不是当地地磁测量，不指导真实大电流实验。',root);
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
    const raw=s.drafts.transfer,parsed={one:number(raw.one),two:number(raw.two),three:null},v=[];
    if(!s.gates.reconstruction_2||!contrastReady(s))v.push('需两次重构及至少一次不同条件对照');
    if(parsed.one===null||parsed.two===null)v.push('请填有限数；可为0或负值，不要求命中');if(!textPresent(raw.reason))v.push('请保留迁移理由');if(s.transfer.first_id)v.push('迁移首猜已保留');
    const a=submit(s,'transfer_prediction',raw,{parsed},v);if(a.accepted)s.transfer.first_id=a.attempt_id;render();
  }
  function revealTransfer(s) {
    const a=submit(s,'transfer_reveal',{}, {},!s.transfer.first_id||s.transfer.reveal_id?['须先保存首猜，且只首次揭示']:[]);
    if(a.accepted){const ref=transfer(s.core),first=getAttempt(s.transfer.first_id),values=ref.total_uT;
      s.transfer.reference=ref;s.transfer.reveal_id=a.attempt_id;s.transfer.difference={first_id:first.attempt_id,sign:'reference-minus-first',values:values.map((v,i)=>{const d=v-first.parsed[['one','two','three'][i]];return Number.isFinite(d)?d:null;})};s.drafts.reflection=clone(first.raw);s.drafts.reflection.reason='';}render();
  }
  function transferInputs(parent,s,reflection=false) {
    const raw=reflection?s.drafts.reflection:s.drafts.transfer,prefix=reflection?'reflection':'transfer';
    const labels=['合场 Bx / µT','合场 By / µT'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 电流方向，等于磁场方向吗？':'B · 合场为零，场源消失了吗？',content);
    node('p',a?'O为导线穿纸点，+z向纸外⊙、负向纸内⊗，x右y上。固定P=(0,10 cm)、背景0，只改I。支点固定，仅呈稳定平衡方向。':'固定P=(0,10 cm)，人工均匀背景B₀=(4,0) µT，只改I。不是当地地磁数值；忽略线端、材料、针反作用和切换瞬态。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'若电流向纸外，P处N极应朝哪？会不会沿磁感线绕线跑？':'I=0时一定没场吗？增大I，N极方向会不会始终不变？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认P、背景、模型近似固定，仅I可改；每次是独立稳恒条件，不是运动轨迹。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+'I='+sequence[s.core][s.records.length]+' A'+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting',a?'唯一变量：电流I / A（−4—4）':'唯一变量：电流I / A（0—4）',options[s.core].map(v=>[v,v+' A']),s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=Number(v);drawScience();});
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading','自己的合场Bx估读 / µT（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'比较正、负、零电流；解释磁针指向与磁感线切向的关系，为什么固定支点不沿线跑。':'比较断电、抵消、反向三个条件：合场零时两个分场是多少？断电后背景为什么仍在？',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+' A'+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'只换观察点到P′=(10 cm,0)，I=−2 A、背景0。给定同半径校准：P′处导线场By/(µT)=2I/(A)，Bx=0。先猜两分量，再另按钮揭示。':'独立换背景为B₀=(6,0) µT，P不变、I=2 A，给定P处导线场Bx/(µT)=−2I/(A)。先猜两分量，再另按钮揭示。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+' µT'+'；不是对错开门。');
      solution(tr,a?'参考：B=(0,−4) µT，N极稳定向下；只记住负电流向右，不能迁移到新观察点。':'参考：B=(2,0) µT，N极稳定向右；I=2 A并不总是零场，还要看背景。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{const e=submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id},textPresent(s.drafts.reflection.reason)?[]:['请另存新反思；可保留错误解释']);if(e.accepted){s.transfer.reflection_ids.push(e.attempt_id);s.gates.transfer=true;}render();});
      if(!s.gates.transfer)return;
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#'+s.core;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch56-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    table(parent,['槽/原ID','I / A','自己的原文','模型Bx / µT','稳定方向','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id);return [r.slot+' · '+r.record_id,r.setting,e.raw.student_text,teacher.hide_solutions?'已隐藏':e.model.total_uT[0],teacher.hide_solutions?'已隐藏':directionName(e.model),r.first_id+' / '+r.latest_id];}),'record-table');
  }

  const ns='http://www.w3.org/2000/svg';
  function svg(parent,tag,attrs,text) { const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;parent.append(e);return e; }
  function label(parent,text,x,y,size=18,color='#263731') { return svg(parent,'text',{x,y,'font-size':size,fill:color},text); }
  function arrow(parent,x,y,dx,dy,color,attrs={}) {
    if(dx===0 && dy===0)return;
    svg(parent,'line',{x1:x,y1:y,x2:x+dx,y2:y+dy,stroke:color,'stroke-width':4,...attrs});
    const len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
    svg(parent,'path',{d:'M'+(x+dx-ux*10-uy*5)+','+(y+dy-uy*10+ux*5)+'L'+(x+dx)+','+(y+dy)+'L'+(x+dx-ux*10+uy*5)+','+(y+dy-uy*10-ux*5),fill:'none',stroke:color,'stroke-width':3});
  }
  function fieldChart(parent,key,model,prefix) {
    const wrap=node('div',null,parent);wrap.className='ch56-scroll';wrap.tabIndex=0;
    const drawing=svg(wrap,'svg',{viewBox:'0 0 900 850',width:900,height:850,role:'img','aria-labelledby':prefix+'-title','data-model-schema':model.schema_id});
    svg(drawing,'title',{id:prefix+'-title'},'固定观察点的磁场、稳定磁针方向、分场合成与条件图');
    label(drawing,'I='+fmt(model.condition.current_A)+' A；P=(0,10 cm)；背景Bx='+model.condition.background_uT[0]+' µT',28,35,23);
    label(drawing,'纸面俯视：x右、y上；⊙出纸、⊗入纸',28,68,17);
    const ox=240,oy=260,py=140,I=model.condition.current_A;
    if(key==='A' && I!==0){
      [65,120,175].forEach(r=>{svg(drawing,'circle',{cx:ox,cy:oy,r,fill:'none',stroke:'#8faaa1','stroke-width':2,'data-field-line':'closed-circle'});arrow(drawing,ox,oy-r,I>0?-22:22,0,'#638b7b');});
    }
    svg(drawing,'circle',{cx:ox,cy:oy,r:18,fill:'#fbfaf5',stroke:'#263731','stroke-width':2});label(drawing,I>0?'⊙':I<0?'⊗':'0',ox-11,oy+9,25);
    label(drawing,'O',ox+25,oy+9);svg(drawing,'circle',{cx:ox,cy:py,r:5,fill:'#263731'});label(drawing,'P · 支点固定',ox+12,py-26,17);
    if(model.direction_defined){
      const sign=Math.sign(model.total_uT[0]);
      svg(drawing,'path',{d:'M'+ox+','+(py-7)+'L'+(ox+sign*38)+','+py+'L'+ox+','+(py+7)+'Z',fill:'#b14331'});
      svg(drawing,'path',{d:'M'+ox+','+(py-7)+'L'+(ox-sign*38)+','+py+'L'+ox+','+(py+7)+'Z',fill:'#2f6fd0'});
      label(drawing,'N',ox+sign*51-7,py+7,18,'#b14331');label(drawing,'S',ox-sign*51-7,py+7,18,'#2f6fd0');
    }else label(drawing,'B=0：不指定N极方向',45,106,21,'#b14331');
    label(drawing,key==='A'?'闭合同心圆仅为代表线，不用屏幕线数测B。':'此处只画P处分场，不把交叉分场线冒作合场线。',28,469,17);
    label(drawing,'P处B矢量 · 统一尺：1 µT = 22 px',475,95,20);
    [['背景',model.condition.background_uT[0],'#638b7b'],['导线',model.wire_uT[0],'#2f6fd0'],['合场',model.total_uT[0],'#b14331']].forEach(([name,value,color],i)=>{
      const y=150+i*90;svg(drawing,'line',{x1:474,y1:y,x2:870,y2:y,stroke:'#c5ccc0'});svg(drawing,'circle',{cx:670,cy:y,r:3,fill:'#263731'});
      arrow(drawing,670,y,value*22,0,color,{'data-Bx-uT':value,'data-component':name});label(drawing,name+' Bx='+fmt(value)+' µT',490,y-23,18,color);
      if(value===0)label(drawing,'0（不画方向箭头）',690,y+26,16,color);
    });
    label(drawing,'合场 |B|='+fmt(model.magnitude_uT)+' µT；'+directionName(model),475,406,20);
    label(drawing,'N/S针长度为符号，不表示场强；只呈稳定平衡方向。',28,505,17);
    const minI=key==='A'?-4:0,maxI=4,scaleX=key==='A'?37:74;
    const chart=(left,absolute)=>{
      const x=v=>left+50+(v-minI)*scaleX,y=v=>absolute?780-v*22:690-v*11;
      svg(drawing,'path',{d:'M'+(left+50)+' 550V780H'+(left+346),fill:'none',stroke:'#263731','stroke-width':2});
      [minI,...(key==='A'?[-2,0,2]:[1,2,3]),maxI].forEach(v=>{const xx=x(v);label(drawing,String(v),xx-6,805,16);svg(drawing,'line',{x1:xx,y1:550,x2:xx,y2:780,stroke:'#d9ddd2'});});
      const ys=absolute?[0,4,8]:[-8,0,8];ys.forEach(v=>{label(drawing,String(v),left+15,y(v)+5,16);svg(drawing,'line',{x1:left+50,y1:y(v),x2:left+346,y2:y(v),stroke:'#d9ddd2'});});
      label(drawing,absolute?'|B| / µT':'Bx / µT',left+15,539,19);label(drawing,'I / A',left+351,784,17);
      options[key].forEach(v=>{const m=core(key,v),value=absolute?m.magnitude_uT:m.total_uT[0];svg(drawing,'circle',{cx:x(v),cy:y(value),r:v===I?7:5,fill:v===I?'#b14331':'#2f6fd0','data-I-A':v,'data-plot':absolute?'magnitude':'signed','data-B-uT':value});});
    };
    chart(25,false);chart(455,true);label(drawing,'独立稳恒条件的模型点，不是时间轨迹或实测点。',28,838,17);
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    node('h2','同框取证 · 磁针、B矢量、条件图、原数表',science);
    if(teacher.hide_solutions){node('p','教师已隐藏计算图、原数和方程；原记录与学生文本不删。',science);return;}
    const model=core(s.core,s.setting);
    const fig=node('figure',null,science);fig.className='model-3d-figure';
    const figImg=node('img',null,fig);figImg.src='img/current-3d.png';figImg.alt='3D示意：直线电流周围的磁感线是绕导线的水平闭合圆';figImg.width=729;figImg.height=891;
    node('figcaption','3D 示意：直线电流周围的磁感线是绕导线的闭合圆，圆所在平面与导线垂直（右手螺旋：拇指沿电流，四指沿磁感线）。下方图为纸面俯视的矢量合成模型。',fig);
    fieldChart(science,s.core,model,'ch56-student-chart');
    table(science,['I / A','背景Bx / µT','导线Bx / µT','合场Bx / µT','合场By / µT','|B| / µT','稳定方向','角度 / °'],[[s.setting,model.condition.background_uT[0],model.wire_uT[0],...model.total_uT,model.magnitude_uT,directionName(model),model.angle_deg]],'model-table');
    node('p','B=0时大小为0、方向与角度未定义；不是两个方向相交，也不说明场源消失。支点固定，不模拟磁针沿线运动。',science);
    const details=node('details',null,science);node('summary','切到给定校准、合成方程与原始数值',details);
    node('p','P点给定 Bx,导线/(µT)=−2I/(A)，By,导线=0；Bx,合=Bx,背景+Bx,导线；By,合=0；|B|=|Bx,合|。零场判据Bx,合=0。正电流向纸外，P点场向左，与右手定则一致。',details);
    node('p','理想长直导线、r=0.10 m固定，忽略线端、粗细、材料与针反作用；每次是独立稳恒状态，不求切换瞬态、针运动、F/v/a。µT数为给定校准；不要求高等积分推导。',details);node('pre',JSON.stringify(model,null,2),details);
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
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 无背景'],['B','B · 有人工背景']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting',teacher.demo.core==='A'?'示范电流I / A（−4—4）':'示范电流I / A（0—4）',options[teacher.demo.core].map(v=>[v,v+' A']),teacher.demo.setting,v=>{teacher.demo.setting=Number(v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();fieldChart(target,teacher.demo.core,model,'ch56-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch56-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch56-'+id);if(e)e.disabled=value;};
    const counter=byID('ch56-prediction-seconds');if(counter&&s)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch56-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const csvFields='schema_version,session_id,run_id,core,record_id,slot,first_entry_id,latest_entry_id,source_kind,model_schema,setting_name,setting_value,setting_unit,prediction_id,prediction_choice,prediction_reason,record_note,student_text,student_number,x_m,y_m,r_m,background_Bx_uT,background_By_uT,wire_Bx_uT,wire_By_uT,total_Bx_uT,total_By_uT,magnitude_uT,direction_defined,direction,angle_deg,residual_x_uT,residual_y_uT'.split(',');
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model,p=getAttempt(s.prediction.first_id);return {schema_version:'ch56.main.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:'current_A',setting_value:r.setting,setting_unit:'A',prediction_id:p.attempt_id,prediction_choice:p.raw.choice,prediction_reason:p.raw.reason,record_note:e.raw.note,student_text:e.raw.student_text,student_number:e.student_number,x_m:m.condition.x_m,y_m:m.condition.y_m,r_m:m.condition.r_m,background_Bx_uT:m.condition.background_uT[0],background_By_uT:m.condition.background_uT[1],wire_Bx_uT:m.wire_uT[0],wire_By_uT:m.wire_uT[1],total_Bx_uT:m.total_uT[0],total_By_uT:m.total_uT[1],magnitude_uT:m.magnitude_uT,direction_defined:m.direction_defined,direction:m.direction,angle_deg:m.angle_deg,residual_x_uT:m.composition_residual_uT[0],residual_y_uT:m.composition_residual_uT[1]};})); }
  function snapshot() { return freeze(clone({schema_id:'ch56.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch56UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch56-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch56.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch56-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch56-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch56-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','固定支点的N极稳定方向，不是运动轨迹'],['r2','磁体外部N→S，内部S→N构成闭合线'],['r3','非零处方向唯一；零场方向无定义'],['r4','合场为零不代表两个场源消失']],
    9:[['w1','先预测再取证，原判断和修订都保留'],['w2','安培定则辨直线电流周围的圆周方向'],['w3','断电仍可有背景；两分场非零也可抵消'],['w4','20分钟纸笔：画方向、写合成式与零场判据']]
  };
  function drawSummary(index,marks) {
    const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});
    passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:100,y:260+i*145,size:31,o:0}),marks(mark)));
  }
  function drawCurrent() {
    const p=panel(0);T(p,'直线电流 · 从纸外俯视',{x:100,y:130,size:46});
    const cx=440,cy=440;
    [95,165,235].forEach(r=>{svg(p,'circle',{cx,cy,r,fill:'none',stroke:'#638b7b','stroke-width':3});arrow(p,cx,cy-r,-35,0,'#638b7b');});
    T(p,'⊙',{x:cx,y:cy+18,size:56,anchor:'middle'});T(p,'P',{x:cx+25,y:cy-165,size:29});
    arrow(p,cx,cy-165,-90,0,'#b14331');
    T(p,'+I向纸外 → 逆时针',{x:820,y:290,size:33});T(p,'右手拇指沿电流',{x:820,y:400,size:32});
    T(p,'四指弯曲沿磁感线',{x:820,y:510,size:32});T(p,'圆是闭合示意线，不是磁针轨迹',{x:100,y:800,size:30});
  }
  function drawStrength() {
    const p=panel(0);T(p,'磁感线 · 模型线，不是实物线',{x:90,y:150,size:47});
    T(p,'同一作图约定下：密处强，疏处弱',{x:100,y:300,size:36});T(p,'不能随手多画几条，就说真实B变大',{x:100,y:420,size:34});
    T(p,'本课用给定µT数和统一箭长尺比较大小',{x:100,y:540,size:34});T(p,'B≠0处切向表示方向；B=0不指定方向',{x:100,y:660,size:34});
    T(p,'小磁针支点固定，不沿磁感线绕线跑',{x:100,y:780,size:34});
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
    if(audio){audio.id='ch56-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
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
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'磁场 · 磁感线',{x:100,y:180,size:52});T(p,'电流方向，等于磁场方向吗？',{x:100,y:310,size:38});T(p,'合场为零，两个场源消失了吗？',{x:100,y:430,size:38});T(p,'首猜 → 单变量取证 → 保留修订 → 迁移 → 纸笔',{x:100,y:590,size:30});svg(p,'image',{href:'img/current-3d.png',x:930,y:120,width:520,height:636,preserveAspectRatio:'xMidYMid meet'});T(p,'3D 示意：直线电流周围的磁感线是水平闭合圆',{x:930,y:790,size:22,fill:'#59615d'});};
    else if([1,4].includes(i)){beat.title=i===1?'A · 先辨磁针方向':'B · 先辨背景与合场';beat.run=()=>{const p=panel(0);T(p,i===1?'只改电流，先押方向':'加上人工背景，先押合场',{x:100,y:200,size:50});T(p,i===1?'固定观察点与支点，磁针会绕线跑吗？':'断电是否没场？抵消是否等于场源消失？',{x:100,y:330,size:34});T(p,'首次判断保存后，才展示模型数值与图像',{x:100,y:470,size:30});};}
    else if(i===2)beat.run=drawCurrent;
    else if(i===6)beat.run=drawStrength;
    else if(passiveRows[i])beat.run=m=>drawSummary(i,m);
    else if([3,5].includes(i))beat.run=()=>{const p=panel(0);T(p,'快速检查 · 先独立作答',{x:100,y:220,size:50});T(p,'原音结束后作答；本页不提前揭示题目答案',{x:100,y:380,size:34});};
    else if(i===10||i===11){if(i===11)beat.title='过程记录与纸笔待核';beat.run=()=>{const p=panel(0);T(p,i===10?'课后练习 · 五题':'过程留痕，纸笔仍待核查',{x:100,y:220,size:48});T(p,i===10?'原音结束后作答；题目首分不等于理解':'首猜、误读、修订和迁移都保留',{x:100,y:340,size:34});T(p,'同一节课：交互探究15—20分钟 + 纸笔20分钟',{x:100,y:470,size:30});};}
    beat.ask=done=>bindMedia(i,done);
  });
  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame56() { advance(performance.now());refresh();requestAnimationFrame(frame56); }requestAnimationFrame(frame56);
})();
