"""Main actual-browser ch52 finite student flow. Never grants gates or substitutes model output for UI evidence."""
from pathlib import Path
import asyncio,csv,hashlib,json,os,time,traceback,math
from playwright.async_api import async_playwright
import ch52_question_helpers as original
from ch52_csv_validation import validate_csv,SEQUENCES
from ch52_geometry import audit,audit_boundary
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch52-interaction-pilot'
O=Path(os.environ['CH52_OUTPUT']).resolve();NAME=os.environ.get('BROWSER','chromium')
MAP=json.loads((M/'ui-draft-001/implementation-map.json').read_text())
SELECT={k:v['selector']for k,v in MAP['selectors'].items()}
PRED={'A':'=1+1, "首次判断"\nR越大，公式里的R越大，所以一定更热。  ',
      'B':'\t@SUM(1,2), "首次判断"\n<b id="not-a-ch52-node">输入电能全是线圈热。</b>  '}
CAPTURE='''() => Object.fromEntries([...document.querySelectorAll('#ch52-science-svg *[id]')].map(e=>[e.id,{tag:e.tagName,attributes:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent,bbox:(()=>{try{let b=e.getBBox();return{x:b.x,y:b.y,width:b.width,height:b.height}}catch{return null}})(),ancestors:(()=>{let a=[],p=e.parentElement;while(p&&p.id!=='ch52-science-svg'){a.push({tag:p.tagName,id:p.id,transform:p.getAttribute('transform')});p=p.parentElement}return a})()}]))'''

