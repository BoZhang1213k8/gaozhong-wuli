"""Actual Chromium/Firefox student controls, real media/wall clock/downloads. Standard select_option for ordinary selects; native trusted calibration keys. No clock shim, teacher bypass or learning-state injection."""
import asyncio,csv,hashlib,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch51_science import SEQUENCES,validate_csv
from ch51_geometry import CAPTURE,validate as geometry
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch51-interaction-pilot';O=Path(os.environ['CH51_TEST_OUT'])
TESTMAP=json.loads((M/'ui-test-map.json').read_text())['selectors']
def sel(key):
 v=TESTMAP[key];return v['selector']if isinstance(v,dict)else v
async def run(pw,name):
 global ACTIVE
 b=await getattr(pw,name).launch();ctx=await b.new_context(viewport={'width':1600,'height':1100},accept_downloads=True);p=await ctx.new_page();ACTIVE=p;p.set_default_timeout(15000)
 errors=[];missing=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None)
 await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch51/?review');await p.wait_for_function('typeof Ch51UI!=="undefined"');await p.locator('#cover').click();await p.bring_to_front()
 async def snapshot():return await p.evaluate('Ch51UI.snapshot()')
 async def click(key):await p.locator(sel(key)).click()
 async def fill(key,value):await p.locator(sel(key)).fill(value)
 async def choose(key,value):
  e=p.locator(sel(key))
  if key!='cal_range':await e.select_option(str(value))
  elif name=='chromium':
   # macOS native selects do not implement the assumed Home/Down path here.
   # A real Unicode character event cycles matching × labels, with trusted change.
   cdp=await ctx.new_cdp_session(p)
   for _ in range(3):
    await e.focus();await cdp.send('Input.dispatchKeyEvent',{'type':'char','key':'×','text':'×'})
    if await e.input_value()==str(value):break
    await p.wait_for_timeout(1100)
   await cdp.detach()
  else:
   assert str(value)=='100';await e.focus();await e.press('End')
  assert await e.input_value()==str(value),(key,value)
 async def seek(beat,play=True):await p.evaluate('a=>seek(BEATS.findIndex(b=>b.id===a[0]),a[1])',[beat,play]);await p.wait_for_timeout(120)
 async def media():
  await p.wait_for_function('P.audio && P.audio.ended && Ch51UI.snapshot().media.proof',timeout=120000)
 async def shot(label):await p.screenshot(path=str(O/f'{name}-{label}.png'),full_page=True)
 async def resume():await click('resume');await p.bring_to_front()
 async def download(key,namepart):
  async with p.expect_download()as d:await click(key)
  q=await d.value;dest=O/f'{name}-{namepart}';await q.save_as(str(dest));assert dest.stat().st_size>0;return dest
 async def calibrate():
  if not await p.locator(sel('cal_range')).is_visible():await click('cal_open_card')
  # Re-selection in this generation requires a real native change, even if an old multiplier remains displayed.
  if (await snapshot())['calibration']['state']=='measuring':await click('cal_detach')
  current=await p.locator(sel('cal_range')).input_value()
  if current=='100':await p.locator('#ch51-cal-reselect').click()
  else:await choose('cal_range','100')
  await click('cal_short')
  z=p.locator(sel('cal_zero'));kind=await z.get_attribute('type')
  if kind=='range':
   await z.focus();await z.press('Home')
   for _ in range(11):await z.focus();await z.press('ArrowRight')
  else:
   await z.click();await z.press('ControlOrMeta+A');await z.press_sequentially('-4');await z.press('Tab')
  assert float(await z.input_value())==-4
  await click('cal_confirm');assert(await snapshot())['calibration']['token_id']
  await click('cal_open');await click('cal_use_core');await click('cal_close_card')
 async def count(core):return len((await snapshot())['sections'][core]['trials'])
 predictions={'A':'=1+1, "首次预测"\n针更靠右，所以实际电压一定更大。','B':'\t@SUM(1,2), "首次预测"\n<b id="ch51-not-a-node">电阻加倍，偏转就减半。</b>'};frames=[];pauses=[]
 await seek('finish');assert await p.evaluate('P.i')==1
 assert not await p.locator('#ch51-meter-dial').count()
 assert await p.locator(sel('main_csv')).is_disabled()
 for core in ['A','B']:
  beat='voltage'if core=='A'else'resistance'
  await seek(beat);await media();await shot(core+'-prediction')
  await choose('prediction_direction','right'if core=='A'else'left');await choose('prediction_secondary','yes');await fill('prediction_reason',predictions[core])
  if not await p.locator(sel('prediction_save')).is_disabled():await click('prediction_save')
  assert not(await snapshot())['sections'][core]['gates']['prediction']
  assert not await p.locator('#ch51-meter-dial').count()
  await resume()
  # Pause/help cases tested on real controls. The exact live timer field is supplied by the implementation map.
  timer_key='effective_seconds'
  def prediction_time(s):return s['sections'][core]['prediction'][timer_key]
  for action in ['player','help']:
   await p.wait_for_timeout(400)
   if action=='player':await p.locator('#bPlay').click()
   else:await p.locator('#bHelp').click()
   await p.wait_for_timeout(150);a=prediction_time(await snapshot());await p.wait_for_timeout(850);z=prediction_time(await snapshot());assert a==z,(core,action,a,z)
   if action=='player':await p.locator('#bPlay').click()
   else:await p.keyboard.press('Escape')
   await p.wait_for_timeout(200)
   if action=='help':assert prediction_time(await snapshot())==z
   await resume();pauses.append({'core':core,'action':action,'explicit_resume':True})
  await p.wait_for_function('a=>Ch51UI.snapshot().sections[a[0]].prediction[a[1]]>=30',arg=[core,timer_key],timeout=40000)
  assert(await snapshot())['sections'][core]['prediction']['reason']==predictions[core]
  await click('prediction_continue')
  if core=='B':await calibrate()
  if not await p.locator(sel('condition_confirm')).is_disabled():await click('condition_confirm')
  assert not(await snapshot())['sections'][core]['gates']['conditions']
  await p.locator(sel('condition_check')).check();await click('condition_confirm')
  assert(await snapshot())['sections'][core]['gates']['conditions']
  await choose('parameter',SEQUENCES[core][0]);await resume();await click('start');await p.wait_for_timeout(200);await click('cancel');assert await count(core)==0
  assert any(t['record_state']=='incomplete' and t['scope']=='core.'+core for t in(await snapshot())['trials'])
  if core=='B':await calibrate()
  for j,value in enumerate(SEQUENCES[core]):
   await choose('parameter',value);await resume();await click('start');assert await p.locator(sel('parameter')).is_disabled()
   await p.wait_for_timeout(100);assert await count(core)==j
   assert await p.locator(sel('manual_complete')).is_disabled()
   if j==0:
    await p.locator('#bHelp').click();await p.wait_for_timeout(4300);assert await count(core)==j
    await p.keyboard.press('Escape');await p.wait_for_timeout(200);assert await count(core)==j;await resume()
   await p.wait_for_function('c=>Ch51UI.snapshot().trials.some(t=>t.scope==="core."+c&&t.record_state==="active"&&t.observed_effective_s>=4)',arg=core,timeout=15000)
   if j==0:
    await choose('reading_status','unreliable');await fill('reading_note','针位靠近端点，无法可靠估读；不抄模型多位小数。')
   elif j==3:
    await choose('reading_status','reliable');await fill('reading_value','1.36'if core=='A'else'2000');await fill('reading_note','手工估读，独立于模型值。')
   else:await choose('reading_status','not-recorded')
   await click('manual_complete');assert await count(core)==j+1
   capture=await p.evaluate(CAPTURE)
   with(O/f'{name}-native-captures.jsonl').open('a')as f:f.write(json.dumps({'core':core,'slot':j+1,'capture':capture},ensure_ascii=False)+'\n')
   frames.append(geometry(core,j+1,capture,j+1))
   await shot(core+'-slot-'+str(j+1))
  s=(await snapshot())['sections'][core];ids=[t['attempt_id']for t in s['trials']]
  if not await p.locator(sel('reconstruction_1_save')).is_disabled():await click('reconstruction_1_save')
  assert not(await snapshot())['sections'][core]['gates']['reconstruction_1']
  await choose('reconstruction_1_id',ids[0]);await fill('reconstruction_1_reason','原判断只看针位。证据取第一条原ID，必须同时看量程/倍率与成立条件。');await click('reconstruction_1_save')
  options=await p.locator(sel('reconstruction_2_id')).locator('option').evaluate_all('es=>es.map(e=>e.value)')
  if ids[0]in options:
   await choose('reconstruction_2_id',ids[0]);await fill('reconstruction_2_reason','同一ID不能冒充第二条独立证据。')
   if not await p.locator(sel('reconstruction_2_save')).is_disabled():await click('reconstruction_2_save')
  assert not(await snapshot())['sections'][core]['gates']['reconstruction_2']
  await choose('reconstruction_2_id',ids[4]);await fill('reconstruction_2_reason','第二条证据改用另一原ID，画对应节点，列分流或内部电源回路方程并写适用条件。');await click('reconstruction_2_save')
  x,y=(600/551,60/551)if core=='A'else(.4,30)
  for first,second,reason in [('',str(y),'缺失数值尝试'),(str(x),'99','沿原判断先尝试'),('0',str(y),'混淆零值尝试'),(str(x),str(y),''),(str(x),str(y),'新条件先列方程，再写两个数值的单位；数值一致不证明我已理解。')]:
   await fill('transfer_1',first);await fill('transfer_2',second);await fill('transfer_reason',reason);await click('transfer_check')
   if not first or float(first)!=x or float(second)!=y or not reason:assert not(await snapshot())['sections'][core]['gates']['transfer']
  assert(await snapshot())['sections'][core]['gates']['transfer']
  pages=set(ctx.pages);await click('paper_receive');await p.wait_for_timeout(300)
  for q in set(ctx.pages)-pages:
   await q.wait_for_load_state();assert '纸笔'in await q.locator('body').inner_text();await q.screenshot(path=str(O/f'{name}-{core}-paper.png'),full_page=True);await q.close()
  await p.bring_to_front();s=(await snapshot())['sections'][core];assert len(s['transfer_attempts'])==5
  assert s['paper_received'] and s['gates']['paper']
  assert s['prediction']['reason']==predictions[core] and s['prediction']['effective_seconds']>=30
  await shot(core+'-all-seven');await click('continue')
 raw=await download('main_csv','main.csv');csv_info=validate_csv(raw,predictions)
 trace=await download('all_json','trace.json');data=json.loads(trace.read_text());assert data['gates']['count']==14 and all(data[k]is False for k in ['completed','causalVerified','completionVerified'])
 complete=[t for t in data['trials']if t['record_state']=='complete'];assert len(complete)==12
 for t in complete:assert 4<=t['observed_effective_s']<=t['wall_elapsed_s']+.01 and t['reason']==predictions[t['scope'][-1]]
 assert len({t['attempt_id']for t in data['trials']})==len(data['trials'])
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch51.json').read_text())
 for beat in lesson['beats']:
  if 'question'not in beat:continue
  await seek(beat['id']);await media();await original.wait_question(p,beat['question']);await shot(beat['id']);await original.answer(p,original.step(beat['question']))
 await seek('final1');await media()
 for q in lesson['practice']:
  await original.wait_question(p,q);await shot(q['id']);await original.answer(p,original.step(q))
 await seek('finish');await media();await shot('finish');assert not await p.locator('.card.fin').count()
 full_media=[]
 if os.environ.get('CH51_FULL_MEDIA')=='1':
  import time
  for index,beat in enumerate(await p.evaluate('BEATS.map(b=>b.id)')):
   await seek(beat);start=time.monotonic();observations=[];seen=set()
   while True:
    v=await p.evaluate('({index:P.i,gen:P.gen,src:P.audio&&P.audio.src,t:P.audio&&P.audio.currentTime,duration:P.audio&&P.audio.duration,ended:P.audio&&P.audio.ended,rate:P.audio&&P.audio.playbackRate,proof:Ch51UI.snapshot().media.proof})')
    assert v['index']==index and v['rate']==1
    observations.append({'wall_s':time.monotonic()-start,**v})
    for label,fraction in [('open',0),('mid',.5),('late',.92)]:
     if label not in seen and (fraction==0 or(v['duration']and v['t']>=v['duration']*fraction)):
      await shot('student-media-'+beat+'-'+label);seen.add(label)
    if v['ended'] and v['proof']:
     assert time.monotonic()-start>=v['duration']-.5;break
    assert time.monotonic()-start<120
    await p.wait_for_timeout(350)
   await shot('student-media-'+beat+'-end');full_media.append({'beat':beat,'samples':observations})
   (O/f'{name}-full-student-media.json').write_text(json.dumps(full_media,ensure_ascii=False,indent=2)+'\n')
  assert len(full_media)==12
 before=await snapshot();await click('new_run');after=await snapshot();assert after['run_id']!=before['run_id'] and after['attempt_seq']==before['attempt_seq']and len(after['trials'])==len(before['trials'])and after['gates']['count']==0
 assert not errors and not missing,(errors,missing)
 result={'browser':name,'complete_trials':12,'incomplete_trials':len(data['trials'])-12,'gates':14,'questions':7,'csv':csv_info,'geometry':frames,'pauses':pauses,'full_student_media_beats':len(full_media),'page_errors':errors,'missing':missing,'scope':__doc__};await b.close();return result
async def main():
 O.mkdir(parents=True,exist_ok=True);h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch51-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright()as pw:
  for name in ['chromium','firefox']:
   try:
    result=await run(pw,name);results.append(result);(O/'student-results.json').write_text(json.dumps({'production_js_sha256':h,'results':results},ensure_ascii=False,indent=2)+'\n');print(name,'student run completed',flush=True)
   except Exception:
    failure={'production_js_sha256':h,'results':results,'browser':name,'exception':traceback.format_exc()}
    (O/'failure.json').write_text(json.dumps(failure,ensure_ascii=False,indent=2)+'\n')
    if 'ACTIVE'in globals():
     try:
      (O/'failure-dom.html').write_text(await ACTIVE.content());await ACTIVE.screenshot(path=str(O/'failure.png'),full_page=True)
      (O/'failure-snapshot.json').write_text(json.dumps(await ACTIVE.evaluate('Ch51UI.snapshot()'),ensure_ascii=False,indent=2)+'\n')
     except Exception:
      (O/'failure-capture.txt').write_text(traceback.format_exc())
    raise
 assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch51-lab.js').read_bytes()).hexdigest()
if __name__=='__main__':asyncio.run(main())
