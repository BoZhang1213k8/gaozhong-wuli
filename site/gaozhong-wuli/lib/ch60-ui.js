/* Chapter-local inquiry controller. Scientific calculations live in Ch60Science. */
(() => {
  'use strict';
  const K = globalThis.Ch60Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[200,300,400,500,600,500],B:[0,1,2,4,8,4]};
  const options = {A:[200,300,400,500,600],B:[0,1,2,4,8]};
  const choices = {
    A:[['same','光子数相同，总能不随频率变'],['count','频率越高，光子数量就越多'],['both','单个和总能都可能变，先写固定量'],['unsure','不确定']],
    B:[['bigger','光子更多，每个光子更有能量'],['zero','本窗N=0说明同频hν=0'],['separate','单个与总量要分开'],['unsure','不确定']]
  };
  const core = (key,setting) => K.evaluate({core:key,frequency_THz:key==='A'?setting:500,photon_count:key==='A'?4:setting,window_s:1});
  const transfer = key => K.evaluate({core:key,frequency_THz:key==='A'?500:1000,photon_count:key==='A'?8:4,window_s:1});
  const transferValues = (key,m) => [m.photon_energy_J,m.total_energy_J];
  const parameter = key => key==='A'?{name:'frequency_THz',unit:'THz',label:'频率 ν / THz；200/300/400/500/600'}:{name:'photon_count',unit:'个（计数）',label:'光子数 N / 个；0/1/2/4/8'};
  const settingValue=(key,value)=>Number(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch60-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:200,history:[]}};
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
  const keyNow = () => P.i===2?'A':P.i===4?'B':null;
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
      if(i===2&&!run.sections.A.continued || i===4&&!run.sections.B.continued)return i;
      if([3,5,10].includes(i)&&!run.quiz_done[ids[i]])return i;
    }return 11;
  }
  const reachable = i => Math.min(Number.isInteger(i)?Math.max(0,Math.min(11,i)):0,maxReachable());
  function blocked(i) { navigation.last_blocked={requested:i,resolved:reachable(i)};status='请先完成当前拍的媒体和过程记录，不跳过预测。';refresh(); }
  CHAPTER.film=false;CHAPTER.minutes=40;
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第60课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch60-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','单个光子与窗口总能量探究任务');
  node('h1','能量量子化：分清单个、总量与窗口平均',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下为给定同频光子数的独立配置，不是探测实测，不模拟黑体谱或光电流。',root);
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
    const labels=['条件单光子能量 ε / J','窗口总能量 E / J'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 同样光子数，总能就一定相同吗？':'B · 光子更多，每个就更有能量吗？',content);
    node('p',a?'同一截面、一秒计数窗口，题设N=4个同频光子；只改频率ν。条件单个能量ε、窗口总能E与窗口平均功率P分别记录，采用课程近似h=6.63e-34 J·s。':'同一截面、一秒窗口、ν=500 THz固定；只改题设整数光子数N，选项包含N=0。请先判断单个、窗口总量与实际每光子平均怎样变化，再用记录核对。不是光电效应或原子能级仿真。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'固定N和窗口，只增加频率，单个能量与窗口总能各怎样变化？同样光子数就一定同总能吗？':'固定频率与窗口，光子更多，每个就更有能量吗？N=0时总量、条件单个值和实际E/N要怎样分别解释？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认A只改频率、N=4固定；B只改整数N、ν=500 THz固定；两核窗口均1 s、同一截面。六配置独立，不是时间序列或探测实测。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+parameter(s.core).name+'='+sequence[s.core][s.records.length]+' '+parameter(s.core).unit+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting','唯一变量：'+parameter(s.core).label,options[s.core].map(v=>[v,v+' '+parameter(s.core).unit]),s.selected_slot===null?'':s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=settingValue(s.core,v);s.selected_slot=s.records.length+1;drawScience();},true);
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading',a?'自己的单光子能量估读 / J（保原文）':'自己的窗口总能量估读 / J（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'① 引用两个不同频率原ID，固定N和窗口，单个能量与总能各怎样变？② 用ε=hν、E=Nε解释；同条件重复原ID能否当异条件因果证据？':'① 引用两个不同N的原ID，比较单个与总能。② 再引用N=0，区分本窗没有光子、假想同频单个能量和实际每光子平均0/0。',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+' '+parameter(s.core).unit+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'只把N从4改8，保持ν=500 THz、Δt=1 s。先猜条件单光子能量ε与窗口总能E，写J；数值可错，不要求命中才继续。':'只把ν从500改1000 THz，保持N=4、Δt=1 s。先猜条件单光子能量ε与窗口总能E，写J；不是再同时改N。先存首猜再另揭/另反思。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+'（依次为ε/J、E/J）'+'；不是命中开门。');
      solution(tr,a?'参考：ε=3.315e-19 J不变，E=2.652e-18 J为原来两倍；窗口平均功率P=2.652e-18 W，不是瞬时功率。':'参考：ε=6.63e-19 J，E=2.652e-18 J均为原来两倍；N不变不保证总能不变，不是黑体谱或电子逸出实验。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{const e=submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id},textPresent(s.drafts.reflection.reason)?[]:['请另存新反思；可保留错误解释']);if(e.accepted){s.transfer.reflection_ids.push(e.attempt_id);s.gates.transfer=true;}render();});
      if(!s.gates.transfer)return;
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#paper-'+s.core.toLowerCase();link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch60-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    table(parent,['槽/原ID','唯一参数/单位','自己的原文','条件ε / J','窗口E / J','实际E/N边界','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model;return [r.slot+' · '+r.record_id,r.setting+' '+parameter(s.core).unit,e.raw.student_text,teacher.hide_solutions?'已隐藏':m.photon_energy_J,teacher.hide_solutions?'已隐藏':m.total_energy_J,teacher.hide_solutions?'已隐藏':m.energy_per_count_defined?'E/N有定义':'N=0，实际E/N未定义；条件ε为假想同频值',r.first_id+' / '+r.latest_id];}),'record-table');
  }
  const ns='http://www.w3.org/2000/svg';
  function svg(parent,tag,attrs,text) { const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;parent.append(e);return e; }
  function label(parent,text,x,y,size=18,color='#263731') { return svg(parent,'text',{x,y,'font-size':size,fill:color},text); }
  function chart(parent,key,m,prefix) {
    const wrap=node('div',null,parent);wrap.className='ch60-scroll';wrap.tabIndex=0;
    const g=svg(wrap,'svg',{viewBox:'0 0 900 1040',width:900,height:1040,role:'img','aria-labelledby':prefix+'-title'});
    svg(g,'title',{id:prefix+'-title'},'给定光子计数、条件单个能量、窗口总能及条件图，固定尺度');
    label(g,key==='A'?'A · 只改ν，N=4与Δt=1 s固定':'B · 只改N，ν=500 THz与Δt=1 s固定',25,38,22);
    label(g,'计数符号仅示意数量，不表示尺寸、轨迹或到达时刻。',25,80,17);
    label(g,'题设本窗N='+m.photon_count+'；同一计数截面，窗口Δt=1 s。',25,120,18);
    for(let i=0;i<m.photon_count;i++)svg(g,'circle',{cx:65+i*75,cy:165,r:12,fill:'#2f6fd0','data-count-symbol':i+1});
    label(g,m.photon_count===0?'本窗没有光子；下方ε是假想同频单光子的条件值。':'每个光子同频；光子数不是原子能级序号。',25,215,17);
    label(g,'条件单个 ε / J',25,284,18);svg(g,'rect',{x:230,y:260,width:m.photon_energy_J/1e-19*60,height:24,fill:'#2f6fd0','data-bar':'epsilon','data-value':m.photon_energy_J});
    label(g,'固定尺：1e-19 J = 60 px；ε='+fmt(m.photon_energy_J)+' J',25,325,17);
    label(g,'窗口总能 E / J',25,384,18);svg(g,'rect',{x:230,y:360,width:m.total_energy_J/1e-18*120,height:24,fill:'#d1741a','data-bar':'total','data-value':m.total_energy_J});
    label(g,'固定尺：1e-18 J = 120 px；E='+fmt(m.total_energy_J)+' J',25,425,17);
    label(g,'窗口平均P='+fmt(m.window_average_power_W)+' W；不是瞬时功率。',25,470,18);
    const left=85,right=810,top=565,bottom=865,A=key==='A',xmax=A?600:8,ymax=A?5:3;
    const xx=x=>left+x/xmax*(right-left),yy=y=>bottom-y/ymax*(bottom-top);
    svg(g,'path',{d:`M${left} ${top}V${bottom}H${right}`,fill:'none',stroke:'#263731','stroke-width':2});
    label(g,A?'ε / (1e-19 J)':'E窗口 / (1e-18 J)',left,535,19);
    label(g,A?'ν / THz':'N / 个（计数）',630,925,18);
    for(const x of A?[0,200,400,600]:[0,2,4,6,8]){svg(g,'line',{x1:xx(x),x2:xx(x),y1:top,y2:bottom,stroke:'#d7ddd0'});label(g,fmt(x),xx(x)-10,bottom+28,15);}
    for(const y of A?[0,1,2,3,4,5]:[0,1,2,3]){svg(g,'line',{x1:left,x2:right,y1:yy(y),y2:yy(y),stroke:'#d7ddd0'});label(g,fmt(y),left-35,yy(y)+5,15);}
    const xy=v=>{const c=core(key,v);return {x:xx(v),y:yy(A?c.photon_energy_J/1e-19:c.total_energy_J/1e-18)};};
    for(const value of options[key]){const p=xy(value);svg(g,'circle',{cx:p.x,cy:p.y,r:4,fill:'#b14331','data-setting':value,'data-plot-x':value,'data-plot-y':A?core(key,value).photon_energy_J/1e-19:core(key,value).total_energy_J/1e-18});}
    const saved=run.sections[key].records;
    saved.forEach((r,i)=>{const p=xy(r.setting);svg(g,'circle',{cx:p.x,cy:p.y,r:7+i*1.5,fill:'none',stroke:'#2f6fd0','stroke-width':2,'data-record-id':r.record_id,'data-entry-id':r.latest_id,'data-slot':r.slot,'data-record-x':r.setting,'data-record-y':key==='A'?getAttempt(r.latest_id).model.photon_energy_J:getAttempt(r.latest_id).model.total_energy_J});});
    label(g,'红点为给定模型；蓝圈保原ID/最新entry，同条件重复同位异径。',25,980,17);
    label(g,'独立配置不是时间序列；不模拟F/v/a、黑体谱或光电流。',25,1018,17);
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    if(teacher.hide_solutions){node('p','教师已隐藏本机模型数值、图与方程；原稿和下载数据不删，不是鉴权。',science);return;}
    node('h2','同步取证 · 计数、单个/总能条、条件图与方程',science);
    const m=core(s.core,s.setting);chart(science,s.core,m,'ch60-student-chart');
    table(science,['ν / THz','ν / Hz','N / 个','Δt / s','条件ε / J','窗口E / J','平均P / W','实际E/N / J'],[[m.frequency_THz,m.frequency_Hz,m.photon_count,m.window_s,m.photon_energy_J,m.total_energy_J,m.window_average_power_W,m.energy_per_count_J]],'model-table');
    const details=node('details',null,science);node('summary','取证后给定工具：方程、适用条件与完整原数',details);
    node('p','ε=hν，E=Nε，P平均=E/Δt；1 THz=1e12 Hz，h采用课程近似6.63e-34 J·s，不是精确SI常量。N=0时本窗E=P=0，实际E/N=0/0未定义；条件ε>0不代表本窗真有光子。',details);
    node('p','题设同频光子计数不是探测实测、原子能级、黑体频谱或光电效应电流。Δt是固定计数窗口，没有科学运动t/x/v/a/F时间序列。程序模型值和自己的估读/解释分列；不从模型拟合冒实测h。',details);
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
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 固定N/窗口，改频率'],['B','B · 固定频率/窗口，改N']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting','示范变量：'+parameter(teacher.demo.core).label,options[teacher.demo.core].map(v=>[v,v+' '+parameter(teacher.demo.core).unit]),teacher.demo.setting,v=>{teacher.demo.setting=settingValue(teacher.demo.core,v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();chart(target,teacher.demo.core,model,'ch60-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch60-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch60-'+id);if(e)e.disabled=value;};
    const counter=byID('ch60-prediction-seconds');if(counter&&s)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('export-transfer',transferRows().length!==2);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch60-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const metaFields=["schema_version", "session_id", "run_id", "core", "record_id", "slot", "first_entry_id", "latest_entry_id", "source_kind", "model_schema", "setting_name", "setting_value", "setting_unit", "prediction_id", "prediction_choice", "prediction_reason", "record_note", "student_text", "student_number", "row_kind"];
  const pointFields=["frequency_THz", "frequency_Hz", "photon_count", "window_s", "h_J_s", "photon_energy_J", "total_energy_J", "window_average_power_W", "energy_per_count_J", "energy_per_count_defined", "undefined_reason", "conditional_photon_energy_is_hypothetical"];
  const csvFields=[...metaFields,...pointFields];
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function exportRow(s,r,e,p,m,kind) {
    const variable=kind==='main'?parameter(s.core):s.core==='A'?{name:'photon_count',unit:'个（计数）'}:{name:'frequency_THz',unit:'THz'};
    const values={schema_version:kind==='main'?'ch60.main.v1':'ch60.transfer.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:variable.name,setting_value:r.setting,setting_unit:variable.unit,prediction_id:p?.attempt_id??null,prediction_choice:p?.raw.choice??null,prediction_reason:p?.raw.reason??null,record_note:e?.raw.note??null,student_text:e?.raw.student_text??null,student_number:e?.student_number??null,row_kind:kind};
    return Object.fromEntries(csvFields.map(field=>[field,field in values?values[field]:m[field]??null]));
  }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{const e=getAttempt(r.latest_id);return exportRow(s,r,e,getAttempt(s.prediction.first_id),e.model,'main');})); }
  function transferRows() { return Object.values(run.sections).flatMap(s=>{
    if(!s.transfer.reference)return [];
    const m=s.transfer.reference,r={record_id:s.transfer.reveal_id,slot:null,first_id:s.transfer.first_id,latest_id:s.transfer.reveal_id,setting:s.core==='A'?m.photon_count:m.frequency_THz};
    return [exportRow(s,r,null,getAttempt(s.transfer.first_id),m,'transfer')];
  }); }

  function snapshot() { return freeze(clone({schema_id:'ch60.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,transfer_rows:transferRows().length,transfer_columns:csvFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch60UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch60-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch60.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch60-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'export-transfer','下载迁移CSV（2配置）',()=>{if(transferRows().length===2)download('ch60-'+run.run_id+'-transfer.csv',csv(csvFields,transferRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch60-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch60-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','频率决定同频单个光子的条件能量'],['r2','固定频率与窗口，N改变总能不改单个'],['r3','N=0：总E/P=0，实际E/N未定义'],['r4','光子计数≠原子能级≠黑体分布']],
    9:[['w1','分清单个、总量与窗口平均'],['w2','首猜、异条件原ID、修订和迁移都保留'],['w3','原子跃迁看能级差，不看光子数'],['w4','离屏20分钟：方程、单位与适用条件']]
  };
  function drawSummary(index,marks) {const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:100,y:260+i*145,size:31,o:0}),marks(mark)));}
  function drawBlackbody() {const p=panel(0);T(p,'热辐射与黑体：这里不是定量实验曲线',{x:90,y:140,size:43});T(p,'温度升高 → 总辐射增强 → 谱峰向短波移动',{x:100,y:300,size:32});T(p,'不读温度、峰波长或绝对强度；无伪nm坐标',{x:100,y:450,size:30});T(p,'普朗克假设是历史模型突破，不由计数示意自证',{x:100,y:600,size:30});}
  function drawLevels() {const p=panel(0);T(p,'原子能级：能级差，不是光子数序号',{x:90,y:120,size:43});T(p,'非等距概念示意，不是某元素的真实数据',{x:100,y:215,size:29});for(const [y,name]of [[680,'E低'],[440,'E中'],[325,'E高']]){svg(p,'line',{x1:130,y1:y,x2:700,y2:y,stroke:'#263731','stroke-width':3});label(p,name,740,y+8,30);}svg(p,'line',{x1:540,y1:330,x2:540,y2:672,stroke:'#d1741a','stroke-width':4});svg(p,'path',{d:'M525 652L540 675L555 652',fill:'none',stroke:'#d1741a','stroke-width':4});T(p,'放出光子：hν=E高−E低',{x:850,y:435,size:31});T(p,'光子计数阶梯 ≠ 原子能级',{x:850,y:570,size:29});T(p,'宏观运动通常近似连续，不机械外推微观模型',{x:100,y:805,size:29});}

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
    if(audio){audio.id='ch60-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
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
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'能量量子化 · 单个与总量',{x:100,y:180,size:52});T(p,'同样光子数，总能一定相同吗？',{x:100,y:310,size:38});T(p,'光子更多，每个就更有能量吗？',{x:100,y:430,size:38});T(p,'首猜 → 单变量取证 → 原ID重构 → 迁移 → 纸笔',{x:100,y:590,size:29});};
    else if([2,4].includes(i)){beat.title=i===2?'A · 频率与单个/总能':'B · 计数与零光子边界';beat.run=()=>{const p=panel(0);T(p,i===2?'只改频率，先留下自己的判断':'只改光子数，先分单个与总量',{x:100,y:200,size:48});T(p,i===2?'固定N=4与一秒窗口，比较不同频率':'固定500 THz与一秒窗口，N=0也要能解释',{x:100,y:330,size:32});T(p,'保存首猜后才展示图/数；题设模型不是探测实测',{x:100,y:470,size:30});};}
    else if(i===1)beat.run=drawBlackbody;
    else if(i===6)beat.run=drawLevels;
    else if(passiveRows[i])beat.run=m=>drawSummary(i,m);
    else if([3,5].includes(i))beat.run=()=>{const p=panel(0);T(p,'快速检查 · 先独立作答',{x:100,y:220,size:50});T(p,'原音结束后作答；本页不提前揭示题目答案',{x:100,y:380,size:34});};
    else if(i===10||i===11){if(i===11)beat.title='过程记录与纸笔待核';beat.run=()=>{const p=panel(0);T(p,i===10?'课后练习 · 五题':'过程留痕，纸笔仍待核查',{x:100,y:220,size:48});T(p,i===10?'原音结束后作答；首分不等于理解':'首猜、误读、修订和迁移都保留',{x:100,y:340,size:34});T(p,'同一节课：交互探究15—20分钟 + 纸笔20分钟',{x:100,y:470,size:30});};}
    beat.ask=done=>bindMedia(i,done);
  });

  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame60() { advance(performance.now());refresh();requestAnimationFrame(frame60); }requestAnimationFrame(frame60);
})();
