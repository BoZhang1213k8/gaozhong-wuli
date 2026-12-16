/* Chapter-local inquiry controller. Scientific calculations live in Ch59Science. */
(() => {
  'use strict';
  const K = globalThis.Ch59Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[50,100,150,200,400,100],B:[0,3,6,9,12,6]};
  const options = {A:[50,100,150,200,400],B:[0,3,6,9,12]};
  const choices = {
    A:[['faster','频率越高传播越快'],['slower','频率越高传播越慢'],['same','传播一样快，波长/周期可变'],['unsure','不确定']],
    B:[['slower','距离越近速度越小'],['zero','距离为0就说明波速为0'],['separate','路径时间与传播速度要分开'],['unsure','不确定']]
  };
  const times=[0,10,20,30,40];
  function model(request,at=10) { return freeze({...K.evaluate({...request,t_ns:at}),time_samples:times.map(t=>K.evaluate({...request,t_ns:t}))}); }
  const core = (key,setting,at=10) => model({core:key,frequency_MHz:key==='A'?setting:100,receiver_distance_m:key==='A'?6:setting,amplitude_V_per_m:1},at);
  const transfer = key => model({core:key,frequency_MHz:key==='A'?100:200,receiver_distance_m:6,amplitude_V_per_m:key==='A'?2:1});
  const transferValues = (key,m) => key==='A'?[m.wavelength_m,m.vacuum_speed_m_per_s]:[m.ideal_one_way_time_ns,m.wavelength_m];
  const parameter = key => key==='A'?{name:'frequency_MHz',unit:'MHz',label:'频率 f / MHz；50/100/150/200/400'}:{name:'receiver_distance_m',unit:'m',label:'路径长度 L / m；0/3/6/9/12'};
  const settingValue=(key,value)=>Number(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch59-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:50,history:[]}};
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
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第59课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch59-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','真空行波的频率、路径长度与传播探究任务');
  node('h1','电磁波：分清变化快慢和传播快慢',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下为给定真空平面行波的独立配置，不是真实测量，不模拟天线或网络延迟。',root);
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
    const labels=s.core==='A'?['波长 λ / m','同一标记传播速度 / (m/s)']:['理想单程时间 Δt / ns','波长 λ / m'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 频率更高，就传播得更快吗？':'B · 距离更近，就传播得更慢吗？',content);
    node('p',a?'给定沿+x的真空平面行波，E沿y、B沿z，振幅E0=1 V/m、路径L=6 m固定；只改频率f。各配置独立，波形纵坐标是场值，不是粒子位移。':'同样的真空理想波列，f=100 MHz、E0=1 V/m固定；只改路径L，跟踪同一正波峰几何标记从x=0到L。波列已经存在，标记不是粒子/突然开机第一波前；不模拟天线近场与实际网络总延迟。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'在同一真空中，频率变为原来两倍，相邻波峰更密，是否说明同一个波峰跑得更快？':'接收位置更近，标记更早到达，是距离更短还是传播更慢？如果路径为0，能否用0/0算出速度？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认A只改频率、B只改路径长度；真空与本核其余条件固定。每条记录取t=10 ns，时间回放不改条件；六配置不串成真实历史。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+parameter(s.core).name+'='+sequence[s.core][s.records.length]+' '+parameter(s.core).unit+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting','唯一变量：'+parameter(s.core).label,options[s.core].map(v=>[v,v+' '+parameter(s.core).unit]),s.selected_slot===null?'':s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=settingValue(s.core,v);s.selected_slot=s.records.length+1;drawScience();},true);
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading',a?'自己的波长估读 / m（保原文）':'自己的单程时间估读 / ns（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'① 引用两个不同频率原ID，比较同一时刻标记位置和相邻波峰间距。② 频率改变的是振动次数、间距，还是传播快慢？重复条件能否当不同条件的因果证据？':'① 引用不同非零路径原ID，比较路径和到达时间。② 再引用零路径原ID，零时间能否推出零速度？请区分普通商是否有定义与给定传播模型。',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+' '+parameter(s.core).unit+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'只把E0从1改2 V/m，保持真空、f=100 MHz、L=6 m。先猜波长和同一标记传播速度。共同数值提交允许错；相对场能变化为解释拓展，不以前置光子公式开门。':'只把f从100改200 MHz，保持真空、L=6 m、E0=1 V/m。先猜理想单程传播时间与波长，先存首猜再另揭；共同数值提交允许错，反思另存。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+(a?'（依次为m、m/s）':'（依次为ns、m）')+'；不是命中开门。');
      solution(tr,a?'参考：λ=3 m，标记传播速度3.0×10⁸ m/s均不变；相对峰值场能1→4，不能据此推断绝对能量或剂量。':'参考：理想路径时间20 ns，λ=1.5 m；这是单程真空路径模型，不是网络总延迟，也不是接收阈值测量。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{const e=submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id},textPresent(s.drafts.reflection.reason)?[]:['请另存新反思；可保留错误解释']);if(e.accepted){s.transfer.reflection_ids.push(e.attempt_id);s.gates.transfer=true;}render();});
      if(!s.gates.transfer)return;
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#'+s.core;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch59-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    table(parent,['槽/原ID','唯一参数/单位','自己的原文','程序λ / m','程序路径时间 / ns','商法边界','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model;return [r.slot+' · '+r.record_id,r.setting+' '+parameter(s.core).unit,e.raw.student_text,teacher.hide_solutions?'已隐藏':m.wavelength_m,teacher.hide_solutions?'已隐藏':m.ideal_one_way_time_ns,teacher.hide_solutions?'已隐藏':m.ordinary_ratio_applicable?'普通商可算，路径时间非网络总延迟':'零路径/零时间：0/0未定义，不是c0',r.first_id+' / '+r.latest_id];}),'record-table');
  }
  const ns='http://www.w3.org/2000/svg';
  function svg(parent,tag,attrs,text) { const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;parent.append(e);return e; }
  function label(parent,text,x,y,size=18,color='#263731') { return svg(parent,'text',{x,y,'font-size':size,fill:color},text); }
  function arrow(parent,x,y,dx,dy,color,attrs={}) {
    if(dx===0&&dy===0)return;
    const n=Math.hypot(dx,dy),ux=dx/n,uy=dy/n,head=Math.min(10,n/3),half=Math.min(5,n/6);
    svg(parent,'line',{x1:x,y1:y,x2:x+dx,y2:y+dy,stroke:color,'stroke-width':Math.min(4,n/4),...attrs});
    svg(parent,'path',{d:`M${x+dx-ux*head-uy*half},${y+dy-uy*head+ux*half}L${x+dx},${y+dy}L${x+dx-ux*head+uy*half},${y+dy-uy*head-ux*half}`,fill:'none',stroke:color,'stroke-width':Math.min(3,n/6),'data-vector-head':attrs['data-vector']??'axis','data-length-px':n,'data-head-length-px':head,'data-head-halfwidth-px':half});
  }
  let observationNs=10;
  function chart(parent,key,m,prefix) {
    const wrap=node('div',null,parent);wrap.className='ch59-scroll';wrap.tabIndex=0;
    const g=svg(wrap,'svg',{viewBox:'0 0 900 1270',width:900,height:1270,role:'img','aria-labelledby':prefix+'-title','data-model-schema':m.schema_id});
    svg(g,'title',{id:prefix+'-title'},'真空平面行波的E与B、同一波峰标记、路径时间、条件图和相对场能');
    label(g,key==='A'?'A · 只改频率，真空/振幅/路径不变':'B · 只改路径长度，真空/频率/振幅不变',25,35,22);
    label(g,'当前回放t='+fmt(m.t_ns)+' ns；记录固定t=10 ns。标记不是粒子或第一波前。',25,72,17);
    const axes=(left,right,top,bottom,xmin,xmax,ymin,ymax,xname,yname,xticks,yticks)=>{
      const xx=v=>left+(v-xmin)/(xmax-xmin)*(right-left),yy=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
      svg(g,'path',{d:`M${left} ${top}V${bottom}H${right}`,fill:'none',stroke:'#263731','stroke-width':2});
      xticks.forEach(v=>{svg(g,'line',{x1:xx(v),x2:xx(v),y1:top,y2:bottom,stroke:'#d7ddd0'});label(g,fmt(v),xx(v)-8,bottom+24,15);});
      yticks.forEach(v=>{svg(g,'line',{x1:left,x2:right,y1:yy(v),y2:yy(v),stroke:'#d7ddd0'});label(g,fmt(v),left-47,yy(v)+5,15);});
      label(g,yname,left,top-20,18).setAttribute('data-axis-label',yname);label(g,xname,right-80,bottom+49,17);return {xx,yy};
    };
    const E=axes(80,840,135,305,0,12,-2,2,'x / m','E_y / (V/m)',[0,3,6,9,12],[-2,0,2]);
    const B=axes(80,840,425,595,0,12,-7,7,'x / m','B_z / nT',[0,3,6,9,12],[-7,0,7]);
    const points=Array.from({length:801},(_,i)=>{const x=12*i/800,phase=m.frequency_Hz*(m.t_ns*1e-9-x/m.vacuum_speed_m_per_s),ey=m.peak_E_V_per_m*Math.cos(2*Math.PI*phase);return {x,E:ey,B:ey/m.vacuum_speed_m_per_s*1e9};});
    for(const [quantity,a,color]of [['E',E,'#2f6fd0'],['B',B,'#1f8a5f']]){
      svg(g,'polyline',{points:points.map(p=>a.xx(p.x)+','+a.yy(p[quantity])).join(' '),fill:'none',stroke:color,'stroke-width':2.5,'data-wave':quantity,'data-sample-count':points.length});
      const value=quantity==='E'?m.probe_Ey_V_per_m:m.probe_Bz_T*1e9;
      svg(g,'circle',{cx:a.xx(1.5),cy:a.yy(value),r:5,fill:color,'data-probe':quantity,'data-probe-value':value});
      svg(g,'line',{x1:a.xx(m.marked_crest_x_m),x2:a.xx(m.marked_crest_x_m),y1:a.yy(0),y2:a.yy(quantity==='E'?m.peak_E_V_per_m:m.peak_B_T*1e9),stroke:'#d1741a','stroke-width':2,'data-crest-x-m':m.marked_crest_x_m});
    }
    const lambdaX=E.xx(m.wavelength_m)-E.xx(0);
    svg(g,'line',{x1:E.xx(0),x2:E.xx(m.wavelength_m),y1:374,y2:374,stroke:'#b14331','stroke-width':3,'data-wavelength-px':lambdaX});
    for(const x of [E.xx(0),E.xx(m.wavelength_m)])svg(g,'line',{x1:x,x2:x,y1:368,y2:380,stroke:'#b14331'});
    label(g,'λ='+fmt(m.wavelength_m)+' m（同相位间距，端点不必为波峰）',260,403,17).setAttribute('data-role','wavelength-label');
    label(g,'纵坐标是场值，不是粒子位移；E、B同相。x=1.5 m为固定探针。',25,672,17).setAttribute('data-role','field-description');
    const ox=225,oy=745;
    arrow(g,ox,oy,110,0,'#7b897b');arrow(g,ox,oy,0,-60,'#7b897b',{'data-axis-guide':'y'});arrow(g,ox,oy,-60,60,'#7b897b');
    label(g,'+x传播',340,750,16);label(g,'+y',185,710,15).setAttribute('data-role','y-guide-label');label(g,'+z投影',110,820,15);
    arrow(g,ox,oy,0,-m.probe_Ey_V_per_m*45,'#2f6fd0',{'data-vector':'electric','data-value':m.probe_Ey_V_per_m});
    arrow(g,ox,oy,-m.probe_Bz_T*1e9*14,m.probe_Bz_T*1e9*14,'#1f8a5f',{'data-vector':'magnetic','data-value':m.probe_Bz_T});
    label(g,'E_y='+fmt(m.probe_Ey_V_per_m)+' V/m',475,710,18,'#2f6fd0');
    label(g,'B_z='+fmt(m.probe_Bz_T*1e9)+' nT',475,748,18,'#1f8a5f');
    label(g,'各自固定箭尺；空间三轴作二维投影。',475,785,16);
    label(g,'E：1 V/m=45 px；B：1 nT≈19.8 px',25,851,16);
    label(g,'相对峰值场能（无量纲）',25,892,17);
    svg(g,'rect',{x:300,y:875,width:m.relative_peak_field_energy_density*60,height:18,fill:'#d1741a','data-energy':'relative_peak','data-value':m.relative_peak_field_energy_density});
    label(g,fmt(m.relative_peak_field_energy_density)+'；1单位=60 px，不是绝对能量或剂量',25,925,16);
    const tx=axes(80,405,985,1165,0,40,0,12,'t / ns','x_标记 / m',[0,20,40],[0,6,12]);
    svg(g,'polyline',{points:m.time_samples.map(p=>tx.xx(p.t_ns)+','+tx.yy(p.marked_crest_x_m)).join(' '),fill:'none',stroke:'#d1741a','stroke-width':3,'data-series':'crest-time'});
    m.time_samples.forEach(p=>svg(g,'circle',{cx:tx.xx(p.t_ns),cy:tx.yy(p.marked_crest_x_m),r:4,fill:'#d1741a','data-time-ns':p.t_ns,'data-crest-x-m':p.marked_crest_x_m}));
    svg(g,'circle',{cx:tx.xx(m.t_ns),cy:tx.yy(m.marked_crest_x_m),r:7,fill:'none',stroke:'#2f6fd0','stroke-width':2,'data-playback-point':true});
    if(key==='B'){
      svg(g,'line',{x1:tx.xx(0),x2:tx.xx(40),y1:tx.yy(m.receiver_distance_m),y2:tx.yy(m.receiver_distance_m),stroke:'#1f8a5f','stroke-dasharray':'5 5','data-receiver-m':m.receiver_distance_m});
      svg(g,'circle',{cx:tx.xx(m.ideal_one_way_time_ns),cy:tx.yy(m.receiver_distance_m),r:6,fill:'none',stroke:'#1f8a5f','stroke-width':2,'data-arrival-time-ns':m.ideal_one_way_time_ns});
    }
    const A=key==='A',p=axes(560,845,985,1165,0,A?20:12,0,A?6:40,A?'(1/f) / ns':'L / m',A?'λ / m':'Δt / ns',A?[0,10,20]:[0,6,12],A?[0,3,6]:[0,20,40]);
    const xy=n=>[A?n.inverse_frequency_s*1e9:n.receiver_distance_m,A?n.wavelength_m:n.ideal_one_way_time_ns];
    options[key].forEach(setting=>{const n=core(key,setting),[x,y]=xy(n);svg(g,'circle',{cx:p.xx(x),cy:p.yy(y),r:setting===(A?m.condition.frequency_MHz:m.receiver_distance_m)?7:4,fill:'#b14331','data-setting':setting,'data-plot-x':x,'data-plot-y':y});});
    const records=prefix==='ch59-student-chart'?run.sections[key].records:[];
    records.forEach((r,index)=>{const e=getAttempt(r.latest_id),[x,y]=xy(e.model),repeat=records.slice(0,index).filter(old=>old.setting===r.setting).length;
      const dot=svg(g,'circle',{cx:p.xx(x),cy:p.yy(y),r:9+repeat*4,fill:'none',stroke:'#2f6fd0','stroke-width':2,'data-record-id':r.record_id,'data-entry-id':r.latest_id,'data-slot':r.slot,'data-record-x':x,'data-record-y':y});svg(dot,'title',{},'槽'+r.slot+' · '+r.record_id+' · '+r.latest_id);
    });
    label(g,'红点为给定模型；蓝圈绑定原ID/最新entry，重复同位异径。',25,1240,17);
    return g;
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    node('h2','同步取证 · 真空行波、场方向、标记x-t、条件图与方程',science);
    if(teacher.hide_solutions){node('p','教师已隐藏模型图、原数、给定工具和方程；学生原稿不删。',science);return;}
    const fig=node('figure',null,science);fig.className='model-3d-figure';
    const figImg=node('img',null,fig);figImg.src='img/emwave-3d.png';figImg.alt='3D示意：电磁波的电场E、磁场B与传播方向两两垂直';figImg.width=909;figImg.height=690;
    node('figcaption','3D 示意：E（红）与 B（蓝）相互垂直，且都垂直于传播方向；两场同相，图中是场值而不是物体位移。下方曲线图是同一平面行波的分量投影与数据图。',fig);
    node('p','记录均固定t=10 ns。下方时间只回放同一配置，不改条件、不写入记录/CSV。',science);
    const control=node('label',null,science);node('span','观察时刻 t / ns：0—40（不是第二个实验参数）',control);
    const slider=node('input',null,control,'observation-time');slider.type='range';slider.min=0;slider.max=40;slider.step=.1;slider.value=observationNs;
    const view=node('div',null,science),values=node('div',null,science);
    const redraw=()=>{
      const m=core(s.core,s.setting,observationNs);view.replaceChildren();values.replaceChildren();chart(view,s.core,m,'ch59-student-chart');
      table(values,['回放t / ns','f / MHz','λ / m','标记x / m','L / m','理想单程Δt / ns','L/Δt / (m/s)'],[[m.t_ns,m.condition.frequency_MHz,m.wavelength_m,m.marked_crest_x_m,m.receiver_distance_m,m.ideal_one_way_time_ns,m.ordinary_distance_time_ratio_m_per_s]],'model-table');
      table(values,['t / ns','标记x / m','E_y探针 / (V/m)','B_z探针 / T','到达几何标记','商法可用'],m.time_samples.map(p=>[p.t_ns,p.marked_crest_x_m,p.probe_Ey_V_per_m,p.probe_Bz_T,p.marked_crest_has_reached_receiver,p.ordinary_ratio_applicable]),'time-table');
    };
    slider.addEventListener('input',event=>{if(!event.isTrusted||!learningEligible())return;observationNs=Number(slider.value);redraw();});redraw();
    const details=node('details',null,science);node('summary','取证后给定工具：方程、条件与完整记录时刻原数',details);
    node('p','真空c=3.0×10⁸ m/s，λ=c/f，T=1/f；同一标记x=c t，理想路径时间Δt=L/c。L=0时Δt=0是合法零，普通商0/0未定义，不是c=0。稀疏五时间点只用于标记x-t，不用来估计频率。',details);
    node('p','给定理想平面行波E_y=E0 cos[2πf(t−x/c)]，B_z=E_y/c；图中为场值，不是粒子位移。波列已经存在，标记不是第一波前/光子；路径时间不是网络总延迟。忽略天线近场/介质/反射/阈值。相对场能以同真空E0=1 V/m峰值为1，不是剂量或绝对能量。精确象限直接求值，raw三角余差另存，不作epsilon归零。无机械F/v/a切换。',details);
    node('pre',JSON.stringify(core(s.core,s.setting),null,2),details);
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
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 固定真空/振幅/路径，改频率'],['B','B · 固定真空/频率/振幅，改路径']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting','示范变量：'+parameter(teacher.demo.core).label,options[teacher.demo.core].map(v=>[v,v+' '+parameter(teacher.demo.core).unit]),teacher.demo.setting,v=>{teacher.demo.setting=settingValue(teacher.demo.core,v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();chart(target,teacher.demo.core,model,'ch59-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch59-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch59-'+id);if(e)e.disabled=value;};
    const counter=byID('ch59-prediction-seconds');if(counter&&s)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('observation-time',!learningEligible());disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('export-time',timeRows().length!==70);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch59-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const metaFields=["schema_version", "session_id", "run_id", "core", "record_id", "slot", "first_entry_id", "latest_entry_id", "source_kind", "model_schema", "setting_name", "setting_value", "setting_unit", "prediction_id", "prediction_choice", "prediction_reason", "record_note", "student_text", "student_number", "row_kind", "sample_id", "sample_index", "frequency_MHz", "amplitude_V_per_m"];
  const pointFields=["t_ns", "frequency_Hz", "inverse_frequency_s", "wavelength_m", "period_ns", "vacuum_speed_m_per_s", "marked_crest_x_m", "receiver_distance_m", "ideal_one_way_time_s", "ideal_one_way_time_ns", "ordinary_distance_time_ratio_m_per_s", "ordinary_ratio_applicable", "ordinary_ratio_reason", "marked_crest_has_reached_receiver", "probe_x_m", "probe_phase_turns", "probe_raw_cosine_binary64", "probe_exact_quadrant_used", "probe_phase_cosine", "probe_cosine_raw_minus_evaluated", "probe_Ey_V_per_m", "probe_Bz_T", "peak_E_V_per_m", "peak_B_T", "relative_peak_field_energy_density", "relative_probe_field_energy_density", "absolute_energy_density_J_per_m3", "radiation_dose"];
  const csvFields=[...metaFields,...pointFields];
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function exportRow(s,r,e,p,m,kind,index=null) {
    const values={schema_version:kind==='main'?'ch59.main.v1':'ch59.time.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:parameter(s.core).name,setting_value:r.setting,setting_unit:parameter(s.core).unit,prediction_id:p?.attempt_id??null,prediction_choice:p?.raw.choice??null,prediction_reason:p?.raw.reason??null,record_note:e?.raw.note??null,student_text:e?.raw.student_text??null,student_number:e?.student_number??null,row_kind:kind,sample_id:index===null?null:r.record_id+'-sample-'+(index+1),sample_index:index===null?null:index+1,frequency_MHz:m.condition.frequency_MHz,amplitude_V_per_m:m.condition.amplitude_V_per_m};
    return Object.fromEntries(csvFields.map(field=>[field,field in values?values[field]:m[field]??null]));
  }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{const e=getAttempt(r.latest_id);return exportRow(s,r,e,getAttempt(s.prediction.first_id),e.model,'main');})); }
  function timeRows() { return Object.values(run.sections).flatMap(s=>{
    const rows=s.records.flatMap(r=>{const e=getAttempt(r.latest_id);return e.model.time_samples.map((m,i)=>exportRow(s,r,e,getAttempt(s.prediction.first_id),m,'core_time',i));});
    if(s.transfer.reference){const r={record_id:s.transfer.reveal_id,slot:null,first_id:s.transfer.first_id,latest_id:s.transfer.reveal_id,setting:s.core==='A'?s.transfer.reference.condition.frequency_MHz:s.transfer.reference.receiver_distance_m};
      rows.push(...s.transfer.reference.time_samples.map((m,i)=>exportRow(s,r,null,getAttempt(s.transfer.first_id),m,'transfer_time',i)));}return rows;
  }); }
  function snapshot() { return freeze(clone({schema_id:'ch59.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,observation_time_ns:observationNs,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,time_rows:timeRows().length,time_columns:csvFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch59UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();observationNs=10;media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch59-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch59.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch59-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'export-time','下载时间CSV（70样本）',()=>{if(timeRows().length===70)download('ch59-'+run.run_id+'-time.csv',csv(csvFields,timeRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch59-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch59-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','真空中频率不同，传播速度相同'],['r2','更短路径可更早到达，不等速度更小'],['r3','零路径/零时间的普通商没有定义'],['r4','场值不是粒子位移，路径时间不是网络延迟']],
    9:[['w1','波长、频率与真空传播速度分别辨清'],['w2','原ID作证，保持首猜与修订版本'],['w3','给定模型数据不冒真实通信实验'],['w4','离屏20分钟：图、式、单位与适用条件']]
  };
  function drawSummary(index,marks) {const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:100,y:260+i*145,size:31,o:0}),marks(mark)));}
  function drawApplications() {const p=panel(0);T(p,'电磁波谱：不同频段，不是不同真空速度',{x:90,y:150,size:43});T(p,'无线电（含微波）→红外→可见光→紫外→X/γ',{x:100,y:300,size:31});T(p,'频率由低到高，真空波长由长到短',{x:100,y:430,size:34});T(p,'通信、测温、照明、成像：利用不同特性',{x:100,y:560,size:33});T(p,'谱段边界不画成绝对分界；不操作实物射线源',{x:100,y:690,size:31});}
  function drawEnergy() {const p=panel(0);T(p,'能量与应用：别把相对条读成安全剂量',{x:90,y:150,size:43});T(p,'场在传播，携带能量；标记不是光子或物体',{x:100,y:300,size:32});T(p,'本课能量条：给定同真空的相对场能密度',{x:100,y:430,size:32});T(p,'不模拟绝对能量、人体暴露或接收机阈值',{x:100,y:560,size:33});T(p,'应用与防护依具体场景，不凭动画作安全判断',{x:100,y:690,size:31});}
  function waveFigure(p) {
    svg(p,'image',{href:'img/emwave-3d.png',x:900,y:150,width:640,height:486,preserveAspectRatio:'xMidYMid meet'});
    T(p,'3D 示意：红 E ⊥ 蓝 B ⊥ 传播方向（两场同相）',{x:900,y:690,size:22,fill:'#59615d'});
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
    if(audio){audio.id='ch59-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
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
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'电磁波 · 变化快慢与传播快慢',{x:100,y:180,size:52});T(p,'频率更高，就一定传播得更快吗？',{x:100,y:310,size:38});T(p,'路径为0，能说明传播速度为0吗？',{x:100,y:430,size:38});T(p,'首猜 → 单变量取证 → 原ID重构 → 迁移 → 纸笔',{x:100,y:590,size:29});waveFigure(p);};
    else if([1,2].includes(i)){beat.title=i===1?'A · 频率与波速':'B · 路径与传播时间';beat.run=()=>{const p=panel(0);T(p,i===1?'只改频率，先留下自己的判断':'只改路径，先区分距离与速度',{x:100,y:200,size:50});T(p,i===1?'固定真空、振幅和路径，比较不同频率':'同一标记走不同路径，哪个更早到达？',{x:100,y:330,size:34});T(p,'保存首次判断后，才展示模型数值与图像',{x:100,y:470,size:30});waveFigure(p);};}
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
  function frame59() { advance(performance.now());refresh();requestAnimationFrame(frame59); }requestAnimationFrame(frame59);
})();
