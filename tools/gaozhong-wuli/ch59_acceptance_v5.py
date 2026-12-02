"""Native CH59 finite workflow. Every failed run is preserved, never overwritten."""
import argparse, asyncio, copy, csv, hashlib, io, json, re, shutil, sys, time, traceback
from pathlib import Path
from decimal import Decimal

R=Path(__file__).resolve().parents[2]
Q=R/'books/gaozhong-wuli/review/ch59-interaction-pilot'
sys.path.insert(0,str(R/'tools/gaozhong-wuli'))
from ch52_question_helpers import step, answer, wait_question, advance
BEATS='intro origin speed q1 spectrum q2 safety methodcard review wrap final1 finish'.split()
STAGES='prediction conditions records reconstruction_1 reconstruction_2 transfer paper_received'.split()
SHA=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def require(v,m):
 if not v:raise AssertionError(m)

def files():
 paths=list((R/'site/gaozhong-wuli/ch59').rglob('*'))+list((R/'content/gaozhong-wuli/ch59').rglob('*'))
 paths += [R/'site/gaozhong-wuli/lib'/s for s in ['engine.js','engine.css','wuli.js','vol23.js','ch59-lab.js','ch59-ui.js']]
 paths += [R/'books/gaozhong-wuli/curriculum23/ch59.json',Path(__file__),R/'tools/gaozhong-wuli/ch52_question_helpers.py',Q/'browser-contract-v5.md',Q/'questions-current-001.json',Q/'export-contract-v1.json']
 return sorted(set(p for p in paths if p.is_file() and p.name!='.DS_Store'))

OBS=r'''() => {
 for(const kind of ['playing','pause','ended','seeking','ratechange','error','change','input'])document.addEventListener(kind,e=>{
 const t=e.target;if(!(t instanceof HTMLMediaElement)&&!['change','input'].includes(kind))return;
 const item={kind,id:t.id,trusted:e.isTrusted,wall_ms:performance.now()};
 if(t instanceof HTMLMediaElement)Object.assign(item,{src:t.currentSrc,t:t.currentTime,rate:t.playbackRate,ended:t.ended});else item.value=t.value;
 queueMicrotask(()=>{item.beat=globalThis.Ch59UI?.snapshot().beat_id;void globalThis.__ch59Observe(item);});
 },true);
}'''

