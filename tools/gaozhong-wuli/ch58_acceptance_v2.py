"""Native CH58 finite workflow. Every failed run is preserved, never overwritten."""
import argparse, asyncio, copy, csv, hashlib, io, json, re, shutil, sys, time, traceback
from pathlib import Path
from decimal import Decimal

R=Path(__file__).resolve().parents[2]
Q=R/'books/gaozhong-wuli/review/ch58-interaction-pilot'
sys.path.insert(0,str(R/'tools/gaozhong-wuli'))
from ch52_question_helpers import step, answer, wait_question, advance
BEATS='intro phenomenon lenz q1 applications q2 energy methodcard review wrap final1 finish'.split()
STAGES='prediction conditions records reconstruction_1 reconstruction_2 transfer paper_received'.split()
SHA=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def require(v,m):
 if not v:raise AssertionError(m)

def files():
 paths=list((R/'site/gaozhong-wuli/ch58').rglob('*'))+list((R/'content/gaozhong-wuli/ch58').rglob('*'))
 paths += [R/'site/gaozhong-wuli/lib'/s for s in ['engine.js','engine.css','wuli.js','vol23.js','ch58-lab.js','ch58-ui.js']]
 paths += [R/'books/gaozhong-wuli/curriculum23/ch58.json',Path(__file__),R/'tools/gaozhong-wuli/ch52_question_helpers.py',Q/'browser-contract-v1.md',Q/'questions-current-001.json']
 return sorted(set(p for p in paths if p.is_file() and p.name!='.DS_Store'))

OBS=r'''() => {
 for(const kind of ['playing','pause','ended','seeking','ratechange','error','change'])document.addEventListener(kind,e=>{
 const t=e.target;if(!(t instanceof HTMLMediaElement)&&kind!=='change')return;
 const item={kind,id:t.id,trusted:e.isTrusted,wall_ms:performance.now()};
 if(t instanceof HTMLMediaElement)Object.assign(item,{src:t.currentSrc,t:t.currentTime,rate:t.playbackRate,ended:t.ended});else item.value=t.value;
 queueMicrotask(()=>{item.beat=globalThis.Ch58UI?.snapshot().beat_id;void globalThis.__ch58Observe(item);});
 },true);
}'''