async def run(pw):
 browser=await getattr(pw,NAME).launch(headless=True);ctx=await browser.new_context(viewport={'width':1600,'height':1000},accept_downloads=True)
 page=await ctx.new_page();errors=[];missing=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None)
 records=[];media_logs=[];clock_records=[]
 await page.add_init_script('''globalThis.__ch52NativeMediaEvidence=[];for(const type of ['play','playing','pause','timeupdate','ended','seeking','seeked','ratechange','error'])document.addEventListener(type,e=>{const a=e.target;if(a instanceof HTMLMediaElement)globalThis.__ch52NativeMediaEvidence.push({type, trusted:e.isTrusted,now_ms:performance.now(),src:a.currentSrc||a.src,time:a.currentTime,duration:Number.isFinite(a.duration)?a.duration:null,rate:a.playbackRate,ended:a.ended,paused:a.paused,generation:typeof P==='undefined'?null:P.gen});},true);''')
 async def snap():return await page.evaluate('Ch52UI.snapshot()')
 async def click(k):await page.locator(SELECT[k]).click()
 async def fill(k,v):await page.locator(SELECT[k]).fill(v)
 async def choose(k,v):
  control=page.locator(SELECT[k]);v=str(v)
  if k in ['preview_scope','preview_setting']:
   if await control.input_value()!=v:
    await control.focus();await page.keyboard.type(('A'if v=='core.A'else'B')if k=='preview_scope'else v);await page.keyboard.press('Tab')
   assert await control.input_value()==v
  else:await control.select_option(v)
 async def shot(label):await page.screenshot(path=str(O/(NAME+'-'+label+'.png')),full_page=True)
 async def resume():
  await page.bring_to_front();state=await snap()
  if state['suspension']['resume_required']:await click('resume')
  else:assert not state['suspension']['paused']
  assert not (await snap())['suspension']['resume_required']
 async def seek(beat):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),true)',beat)
  await page.wait_for_timeout(100)
 async def native_visit(beat):
  index=MAP['beat_order'].index(beat);await page.locator('#segs .seg').nth(index).click();await page.wait_for_timeout(100)
 async def media(expected):
  print('media',expected,flush=True);start=time.monotonic();samples=[];seen=set()
  while time.monotonic()-start<180:
   bundle=await page.evaluate('''()=>{const state=Ch52UI.snapshot(),a=P.audio;return {state,native:a?{src:a.currentSrc||a.src,t:a.currentTime,duration:Number.isFinite(a.duration)?a.duration:null,rate:a.playbackRate,ended:a.ended,paused:a.paused,generation:P.gen,now_ms:performance.now()}:null}}''');state=bundle['state'];native=bundle['native'];m=state['media'];assert state['beat_id']==expected,(expected,state['beat_id']);assert native and native['rate']==1
   assert native['generation']==m['generation'] and abs(native['t']-m['current_time_s'])<.1
   samples.append({'wall_since_wait_s':time.monotonic()-start,'media':m,'native':native})
   t=m.get('current_time_s');duration=m.get('duration_s');
   fraction=(t/duration)if isinstance(t,(int,float))and isinstance(duration,(int,float))and duration>0 else 0
   for label,threshold in [('open',0),('mid',.5),('late',.9)]:
    if fraction>=threshold and label not in seen:await shot('media-'+expected+'-g'+str(m['generation'])+'-'+label);seen.add(label)
   if m['proof'] and m['ended']:
    assert native['ended'] and native['duration'] and native['t']>=native['duration']-.05
    detail=m['proof_detail'];assert detail['from_start'] and detail['ended_event_trusted'] and not detail['seek_invalidated'] and not detail['rate_invalidated'] and detail['error_code']is None
    events=await page.evaluate('globalThis.__ch52NativeMediaEvidence');matching=[e for e in events if e['generation']==native['generation'] and e['src']==native['src']]
    assert any(e['type']=='ended'and e['trusted']and e['ended'] for e in matching)
    assert all(e['rate']==1 for e in matching),'Natural playback changed native rate'
    await shot('media-'+expected+'-g'+str(m['generation'])+'-end');break
   await page.wait_for_timeout(350)
  else:raise AssertionError('No actual ended/proof for '+expected)
  assert samples[-1]['media']['playback_rate']==1
  media_logs.append({'beat':expected,'samples':samples,'real_wait_s':time.monotonic()-start,'ended':True,'native_events':matching})
 async def download(key,filename):
  async with page.expect_download()as wait:await click(key)
  item=await wait.value;dest=O/(NAME+'-'+filename);await item.save_as(str(dest));assert dest.stat().st_size;return dest
 async def pause_probe(core,kind):
  if kind=='help':await page.locator('#bHelp').click()
  elif kind=='player':await page.locator('#bPlay').click()
  else:await click('pause')
  await page.wait_for_timeout(150);before=await snap();await page.wait_for_timeout(1000);after=await snap()
  assert before['sections'][core]['prediction']['effective_seconds']==after['sections'][core]['prediction']['effective_seconds']
  def active(s):return next((t for t in s['sections'][core]['trials']if t['state']=='active'),None)
  a,b=active(before),active(after)
  if a:
   assert a['t_s']==b['t_s']and a['observed_effective_s']==b['observed_effective_s']and a['samples']==b['samples']
  if kind=='help':await page.keyboard.press('Escape')
  # A second bPlay click is itself an explicit resume; do not mistake it for closing a modal.
  await page.wait_for_timeout(250);later=await snap()
  assert after['sections'][core]['prediction']['effective_seconds']==later['sections'][core]['prediction']['effective_seconds']
  if a:assert active(later)['t_s']==b['t_s']and active(later)['observed_effective_s']==b['observed_effective_s']
  records.append({'pause':kind,'core':core,'before':before,'after':after,'closed_before_explicit_resume':later});await resume()
 try:
  await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch52/?review');await page.wait_for_function('typeof Ch52UI!=="undefined"');await page.locator('#cover').click();await page.bring_to_front()
  await media('intro');await click('beat_continue');await media('work')
  await seek('finish');assert(await snap())['beat_id']=='work';await media('work')
  assert not await page.locator('#ch52-science-results').count()
  for core in ['A','B']:
   if core=='B':
    for beat in ['heat','q1','q2']:
     await media(beat)
     if beat in ['q1','q2']:
      lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch52.json').read_text());q=next(b['question']for b in lesson['beats']if b['id']==beat)
      await original.wait_question(page,q);await shot(beat+'-question');await original.answer(page,original.step(q))
     else:await click('beat_continue')
    await media('efficiency')
   await choose('prediction_choice','increase'if core=='A'else'all-heat');await fill('prediction_reason',PRED[core]);assert not(await snap())['sections'][core]['gates']['prediction'];assert not await page.locator('#ch52-science-results').count()
   await resume();prediction_start=time.monotonic();prediction_initial=(await snap())['sections'][core]['prediction']['effective_seconds'];await pause_probe(core,'help');await pause_probe(core,'player')
   await page.wait_for_function('c=>Ch52UI.snapshot().sections[c].prediction.effective_seconds>=30',arg=core,timeout=45000)
   prediction_end=time.monotonic();prediction_value=(await snap())['sections'][core]['prediction']['effective_seconds'];assert prediction_value-prediction_initial<=prediction_end-prediction_start+.01
   clock_records.append({'core':core,'phase':'prediction','initial':prediction_initial,'final':prediction_value,'actual_wall_s':prediction_end-prediction_start})
   await click('prediction_save');s=(await snap())['sections'][core];assert s['prediction']['first']['reason']==PRED[core]and s['gates']['prediction']
   assert not s['gates']['conditions'];await page.locator(SELECT['conditions_check']).check();await click('conditions_confirm')
   await choose('setting',SEQUENCES[core][0]);await resume();await click('teacher_open');await page.locator(SELECT['teacher_lock']).check();await click('teacher_close');await resume();assert (await snap())['teacher']['parameter_locked'] and await page.locator(SELECT['setting']).is_disabled()
   await click('teacher_open');await page.locator(SELECT['teacher_lock']).uncheck();await click('teacher_close');await resume();assert not await page.locator(SELECT['setting']).is_disabled()
   await click('trial_start');await page.wait_for_timeout(250);await click('trial_cancel')
   s=(await snap())['sections'][core];assert s['complete_count']==0 and any(t['state']=='incomplete'and t['completed_slot']is None for t in s['trials'])
   for slot,value in enumerate(SEQUENCES[core],1):
    print('trial',core,slot,value,flush=True)
    await choose('setting',value);await resume();trusted_start=time.monotonic();await click('trial_start');assert await page.locator(SELECT['setting']).is_disabled()
    await page.wait_for_timeout(180);s=(await snap())['sections'][core];t=next(t for t in s['trials']if t['state']=='active');assert len(t['samples'])<int(t['T_s']*10)+1
    early_wall=time.monotonic()-trusted_start;assert 0<=t['t_s']<=t['observed_effective_s']<=early_wall+.01
    assert all(sample['t_s']<=t['t_s']+1e-12 and sample['sample_index']==i and abs(sample['t_s']-i/10)<1e-12 for i,sample in enumerate(t['samples']))
    clock_records.append({'core':core,'slot':slot,'phase':'early','real_wall_s':early_wall,'trial':t})
    assert await page.locator(SELECT['trial_complete']).is_disabled()
    if slot==1:await pause_probe(core,'help')
    if core=='B'and slot==1:
     await page.wait_for_function('Ch52UI.snapshot().sections.B.trials.some(t=>t.state==="active"&&t.reached_endpoint)',timeout=12000)
     a=next(t for t in(await snap())['sections']['B']['trials']if t['state']=='active');await page.wait_for_timeout(600);b=next(t for t in(await snap())['sections']['B']['trials']if t['state']=='active');assert a['model']==b['model']and a['samples']==b['samples']and b['observed_effective_s']>a['observed_effective_s']
    await page.wait_for_function('c=>Ch52UI.snapshot().sections[c].trials.some(t=>t.state==="active"&&t.can_complete)',arg=core,timeout=16000)
    before_complete=await snap();active=next(t for t in before_complete['sections'][core]['trials']if t['state']=='active');real_wall=time.monotonic()-trusted_start
    assert active['observed_effective_s']<=real_wall+.01 and active['t_s']==active['T_s']
    clock_records.append({'core':core,'slot':slot,'phase':'endpoint','real_wall_s':real_wall,'trial':active})
    await click('trial_complete');s=(await snap())['sections'][core];assert s['complete_count']==slot
    native=await page.evaluate(CAPTURE);geometry=audit(native,core,value,5 if core=='A'else value);records.append({'core':core,'slot':slot,'state':await snap(),'native':native,'geometry':geometry});await shot(core+'-slot-'+str(slot))
   ids=(await snap())['sections'][core]['completed_attempt_ids'];assert len(set(ids))==6
   await choose('reconstruction_1_reference',ids[0]);await fill('reconstruction_1_reason','保留原误判，用第一个完整原ID检查固定条件、单位与证据。');await click('reconstruction_1_save')
   options=await page.locator(SELECT['reconstruction_2_reference']).locator('option').evaluate_all('es=>es.map(e=>e.value)')
   if ids[0]in options:
    await choose('reconstruction_2_reference',ids[0]);await fill('reconstruction_2_reason','同一个原ID不应被当成两份证据。');await click('reconstruction_2_save');assert not(await snap())['sections'][core]['gates']['reconstruction_2']
   await choose('reconstruction_2_reference',ids[4]);await fill('reconstruction_2_reason','用另一完整ID比较，仅在所列电源/稳态/损耗条件下解释；新条件需要重新列式。');await click('reconstruction_2_save')
   x,y=(2,48)if core=='A'else(8,32)
   for first,second,reason in [('',str(y),'缺数值'),(str(x),'99','先按原预期算'),('0',str(y),'试零值'),(str(x),str(y),''),(str(x),str(y),'先列条件和方程，再给两个有单位的数；数值一致不代表理解已认证。')]:
    await fill('transfer_one',first);await fill('transfer_two',second);await fill('transfer_reason',reason);await click('transfer_submit')
    assert(await snap())['sections'][core]['gates']['transfer']==bool(first and float(first)==x and float(second)==y and reason)
   await click('paper_receive');s=(await snap())['sections'][core];assert s['paper']=={'received':True,'completed':False,'planned_minutes':10};assert s['gate_count']==7 and len(s['transfer']['attempts'])==5
   await shot(core+'-seven-process-conditions')
   visible_baseline=await snap();await click('teacher_open');await page.locator(SELECT['teacher_hide']).check()
   assert await page.locator('#ch52-values-hidden').count()==1 and not await page.locator('#ch52-science-results').count()
   energy_cells=await page.locator('#ch52-trial-table tbody tr').evaluate_all('rows=>rows.map(r=>[...r.cells].slice(6).map(c=>c.textContent))');assert len(energy_cells)==7 and all(values==['已隐藏']*3 for values in energy_cells)
   assert (await snap())['sections']==visible_baseline['sections'];await shot(core+'-existing-rows-hidden');await page.locator(SELECT['teacher_hide']).uncheck();await click('teacher_close');closed=await snap();assert closed['suspension']['resume_required'];await page.wait_for_timeout(250);assert (await snap())['sections']==visible_baseline['sections'];await resume()
   await page.set_viewport_size({'width':390,'height':844});await shot(core+'-narrow');await page.set_viewport_size({'width':1600,'height':1000});await click('core_continue')
  raw=await download('export_csv','main.csv');csv_context=await snap();csv_trials=csv_context['sections']['A']['trials']+csv_context['sections']['B']['trials'];csv_result=validate_csv(raw,PRED,csv_trials,'trial-final')
  for beat in ['motor','methodcard','review','wrap']:
   await media(beat);await click('beat_continue')
  await media('final1');lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch52.json').read_text())
  for q in lesson['practice']:
   await original.wait_question(page,q);await shot(q['id']+'-question');await original.answer(page,original.step(q))
  await media('finish');assert not(await snap())['boundary']['display_model'];await shot('finish')
  # Teacher checks deliberately follow actual complete rows AND all original answers.
  await native_visit('motor');await media('motor');baseline=await snap();assert baseline['sections']['A']['complete_count']==baseline['sections']['B']['complete_count']==6
  expected_question_ids={b['question']['id']for b in lesson['beats']if 'question'in b}|{q['id']for q in lesson['practice']};assert set(baseline['score'])==expected_question_ids,(baseline['score'],expected_question_ids)
  await click('teacher_open');await page.locator(SELECT['teacher_lock']).check();await page.locator(SELECT['teacher_hide']).check()
  chain='\t@问题链, "原文"\n你固定了谁？哪两条原ID支持解释？  '
  await fill('teacher_chain',chain);await click('teacher_chain_save');assert (await snap())['teacher']['question_chain']==chain;assert await page.locator(SELECT['teacher_chain']).input_value()==chain;await page.locator(SELECT['preview_toggle']).check();assert await page.locator('#ch52-values-hidden').count()==1;assert not await page.locator('#ch52-science-results').count();await shot('teacher-hidden');await page.locator(SELECT['teacher_hide']).uncheck()
  expected_locked=json.loads(json.dumps(baseline['sections']));
  for section in expected_locked.values():section['setting']['locked']=True
  assert (await snap())['sections']==expected_locked
  preview=[]
  for scope in ['core.A','core.B']:
   await choose('preview_scope',scope)
   if scope in ['core.A','core.B']:await choose('preview_setting','24'if scope=='core.A'else'5')
   await page.wait_for_timeout(200);state=await snap()
   assert state['sections']==expected_locked and state['score']==baseline['score']and state['attempt_seq']==baseline['attempt_seq']
   assert state['teacher']['preview']['enabled']and state['teacher']['preview']['scope']==scope
   preview.append({'scope':scope,'state':state,'native':await page.evaluate(CAPTURE)});await shot('teacher-'+scope.replace('.','-'))
  await page.locator(SELECT['preview_toggle']).uncheck();await page.locator(SELECT['teacher_hide']).uncheck();await page.locator(SELECT['teacher_lock']).uncheck();await click('teacher_close')
  after=await snap();assert after['sections']==baseline['sections']and after['score']==baseline['score'];await resume()
  boundaries=[]
  for scope in ['boundary.open','boundary.stalled','boundary.ideal_short']:
   await choose('boundary_scope',scope);await fill('boundary_reason','');await click('boundary_submit');assert not(await snap())['boundary']['display_model']
   await fill('boundary_reason','先保留原想法：输入都当线圈热；现在单列条件与未建模项。\n'+scope+'  ');await click('boundary_submit')
   state=await snap();model=state['boundary']['display_model'];assert model['scope']==scope
   if scope=='boundary.open':assert model['I_A']==model['W_J']==model['Q_J']==0 and model['R_ohm']is None
   elif scope=='boundary.stalled':assert model['I_A']==6 and model['Pin_W']==72 and model['Q_J']==360 and model['energy_axis_max_J']==360
   else:assert model['validity']=='unsupported'and all(model[k]is None for k in ['I_A','W_J','Q_J','Emechanical_J','energy_axis_max_J'])
   native=await page.evaluate(CAPTURE);boundary_geometry=audit_boundary(native,scope);boundaries.append({'scope':scope,'state':state,'native':native,'geometry':boundary_geometry});await shot(scope.replace('.','-'));await click('boundary_clear')
  await native_visit('finish');await media('finish');assert not(await snap())['boundary']['display_model']
  after_preview_raw=await download('export_csv','main-after-teacher.csv');assert after_preview_raw.read_bytes()==raw.read_bytes()
  trace=await download('export_json','records.json');data=json.loads(trace.read_text());assert data['causalVerified']is False and data['completionVerified']is False
  before_reset=await snap();await click('new_run');reset=await snap();assert reset['run_id']!=before_reset['run_id']and reset['attempt_seq']==before_reset['attempt_seq']and reset['history']
  assert reset['sections']['A']['complete_count']==reset['sections']['B']['complete_count']==0

  assert not errors and not missing,(errors,missing)
  result={'passed_finite_main_flow':True,'browser':NAME,'CSV':csv_result,'media_proofs_actual':media_logs,'errors':errors,'missing':missing,'snapshot':await snap(),'native_records':records,'independent_wall_clock_records':clock_records,'teacher_existing_rows_and_score_isolation':preview,'independent_boundaries':boundaries,'reset_after_complete_run':{'before':before_reset,'after':reset},'remaining_limits':'teacher boundary-preview selectors not exercised after finite native Mac-headless selection probes; active reset/leave, true OS hidden/blur and all input combinations not covered by this flow','scope':__doc__}
  (O/(NAME+'-result.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');return result
 except BaseException:
  (O/(NAME+'-failure.txt')).write_text(traceback.format_exc())
  try:await shot('failure');(O/(NAME+'-failure-state.json')).write_text(json.dumps(await snap(),ensure_ascii=False,indent=2)+'\n')
  except BaseException as diagnostic:(O/(NAME+'-failure-capture-error.txt')).write_text(repr(diagnostic))
  raise
 finally:
  (O/(NAME+'-media-partial.json')).write_text(json.dumps(media_logs,ensure_ascii=False,indent=2)+'\n');(O/(NAME+'-clock-partial.json')).write_text(json.dumps(clock_records,ensure_ascii=False,indent=2)+'\n');(O/(NAME+'-partial-native.json')).write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n');await ctx.close();await browser.close()

async def main():
 O.mkdir(parents=True,exist_ok=False)
 async with async_playwright()as pw:result=await run(pw)
 print(json.dumps({'browser':NAME,'rows':result['CSV']['rows'],'columns':result['CSV']['columns'],'passed_finite_main_flow':True},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
