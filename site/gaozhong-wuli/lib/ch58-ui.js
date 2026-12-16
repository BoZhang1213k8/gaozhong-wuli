/* Chapter-local inquiry controller. Scientific calculations live in Ch58Science. */
(() => {
  'use strict';
  const K = globalThis.Ch58Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[-.2,0,.2,.4,-.4,.2],B:['R1','R2','R4','R8','open','R2']};
  const options = {A:[-.4,-.2,0,.2,.4],B:['R1','R2','R4','R8','open']};
  const choices = {
    A:[['exists','有非零Φ，就一直有I'],['change','要看Φ是否变化与闭合条件'],['opposite','感应场永远与原B反向'],['unsure','不确定']],
    B:[['both','开路后ε与持续I都为0'],['separate','持续I为0，环路ε可非零'],['same','开路不影响持续I'],['unsure','不确定']]
  };
  const times=[0,.25,.5,.75,1];
  function model(request) { return freeze({...K.evaluate({...request,t_s:.5}),time_samples:times.map(t=>K.evaluate({...request,t_s:t}))}); }
  const core = (key,setting) => model({core:key,initial_Bz_T:.5,external_B_rate_T_per_s:key==='A'?setting:.2,load_state:key==='A'?'R2':setting});
  const transfer = key => model({core:key,initial_Bz_T:key==='A'?2:.5,external_B_rate_T_per_s:key==='A'?.2:.4,load_state:key==='A'?'R2':'open'});
  const transferValues = (key,m) => [m.emf_V,m.conduction_current_A];
  const parameter = key => key==='A'?{name:'external_B_rate_T_per_s',unit:'T/s',label:'外磁场变化率 k / (T/s)'}:{name:'load_state',unit:'负载配置',label:'单一负载：R=1/2/4/8 Ω或open'};
  const settingValue=(key,value)=>key==='A'?Number(value):value;
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch58-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:-.2,history:[]}};
  function section(key) {
    return {core:key,setting:sequence[key][0],selected_slot:null,continued:false,gates:Object.fromEntries(stages.map(k=>[k,false])),
      prediction:{effective_seconds:0,first_id:null},conditions:{confirmed:false},records:[],
      reconstructions:[{first_id:null,latest_id:null},{first_id:null,latest_id:null}],
      transfer:{first_id:null,reveal_id:null,reference:null,difference:null,reflection_ids:[]},paper:{received:false,completed:false,planned_minutes:10},
      drafts:{prediction:{choice:'',reason:''},acknowledged:false,reading:{student_text:'',note:''},revision_target:'',
        reconstructions:[0,1].map(()=>({one:'',two:'',own_estimate:'',reason:''})),transfer:{one:'',two:'',three:'',reason:''},reflection:{one:'',two:'',three:'',reason:''}}};
  }
  function freshRun() { return {run_id:session+'-run-'+runNumber,sections:{A:section('A'),B:section('B')},attempts:[],quiz_done:{},score:{},media:Object.fromEntries(ids.map(id=>[id,[]]))}; }
  let run=freshRun();
  const keyNow = () => P.i===1?'A':P.i===2?'B':null;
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
      if(i===1&&!run.sections.A.continued || i===2&&!run.sections.B.continued)return i;
      if([3,5,10].includes(i)&&!run.quiz_done[ids[i]])return i;
    }return 11;
  }
  const reachable = i => Math.min(Number.isInteger(i)?Math.max(0,Math.min(11,i)):0,maxReachable());
  function blocked(i) { navigation.last_blocked={requested:i,resolved:reachable(i)};status='请先完成当前拍的媒体和过程记录，不跳过预测。';refresh(); }
  CHAPTER.film=false;CHAPTER.minutes=40;
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第58课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch58-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','磁通量变化、闭合条件与感应电流探究任务');
  node('h1','电磁感应：先辨变化，再辨闭合',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下为给定线性外场的独立配置，不是真实测量，不指导通电实物实验。',root);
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
    if(!revision&&s.selected_slot!==s.records.length+1)v.push('本槽尚未手选参数，请先选择');
    const model=core(s.core,s.setting),student=number(s.drafts.reading.student_text);
    const a=submit(s,revision?'record_revision':'record',s.drafts.reading,{setting:s.setting,source_kind:model.source_kind,model,student_number:student,target_id:target?.record_id??null},v);
    if(a.accepted){if(target){target.latest_id=a.attempt_id;target.revision_ids.push(a.attempt_id);}else s.records.push({record_id:a.attempt_id,slot:s.records.length+1,setting:s.setting,first_id:a.attempt_id,latest_id:a.attempt_id,revision_ids:[]});if(!target)s.selected_slot=null;s.gates.records=s.records.length===6;}render();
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
    if(a.accepted){const ref=transfer(s.core),first=getAttempt(s.transfer.first_id),values=transferValues(s.core,ref);
      s.transfer.reference=ref;s.transfer.reveal_id=a.attempt_id;s.transfer.difference={first_id:first.attempt_id,sign:'reference-minus-first',values:values.map((v,i)=>{const d=v-first.parsed[['one','two','three'][i]];return Number.isFinite(d)?d:null;})};s.drafts.reflection=clone(first.raw);s.drafts.reflection.reason='';}render();
  }
  function transferInputs(parent,s,reflection=false) {
    const raw=reflection?s.drafts.reflection:s.drafts.transfer,prefix=reflection?'reflection':'transfer';
    const labels=['沿指定正绕行的 ε / V','持续传导 I / A'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 有磁通量，就有持续感应电流吗？':'B · 开路后，感应电动势也为零吗？',content);
    node('p',a?'静止单匝线圈，S=0.020 m²、R=2 Ω、B初=0.50 T固定；给定Bz=B初+k t，只改k。正法线+z纸外，从+z看逆时针为正I。只在0<t<1 s给动态量，各行独立配置。':'同一静止单匝几何，S=0.020 m²、B初=0.50 T、k=0.20 T/s固定；只换一个集总负载的R1/R2/R4/R8/open配置，闭合R分别为1/2/4/8 Ω。正法线+z，正I逆时针；open独立配置，不模拟中途切断瞬态。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'线圈不动，外B非零但不随时间变，是否一直有I？原B向纸外而减弱时，感应场一定反向吗？':'同样的变化外场，开路后持续I与同一轮廓的感应电动势ε是否同时为0？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认A只改k、B只换单一负载配置，其余给定条件固定。六配置不串成真实历史；0<t<1内区间适用，端点瞬态未建模。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+parameter(s.core).name+'='+sequence[s.core][s.records.length]+' '+parameter(s.core).unit+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting','唯一变量：'+parameter(s.core).label,options[s.core].map(v=>[v,v+' '+parameter(s.core).unit]),s.selected_slot===null?'':s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=settingValue(s.core,v);s.selected_slot=s.records.length+1;drawScience();},true);
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading',a?'自己的持续I估读 / A（保原文）':'自己的持续I估读 / A（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'① 引用k=0与非零k的不同原ID，非零Φ是否足以推出持续I？② 引用k正/负条件，原B均向纸外，感应场为什么不是永远反向？取证后给定工具ε=−S k、I=ε/R，不要求导数。':'① 引用open与闭合原ID，持续I为0是否推出环路ε为0？② 引用不同负载，固定外场过程中ε与I各是否改变？给定工具ε=−S k，闭合I=ε/R；open不使用0²×null。',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+' '+parameter(s.core).unit+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'只把B初从0.50改2.00 T，保持k=0.20 T/s、S=0.020 m²、R2Ω。先猜t=0.50 s的ε与I。数值为共同必经提交但可错，解释深度可分层，不以命中开门。':'保持open、几何和B初=0.50 T，只把k从0.20改0.40 T/s。先猜t=0.50 s的环路ε与持续I；不是把闭合线圈临时切断。共同数值提交可错，反思另存。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+'（依次为V、A）；不是命中开门。');
      solution(tr,a?'参考：ε=−0.004 V，I=−0.002 A不变；B=2.10 T、Φ=0.042 Wb变大，但给定变化率未变。':'参考：ε=−0.008 V，持续I=0；open的R数值null不冒有限R，环路ε不是任意引线测得的两端电压。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{const e=submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id},textPresent(s.drafts.reflection.reason)?[]:['请另存新反思；可保留错误解释']);if(e.accepted){s.transfer.reflection_ids.push(e.attempt_id);s.gates.transfer=true;}render();});
      if(!s.gates.transfer)return;
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#'+s.core;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch58-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    table(parent,['槽/原ID','唯一参数/单位','自己的原文','程序持续I / A','边界说明','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model;return [r.slot+' · '+r.record_id,r.setting+' '+parameter(s.core).unit,e.raw.student_text,teacher.hide_solutions?'已隐藏':m.conduction_current_A,teacher.hide_solutions?'已隐藏':m.open_circuit?'open：I0但环路ε非零':m.current_sign===0?'Φ非零但不变，I0':'只给感应场方向，不算强弱',r.first_id+' / '+r.latest_id];}),'record-table');
  }
  const ns='http://www.w3.org/2000/svg';
  function svg(parent,tag,attrs,text) { const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;parent.append(e);return e; }
  function label(parent,text,x,y,size=18,color='#263731') { return svg(parent,'text',{x,y,'font-size':size,fill:color},text); }
  function arrow(parent,x,y,dx,dy,color,attrs={}) {
    if(dx===0&&dy===0)return;
    svg(parent,'line',{x1:x,y1:y,x2:x+dx,y2:y+dy,stroke:color,'stroke-width':4,...attrs});
    const n=Math.hypot(dx,dy),ux=dx/n,uy=dy/n;
    svg(parent,'path',{d:`M${x+dx-ux*10-uy*5},${y+dy-uy*10+ux*5}L${x+dx},${y+dy}L${x+dx-ux*10+uy*5},${y+dy-uy*10-ux*5}`,fill:'none',stroke:color,'stroke-width':3});
  }
  function chart(parent,key,m,prefix) {
    const wrap=node('div',null,parent);wrap.className='ch58-scroll';wrap.tabIndex=0;
    const g=svg(wrap,'svg',{viewBox:'0 0 900 930',width:900,height:930,role:'img','aria-labelledby':prefix+'-title','data-model-schema':m.schema_id});
    svg(g,'title',{id:prefix+'-title'},'静止线圈、正向、Φ-t线、ε与I、负载耗散及带原ID条件图');
    label(g,key==='A'?'A · 只改k；S、R与B初不变':'B · 只换负载；S、k与B初不变',25,35,23);
    label(g,'从+z看；⊙原B向纸外，线圈不动',25,75,17);
    for(const x of [85,155,225,295,365])for(const y of [125,195,265]){svg(g,'circle',{cx:x,cy:y,r:7,fill:'none',stroke:'#547d99'});svg(g,'circle',{cx:x,cy:y,r:2,fill:'#547d99'});}
    svg(g,'circle',{cx:225,cy:205,r:102,fill:'none',stroke:'#263731','stroke-width':5});
    if(m.open_circuit){svg(g,'rect',{x:318,y:187,width:25,height:36,fill:'#fbfaf5'});label(g,'open开口',330,200,17);}
    if(m.current_sign){arrow(g,225,100,-m.conduction_current_A*15000,0,'#d1741a',{'data-quantity':'current_A','data-value':m.conduction_current_A});}
    label(g,'正绕行：逆时针（从+z看）',25,345,18);
    label(g,'I='+fmt(m.conduction_current_A)+' A；1 mA=15 px',25,378,18,'#a75e1c');
    label(g,m.current_sign?'感应场方向：'+(m.current_sign>0?'⊙ +z纸外':'⊗ −z纸内'):'I=0：无电流或感应电流场方向',25,412,18,'#1f8a5f');
    label(g,'方向示意不表示感应场强，不画F/v/a。',25,444,17);
    const bar=(name,value,scale,y,color,quantity,unit)=>{label(g,name,25,y,17);label(g,fmt(value)+' '+unit,290,y,17,color);svg(g,'line',{x1:50,y1:y+19,x2:450,y2:y+19,stroke:'#cad3c4'});svg(g,'line',{x1:225,y1:y+7,x2:225,y2:y+31,stroke:'#263731'});svg(g,'rect',{x:225+Math.min(0,value*scale),y:y+10,width:Math.abs(value*scale),height:18,fill:color,'data-quantity':quantity,'data-value':value});};
    bar('外B（1 T=150 px）',m.external_Bz_T,150,490,'#2f6fd0','external_Bz_T','T');
    bar('ε（1 mV=14 px）',m.emf_V,14000,563,'#b14331','emf_V','V');
    bar('I（1 mA=25 px）',m.conduction_current_A,25000,636,'#d1741a','conduction_current_A','A');
    bar('负载P（1 μW=4 px）',m.load_dissipation_W,4000000,709,'#1f8a5f','load_dissipation_W','W');
    label(g,'ε与I各自有单位，不共用同一物理箭尺。',25,775,16);
    label(g,'仅闭合内区间：P_R=I²R=εI≥0。',25,805,17);
    label(g,'未建源储能/完整耦合，源总功率=null。',25,835,17);
    const axes=(top,bottom,xmin,xmax,ymin,ymax,xlabel,ylabel,xticks,yticks)=>{
      const left=570,right=845,xx=v=>left+(v-xmin)/(xmax-xmin)*(right-left),yy=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
      svg(g,'path',{d:`M${left} ${top}V${bottom}H${right}`,fill:'none',stroke:'#263731','stroke-width':2});
      xticks.forEach(v=>{const x=xx(v);svg(g,'line',{x1:x,y1:top,x2:x,y2:bottom,stroke:'#d7ddd0'});label(g,fmt(v),x-9,bottom+25,15);});
      yticks.forEach(v=>{const y=yy(v);svg(g,'line',{x1:left,y1:y,x2:right,y2:y,stroke:'#d7ddd0'});label(g,fmt(v),left-62,y+5,15);});
      label(g,ylabel,left,top-22,18);label(g,xlabel,right-88,bottom+54,17);return {xx,yy};
    };
    const t=axes(105,315,0,1,.002,.018,'t / s','Φ / Wb',[0,.5,1],[.002,.01,.018]);
    svg(g,'polyline',{points:m.time_samples.map(p=>t.xx(p.t_s)+','+t.yy(p.flux_Wb)).join(' '),fill:'none',stroke:'#b14331','stroke-width':3,'data-series':'flux-time'});
    m.time_samples.forEach(p=>svg(g,'circle',{cx:t.xx(p.t_s),cy:t.yy(p.flux_Wb),r:p.t_s===.5?6:4,fill:'#b14331','data-time-s':p.t_s,'data-flux-Wb':p.flux_Wb}));
    label(g,'主点t=.50 s，斜率=S k，不是Φ本身。',500,400,16);
    label(g,'B/Φ端点有值；ε/I端点未建模≠0。',500,430,16);
    const A=key==='A',p=axes(530,750,A?-.4:0,A?.4:1,-.004,.004,A?'k / (T/s)':'G / S','I / A',A?[-.4,0,.4]:[0,.5,1],[-.004,0,.004]);
    const xy=n=>[A?n.condition.external_B_rate_T_per_s:n.conductance_S,n.conduction_current_A];
    options[key].forEach(setting=>{const n=core(key,setting),[x,y]=xy(n);svg(g,'circle',{cx:p.xx(x),cy:p.yy(y),r:setting===(A?m.condition.external_B_rate_T_per_s:m.load_state)?7:4,fill:'#b14331','data-setting':setting,'data-plot-x':x,'data-plot-y':y});});
    const records=prefix==='ch58-student-chart'?run.sections[key].records:[];
    records.forEach((r,index)=>{const e=getAttempt(r.latest_id),[x,y]=xy(e.model),repeat=records.slice(0,index).filter(old=>old.setting===r.setting).length;
      const dot=svg(g,'circle',{cx:p.xx(x),cy:p.yy(y),r:9+repeat*4,fill:'none',stroke:'#2f6fd0','stroke-width':2,'data-record-id':r.record_id,'data-entry-id':r.latest_id,'data-slot':r.slot,'data-record-x':x,'data-record-y':y});svg(dot,'title',{},'槽'+r.slot+' · '+r.record_id+' · '+r.latest_id);
    });
    label(g,A?'I=−0.010 k（A，k以T/s计）':'闭合G=1/R；open等效G=0',500,840,17);
    label(g,A?'R固定；k0允许，Φ非零却无持续I。':'G的单位S（西门子）≠面积S（m²）',500,870,16);
    label(g,'红点为模型；蓝圈为原ID，重复同位异径。独立配置不是实测历史。',25,910,17);
    return g;
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    node('h2','同步取证 · 线圈、方向、Φ-t、I图、负载功率与方程',science);
    if(teacher.hide_solutions){node('p','教师已隐藏计算图、原数和方程；原记录与学生文本不删。',science);return;}
    const m=core(s.core,s.setting);
    const fig=node('figure',null,science);fig.className='model-3d-figure';
    const figImg=node('img',null,fig);figImg.src='img/coil-3d.png';figImg.alt='3D示意：匀强磁场垂直穿过单匝线圈';figImg.width=909;figImg.height=702;
    node('figcaption','3D 示意：蓝色箭头为给定外场 B，线圈平面与 B 垂直，穿过线圈的磁通量 Φ=BS。下方图像与表格按给定模型给出数值（本课中 B 随时间均匀变化，线圈静止）。',fig);
    chart(science,s.core,m,'ch58-student-chart');
    table(science,['t / s','k / (T/s)','负载','R / Ω（open未定义）','G / S','B / T','Φ / Wb','ε / V','持续I / A','负载P / W'],[[m.t_s,m.condition.external_B_rate_T_per_s,m.load_state,m.total_resistance_ohm,m.conductance_S,m.external_Bz_T,m.flux_Wb,m.emf_V,m.conduction_current_A,m.load_dissipation_W]],'model-table');
    table(science,['t / s','B / T','Φ / Wb','ε / V','I / A','动态适用','端点原因'],m.time_samples.map(p=>[p.t_s,p.external_Bz_T,p.flux_Wb,p.emf_V,p.conduction_current_A,p.dynamic_quantities_applicable,p.endpoint_reason]),'time-table');
    const details=node('details',null,science);node('summary','取证后给定工具：方程、条件与完整原数',details);
    node('p','给定Bz=B初+k t，Φ=S(B初+k t)，ΔΦ/Δt=S k。仅0<t<1 s：ε=−S k；闭合正R时I=ε/R，open持续I=0但环路ε可非零。不要求导数/积分先修。正法线+z，正绕行逆时针；I正时感应场+z，I负时−z。',details);
    node('p','静止单匝、忽略自感/电容/反作用；每条独立配置不是切换历史。端点动态量null不是物理零。环路ε含开口数学延拓，不等任意引线路径的两端电压；感应场仅方向，不算强弱；负载功率不是完整场源输入。图表式同步但需滚动，未实现F/v/a矢量切换。',details);
    node('pre',JSON.stringify(m,null,2),details);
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
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 固定R，改k'],['B','B · 固定外场过程，换负载']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting','示范变量：'+parameter(teacher.demo.core).label,options[teacher.demo.core].map(v=>[v,v+' '+parameter(teacher.demo.core).unit]),teacher.demo.setting,v=>{teacher.demo.setting=settingValue(teacher.demo.core,v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();chart(target,teacher.demo.core,model,'ch58-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch58-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch58-'+id);if(e)e.disabled=value;};
    const counter=byID('ch58-prediction-seconds');if(counter&&s)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('export-time',timeRows().length!==70);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch58-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const metaFields=('schema_version,session_id,run_id,core,record_id,slot,first_entry_id,latest_entry_id,source_kind,model_schema,setting_name,setting_value,setting_unit,prediction_id,prediction_choice,prediction_reason,record_note,student_text,student_number,row_kind,sample_id,sample_index,initial_Bz_T,external_B_rate_T_per_s,area_m2').split(',');
  const pointFields=('t_s,dynamic_quantities_applicable,endpoint_reason,external_Bz_T,external_B_direction,flux_Wb,segment_flux_slope_Wb_per_s,instantaneous_flux_rate_Wb_per_s,circuit_closed,open_circuit,load_state,total_resistance_ohm,conductance_S,emf_V,conduction_current_A,current_sign,current_circulation_direction,induced_field_direction,load_dissipation_W,closed_load_I2R_W,closed_load_emf_I_W,closed_load_power_identity_applicable,closed_load_power_identity_equal,source_total_input_power_W,source_power_reason,induced_field_magnitude_T,induced_field_magnitude_reason').split(',');
  const csvFields=[...metaFields,...pointFields];
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function exportRow(s,r,e,p,m,kind,index=null) {
    const values={schema_version:kind==='main'?'ch58.main.v1':'ch58.time.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:parameter(s.core).name,setting_value:r.setting,setting_unit:parameter(s.core).unit,prediction_id:p?.attempt_id??null,prediction_choice:p?.raw.choice??null,prediction_reason:p?.raw.reason??null,record_note:e?.raw.note??null,student_text:e?.raw.student_text??null,student_number:e?.student_number??null,row_kind:kind,sample_id:index===null?null:r.record_id+'-sample-'+(index+1),sample_index:index===null?null:index+1,initial_Bz_T:m.condition.initial_Bz_T,external_B_rate_T_per_s:m.condition.external_B_rate_T_per_s,area_m2:m.condition.area_m2};
    return Object.fromEntries(csvFields.map(field=>[field,field in values?values[field]:m[field]??null]));
  }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{const e=getAttempt(r.latest_id);return exportRow(s,r,e,getAttempt(s.prediction.first_id),e.model,'main');})); }
  function timeRows() { return Object.values(run.sections).flatMap(s=>{
    const rows=s.records.flatMap(r=>{const e=getAttempt(r.latest_id);return e.model.time_samples.map((m,i)=>exportRow(s,r,e,getAttempt(s.prediction.first_id),m,'core_time',i));});
    if(s.transfer.reference){const r={record_id:s.transfer.reveal_id,slot:null,first_id:s.transfer.first_id,latest_id:s.transfer.reveal_id,setting:s.core==='A'?s.transfer.reference.condition.external_B_rate_T_per_s:'open'};
      rows.push(...s.transfer.reference.time_samples.map((m,i)=>exportRow(s,r,null,getAttempt(s.transfer.first_id),m,'transfer_time',i)));}return rows;
  }); }
  function snapshot() { return freeze(clone({schema_id:'ch58.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,time_rows:timeRows().length,time_columns:csvFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch58UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch58-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch58.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch58-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'export-time','下载时间CSV（70样本）',()=>{if(timeRows().length===70)download('ch58-'+run.run_id+'-time.csv',csv(csvFields,timeRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch58-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch58-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','非零磁通量，不等于磁通量正在变化'],['r2','开路I0，不等于同轮廓环路ε0'],['r3','阻碍变化，不是永远与原B反向'],['r4','端点/源储能未建模；记录不认证理解']],
    9:[['w1','先辨通量随时间的变化'],['w2','再分环路电动势与持续电流'],['w3','固定取向，用原ID与修订作证'],['w4','离屏20分钟：画图、列式、单位与条件']]
  };
  function drawSummary(index,marks) {const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:100,y:260+i*145,size:31,o:0}),marks(mark)));}
  function drawApplications() {const p=panel(0);T(p,'应用：先找变化，再看回路与能量',{x:90,y:150,size:45});T(p,'发电机：运动改变磁通量，机械能转电能',{x:100,y:300,size:33});T(p,'变压器：变化磁通量耦合，不是静磁铁供能',{x:100,y:430,size:31});T(p,'分开判断：外场过程、闭合状态、负载电阻',{x:100,y:560,size:32});T(p,'不是只看有没有磁铁；不要操作通电实物',{x:100,y:690,size:32});}
  function drawEnergy() {const p=panel(0);T(p,'供能不是无中生有：只核负载账',{x:90,y:150,size:45});T(p,'闭合内区间：P_R=I²R=εI≥0',{x:100,y:300,size:34});T(p,'自感、源储能和完整互感未建模',{x:100,y:430,size:34});T(p,'负载功率不冒充场源全部输入功率',{x:100,y:560,size:34});T(p,'open负载I0，不等于所有外界过程不耗能',{x:100,y:690,size:31});}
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
    if(audio){audio.id='ch58-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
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
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'电磁感应 · 先辨变化与闭合',{x:100,y:180,size:52});T(p,'有磁通量，就一直有感应电流吗？',{x:100,y:310,size:38});T(p,'开路后，感应电动势也消失吗？',{x:100,y:430,size:38});T(p,'首猜 → 单变量取证 → 原ID重构 → 迁移 → 纸笔',{x:100,y:590,size:29});svg(p,'image',{href:'img/coil-3d.png',x:850,y:150,width:660,height:510,preserveAspectRatio:'xMidYMid meet'});T(p,'3D 示意：线圈平面与磁场垂直，磁通量 Φ=BS',{x:860,y:720,size:22,fill:'#59615d'});};
    else if([1,2].includes(i)){beat.title=i===1?'A · 非零Φ与持续I':'B · 开路I与环路ε';beat.run=()=>{const p=panel(0);T(p,i===1?'只改外场变化率，先留判断':'只换负载，先分ε和I',{x:100,y:200,size:50});T(p,i===1?'线圈不动、面积/电阻/外B初值固定':'同样的外场变化，开路后会怎样？',{x:100,y:330,size:34});T(p,'保存首次判断后，才展示模型数值与图像',{x:100,y:470,size:30});};}
    else if(i===4)beat.run=drawApplications;
    else if(i===6)beat.run=drawEnergy;
    else if(passiveRows[i])beat.run=m=>drawSummary(i,m);
    else if([3,5].includes(i))beat.run=()=>{const p=panel(0);T(p,'快速检查 · 先独立作答',{x:100,y:220,size:50});T(p,'原音结束后作答；本页不提前揭示题目答案',{x:100,y:380,size:34});};
    else if(i===10||i===11){if(i===11)beat.title='过程记录与纸笔待核';beat.run=()=>{const p=panel(0);T(p,i===10?'课后练习 · 五题':'过程留痕，纸笔仍待核查',{x:100,y:220,size:48});T(p,i===10?'原音结束后作答；首分不等于理解':'首猜、误读、修订和迁移都保留',{x:100,y:340,size:34});T(p,'同一节课：交互探究15—20分钟 + 纸笔20分钟',{x:100,y:470,size:30});};}
    beat.ask=done=>bindMedia(i,done);
  });
  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame58() { advance(performance.now());refresh();requestAnimationFrame(frame58); }requestAnimationFrame(frame58);
})();