class Flow:
 def __init__(self,p,c,out):
  self.p,self.c,self.out=p,c,out;self.notes=[];self.events=[];self.errors=[];self.console=[];self.num=0;self.responses=[];self.response_tasks=[]
 def loc(self,x):return self.p.locator('#ch58-'+x)
 async def snap(self):
  v=await self.p.evaluate('''()=>{const a=Ch58UI.snapshot(),b=Ch58UI.snapshot();return {a,same:JSON.stringify(a)===JSON.stringify(b),frozen:Object.isFrozen(a)&&Object.isFrozen(a.sections.A),native:P.audio===document.querySelector('#ch58-native-audio')};}''')
  require(v['same'] and v['frozen'],'readonly frozen snapshot')
  s=v['a'];require(all(s[k] is False for k in ['completed','causalVerified','completionVerified']),'not understanding certificate')
  require(not s['errors'],s['errors']);require(all(not x['paper']['completed'] for x in s['sections'].values()),'paper pending')
  if s['media']['current']:require(v['native'],'native P.audio identity')
  return s
 async def wait(self,fn,label,timeout=45):
  until=time.monotonic()+timeout
  while True:
   s=await self.snap()
   if fn(s):return s
   require(time.monotonic()<until,('timeout',label,s['beat_id'],s['suspension'],s['media']['current']))
   await asyncio.sleep(.12)
 async def click(self,x):await self.loc(x).click()
 async def fill(self,x,v):await self.loc(x).fill(v)
 async def choose(self,x,value):
  e=self.loc(x)
  data=await e.evaluate('(e)=>({index:e.selectedIndex,options:[...e.options].map(x=>x.value)})')
  target=data['options'].index(str(value))
  labels=await e.evaluate('(e)=>[...e.options].map(x=>x.textContent)')
  await e.focus();await e.press_sequentially(labels[target].split(' · ',1)[0],delay=30);await self.loc(x).press('Tab')
  require(await self.loc(x).input_value()==str(value),('native keyboard select',x,value))
 async def shot(self,name,selector=None):
  self.num+=1;path=self.out/f'{self.num:03}-{name}.png'
  if selector:await self.p.locator(selector).screenshot(path=str(path),timeout=20000)
  else:await self.p.screenshot(path=str(path),full_page=True,timeout=20000)
  return path.name
 async def save(self,name):
  s=await self.snap();dump(self.out/(name+'.json'),s);return s
 async def media(self,i):
  await self.wait(lambda s:s['beat_index']==i,'enter beat '+str(i),10)
  await self.wait(lambda s:s['media']['current'] and s['media']['current']['playing_trusted'],'playing '+str(i),12)
  await self.shot(BEATS[i]+'-open','#stage');await asyncio.sleep(1.2);await self.shot(BEATS[i]+'-mid','#stage')
  s=await self.wait(lambda s:s['media']['current']['proof'],'native ended '+str(i),65)
  m=s['media']['current'];require(m['ended_trusted'] and m['from_start'] and not m['invalid'],'native proof')
  require(all(e['rate']==1 for e in m['events']),'all observed rates 1')
  await self.shot(BEATS[i]+'-ended','#stage')
  self.notes.append({'kind':'native_media','i':i,'media':m})
  return s
 async def pause_test(self,kind):
  if kind=='manual':await self.click('pause')
  elif kind=='teacher':await self.click('teacher-open')
  elif kind=='help':await self.p.locator('#bHelp').click()
  else:
   other=await self.c.new_page();await other.goto('about:blank');await other.bring_to_front()
  before=await self.snap();await asyncio.sleep(1.15);after=await self.snap()
  core=before['beat_id']=='phenomenon' and 'A' or 'B'
  if kind=='blur' and not before['suspension']['resume_required']:
   await other.close();await self.p.bring_to_front()
   self.notes.append({'kind':'blur_not_observed','before':before['suspension'],'after':after['suspension'],'limit':'Opening another headless page did not cause actual blur/hidden. Not a tested pause branch.'})
   return
  require(before['sections'][core]['prediction']['effective_seconds']==after['sections'][core]['prediction']['effective_seconds'],('no paused time',kind))
  if kind=='teacher':await self.click('teacher-close')
  elif kind=='help':await self.p.keyboard.press('Escape')
  elif kind=='blur':await other.close();await self.p.bring_to_front()
  s=await self.snap();require(s['suspension']['resume_required'] and not s['suspension']['eligible'],('explicit resume',kind))
  await self.click('resume');await self.wait(lambda s:s['suspension']['eligible'],'resume '+kind,5)
  self.notes.append({'kind':'pause','reason':kind,'before':before['sections'][core]['prediction']['effective_seconds'],'after':after['sections'][core]['prediction']['effective_seconds']})
 async def core(self,key):
  s=await self.snap();require(not s['sections'][key]['gates']['prediction'],'initial prediction')
  await self.choose('prediction-choice','exists' if key=='A' else 'both')
  reason='=我先猜错,"保原稿"\n再看证据' if key=='A' else '@开路I0说明ε0（首猜）'
  await self.fill('prediction-reason',reason);await self.click('prediction-save')
  s=await self.snap();require(not s['attempts'][-1]['accepted'] and s['sections'][key]['prediction']['first_id'] is None,'early 30-second reject')
  if key=='A':
   for kind in ['manual','help','teacher','blur']:await self.pause_test(kind)
  await self.wait(lambda s:s['sections'][key]['prediction']['effective_seconds']>=30,'30 actual effective seconds',42)
  await self.click('prediction-save');s=await self.snap();p=s['sections'][key]['prediction']['first_id']
  require(s['attempts'][-1]['accepted'] and s['attempts'][-1]['raw']['reason']==reason,'wrong prediction saved')
  require(await self.loc('prediction-reason').is_disabled(),'first immutable field')
  await self.click('conditions-save');s=await self.snap();require(not s['attempts'][-1]['accepted'],'independent fixed conditions')
  await self.loc('conditions-check').check();await self.click('conditions-save')
  # Initial default model must not qualify as a manual first-slot selection.
  require(await self.loc('setting').input_value()=='','first slot placeholder')
  await self.click('record-save');unselected=await self.snap()
  require(not unselected['attempts'][-1]['accepted'] and not unselected['sections'][key]['records'],'unselected first slot rejected')
  self.notes.append({'kind':'first_slot_without_selection_rejected','core':key,'attempt':unselected['attempts'][-1]})
  # Wrong slot is an explicit saved failure, not silently replaced.
  await self.choose('setting',.2 if key=='A' else 'R2');await self.click('record-save')
  s=await self.snap();require(not s['attempts'][-1]['accepted'] and len(s['sections'][key]['records'])==0,'wrong slot rejected')
  seq=[-.2,0,.2,.4,-.4,.2] if key=='A' else ['R1','R2','R4','R8','open','R2']
  for i,value in enumerate(seq):
   await self.choose('setting',value)
   texts=['-3','','不确定','=SUM(1,2)','\tTAB,"x"\r\nnext','0']
   await self.fill('student-reading',texts[i]);await self.fill('record-note','+原说明,"逗号"\n下一行' if i==0 else '槽'+str(i+1))
   if key=='A' and i==0:
    await self.click('teacher-open');await self.loc('teacher-lock').check();await self.click('teacher-close');await self.click('resume')
    require(await self.loc('setting').is_disabled() and await self.loc('record-save').is_enabled(),'lock only parameter, recording still enabled')
   await self.click('record-save');s=await self.snap();r=s['sections'][key]['records'];require(len(r)==i+1 and r[-1]['setting']==value,('manual record',key,i))
   if key=='A' and i==0:
    self.notes.append({'kind':'record_saved_under_parameter_lock','record_id':r[-1]['record_id'],'setting':r[-1]['setting']})
    await self.click('teacher-open');await self.loc('teacher-lock').uncheck();await self.click('teacher-close');await self.click('resume')
   # Every accepted slot resets its manual qualification; clicking save again must fail.
   require(await self.loc('setting').input_value()=='','next slot not automatically selected')
   if i<5:
    await self.click('record-save');again=await self.snap()
    require(not again['attempts'][-1]['accepted'] and len(again['sections'][key]['records'])==i+1,'save cannot reuse previous slot selection')
   else:require(await self.loc('record-save').is_disabled(),'sixth slot complete: no seventh save')
   dots=await self.p.locator('#ch58-science circle[data-record-id]').evaluate_all('(es)=>es.map(e=>({id:e.getAttribute("data-record-id"),entry:e.getAttribute("data-entry-id"),slot:Number(e.getAttribute("data-slot")),x:Number(e.getAttribute("data-record-x")),y:Number(e.getAttribute("data-record-y")),cx:e.getAttribute("cx"),cy:e.getAttribute("cy"),r:Number(e.getAttribute("r"))}))')
   require([d['id'] for d in dots]==[rr['record_id'] for rr in r],'plot original IDs in slot order')
   require([d['entry'] for d in dots]==[rr['latest_id'] for rr in r],'plot current entry versions')
   for dot,rr in zip(dots,r):
    mm=next(a['model'] for a in s['attempts'] if a['attempt_id']==rr['latest_id'])
    require(dot['slot']==rr['slot'] and dot['x']==(rr['setting'] if key=='A' else mm['conductance_S']) and dot['y']==mm['conduction_current_A'],'plot values remain original model values')
   if i==5:require(dots[2 if key=='A' else 1]['cx']==dots[5]['cx'] and dots[2 if key=='A' else 1]['cy']==dots[5]['cy'] and dots[2 if key=='A' else 1]['r']!=dots[5]['r'],'duplicate condition distinct identities without position jitter')
   self.notes.append({'kind':'saved_record_plot_identity','core':key,'slot':i+1,'dots':dots})
   geometry=await self.p.locator('#ch58-science svg').evaluate('(e)=>({view:e.viewBox.baseVal.width,height:e.viewBox.baseVal.height,text:[...e.querySelectorAll("text")].map(t=>{const b=t.getBBox();return {text:t.textContent,x:b.x,y:b.y,width:b.width,height:b.height}}),vectors:[...e.querySelectorAll("line[data-quantity]")].map(t=>({quantity:t.getAttribute("data-quantity"),value:t.getAttribute("data-value"),nx:t.getAttribute("data-nx"),nz:t.getAttribute("data-nz"),dx:Number(t.getAttribute("x2"))-Number(t.getAttribute("x1")),dy:Number(t.getAttribute("y2"))-Number(t.getAttribute("y1"))})),plots:[...e.querySelectorAll("circle[data-setting]")].map(t=>({setting:t.getAttribute("data-setting"),x:Number(t.getAttribute("data-plot-x")),y:Number(t.getAttribute("data-plot-y"))})),flux:[...e.querySelectorAll("circle[data-time-s]")].map(t=>({t:Number(t.getAttribute("data-time-s")),flux:Number(t.getAttribute("data-flux-Wb")),cx:Number(t.getAttribute("cx")),cy:Number(t.getAttribute("cy"))})),corners:e.querySelector("[data-corners]")?.getAttribute("data-corners")})')
   require(all(t['x']>=0 and t['x']+t['width']<=geometry['view'] and t['y']>=0 and t['y']+t['height']<=geometry['height'] for t in geometry['text']),('finite SVG text bbox',key,value,geometry))
   model=next(a['model'] for a in s['attempts'] if a['attempt_id']==r[-1]['latest_id'])
   current=[v for v in geometry['vectors'] if v['quantity']=='current_A']
   require(len(current)==(model['conduction_current_A']!=0),'I0 no fake current direction')
   if current:require(abs(current[0]['dx']+model['conduction_current_A']*15000)<1e-10,'signed top tangent: positive I counterclockwise, 1mA15px')
   if key=='A' and value==0:require(model['flux_Wb']!=0 and model['emf_V']==model['conduction_current_A']==0 and model['induced_field_direction'] is None,'constant nonzero flux permits I0')
   if key=='B' and value=='open':require(model['emf_V']!=0 and model['conduction_current_A']==0 and model['total_resistance_ohm'] is None and model['conductance_S']==0,'open I0 but emf nonzero')
   for point in geometry['plots']:
    if key=='A':require(point['x']==float(point['setting']) and abs(point['y']+.01*float(point['setting']))<1e-15,'I-k model points')
    else:
     G={'R1':1,'R2':.5,'R4':.25,'R8':.125,'open':0}[point['setting']];require(point['x']==G and abs(point['y']+.004*G)<1e-15,'I-G model points')
   require(len(model['time_samples'])==5,'five independent model time samples')
   require(len(geometry['flux'])==5,'five plotted flux time samples')
   for point,expected in zip(geometry['flux'],model['time_samples']):
    require(point['t']==expected['t_s'] and point['flux']==expected['flux_Wb'],'Phi-t point original values')
    require(570-1e-9<=point['cx']<=845+1e-9 and 105-1e-9<=point['cy']<=315+1e-9,'every Phi-t point within the fixed graph area')
    require(abs(point['cx']-(570+point['t']*275))<1e-9 and abs(point['cy']-(315-(point['flux']-.002)/.016*210))<1e-9,'Phi-t fixed uniform scale .002-.018Wb')
   for sample in model['time_samples']:
    if sample['t_s'] in [0,1]:require(sample['emf_V'] is None and sample['conduction_current_A'] is None and sample['endpoint_reason']=='endpoint_transient_not_modeled','endpoint null not zero')
    else:require(sample['dynamic_quantities_applicable'] and sample['emf_V']==model['emf_V'],'interior applicability')
   self.notes.append({'kind':'finite_svg_geometry','core':key,'setting':value,'geometry':geometry})
   await self.shot(key+'-condition-'+str(value),'#ch58-science')
  records=(await self.snap())['sections'][key]['records'];ids=[x['record_id'] for x in records]
  # Same ID invalid; distinct IDs at a repeated condition valid, but no contrast.
  await self.choose('reconstruction-1-one',ids[1]);await self.choose('reconstruction-1-two',ids[1]);await self.fill('reconstruction-1-reason','暂时仍认为原猜对');await self.click('reconstruction-1-save')
  require(not (await self.snap())['attempts'][-1]['accepted'],'same ID rejected')
  pair=(2,5) if key=='A' else (1,5)
  for n in [1,2]:
   await self.choose(f'reconstruction-{n}-one',ids[pair[0]]);await self.choose(f'reconstruction-{n}-two',ids[pair[1]])
   await self.fill(f'reconstruction-{n}-reason','不同原ID，但同一参数，不能说明参数因果')
   await self.fill(f'reconstruction-{n}-own','不确定' if n==1 else '-88');await self.click(f'reconstruction-{n}-save')
  s=await self.snap();require(all(s['sections'][key]['gates'][x] for x in ['reconstruction_1','reconstruction_2']),'two stored reconstructions')
  require(await self.loc('transfer-one').count()==0,'same condition not contrast')
  await self.choose('reconstruction-2-one',ids[0]);await self.choose('reconstruction-2-two',ids[1]);await self.fill('reconstruction-2-reason','已引用不同参数原ID；自己的解释仍可能错');await self.click('reconstruction-2-save')
  before=await self.snap();recon=next(a for a in reversed(before['attempts']) if a['kind']=='reconstruction_2' and a['accepted'])
  # Revision retains original IDs, raw entries and the already saved reference version.
  old=copy.deepcopy(next(a for a in before['attempts'] if a['attempt_id']==ids[0]))
  await self.choose('setting',seq[0]);await self.choose('revision-target',ids[0]);await self.fill('student-reading','-9');await self.fill('record-note','另存修订，不覆盖');await self.click('revision-save')
  s=await self.snap();r=s['sections'][key]['records'][0]
  require(r['record_id']==ids[0] and r['first_id']==ids[0] and r['latest_id']!=ids[0],'revision identity')
  require(next(a for a in s['attempts'] if a['attempt_id']==ids[0])==old,'original not overwritten')
  require(next(a for a in s['attempts'] if a['attempt_id']==recon['attempt_id'])==recon,'reconstruction frozen version')
  # Blank and nonfinite predictions fail; finite wrong negative and zero still accepted.
  await self.fill('transfer-reason','这是我的首猜，允许错');await self.click('transfer-save');require(not (await self.snap())['attempts'][-1]['accepted'],'blank transfer rejects')
  await self.fill('transfer-one','Infinity');await self.fill('transfer-two','1')
  await self.click('transfer-save');require(not (await self.snap())['attempts'][-1]['accepted'],'nonfinite transfer rejects')
  await self.fill('transfer-one','-2');await self.click('transfer-save');s=await self.snap();first=copy.deepcopy(s['attempts'][-1]);require(first['accepted'],'finite wrong transfer can continue')
  require(s['sections'][key]['transfer']['reference'] is None,'reference separate reveal')
  await self.click('transfer-reveal');s=await self.snap();require(s['sections'][key]['transfer']['reveal_id'] and not s['sections'][key]['gates']['transfer'],'reveal separate from reflection');require(await self.loc('paper-link').count()==0,'paper after reflection')
  await self.fill('reflection-one','0' if key=='A' else '-0.008');await self.fill('reflection-reason','新解释，首猜不覆写');await self.click('reflection-save')
  require(next(a for a in (await self.snap())['attempts'] if a['attempt_id']==first['attempt_id'])==first,'first transfer immutable')
  # Real paper link handoff, read-only new page, screen and print CSS captures.
  async with self.p.expect_popup() as new:await self.click('paper-link')
  paper=await new.value;await paper.wait_for_load_state();await paper.screenshot(path=str(self.out/(key+'-paper-screen.png')),full_page=True)
  await paper.emulate_media(media='print');await paper.screenshot(path=str(self.out/(key+'-paper-print-css.png')),full_page=True)
  await paper.close();await self.p.bring_to_front();await self.click('resume');await self.click('paper-receive')
  s=await self.save(key+'-core-ready');require(s['sections'][key]['paper']['received'] and not s['sections'][key]['paper']['completed'],'receive not completion')
  require(all(s['sections'][key]['gates'][k] for k in STAGES),'7 process flags')
  # Parameter lock permits recording but never changing the condition; here six records already filled.
  await self.click('teacher-open');await self.loc('teacher-lock').check();await self.click('teacher-close')
  require(await self.loc('setting').is_disabled(),'lock before resume');await self.click('resume');require(await self.loc('setting').is_disabled(),'lock after resume')
  await self.click('teacher-open');await self.loc('teacher-lock').uncheck();await self.click('teacher-close');require(await self.loc('setting').is_disabled(),'close not auto resume');await self.click('resume')
  if key=='B':await self.teacher_test()
  await self.click('core-continue')
 async def quiz(self,qs):
  for q in qs:
   await wait_question(self.p,q);await self.shot('question-'+q['id'],'.card')
   await answer(self.p,step(q),wrong=True)
   s=await self.snap();require(s['score'][q['id']]=={'right':0,'total':1},('wrong first score retained',q['id']))
   if q['type']=='choice':
    selected=(q['right']+1)%len(q['options']);index=selected if selected<q['right'] else selected-1
    expected=q['wrong'][selected] if len(q['wrong'])==len(q['options']) else q['wrong'][index];actual=await self.p.locator('.card .fb').inner_text()
    require(expected in actual,('distractor explanation matched clicked option',q['id'],selected,expected,actual))
    self.notes.append({'kind':'choice_feedback','question_id':q['id'],'selected_zero_based':selected,'expected':expected,'actual':actual})
   await self.shot('wrong-first-'+q['id'],'.card')
   if q['type']=='choice':
    # Click all remaining distractors, not merely the first scripted wrong option.
    for other in range(len(q['options'])):
     if other in [q['right'],selected]:continue
     await self.p.locator('.card.quiz .opt').nth(other).click();await asyncio.sleep(.12)
     ix=other if other<q['right'] else other-1
     expected=q['wrong'][other] if len(q['wrong'])==len(q['options']) else q['wrong'][ix]
     actual=await self.p.locator('.card .fb').inner_text()
     require(expected in actual,('all distractor feedback',q['id'],other,expected,actual))
     require((await self.snap())['score'][q['id']]=={'right':0,'total':1},'additional wrong never overwrites first score')
     self.notes.append({'kind':'choice_feedback','question_id':q['id'],'selected_zero_based':other,'expected':expected,'actual':actual})
     await self.shot('wrong-option-'+str(other)+'-'+q['id'],'.card')
   # Native correction resolves the shared quiz. Its first-score object must not change.
   await answer(self.p,step(q),wrong=False)
  await self.wait(lambda s:s['beat_id'] not in ['q1','q2','final1'] or bool(s['quiz_done'].get(s['beat_id'])), 'quiz continuation',10)
 async def download(self,id,name):
  async with self.p.expect_download() as event:await self.click(id)
  dl=await event.value;await dl.save_as(str(self.out/name));return self.out/name
 async def teacher_test(self):
  before=await self.snap();await self.click('teacher-open');await self.loc('teacher-hide').check()
  require('教师已隐藏' in await self.loc('science').inner_text(),'hide scientific view')
  await self.fill('teacher-chain','=先辨变化，再分开路ε与I和端点未建模');await self.click('teacher-chain-save');await self.loc('demo-enabled').check()
  await self.choose('demo-core','B');await self.choose('demo-setting','open');await self.click('demo-show');await self.shot('teacher-demo','#ch58-teacher-panel')
  after=await self.snap()
  for field in ['attempts','sections','score','quiz_done']:require(before[field]==after[field],('demo isolation',field))
  require(len(after['teacher']['demo']['history'])==1,'teacher separate history')
  await self.loc('teacher-hide').uncheck();await self.click('teacher-close');await self.click('resume')
  self.notes.append({'kind':'teacher_demo_isolation','attempts':len(before['attempts']),'score':before['score']})

