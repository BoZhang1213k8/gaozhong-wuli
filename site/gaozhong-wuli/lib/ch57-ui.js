/* Chapter-local inquiry controller. Scientific calculations live in Ch57Science. */
(() => {
  'use strict';
  const K = globalThis.Ch57Science;
  const ids = BEATS.map(b => b.id);
  const stages = ['prediction','conditions','records','reconstruction_1','reconstruction_2','transfer','paper_received'];
  const sequence = {A:[1,2,4,0,-2,2],B:[0,60,90,120,180,60]};
  const options = {A:[-4,-3,-2,-1,0,1,2,3,4],B:[0,60,90,120,180]};
  const choices = {
    A:[['both','F与外B都增大一倍'],['force','F增大一倍，外B不变'],['inverse','F不变，外B减半'],['unsure','不确定']],
    B:[['gone','Φ=0说明B也为0'],['zero','Φ=0但原B不变'],['max','Φ最大，原B不变'],['unsure','不确定']]
  };
  const core = (key,setting) => key==='A'?K.force({current_A:setting,alignment:'perpendicular'}):K.flux({base_theta_deg:setting,normal_sign:1});
  const transfer = key => key==='A'?K.force({current_A:2,alignment:'parallel'}):K.flux({base_theta_deg:60,normal_sign:-1});
  const transferValues = (key,m) => key==='A'?[m.force_B_magnitude_N,m.perpendicular_B_estimate_valid?1:0]:[m.flux_Wb,m.external_B_magnitude_T];
  const parameter = key => key==='A'?{name:'current_A',unit:'A',label:'电流 I / A（−4—4，整数）'}:{name:'theta_deg',unit:'°',label:'正法线与B夹角 θ / °（0、60、90、120、180）'};
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
  const byID = id => document.getElementById(id);
  const textPresent = s => s.trim().length > 0;
  function number(text) { const s=text.trim(); return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; }
  const fmt = value => value === null ? '未定义' : typeof value === 'number' ? Number(value.toPrecision(7)).toString() : String(value);
  const session = 'ch57-' + crypto.randomUUID();
  let runNumber=1,attemptSeq=0,media=null,continuation=null,quizMounted=false,lastNow=performance.now(),resumeRequired=false;
  let status='先留下判断；数据仅存本页内存，请及时下载。';
  const reasons=new Set(),history=[],errors=[],navigation={last_blocked:null};
  const teacher={open:false,parameter_locked:false,hide_solutions:false,question_chain:'',chain_history:[],demo:{enabled:false,core:'A',setting:1,history:[]}};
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
  CHAPTER.guardStep=i=>{const resolved=reachable(i);if(P.started&&resolved!==i){blocked(i);throw new RangeError('第57课：目标拍尚不可达。');}return resolved;};
  document.addEventListener('click',event=>{const seg=event.target.closest?.('#segs .seg');if(!seg||!P.started)return;const i=[...byID('segs').querySelectorAll('.seg')].indexOf(seg);if(reachable(i)!==i){event.preventDefault();event.stopImmediatePropagation();blocked(i);}},true);
  document.addEventListener('keydown',event=>{
    if(!event.isTrusted||!P.started||event.target.closest('input,select,textarea,audio,[contenteditable]'))return;
    if(event.key==='ArrowRight'&&(!P.keys||event.shiftKey||P.done)&&reachable(P.i+1)!==P.i+1){event.preventDefault();event.stopImmediatePropagation();blocked(P.i+1);}
    if(event.key==='Home'){event.preventDefault();event.stopImmediatePropagation();newRun();}
  },true);
  const url=new URL(location.href);if(url.searchParams.has('t')){url.searchParams.delete('t');historyReplace(url);}
  function historyReplace(value) { window.history.replaceState(window.history.state,'',value.href); }

  function node(tag,text,parent,id) { const e=document.createElement(tag);if(id)e.id='ch57-'+id;if(text!==null)e.textContent=text;if(parent)parent.append(e);return e; }
  const root=node('main',null,document.getElementById('lesson-workspace'),'lab');root.setAttribute('aria-label','磁场力比值与磁通量探究任务');
  node('h1','磁感应强度 · 磁通量：把零点和条件辨清',root);
  node('p','建议交互探究15–20分钟 + 纸笔20分钟。以下为给定匀强外场的独立静态模型，不是真实测量，不指导大电流实验。',root);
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
    const labels=s.core==='A'?['磁场力大小 |F_B| / N','垂直比值能否用来估B？0=不适用，1=适用']:['同面法线反转后的 Φ / Wb','原外磁场大小 B / T'];
    labels.forEach((label,i)=>{const key=['one','two','three'][i];input(parent,prefix+'-'+key,label,raw[key],v=>{raw[key]=v;},'text').disabled=!reflection&&!!s.transfer.first_id;});
    input(parent,prefix+'-reason',reflection?'新反思（另存，不覆盖首猜）':'迁移理由',raw.reason,v=>{raw.reason=v;}).disabled=!reflection&&!!s.transfer.first_id;
  }
  function renderCore(s) {
    const a=s.core==='A';node('h2',a?'A · 检验电流变大，外B就变强吗？':'B · 磁通量为零，原B就为零吗？',content);
    node('p',a?'固定匀强外场B=(0,0,0.50) T、L=0.20 m，导线沿x且与B垂直。x右、y上、z出纸。只改有符号电流I，正值沿+x。支架固定；F_B仅为磁场力，不是合力。':'固定匀强外场B=(0,0,0.50) T、面积S=0.020 m²，仅改正法线与B的夹角θ。几何面没有通电；不建模匝数、电动势或感应电流。符号与法线反转是拓展。',content);
    node('p','过程记录 '+stages.filter(k=>s.gates[k]).length+'/7；不是学习得分或理解认证。',content);
    if(!proof()){node('p','先原速听本拍问题情境，结束后开始30秒预测；此处暂不展示结果。',content);return;}
    const pd=node('section',null,content);node('h3','1 · 先预测，再操作',pd);
    node('p',a?'同一外场中，I从2 A变为4 A，磁场力和外B各怎样？':'面转到与B平行时，穿过它的Φ和原B各怎样？',pd);
    select(pd,'prediction-choice','首次判断',choices[s.core],s.drafts.prediction.choice,v=>{s.drafts.prediction.choice=v;},true).disabled=!!s.prediction.first_id;
    input(pd,'prediction-reason','原始理由（保存后不可覆写）',s.drafts.prediction.reason,v=>{s.drafts.prediction.reason=v;}).disabled=!!s.prediction.first_id;
    node('output','',pd,'prediction-seconds');button(pd,'prediction-save','保存首次预测',()=>savePrediction(s));
    if(!s.gates.prediction)return;
    node('p','首稿：'+getAttempt(s.prediction.first_id).raw.reason,pd);
    input(content,'conditions-check','我确认本核的外B与其余条件固定，仅下方一个参数可改；各次是独立静态条件，不是时间轨迹。',s.drafts.acknowledged,v=>{s.drafts.acknowledged=v;},'checkbox').disabled=s.gates.conditions;
    button(content,'conditions-save','确认固定条件',()=>saveConditions(s),s.gates.conditions);
    if(!s.gates.conditions)return;
    const records=node('section',null,content);node('h3','2 · 手动选择并记录六个条件',records);
    node('p',s.records.length<6?'下一槽 '+(s.records.length+1)+'：'+parameter(s.core).name+'='+sequence[s.core][s.records.length]+' '+parameter(s.core).unit+'（不自动代设）':'六条记录已保留；重复条件不是独立实验。',records,'next-slot');
    select(records,'setting','唯一变量：'+parameter(s.core).label,options[s.core].map(v=>[v,v+' '+parameter(s.core).unit]),s.selected_slot===null?'':s.setting,v=>{if(teacher.parameter_locked||!learningEligible())return;s.setting=Number(v);s.selected_slot=s.records.length+1;drawScience();},true);
    node('p','图表与模型原数在下方；自己的读数/估计可错、可空或写不确定，和程序数值分开保存。',records);
    input(records,'student-reading',a?'自己的磁场力Fy估读 / N（保原文）':'自己的Φ估读 / Wb（保原文）',s.drafts.reading.student_text,v=>{s.drafts.reading.student_text=v;},'text');
    input(records,'record-note','观察说明（可留不确定，不代劳纠错）',s.drafts.reading.note,v=>{s.drafts.reading.note=v;});
    button(records,'record-save','保留本次条件与原稿',()=>saveRecord(s));
    if(s.records.length){select(records,'revision-target','另存修订的原ID',s.records.map(r=>[r.record_id,'槽'+r.slot+' · '+r.record_id]),s.drafts.revision_target,v=>{s.drafts.revision_target=v;},true);button(records,'revision-save','另存修订（原ID/首稿不变）',()=>saveRecord(s,true));}
    renderRecords(records,s);
    if(!s.gates.records)return;
    const recon=node('section',null,content);node('h3','3 · 引用原记录，重写解释',recon);
    node('p',a?'① 引用两个不同非零I，比较|F_B|/(|I|L)，能否把定义式读成外B由I决定？② I=0时是B=0还是这次比值失去判别力？':'① 哪两条说明Φ变而外B没变？② θ=90°能否推出B=0？拓展：负Φ说的是方向约定，还是负的场强大小？',recon);
    for(let i=0;i<2;i++){const box=node('section',null,recon),draft=s.drafts.reconstructions[i];node('h3','第'+(i+1)+'次重构',box);
      for(const [field,label]of [['one','原ID一'],['two','原ID二']])select(box,'reconstruction-'+(i+1)+'-'+field,label,s.records.map(r=>[r.record_id,'槽'+r.slot+'，'+r.setting+' '+parameter(s.core).unit+' · '+r.record_id]),draft[field],v=>{draft[field]=v;},true);
      input(box,'reconstruction-'+(i+1)+'-own','自己的数值估计（可空/错/负/不确定，不作命中门）',draft.own_estimate,v=>{draft.own_estimate=v;},'text');
      input(box,'reconstruction-'+(i+1)+'-reason','引用证据后的解释',draft.reason,v=>{draft.reason=v;});
      button(box,'reconstruction-'+(i+1)+'-save','另存第'+(i+1)+'次重构',()=>saveReconstruction(s,i),i===1&&!s.gates.reconstruction_1);
      if(s.reconstructions[i].latest_id)node('p','已保留版本 '+s.reconstructions[i].latest_id+'；旧版本仍在JSON。',box);
    }
    if(!s.gates.reconstruction_2||!contrastReady(s))return;
    const tr=node('section',null,content);node('h3','4 · 换条件，先猜后揭',tr);
    node('p',a?'只把导线方向换为+z，与B平行，I=2 A、L=0.20 m、B=0.50 T均固定。先猜|F_B|，并判断原垂直比值是否适用（0否/1是）。':'固定原θ=60°的同一个物理面，B与S都不变，只把指定正法线反转。不是把面转到主探究的另一个120°面。先猜新Φ和原B大小。',tr);
    transferInputs(tr,s);button(tr,'transfer-save','保存迁移首猜（不要求答对）',()=>saveTransfer(s),!!s.transfer.first_id);
    button(tr,'transfer-reveal','另行揭示参考与差值',()=>revealTransfer(s),!s.transfer.first_id||!!s.transfer.reveal_id);
    if(s.transfer.reveal_id){solution(tr,'参考−首猜：'+s.transfer.difference.values.map(fmt).join(' / ')+'（依上方两项各自单位/编码）；不是命中开门。');
      solution(tr,a?'参考：|F_B|=0 N；垂直比值不适用（0）。普通商0/(|I|L)=0在代数上存在，却不能当B；不是I=0的0/0。给定外B仍0.50 T。':'参考：Φ=−0.005 Wb，原B=0.50 T；公式角变120°，几何四角仍是原60°面，|Φ|和S不变。');
      transferInputs(tr,s,true);button(tr,'reflection-save','另存反思',()=>{const e=submit(s,'transfer_reflection',s.drafts.reflection,{first_id:s.transfer.first_id},textPresent(s.drafts.reflection.reason)?[]:['请另存新反思；可保留错误解释']);if(e.accepted){s.transfer.reflection_ids.push(e.attempt_id);s.gates.transfer=true;}render();});
      if(!s.gates.transfer)return;
      const paper=node('section',null,content);node('h3','5 · 离屏写对，领取不等于完成',paper);const link=node('a','打开本核10分钟分层纸笔单',paper,'paper-link');link.href='paper.html#'+s.core;link.target='_blank';link.rel='noopener';link.addEventListener('click',()=>suspend('paper'));
      button(paper,'paper-receive','已领取本核纸笔单',()=>{const entry=submit(s,'paper_received',{});if(entry.accepted){s.paper.received=true;s.gates.paper_received=true;}render();},s.paper.received);
      button(paper,'core-continue','过程记录就绪 · 继续',()=>{if(learningEligible()&&stages.every(k=>s.gates[k])){s.continued=true;continuation?.();}},!stages.every(k=>s.gates[k]));
    }
  }
  function table(parent,headers,rows,id) { const wrap=node('div',null,parent);wrap.className='ch57-scroll';wrap.tabIndex=0;const t=node('table',null,wrap,id);const h=node('tr',null,node('thead',null,t));headers.forEach(v=>node('th',v,h));const body=node('tbody',null,t);rows.forEach(values=>{const row=node('tr',null,body);values.forEach(value=>{const td=node('td',fmt(value),row);td.title=String(value);});});return t; }
  function renderRecords(parent,s) {
    table(parent,['槽/原ID','唯一参数/单位','自己的原文','程序值（Fy/N 或 Φ/Wb）','边界说明','首稿/最新版本'],s.records.map(r=>{const e=getAttempt(r.latest_id),m=e.model;return [r.slot+' · '+r.record_id,r.setting+' '+parameter(s.core).unit,e.raw.student_text,teacher.hide_solutions?'已隐藏':s.core==='A'?m.force_B_N[1]:m.flux_Wb,teacher.hide_solutions?'已隐藏':s.core==='A'?m.perpendicular_B_estimate_valid?'垂直非零比值可用':'I=0，0/0未定义':m.surface_parallel_to_B?'面平行B，Φ0不等B0':'外B固定0.50 T',r.first_id+' / '+r.latest_id];}),'record-table');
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
    const wrap=node('div',null,parent);wrap.className='ch57-scroll';wrap.tabIndex=0;
    const g=svg(wrap,'svg',{viewBox:'0 0 900 690',width:900,height:690,role:'img','aria-labelledby':prefix+'-title','data-model-schema':m.schema_id});
    svg(g,'title',{id:prefix+'-title'},key==='A'?'固定外B的导线、磁场力、Fy—I图及垂直比值':'同一投影下的面、正法线、B与投影及Φ—cosθ图');
    label(g,key==='A'?'A · 只改I；B=0.50 T、L=0.20 m不变':'B · 只改θ；B=0.50 T、S=0.020 m²不变',25,35,23);
    if(key==='A') {
      const I=m.condition.current_A,Fy=m.force_B_N[1];
      label(g,'纸面俯视：x右、y上、⊙为+z',30,77,18);
      for(const x of [100,180,260,340,420])for(const y of [120,190,260,330]){svg(g,'circle',{cx:x,cy:y,r:8,fill:'none',stroke:'#547d99'});svg(g,'circle',{cx:x,cy:y,r:2,fill:'#547d99'});}
      svg(g,'line',{x1:80,y1:250,x2:450,y2:250,stroke:'#263731','stroke-width':5});
      arrow(g,230,220,I*25,0,'#d1741a',{'data-quantity':'I_A','data-value':I});
      arrow(g,280,250,0,-Fy*320,'#b14331',{'data-quantity':'force_By_N','data-value':Fy});
      label(g,'I='+fmt(I)+' A（1 A=25 px）',65,385,18,'#a75e1c');
      label(g,'Fy='+fmt(Fy)+' N（1 N=320 px）',65,419,18,'#b14331');
      label(g,'F_B是磁场力；固定支架的约束力未画全。',30,460,17);
      label(g,'不由F_B单独推位移、速度或加速度。',30,489,17);
      label(g,I===0?'I=0：没有电流/力方向箭头，外B仍存在。':'正I沿+x，负I沿−x；外B始终向纸外。',30,523,17);
      label(g,'给定外B / T',30,575,18);svg(g,'rect',{x:210,y:556,width:m.external_B_magnitude_T*240,height:24,fill:'#2f6fd0','data-quantity':'external_B_T','data-value':m.external_B_magnitude_T});
      label(g,'0.50 T；1 T=240 px',350,575,18);
      label(g,m.perpendicular_B_estimate_valid?'|F_B|/(|I|L)='+fmt(m.B_from_perpendicular_ratio_T)+' T':'I=0：0/0未定义，不把未定义替成B=0。',30,622,19);
    } else {
      const project=([x,y,z])=>[250+1200*(x+.35*y),280+1200*(.30*y-z)];
      const pts=m.surface_corners_m.map(project),shadow=m.surface_corners_m.map(([x,y])=>project([x,y,0]));
      label(g,'同一斜向示意；黄影为沿B的正投影',30,77,17);
      svg(g,'polygon',{points:shadow.map(p=>p.join(',')).join(' '),fill:'#e9c57e88',stroke:'#c88a2d','stroke-width':2,'data-surface':'projection'});
      pts.forEach((p,i)=>svg(g,'line',{x1:p[0],y1:p[1],x2:shadow[i][0],y2:shadow[i][1],stroke:'#c88a2d','stroke-dasharray':'5 5'}));
      svg(g,'polygon',{points:pts.map(p=>p.join(',')).join(' '),fill:'#98b8a48a',stroke:'#347252','stroke-width':3,'data-surface':'physical','data-corners':JSON.stringify(m.surface_corners_m)});
      const n=m.selected_normal;arrow(g,250,280,n[0]*120,-n[2]*120,'#347252',{'data-quantity':'normal','data-nx':n[0],'data-nz':n[2]});
      arrow(g,90,330,0,-m.external_B_magnitude_T*200,'#2f6fd0',{'data-quantity':'B_T','data-value':m.external_B_magnitude_T});
      label(g,'B=0.50 T',30,205,18,'#2f6fd0');label(g,'1 T=200 px',30,229,16,'#2f6fd0');
      label(g,'n为单位正法线（长120 px，不代表B大小）',30,450,17,'#347252');
      if(m.formula_angle_deg!==0){const r=52,dx=n[0]*r,dy=-n[2]*r;svg(g,'path',{d:`M250 228A52 52 0 0 ${n[0]<0?0:1} ${250+dx} ${280+dy}`,fill:'none',stroke:'#263731','stroke-width':2});}
      label(g,'θ='+m.formula_angle_deg+'°；cosθ='+fmt(m.cos_theta),30,486,19);
      label(g,'黄：向垂直B的平面投影；绿：实际几何面',30,522,17);
      label(g,'普通投影面积='+fmt(m.geometric_projection_area_m2)+' m²（非负）',30,559,18);
      label(g,'有向投影 S cosθ='+fmt(m.signed_projection_area_m2)+' m²',30,593,18);
      label(g,'Φ='+fmt(m.flux_Wb)+' Wb；外B始终0.50 T',30,629,20,'#b14331');
    }
    const left=570,right=840,top=120,bottom=380,A=key==='A';
    const xx=v=>left+(v+(A?4:1))/(A?8:2)*(right-left),yy=v=>bottom-(v+(A?.4:.01))/(A?.8:.02)*(bottom-top);
    svg(g,'path',{d:`M${left} ${top}V${bottom}H${right}`,fill:'none',stroke:'#263731','stroke-width':2});
    (A?[-4,0,4]:[-1,0,1]).forEach(v=>{const x=xx(v);svg(g,'line',{x1:x,y1:top,x2:x,y2:bottom,stroke:'#d7ddd0'});label(g,fmt(v),x-8,bottom+28,16);});
    (A?[-.4,0,.4]:[-.01,0,.01]).forEach(v=>{const y=yy(v);svg(g,'line',{x1:left,y1:y,x2:right,y2:y,stroke:'#d7ddd0'});label(g,fmt(v),left-53,y+6,16);});
    label(g,A?'Fy / N':'Φ / Wb',left,98,19);label(g,A?'I / A':'cosθ / 1',right-70,bottom+62,18);
    options[key].forEach(setting=>{const p=core(key,setting),x=A?setting:p.cos_theta,y=A?p.force_B_N[1]:p.flux_Wb;svg(g,'circle',{cx:xx(x),cy:yy(y),r:setting===(A?m.condition.current_A:m.condition.base_theta_deg)?7:4,fill:'#b14331','data-setting':setting,'data-plot-x':x,'data-plot-y':y});});
    const records=prefix==='ch57-student-chart'?run.sections[key].records:[];
    records.forEach((r,index)=>{const entry=getAttempt(r.latest_id),p=entry.model,x=A?r.setting:p.cos_theta,y=A?p.force_B_N[1]:p.flux_Wb;
      const repeat=records.slice(0,index).filter(old=>old.setting===r.setting).length;
      const dot=svg(g,'circle',{cx:xx(x),cy:yy(y),r:9+repeat*4,fill:'none',stroke:'#2f6fd0','stroke-width':2,'data-record-id':r.record_id,'data-entry-id':r.latest_id,'data-slot':r.slot,'data-record-x':x,'data-record-y':y});
      svg(dot,'title',{},'槽'+r.slot+' · '+r.record_id+' · '+r.latest_id);
    });
    label(g,'红：允许条件模型点；蓝圈：已存原ID，重复同位异径。',30,652,16);
    label(g,'均为独立静态模型；不是时间轨迹或实测点。',30,678,16);
    return g;
  }
  function drawScience() {
    science.replaceChildren();const s=current();if(!s?.gates.conditions)return;
    node('h2','同框取证 · 情境、矢量、图像、原数与方程',science);
    if(teacher.hide_solutions){node('p','教师已隐藏计算图、原数和方程；原记录与学生文本不删。',science);return;}
    const m=core(s.core,s.setting);
    const fig=node('figure',null,science);fig.className='model-3d-figure';
    const figImg=node('img',null,fig);figImg.src='img/flux-3d.png';figImg.alt='3D示意：匀强磁场中的倾斜几何面、正法线与垂直于B的投影面';figImg.width=909;figImg.height=687;
    node('figcaption','3D 示意（θ=60° 示例）：蓝箭头为匀强磁场 B，绿面是实际几何面，深绿箭头为正法线 n，黄面是沿 B 方向投影到垂直于 B 的平面。下方图像按当前 θ 给出数值关系。',fig);
    chart(science,s.core,m,'ch57-student-chart');
    if(s.core==='A')table(science,['I / A','B / T','L / m','Fy / N','|F_B| / N','垂直比值可用','比值所估B / T'],[[s.setting,.5,.2,m.force_B_N[1],m.force_B_magnitude_N,m.perpendicular_B_estimate_valid,m.B_from_perpendicular_ratio_T]],'model-table');
    else table(science,['θ / °','B / T','S / m²','cosθ','普通投影 / m²','有向投影 / m²','Φ / Wb'],[[m.formula_angle_deg,.5,.02,m.cos_theta,m.geometric_projection_area_m2,m.signed_projection_area_m2,m.flux_Wb]],'model-table');
    const details=node('details',null,science);node('summary','切到方程、模型条件与完整原数',details);
    node('p',s.core==='A'?'给定外B=0.50 T、L=0.20 m，磁场力Fy=−0.10 I（N，I以A计）。垂直且I≠0时，B=|F_B|/(|I|L)。I=0时0/0未定义；平行导线不在该垂直公式适用域。此F_B不是合力。':'给定匀强B=0.50 T、S=0.020 m²，Φ=B S cosθ=0.010 cosθ Wb，θ属于正法线与B；普通投影面积S|cosθ|非负，有向投影S cosθ有正负。θ=90°时Φ=0但B不为0。',details);
    node('p','独立静态条件，不模拟运动/切换瞬态、自场反作用或电磁感应；几何线和箭头为模型，不是实测。图/表/式同容器同步，可能需要滚动。',details);node('pre',JSON.stringify(m,null,2),details);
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
    if(teacher.demo.enabled){select(panel,'demo-core','示范来源',[['A','A · 外B固定，改检验电流'],['B','B · 外B固定，改面朝向']],teacher.demo.core,v=>{teacher.demo.core=v;teacher.demo.setting=options[v][0];renderTeacher();});
      select(panel,'demo-setting','示范变量：'+parameter(teacher.demo.core).label,options[teacher.demo.core].map(v=>[v,v+' '+parameter(teacher.demo.core).unit]),teacher.demo.setting,v=>{teacher.demo.setting=Number(v);});
      const target=node('div',null,panel,'demo-chart');button(panel,'demo-show','展示独立教师模型',()=>{const model=core(teacher.demo.core,teacher.demo.setting);teacher.demo.history.push({source_kind:'teacher_demonstration',core:teacher.demo.core,setting:teacher.demo.setting,model});target.replaceChildren();chart(target,teacher.demo.core,model,'ch57-teacher-chart');});}
  }
  function render() {
    document.body.classList.toggle('ch57-hide-solutions',teacher.hide_solutions);content.replaceChildren();const s=current();
    if(s)renderCore(s);else{node('h2',BEATS[P.i].title,content);node('p',proof()?'本拍媒体已结束；继续不代表已经理解。':'先听本拍情境；图文、原题与已有记录不替代纸笔表达。',content);
      if(![3,5,10,11].includes(P.i))button(content,'beat-continue','本拍媒体结束 · 继续',()=>{if(eligible())continuation?.();},!eligible());
      if(P.i===11){node('p','两核过程记录已保留。completed / causalVerified / completionVerified均为false；请教师检查纸笔解释。',content);node('pre',JSON.stringify(SCORE,null,2),content);const a=node('a','打开两份纸笔单',content);a.href='paper.html';a.target='_blank';}}
    renderTeacher();drawScience();refresh();
  }
  function refresh() {
    statusNode.textContent=status;const s=current();const disable=(id,value)=>{const e=byID('ch57-'+id);if(e)e.disabled=value;};
    const counter=byID('ch57-prediction-seconds');if(counter&&s)counter.textContent='有效预测 '+s.prediction.effective_seconds.toFixed(1)+' / 30 s（暂停/帮助/教师/离开不计）';
    disable('prediction-save',!learningEligible()||!!s?.prediction.first_id);disable('conditions-save',!learningEligible()||!!s?.gates.conditions);
    disable('setting',!learningEligible()||teacher.parameter_locked);disable('record-save',!learningEligible()||s?.records.length>=6);disable('revision-save',!learningEligible());
    disable('beat-continue',!eligible());disable('export-main',allRecords().length!==12);disable('resume',!environmentClear());
    for(const id of ['reconstruction-1-save','reconstruction-2-save','transfer-save','transfer-reveal','reflection-save','paper-receive','core-continue']){const e=byID('ch57-'+id);if(e){let off=!learningEligible();if(id==='reconstruction-2-save')off||=!s?.gates.reconstruction_1;if(id==='transfer-save')off||=!!s?.transfer.first_id;if(id==='transfer-reveal')off||=!s?.transfer.first_id||!!s?.transfer.reveal_id;if(id==='paper-receive')off||=!!s?.paper.received;if(id==='core-continue')off||=!stages.every(k=>s?.gates[k]);e.disabled=off;}}
    byID('ui').inert=!eligible();
  }
  const csvFields=('schema_version,session_id,run_id,core,record_id,slot,first_entry_id,latest_entry_id,source_kind,model_schema,setting_name,setting_value,setting_unit,prediction_id,prediction_choice,prediction_reason,record_note,student_text,student_number,external_Bx_T,external_By_T,external_Bz_T,external_B_magnitude_T,length_m,wire_alignment,current_A,force_Bx_N,force_By_N,force_Bz_N,force_B_magnitude_N,perpendicular_B_estimate_valid,B_from_perpendicular_ratio_T,ratio_invalid_reason,ordinary_quotient_T,base_theta_deg,normal_sign,formula_angle_deg,cos_theta,area_m2,geometric_projection_area_m2,signed_projection_area_m2,flux_Wb,flux_magnitude_Wb,normal_x,normal_y,normal_z').split(',');
  function csvCell(value) { if(value===null||value===undefined)return '';let text=String(value);if(typeof value==='string'&&(/^[\t\r\n]/.test(value)||/^\s*[=+\-@]/.test(value)))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text; }
  function csv(fields,rows) { return fields.join(',')+'\r\n'+rows.map(row=>fields.map(k=>csvCell(row[k])).join(',')).join('\r\n')+'\r\n'; }
  function download(name,text,mime) { const uri=URL.createObjectURL(new Blob([text],{type:mime})),link=node('a',null,document.body);link.href=uri;link.download=name;link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000); }
  function mainRows() { return Object.values(run.sections).flatMap(s=>s.records.map(r=>{
    const e=getAttempt(r.latest_id),m=e.model,p=getAttempt(s.prediction.first_id),A=s.core==='A';
    const values={schema_version:'ch57.main.v1',session_id:session,run_id:run.run_id,core:s.core,record_id:r.record_id,slot:r.slot,first_entry_id:r.first_id,latest_entry_id:r.latest_id,source_kind:m.source_kind,model_schema:m.schema_id,setting_name:parameter(s.core).name,setting_value:r.setting,setting_unit:parameter(s.core).unit,prediction_id:p.attempt_id,prediction_choice:p.raw.choice,prediction_reason:p.raw.reason,record_note:e.raw.note,student_text:e.raw.student_text,student_number:e.student_number,external_Bx_T:0,external_By_T:0,external_Bz_T:.5,external_B_magnitude_T:m.external_B_magnitude_T};
    const physical=A?{length_m:m.condition.length_m,wire_alignment:m.condition.alignment,current_A:m.condition.current_A,force_Bx_N:m.force_B_N[0],force_By_N:m.force_B_N[1],force_Bz_N:m.force_B_N[2],force_B_magnitude_N:m.force_B_magnitude_N,perpendicular_B_estimate_valid:m.perpendicular_B_estimate_valid,B_from_perpendicular_ratio_T:m.B_from_perpendicular_ratio_T,ratio_invalid_reason:m.ratio_invalid_reason,ordinary_quotient_T:m.ordinary_quotient_T}:{base_theta_deg:m.condition.base_theta_deg,normal_sign:m.condition.normal_sign,formula_angle_deg:m.formula_angle_deg,cos_theta:m.cos_theta,area_m2:m.condition.area_m2,geometric_projection_area_m2:m.geometric_projection_area_m2,signed_projection_area_m2:m.signed_projection_area_m2,flux_Wb:m.flux_Wb,flux_magnitude_Wb:m.flux_magnitude_Wb,normal_x:m.selected_normal[0],normal_y:m.selected_normal[1],normal_z:m.selected_normal[2]};
    return Object.fromEntries(csvFields.map(field=>[field,field in values?values[field]:field in physical?physical[field]:null]));
  })); }
  function snapshot() { return freeze(clone({schema_id:'ch57.snapshot.v1',session_id:session,run_id:run.run_id,beat_id:ids[P.i],beat_index:P.i,attempt_seq:attemptSeq,sections:run.sections,attempts:run.attempts,media:{current:media,by_beat:run.media,player_playing:P.playing},suspension:{resume_required:resumeRequired,reasons:[...reasons],eligible:eligible(),focused:document.hasFocus(),visible:!document.hidden},teacher,score:SCORE,quiz_done:run.quiz_done,navigation:{...navigation,max_reachable_index:maxReachable()},history,exports:{main_rows:mainRows().length,main_columns:csvFields.length,json_ready:true},completed:false,causalVerified:false,completionVerified:false,errors})); }
  Object.defineProperty(globalThis,'Ch57UI',{value:Object.freeze({snapshot}),writable:false,configurable:false});
  function newRun() { advance(performance.now());run.score=clone(SCORE);history.push(freeze(clone(run)));Object.keys(SCORE).forEach(k=>delete SCORE[k]);runNumber++;run=freshRun();media=null;teacher.open=false;teacher.demo.enabled=false;reasons.clear();resumeRequired=false;lastNow=performance.now();hideCover();seek(0,true); }
  button(controls,'pause','暂停探究',()=>{suspend('manual');render();});button(controls,'resume','显式恢复',resume);
  button(controls,'replay','从0重播本拍',()=>{reasons.clear();resumeRequired=false;setSpeed(1);hideCover();seek(P.i,true);});
  button(controls,'teacher-open','教师面板',()=>{suspend('teacher');teacher.open=true;render();});
  button(controls,'export-json','下载全部原始JSON',()=>{download('ch57-'+run.run_id+'-records.json',JSON.stringify({schema_id:'ch57.records.v1',session_id:session,current_run_id:run.run_id,runs:[...history,{...run,score:clone(SCORE)}],teacher,completed:false,causalVerified:false,completionVerified:false},null,2),'application/json;charset=utf-8');});
  button(controls,'export-main','下载主CSV（12条件）',()=>{if(allRecords().length===12)download('ch57-'+run.run_id+'-main.csv',csv(csvFields,mainRows()),'text/csv;charset=utf-8');},true);
  button(controls,'new-run','新run（归档旧记录）',newRun);
  root.addEventListener('keydown',event=>{if(event.target.closest('input,select,textarea,button,a,audio,[contenteditable]'))event.stopPropagation();});
  document.addEventListener('keydown',event=>{if(teacher.open&&!event.target.closest('#ch57-lab')&&!['Tab','Escape'].includes(event.key)||P.keys&&!eligible()&&!helpOpen()&&!event.target.closest('#ch57-lab')&&!['Tab','Escape','?'].includes(event.key))event.stopImmediatePropagation();},true);
  byID('bRestart').onclick=event=>{if(event.isTrusted)newRun();};
  const oldPlay=byID('bPlay').onclick;byID('bPlay').onclick=event=>{if(!event.isTrusted)return;if(resumeRequired){resume(event);return;}if(proof()){suspend('player');render();return;}oldPlay(event);};
  const passiveRows={
    7:V23.workedRows(LESSON23),
    8:[['r1','F随检验I变，不是同一外B跟着变'],['r2','零电流是0/0；平行则不适用垂直公式'],['r3','Φ=0不能单独推出B=0'],['r4','正法线反转：Φ换号，面和|Φ|不变']],
    9:[['w1','保留首猜、误读与修订，不以保存认证理解'],['w2','定义式须写条件，F_B不是合力'],['w3','通量看面和正法线，零Φ不等零B'],['w4','纸笔20分钟：画图、列式、写边界与依据']]
  };
  function drawSummary(index,marks) {const p=panel(0);T(p,BEATS[index].title,{x:90,y:120,size:45});passiveRows[index].forEach(([mark,text],i)=>show(T(p,text,{x:100,y:260+i*145,size:31,o:0}),marks(mark)));}
  function drawAngle() {
    const p=panel(0);
    T(p,'先画正法线，再辨公式角',{x:90,y:150,size:44});
    T(p,'θ 是正法线与 B 的夹角',{x:100,y:280,size:32});
    T(p,'不是面与 B 的锐角',{x:100,y:332,size:30});
    T(p,'Φ = B S cosθ',{x:100,y:430,size:32});
    T(p,'普通投影面积 = S|cosθ|',{x:100,y:486,size:30});
    T(p,'面平行 B：Φ = 0，但原 B ≠ 0',{x:100,y:600,size:31});
    T(p,'同面只反法线：Φ 换号，大小不变',{x:100,y:680,size:30});
    svg(p,'image',{href:'img/flux-3d.png',x:820,y:150,width:720,height:545,preserveAspectRatio:'xMidYMid meet'});
    T(p,'3D 示意（θ=60°）：蓝 B，绿面与正法线 n，黄投影面',{x:850,y:770,size:22,fill:'#59615d'});
  }
  function drawComparison() {const p=panel(0);T(p,'B描述点，Φ描述给定面',{x:90,y:150,size:48});T(p,'B：矢量，单位T；Φ：有向标量，单位Wb',{x:100,y:300,size:34});T(p,'外B不由检验I决定；I=0不能用0/0估B',{x:100,y:430,size:33});T(p,'平行导线零力，不能套用垂直公式求B',{x:100,y:560,size:34});T(p,'示意磁感线不是实物，也不能靠数线绝对测Φ',{x:100,y:690,size:31});}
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
    if(audio){audio.id='ch57-native-audio';audio.controls=true;audio.setAttribute('aria-label','本拍原生旁白播放器');mediaHost.append(audio);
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
    if(i===0)beat.run=()=>{const p=panel(0);T(p,'磁感应强度 · 磁通量',{x:100,y:180,size:52});T(p,'检验电流变大，外B就变强吗？',{x:100,y:310,size:38});T(p,'磁通量为零，原B就为零吗？',{x:100,y:430,size:38});T(p,'首猜 → 单变量取证 → 原ID重构 → 迁移 → 纸笔',{x:100,y:590,size:29});};
    else if([1,2].includes(i)){beat.title=i===1?'A · 检验电流与外磁场':'B · 零通量与非零磁场';beat.run=()=>{const p=panel(0);T(p,i===1?'只改检验电流，先押F和B':'只改面朝向，先押Φ和B',{x:100,y:200,size:50});T(p,i===1?'固定外场、长度和垂直条件，I从2 A变4 A':'固定外场和面积，面转到与B平行',{x:100,y:330,size:34});T(p,'保存首次判断后，才展示模型数值与图像',{x:100,y:470,size:30});};}
    else if(i===4)beat.run=drawAngle;
    else if(i===6)beat.run=drawComparison;
    else if(passiveRows[i])beat.run=m=>drawSummary(i,m);
    else if([3,5].includes(i))beat.run=()=>{const p=panel(0);T(p,'快速检查 · 先独立作答',{x:100,y:220,size:50});T(p,'原音结束后作答；本页不提前揭示题目答案',{x:100,y:380,size:34});};
    else if(i===10||i===11){if(i===11)beat.title='过程记录与纸笔待核';beat.run=()=>{const p=panel(0);T(p,i===10?'课后练习 · 五题':'过程留痕，纸笔仍待核查',{x:100,y:220,size:48});T(p,i===10?'原音结束后作答；首分不等于理解':'首猜、误读、修订和迁移都保留',{x:100,y:340,size:34});T(p,'同一节课：交互探究15—20分钟 + 纸笔20分钟',{x:100,y:470,size:30});};}
    beat.ask=done=>bindMedia(i,done);
  });
  const helpObserver=new MutationObserver(()=>{if(helpOpen())suspend('help');else if(reasons.has('help')){reasons.delete('help');resumeRequired=true;setPlaying(false);lastNow=performance.now();}refresh();});helpObserver.observe(byID('help'),{attributes:true,attributeFilter:['hidden']});
  addEventListener('blur',()=>{suspend('blur');refresh();});addEventListener('focus',()=>{reasons.delete('blur');lastNow=performance.now();refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend('hidden');else{reasons.delete('hidden');lastNow=performance.now();}refresh();});
  function frame57() { advance(performance.now());refresh();requestAnimationFrame(frame57); }requestAnimationFrame(frame57);
})();