class Flow:
 def __init__(self,p,c,out):
  self.p,self.c,self.out=p,c,out;self.notes=[];self.events=[];self.errors=[];self.console=[];self.num=0;self.responses=[];self.response_tasks=[]
 def loc(self,x):return self.p.locator('#ch59-'+x)
 async def snap(self):
  v=await self.p.evaluate('''()=>{const a=Ch59UI.snapshot(),b=Ch59UI.snapshot();return {a,same:JSON.stringify(a)===JSON.stringify(b),frozen:Object.isFrozen(a)&&Object.isFrozen(a.sections.A),native:P.audio===document.querySelector('#ch59-native-audio')};}''')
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
  core=before['beat_id']=='origin' and 'A' or 'B'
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
  await self.choose('prediction-choice','faster' if key=='A' else 'zero')
  reason='=我先猜错,"保原稿"\n再看证据' if key=='A' else '@零距离说明c0（首猜）'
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
  await self.choose('setting',100 if key=='A' else 3);await self.click('record-save')
  s=await self.snap();require(not s['attempts'][-1]['accepted'] and len(s['sections'][key]['records'])==0,'wrong slot rejected')
  seq=[50,100,150,200,400,100] if key=='A' else [0,3,6,9,12,6]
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
   dots=await self.p.locator('#ch59-science circle[data-record-id]').evaluate_all('(es)=>es.map(e=>({id:e.getAttribute("data-record-id"),entry:e.getAttribute("data-entry-id"),slot:Number(e.getAttribute("data-slot")),x:Number(e.getAttribute("data-record-x")),y:Number(e.getAttribute("data-record-y")),cx:e.getAttribute("cx"),cy:e.getAttribute("cy"),r:Number(e.getAttribute("r"))}))')
   require([d['id'] for d in dots]==[rr['record_id'] for rr in r],'plot original IDs in slot order')
   require([d['entry'] for d in dots]==[rr['latest_id'] for rr in r],'plot current entry versions')
   for dot,rr in zip(dots,r):
    mm=next(a['model'] for a in s['attempts'] if a['attempt_id']==rr['latest_id'])
    require(dot['slot']==rr['slot'] and dot['x']==(mm['inverse_frequency_s']*1e9 if key=='A' else rr['setting']) and dot['y']==(mm['wavelength_m'] if key=='A' else mm['ideal_one_way_time_ns']),'plot values remain original model values')
   if i==5:require(dots[1 if key=='A' else 2]['cx']==dots[5]['cx'] and dots[1 if key=='A' else 2]['cy']==dots[5]['cy'] and dots[1 if key=='A' else 2]['r']!=dots[5]['r'],'duplicate condition distinct identities without position jitter')
   self.notes.append({'kind':'saved_record_plot_identity','core':key,'slot':i+1,'dots':dots})
   model=next(a['model'] for a in s['attempts'] if a['attempt_id']==r[-1]['latest_id'])
   require(model['t_ns']==10,'record remains at fixed t10')
   await self.geometry(key,value,model)
   if i==0:
    before=await self.snap()
    # Native keyboard input on the range, not a JavaScript setter or dispatched event.
    await self.loc('observation-time').focus();await self.loc('observation-time').press('End')
    after=await self.snap();require(after['observation_time_ns']==40,'native slider reaches t40')
    for field in ['attempts','sections','score']:require(before[field]==after[field],('playback never changes records',field))
    playback={**model,'t_ns':40,'marked_crest_x_m':12}
    await self.geometry(key,value,playback,check_probe=False)
    await self.shot(key+'-playback40','#ch59-science')
    await self.loc('observation-time').press('Home');require((await self.snap())['observation_time_ns']==0,'native slider reaches t0')
    await self.loc('observation-time').press('ArrowRight')
    require((await self.snap())['observation_time_ns']==.1,'native continuous input')
    await self.geometry(key,value,{**model,'t_ns':.1,'marked_crest_x_m':.03},check_probe=False)
    await self.loc('observation-time').press('Home')
    for _ in range(100):await self.loc('observation-time').press('ArrowRight')
    require((await self.snap())['observation_time_ns']==10,'return t10 by native keyboard')
    self.notes.append({'kind':'trusted_slider_playback','core':key,'times':[40,0,.1,10],'records_unchanged':True})
   await self.shot(key+'-condition-'+str(value),'#ch59-science')
  records=(await self.snap())['sections'][key]['records'];ids=[x['record_id'] for x in records]
  # Same ID invalid; distinct IDs at a repeated condition valid, but no contrast.
  await self.choose('reconstruction-1-one',ids[1]);await self.choose('reconstruction-1-two',ids[1]);await self.fill('reconstruction-1-reason','暂时仍认为原猜对');await self.click('reconstruction-1-save')
  require(not (await self.snap())['attempts'][-1]['accepted'],'same ID rejected')
  pair=(1,5) if key=='A' else (2,5)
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
  await self.fill('reflection-one','0' if key=='A' else '-20');await self.fill('reflection-reason','新解释，首猜不覆写');await self.click('reflection-save')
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
 async def geometry(self,key,value,model,check_probe=True):
  import math
  geometry=await self.p.locator('#ch59-science svg').evaluate("""e=>({view:e.viewBox.baseVal.width,height:e.viewBox.baseVal.height,text:[...e.querySelectorAll('text')].map(t=>{const b=t.getBBox();return {text:t.textContent,x:b.x,y:b.y,width:b.width,height:b.height}}),waves:[...e.querySelectorAll('[data-wave]')].map(e=>({kind:e.dataset.wave,count:Number(e.dataset.sampleCount),points:[...e.points].map(p=>({x:p.x,y:p.y}))})),vectors:[...e.querySelectorAll('line[data-vector]')].map(e=>({kind:e.dataset.vector,value:Number(e.dataset.value),dx:Number(e.getAttribute('x2'))-Number(e.getAttribute('x1')),dy:Number(e.getAttribute('y2'))-Number(e.getAttribute('y1'))})),probes:[...e.querySelectorAll('[data-probe]')].map(e=>({kind:e.dataset.probe,value:Number(e.dataset.probeValue),x:Number(e.getAttribute('cx')),y:Number(e.getAttribute('cy'))})),crest:[...e.querySelectorAll('circle[data-time-ns]')].map(e=>({t:Number(e.dataset.timeNs),x:Number(e.getAttribute('data-crest-x-m')),cx:Number(e.getAttribute('cx')),cy:Number(e.getAttribute('cy'))})),markers:[...e.querySelectorAll('line[data-crest-x-m]')].map(e=>({x:Number(e.getAttribute('data-crest-x-m')),cx:Number(e.getAttribute('x1'))})),plots:[...e.querySelectorAll('[data-setting]')].map(e=>({setting:Number(e.dataset.setting),x:Number(e.dataset.plotX),y:Number(e.dataset.plotY),cx:Number(e.getAttribute('cx')),cy:Number(e.getAttribute('cy'))})),energy:[...e.querySelectorAll('[data-energy]')].map(e=>({value:Number(e.dataset.value),width:Number(e.getAttribute('width'))})),arrival:e.querySelector('[data-arrival-time-ns]')?.getAttribute('data-arrival-time-ns')})""")
  require(all(t['x']>=0 and t['x']+t['width']<=geometry['view'] and t['y']>=0 and t['y']+t['height']<=geometry['height'] for t in geometry['text']),('finite SVG text bbox',key,value,geometry['text']))
  overlap=await self.p.locator('#ch59-science svg').evaluate("""e=>{const a=e.querySelector('[data-role="wavelength-label"]').getBBox(),b=e.querySelector('[data-axis-label="B_z / nT"]').getBBox();return {wavelength:{x:a.x,y:a.y,width:a.width,height:a.height},magnetic:{x:b.x,y:b.y,width:b.width,height:b.height},intersects:a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height}}""")
  require(not overlap['intersects'],'wavelength explanation and B-axis title must not overlap')
  geometry['label_pair_bbox']=overlap
  guide=await self.p.locator('#ch59-science svg').evaluate("""e=>{const box=q=>{const b=e.querySelector(q).getBBox();return {x:b.x,y:b.y,width:b.width,height:b.height}};const l=e.querySelector('[data-axis-guide="y"]'),x=Number(l.getAttribute('x1')),y1=Number(l.getAttribute('y1')),y2=Number(l.getAttribute('y2'));return {description:box('[data-role="field-description"]'),label:box('[data-role="y-guide-label"]'),guide:{x:x-7,y:Math.min(y1,y2)-2,width:14,height:Math.abs(y2-y1)+4}}}""")
  def intersects(a,b):return a['x']<b['x']+b['width'] and b['x']<a['x']+a['width'] and a['y']<b['y']+b['height'] and b['y']<a['y']+a['height']
  require(not intersects(guide['description'],guide['guide']) and not intersects(guide['description'],guide['label']) and not intersects(guide['guide'],guide['label']),'field explanation and gray y guide/head/label separated')
  geometry['field_guide_bbox']=guide
  physical=await self.p.locator('#ch59-science svg').evaluate("""e=>[...e.querySelectorAll('line[data-vector],path[data-vector-head]:not([data-vector-head="axis"])')].map(v=>{const b=v.getBBox(),pad=Number(v.getAttribute('stroke-width'))/2;return {x:b.x-pad,y:b.y-pad,width:b.width+2*pad,height:b.height+2*pad}})""")
  require(all(not intersects(guide['label'],b) for b in physical),'y orientation label separated from actual physical vector shafts and heads')
  geometry['physical_vector_bbox']=physical
  bracket=await self.p.locator('#ch59-science [data-wavelength-px]').evaluate("e=>({width:Number(e.getAttribute('data-wavelength-px')),x1:Number(e.getAttribute('x1')),x2:Number(e.getAttribute('x2'))})")
  require(abs(bracket['width']-model['wavelength_m']/12*760)<1e-9 and abs(bracket['x2']-bracket['x1']-bracket['width'])<1e-9,'same-phase wavelength bracket fixed x scale, not necessarily peak endpoints')
  geometry['wavelength_bracket']=bracket
  heads=await self.p.locator('#ch59-science path[data-vector-head]:not([data-vector-head="axis"])').evaluate_all("es=>es.map(e=>({kind:e.dataset.vectorHead,n:Number(e.dataset.lengthPx),head:Number(e.dataset.headLengthPx),half:Number(e.dataset.headHalfwidthPx),stroke:Number(e.getAttribute('stroke-width')),d:e.getAttribute('d')}))")
  shafts=await self.p.locator('#ch59-science line[data-vector]').evaluate_all("es=>es.map(e=>({kind:e.dataset.vector,x:Number(e.getAttribute('x1')),y:Number(e.getAttribute('y1')),tx:Number(e.getAttribute('x2')),ty:Number(e.getAttribute('y2')),stroke:Number(e.getAttribute('stroke-width'))}))")
  require(len(heads)==len(shafts),'one full head per nonzero vector')
  for h,z in zip(heads,shafts):
   dx=z['tx']-z['x'];dy=z['ty']-z['y'];n=math.hypot(dx,dy)
   require(h['kind']==z['kind'] and abs(h['n']-n)<1e-9 and n>0,'head linked to actual nonzero shaft')
   require(abs(h['head']-min(10,n/3))<1e-9 and abs(h['half']-min(5,n/6))<1e-9,'head shrinks with shaft, no fixed large head at small field')
   require(abs(z['stroke']-min(4,n/4))<1e-9 and abs(h['stroke']-min(3,n/6))<1e-9,'both stroke widths shrink toward zero, not epsilon omission')
   ux,uy=dx/n,dy/n;tipx,tipy=z['tx'],z['ty'];L,W=h['head'],h['half']
   actual=[float(v) for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?',h['d'])]
   expected=[tipx-ux*L-uy*W,tipy-uy*L+ux*W,tipx,tipy,tipx-ux*L+uy*W,tipy-uy*L-ux*W]
   require(len(actual)==6 and all(abs(v-w)<1e-9 for v,w in zip(actual,expected)),'actual head path coordinates, not just declared attributes')
  geometry['vector_heads']=heads;geometry['vector_shafts']=shafts

  require(len(geometry['waves'])==2,'two field profiles')
  for wave in geometry['waves']:
   require(wave['count']==len(wave['points'])==801,'801 spatial points')
   electric=wave['kind']=='E';top,bottom,limit=(135,305,2) if electric else (425,595,7)
   for i,p in enumerate(wave['points']):
    x=12*i/800;ey=model['peak_E_V_per_m']*math.cos(2*math.pi*model['frequency_Hz']*(model['t_ns']*1e-9-x/300000000));v=ey if electric else ey/300000000*1e9
    require(80-1e-4<=p['x']<=840+1e-4 and top-1e-4<=p['y']<=bottom+1e-4,('every spatial point in fixed axes',key,value,i))
    require(abs(p['x']-(80+x/12*760))<1e-4 and abs(p['y']-(bottom-(v+limit)/(2*limit)*170))<1e-4,'wave scales match field not particle displacement')
  require(len(geometry['crest'])==5,'five crest samples')
  for p in geometry['crest']:
   require(p['t'] in [0,10,20,30,40] and p['x']==.3*p['t'],'same marked crest, no wrapping')
   require(abs(p['cx']-(80+p['t']/40*325))<1e-9 and abs(p['cy']-(1165-p['x']/12*180))<1e-9,'crest fixed x-t scale')
   require(80<=p['cx']<=405 and 985<=p['cy']<=1165,'all x-t points in axes')
  for p in geometry['markers']:require(abs(p['x']-.3*model['t_ns'])<1e-12 and abs(p['cx']-(80+p['x']/12*760))<1e-9,'marked crest playback position')
  for p in geometry['plots']:
   x=1000/p['setting'] if key=='A' else p['setting'];y=300/p['setting'] if key=='A' else p['setting']/.3
   require(abs(p['x']-x)<1e-12 and abs(p['y']-y)<1e-12,'condition model points')
   require(560-1e-9<=p['cx']<=845+1e-9 and 985-1e-9<=p['cy']<=1165+1e-9,'all condition points in fixed graph')
   require(abs(p['cx']-(560+x/(20 if key=='A' else 12)*285))<1e-9 and abs(p['cy']-(1165-y/(6 if key=='A' else 40)*180))<1e-9,'condition uniform scales')
  require(geometry['energy']==[{'value':model['relative_peak_field_energy_density'],'width':model['relative_peak_field_energy_density']*60}],'relative peak field energy bar fixed scale')
  if key=='B':require(float(geometry['arrival'])==model['ideal_one_way_time_ns'],'receiver arrival time')
  if check_probe:
   require(len(geometry['vectors'])==(2 if model['probe_Ey_V_per_m']!=0 else 0),'zero field has no fake arrow')
   for p in geometry['probes']:
    e=p['kind']=='E';v=model['probe_Ey_V_per_m'] if e else model['probe_Bz_T']*1e9
    require(p['value']==v and abs(p['x']-175)<1e-9,'fixed 1.5m probe independent of receiver')
    require(abs(p['y']-((305 if e else 595)-(v+(2 if e else 7))/(4 if e else 14)*170))<1e-9,'probe own fixed scale')
   for p in geometry['vectors']:
    e=p['kind']=='electric';v=model['probe_Ey_V_per_m'] if e else model['probe_Bz_T']
    require(p['value']==v,'vector original field value')
    require(abs(p['dx']-(0 if e else -v*1e9*14))<1e-9 and abs(p['dy']-(-v*45 if e else v*1e9*14))<1e-9,'signed field axes fixed scale')
  if key=='B' and value==0:require(model['ideal_one_way_time_ns']==0 and model['ordinary_distance_time_ratio_m_per_s'] is None and model['vacuum_speed_m_per_s']==300000000,'zero distance not zero speed')
  self.notes.append({'kind':'finite_svg_geometry','core':key,'setting':value,'time_ns':model['t_ns'],'probe_checked':check_probe,'geometry':geometry})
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
  await self.fill('teacher-chain','=先分频率与波速，再分路径时间与0/0');await self.click('teacher-chain-save');await self.loc('demo-enabled').check()
  await self.choose('demo-core','B');await self.choose('demo-setting',0);await self.click('demo-show');await self.shot('teacher-demo','#ch59-teacher-panel')
  after=await self.snap()
  for field in ['attempts','sections','score','quiz_done']:require(before[field]==after[field],('demo isolation',field))
  require(len(after['teacher']['demo']['history'])==1,'teacher separate history')
  await self.loc('teacher-hide').uncheck();await self.click('teacher-close');await self.click('resume')
  self.notes.append({'kind':'teacher_demo_isolation','attempts':len(before['attempts']),'score':before['score']})

# CSV is decoded independently, all fields mapped explicitly to saved JSON.
def csv_check(out,export):
 data=json.loads(export.read_text());run=data['runs'][-1];attempts={a['attempt_id']:a for a in run['attempts']}
 point_fields=json.loads((Q/'export-contract-v1.json').read_text())['point_fields']
 def want(key,section,r,e,m,p,kind,index=None):
  v=dict(schema_version='ch59.main.v1' if kind=='main' else 'ch59.time.v1',session_id=data['session_id'],run_id=run['run_id'],core=key,record_id=r['record_id'],slot=r['slot'],first_entry_id=r['first_id'],latest_entry_id=r['latest_id'],source_kind=m['source_kind'],model_schema=m['schema_id'],setting_name='frequency_MHz' if key=='A' else 'receiver_distance_m',setting_value=r['setting'],setting_unit='MHz' if key=='A' else 'm',prediction_id=p['attempt_id'],prediction_choice=p['raw'].get('choice'),prediction_reason=p['raw']['reason'],record_note=e['raw']['note'] if e else None,student_text=e['raw']['student_text'] if e else None,student_number=e['student_number'] if e else None,row_kind=kind,sample_id=None if index is None else r['record_id']+'-sample-'+str(index+1),sample_index=None if index is None else index+1,frequency_MHz=m['condition']['frequency_MHz'],amplitude_V_per_m=m['condition']['amplitude_V_per_m'])
  v.update({field:m[field] for field in point_fields});require(len(v)==52,'explicit mapping 52 fields');return v
 main=[];time_rows=[]
 for key in ['A','B']:
  sec=run['sections'][key];p=attempts[sec['prediction']['first_id']]
  for r in sec['records']:
   e=attempts[r['latest_id']];m=e['model'];main.append(want(key,sec,r,e,m,p,'main'))
   time_rows.extend(want(key,sec,r,e,x,p,'core_time',i) for i,x in enumerate(m['time_samples']))
  tr=sec['transfer'];m=tr['reference'];r=dict(record_id=tr['reveal_id'],slot=None,first_id=tr['first_id'],latest_id=tr['reveal_id'],setting=m['condition']['frequency_MHz'] if key=='A' else 6)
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
 zero_rows=[p for p in main+time_rows if p['core']=='B' and p['receiver_distance_m']==0]
 require(len(zero_rows)==6,'zero path main + five time samples')
 require(all(p['ideal_one_way_time_ns']==0 and p['ordinary_distance_time_ratio_m_per_s'] is None and p['ordinary_ratio_applicable'] is False and p['ordinary_ratio_reason']=='zero_path_zero_time_quotient_undefined' for p in zero_rows),'zero time and null quotient retained')
 require(any(p['probe_cosine_raw_minus_evaluated']!=0 for p in time_rows),'raw trig residual retained, not epsilon zeroed')
 require(len(audit)==4264,'82 rows x52 all4264 cells')
 return dict(our_score=None,main_cells=624,time_cells=3640,all_cells_compared=4264,model_rows_not_measurements=True,zero_path_rows=6,cells=audit)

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
  await page.expose_binding('__ch59Observe',lambda source,item:f.events.append(item));await page.add_init_script("("+OBS+")()")
  dump(out/'browser.json',{'name':args.browser,'version':browser.version,'headless':True,'executable':getattr(pw,args.browser).executable_path})
  try:
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch59/',wait_until='networkidle');await f.save('initial')
   await asyncio.gather(*f.response_tasks)
   require(all('error' not in x for x in f.responses),'HTTP document/script/style body readback')
   require(any(x['local_path']=='site/gaozhong-wuli/lib/ch59-ui.js' for x in f.responses),'actual UI response body bound')
   require(any(x['local_path']=='site/gaozhong-wuli/lib/ch59-lab.js' for x in f.responses),'actual kernel response body bound')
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
   await page.set_viewport_size({'width':390,'height':844});await f.shot('390-finish');geom=await page.evaluate('()=>({viewport:innerWidth,body:document.documentElement.scrollWidth,localScrolls:[...document.querySelectorAll(".ch59-scroll")].map(e=>({width:e.clientWidth,scroll:e.scrollWidth}))})');dump(out/'390-geometry.json',geom)
   require(geom['body']<=geom['viewport']+1,'390 no body horizontal overflow')
   # New run archive is not chapter completion, nor a reset of teacher preferences.
   await f.click('new-run');s=await f.save('new-run');require(s['beat_index']==0 and len(s['history'])==1 and not s['attempts'] and not s['score'],'new run archive/clear')
   require(s['observation_time_ns']==10,'new run observation reset');require(all(not any(x['gates'].values()) and x['prediction']['effective_seconds']==0 for x in s['sections'].values()),'new run no inherited eligibility')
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