# CSV is decoded independently, all fields mapped explicitly to saved JSON.
def csv_check(out,export):
 data=json.loads(export.read_text());run=data['runs'][-1];attempts={a['attempt_id']:a for a in run['attempts']}
 point_fields='t_s dynamic_quantities_applicable endpoint_reason external_Bz_T external_B_direction flux_Wb segment_flux_slope_Wb_per_s instantaneous_flux_rate_Wb_per_s circuit_closed open_circuit load_state total_resistance_ohm conductance_S emf_V conduction_current_A current_sign current_circulation_direction induced_field_direction load_dissipation_W closed_load_I2R_W closed_load_emf_I_W closed_load_power_identity_applicable closed_load_power_identity_equal source_total_input_power_W source_power_reason induced_field_magnitude_T induced_field_magnitude_reason'.split()
 def want(key,section,r,e,m,p,kind,index=None):
  v=dict(schema_version='ch58.main.v1' if kind=='main' else 'ch58.time.v1',session_id=data['session_id'],run_id=run['run_id'],core=key,record_id=r['record_id'],slot=r['slot'],first_entry_id=r['first_id'],latest_entry_id=r['latest_id'],source_kind=m['source_kind'],model_schema=m['schema_id'],setting_name='external_B_rate_T_per_s' if key=='A' else 'load_state',setting_value=r['setting'],setting_unit='T/s' if key=='A' else '负载配置',prediction_id=p['attempt_id'],prediction_choice=p['raw'].get('choice'),prediction_reason=p['raw']['reason'],record_note=e['raw']['note'] if e else None,student_text=e['raw']['student_text'] if e else None,student_number=e['student_number'] if e else None,row_kind=kind,sample_id=None if index is None else r['record_id']+'-sample-'+str(index+1),sample_index=None if index is None else index+1,initial_Bz_T=m['condition']['initial_Bz_T'],external_B_rate_T_per_s=m['condition']['external_B_rate_T_per_s'],area_m2=m['condition']['area_m2'])
  v.update({field:m[field] for field in point_fields});require(len(v)==52,'explicit mapping 52 fields');return v
 main=[];time_rows=[]
 for key in ['A','B']:
  sec=run['sections'][key];p=attempts[sec['prediction']['first_id']]
  for r in sec['records']:
   e=attempts[r['latest_id']];m=e['model'];main.append(want(key,sec,r,e,m,p,'main'))
   time_rows.extend(want(key,sec,r,e,x,p,'core_time',i) for i,x in enumerate(m['time_samples']))
  tr=sec['transfer'];m=tr['reference'];r=dict(record_id=tr['reveal_id'],slot=None,first_id=tr['first_id'],latest_id=tr['reveal_id'],setting=m['condition']['external_B_rate_T_per_s'] if key=='A' else 'open')
  time_rows.extend(want(key,sec,r,None,x,attempts[tr['first_id']],'transfer_time',i) for i,x in enumerate(m['time_samples']))
 audit=[]
 for name,expected_rows,n in [('main.csv',main,12),('time.csv',time_rows,70)]:
  with (out/name).open(encoding='utf-8',newline='') as stream:rows=list(csv.DictReader(stream))
  require(len(rows)==n and len(rows[0])==52,name+' dimensions')
  for row,w in zip(rows,expected_rows):
   require(set(row)==set(w),'exact fields, not just length')
   for field,value in row.items():
    expected=w[field]
    if expected is None:require(value=='',('null blank',name,field,value))
    elif isinstance(expected,bool):require(value==str(expected).lower(),('boolean',name,field))
    elif isinstance(expected,(int,float)):require(Decimal(value)==Decimal(str(expected)),('numeric',name,field,value,expected))
    else:
     if re.match(r'^[\t\r\n]|^\s*[=+\-@]',expected):expected="'"+expected
     require(value==expected,('text',name,field,value,expected))
    audit.append(dict(file=name,record_id=row['record_id'],sample_id=row['sample_id'],field=field,actual=value,expected=expected,matched=True))
 endpoints=[p for p in time_rows if p['t_s'] in [0,1]];require(len(endpoints)==28,'28 endpoints')
 require(all(p['emf_V'] is None and p['conduction_current_A'] is None and p['endpoint_reason']=='endpoint_transient_not_modeled' for p in endpoints),'all endpoint nulls retained')
 require(len(audit)==4264,'82 rows x52 all4264 cells')
 return dict(our_score=None,main_cells=624,time_cells=3640,all_cells_compared=4264,model_rows_not_measurements=True,endpoint_rows=28,cells=audit)

async def run(args,out):
 from playwright.async_api import async_playwright
 async with async_playwright() as pw:
  browser=await getattr(pw,args.browser).launch(headless=True)
  context=await browser.new_context(viewport={'width':1366,'height':900},accept_downloads=True)
  page=await context.new_page();f=Flow(page,context,out)
  page.on('pageerror',lambda e:f.errors.append(str(e)))
  page.on('console',lambda e:f.console.append({'type':e.type,'text':e.text}))
  async def response_body(response):
   from urllib.parse import unquote,urlparse
   if response.request.resource_type not in ['document','script','stylesheet'] or not response.url.startswith('http://127.0.0.1:8765/'):return
   entry={'url':response.url,'status':response.status,'resource_type':response.request.resource_type}
   try:
    body=await response.body();rel=unquote(urlparse(response.url).path).lstrip('/');rel=rel+'index.html' if rel.endswith('/') else rel
    local=R/'site'/rel;entry.update({'bytes':len(body),'body_sha256':hashlib.sha256(body).hexdigest(),'local_path':str(local.relative_to(R)),'disk_sha256':SHA(local)})
    require(entry['body_sha256']==entry['disk_sha256'],('actual response body mismatch',entry))
   except Exception as e:entry['error']=str(e)
   f.responses.append(entry)
  page.on('response',lambda response:f.response_tasks.append(asyncio.create_task(response_body(response))))
  await page.expose_binding('__ch58Observe',lambda source,item:f.events.append(item));await page.add_init_script("("+OBS+")()")
  dump(out/'browser.json',{'name':args.browser,'version':browser.version,'headless':True,'executable':getattr(pw,args.browser).executable_path})
  try:
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch58/',wait_until='networkidle');await f.save('initial')
   await asyncio.gather(*f.response_tasks)
   require(all('error' not in x for x in f.responses),'HTTP document/script/style body readback')
   require(any(x['local_path']=='site/gaozhong-wuli/lib/ch58-ui.js' for x in f.responses),'actual UI response body bound')
   require(any(x['local_path']=='site/gaozhong-wuli/lib/ch58-lab.js' for x in f.responses),'actual kernel response body bound')
   await page.locator('.cover').click();await f.media(0)
   await page.locator('#segs .seg').nth(11).click();s=await f.snap();require(s['beat_index']==0 and s['navigation']['last_blocked']['requested']==11,'future step blocked')
   await f.click('beat-continue');await f.media(1);await f.core('A')
   await f.media(2);await f.core('B');await f.media(3)
   qs=json.loads((Q/'questions-current-001.json').read_text());await f.quiz(qs[:1])
   await f.media(4);await f.click('beat-continue');await f.media(5);await f.quiz(qs[1:2])
   for i in range(6,10):await f.media(i);await f.click('beat-continue')
   await f.media(10);await f.quiz(qs[2:]);await f.media(11)
   s=await f.save('finish');require(len(s['score'])==7 and all(v == {'right':0,'total':1} for v in s['score'].values()),('7 wrong first scores',s['score']))
   await asyncio.sleep(1.0);require((await f.snap())['beat_id']=='finish','no late continuation')
   await f.download('export-json','records.json');await f.download('export-main','main.csv');await f.download('export-time','time.csv')
   dump(out/'csv-audit.json',csv_check(out,out/'records.json'))
   # Same-run revisit is real navigation; media newly plays, first scores remain.
   before=await f.snap();await page.locator('#segs .seg').nth(10).click();await f.media(10);require((await f.snap())['score']==before['score'],'revisit preserves first scores')
   await f.quiz(qs[2:]);require((await f.snap())['score']==before['score'],'second try never replaces first scores')
   await f.shot('finish-full')
   await page.set_viewport_size({'width':390,'height':844});await f.shot('390-finish');geom=await page.evaluate('()=>({viewport:innerWidth,body:document.documentElement.scrollWidth,localScrolls:[...document.querySelectorAll(".ch58-scroll")].map(e=>({width:e.clientWidth,scroll:e.scrollWidth}))})');dump(out/'390-geometry.json',geom)
   require(geom['body']<=geom['viewport']+1,'390 no body horizontal overflow')
   # New run archive is not chapter completion, nor a reset of teacher preferences.
   await f.click('new-run');s=await f.save('new-run');require(s['beat_index']==0 and len(s['history'])==1 and not s['attempts'] and not s['score'],'new run archive/clear')
   require(all(not any(x['gates'].values()) and x['prediction']['effective_seconds']==0 for x in s['sections'].values()),'new run no inherited eligibility')
   await f.download('export-json','new-run-records.json');require(not f.errors,('page errors',f.errors))
   return {'our_score':None,'technical_flow_observed':True,'events':len(f.events),'notes':f.notes,'page_errors':f.errors,'limits':['Headless有限原生流程，不是自然班效果/听审/实体触控/无障碍/实体打印/最低配置/断网证据。','计时/非空/错误首猜可通的过程门不认证理解。','截图只取open/mid/ended有限帧，不称连续视觉审阅；未跑独立perf。','Headless新页未必触发真实blur/hidden；如notes明确not_observed则不得称已验证。重访只测final1；非法媒体seek/改速不作为本次授门动作，未外推全部失效与回调分支。']}
  finally:
   try:await f.save('last-observed')
   except Exception as e:dump(out/'snapshot-failed.json',{'error':str(e)})
   await asyncio.gather(*f.response_tasks);dump(out/'http-response-bodies.json',f.responses)
   dump(out/'observed-native-events.json',f.events);dump(out/'console.json',f.console);dump(out/'notes.json',f.notes);dump(out/'page-errors.json',f.errors)
   await browser.close()

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--out',required=True);parser.add_argument('--browser',choices=['chromium','firefox'],required=True);args=parser.parse_args()
 out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=False)
 inputs=files();manifest={str(p.relative_to(R)):SHA(p) for p in inputs}
 for p in inputs:
  dest=out/'inputs'/p.relative_to(R);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,dest)
 dump(out/'input-start.json',manifest)
 protected=json.loads((Q/'before-protected-production.json').read_text());start={p:SHA(R/p) if (R/p).exists() else None for p in protected};dump(out/'protected-start.json',start)
 require(start==protected,'protected production unchanged before runtime')
 try:
  report=asyncio.run(run(args,out));dump(out/'report.json',report);print(json.dumps({'browser':args.browser,'technical_flow_observed':True,'our_score':None}))
 except Exception:
  (out/'failure.txt').write_text(traceback.format_exc());raise
 finally:
  end={str(p.relative_to(R)):SHA(p) if p.exists() else None for p in inputs};dump(out/'input-end.json',end)
  prot_end={p:SHA(R/p) if (R/p).exists() else None for p in protected};dump(out/'protected-end.json',prot_end)
  require(end==manifest and prot_end==protected,'frozen inputs and protected production unchanged at runtime end')
if __name__=='__main__':main()
