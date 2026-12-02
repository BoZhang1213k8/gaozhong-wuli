"""Actual Chromium/Firefox student controls and downloads; no kernel calls, fake clock, hidden-tab shim or state injection."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch49_science import COLUMNS,SEQUENCES,VALUES
from ch49_csv_checks import validate,validate_curve
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch49-interaction-pilot';O=Path(os.environ['CH49_TEST_OUT']);O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
 global ACTIVE_PAGE
 browser=await getattr(pw,name).launch();context=await browser.new_context(viewport={'width':1440,'height':1000},accept_downloads=True);page=await context.new_page();ACTIVE_PAGE=page;page.set_default_timeout(15000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append(dict(type=m.type,text=m.text))if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch49/?review');await page.wait_for_function('typeof Ch49UI!=="undefined"');await page.locator('#cover').click();await page.bring_to_front();c=page.locator('#ch49-lab');predictions={};frames=[];pauses=[];native=[];layouts=[];boundaries=[];media_micro=None
 async def seek(bid,play=False):
  nonlocal media_micro
  await page.evaluate('a=>seek(BEATS.findIndex(b=>b.id===a[0]),a[1])',[bid,play])
  actual=await page.evaluate('BEATS[P.i].id')
  if play and actual=='micrometer'and media_micro is None:
   # Observe the original diagram while actually visible, before the lab hides the stage.
   await page.wait_for_function('P.audio&&P.audio.currentTime>P.audio.duration-.5',timeout=120000)
   from ch49_geometry import CAPTURE_MEDIA,validate_media
   md=await page.evaluate(CAPTURE_MEDIA,'micrometer');(O/f'{name}-micrometer-media-native.json').write_text(json.dumps(md,ensure_ascii=False,indent=2)+'\n');media_micro=validate_media('micrometer',md);await shot('micrometer-media-before-lab')
  if play and actual in['measureR','micrometer']:await page.locator('#ch49-lab').wait_for(timeout=120000)
 async def current():return await page.evaluate('BEATS[P.i].id')
 async def shot(label):await page.screenshot(path=str(O/f'{name}-{label}.png'))
 async def dump(label):
  async with page.expect_download()as dl:await c.locator('#ch49-json').click()
  p=O/f'{name}-{label}-session.json';await(await dl.value).save_as(str(p));return json.loads(p.read_text())
 async def count():return await c.locator('#ch49-replay-trial option').count()
 async def gate(i):await c.locator(f'[data-gate-nav="{i}"]').click()
 async def resume():
  if await c.locator('#ch49-resume').is_enabled():await c.locator('#ch49-resume').click()
 async def download(selector,dest):
  async with page.expect_download()as dl:await c.locator(selector).click()
  p=O/dest;await(await dl.value).save_as(str(p));return p
 async def blank():
  assert '先保留首次预测'in await c.locator('#ch49-geometry').text_content()
  # The SVG itself is mounted; only prediction text, never science primitives.
  assert not await c.locator('#ch49-geometry path,#ch49-geometry line,#ch49-geometry circle,#ch49-geometry rect').count()
 await seek('finish',True);assert await current()=='measureR';assert await c.locator('#ch49-predict').is_disabled();await blank()
 empty=await download('#ch49-csv',f'{name}-empty.csv');assert list(csv.reader(io.StringIO(empty.read_text(encoding='utf-8-sig'))))==[COLUMNS]
 for mode,bid in [('topology','measureR'),('zero','micrometer')]:
  
  if mode=='zero':await seek('finish',True)
  assert await current()==bid;reason=('=1+1, "首次预测"\n只要串A并V，示数相除就是真实丝电阻，两接法一定相同。'if mode=='topology'else'−1+1, "首次预测"\n三次取平均会消除共同零偏，直径与电阻率的百分比偏差相同。');predictions[mode]=reason
  await shot(mode+'-prediction');await blank();assert await c.locator('#ch49-predict').is_disabled()
  await c.locator('#ch49-teacher').check();await gate(5);assert await c.locator('#ch49-transfer-submit').is_disabled();await gate(6);assert await c.locator('#ch49-paper-claim').is_disabled();await gate(0);await c.locator('#ch49-teacher').uncheck()
  choice=c.locator('#ch49-prediction-choice');await choice.select_option(index=1);await c.locator('#ch49-prediction-reason').fill(reason)
  await c.locator('#ch49-help-button').click();await page.wait_for_timeout(500);frozen=await c.locator('#ch49-prediction-clock').inner_text();await page.wait_for_timeout(500);assert frozen==await c.locator('#ch49-prediction-clock').inner_text();await c.locator('#ch49-help-close').click();assert await c.locator('#ch49-predict').is_disabled();await resume();await page.wait_for_function("!document.querySelector('#ch49-predict').disabled",timeout=40000);await c.locator('#ch49-predict').click();await blank()
  await c.locator('#ch49-conditions').check();await c.locator('#ch49-confirm').click();assert await c.locator('[data-gate="six-complete-trials"]').is_visible()
  control=c.locator('#ch49-parameter');await control.select_option(str(VALUES[mode][-1]));await c.locator('#ch49-teacher').check();await c.locator('#ch49-lock').check();await c.locator('#ch49-teacher').uncheck();assert await control.is_disabled();await c.locator('#ch49-reset').click();assert await c.locator('#ch49-lock').is_checked();assert await control.input_value()==str(VALUES[mode][-1]);await c.locator('#ch49-teacher').check();await c.locator('#ch49-lock').uncheck();await c.locator('#ch49-teacher').uncheck();await resume()
  for value in VALUES[mode]:
   await control.select_option(str(value));assert await control.input_value()==str(value);assert await count()==0;native.append(dict(mode=mode,setting=value))
  for action in ['cancel','reset','leave']:
   await resume();await control.select_option(str(SEQUENCES[mode][0]));await c.locator('#ch49-run').click();await page.wait_for_timeout(180);assert await control.is_disabled()
   if action=='leave':await seek('intro');assert await c.count()==0;await seek(bid,True);control=c.locator('#ch49-parameter');await gate(2)
   else:await c.locator('#ch49-'+action).click()
   await page.wait_for_timeout(4300);assert await count()==0
  await resume()
  for j,value in enumerate(SEQUENCES[mode]):
   assert await count()==j;await control.select_option(str(value));await c.locator('#ch49-run').click();assert await control.is_disabled();await page.wait_for_timeout(100);assert await count()==j
   if j==0:
    for action in ['help','player','player-help']:
     if action=='help':await c.locator('#ch49-help-button').click()
     elif action=='player':await page.locator('#bPlay').click()
     else:await page.locator('#bHelp').click()
     await page.wait_for_timeout(650);assert await count()==j
     if action=='help':await c.locator('#ch49-help-close').click()
     elif action=='player':await page.locator('#bPlay').click()
     else:await page.keyboard.press('Escape')
     await page.wait_for_timeout(100);assert await c.locator('#ch49-resume').is_enabled();await resume();pauses.append(dict(mode=mode,trigger=action,explicit_recovery=True))
   await page.wait_for_function('n=>document.querySelector("#ch49-replay-trial").options.length===n',arg=j+1,timeout=16000);assert '演示中'not in await c.locator('#ch49-live-status').inner_text();await shot(f'{mode}-trial-{j}')
  assert await c.locator('[data-gate="reconstruct-one"]').is_visible();assert reason in await c.locator('#ch49-reason-history').text_content();await c.locator('#ch49-reconstruct').click();assert await c.locator('[data-gate="reconstruct-one"]').is_visible()
  rev1='证据一：先圈V两端节点与A所在支路，外接A含电压表电流，应从总示数扣分流；内接V包含A压降。'if mode=='topology'else'证据一：三次原始记录同有+.010mm零偏，平均不会消掉；采用的修正量改变的是推定直径，不是真丝。'
  rev2='证据二：两接法直接示数比一小一大，按支路关系校正才同为10Ω；无激励0/0不能给R0。'if mode=='topology'else'证据二：电阻率与校正直径平方成正比，不能照抄直径百分比；空夹面d0不是被测导线，rho未定义。'
  await c.locator('#ch49-revision-one').fill(rev1);await c.locator('#ch49-reconstruct').click();assert rev1 in await c.locator('#ch49-revision-one-record').inner_text();await c.locator('#ch49-reconstruct-two').click();assert await c.locator('[data-gate="reconstruct-two"]').is_visible();await c.locator('#ch49-revision-two').fill(rev2);await c.locator('#ch49-reconstruct-two').click()
  for rho,why in [(99,'先按原判断尝试计算。'),(0,'把未定义与真实0混淆的尝试。'),(2.512e-6,''),(2.512e-6,'用新条件先修正电表影响，求R，再统一d/L单位，用rho=Rπd²/(4L)。')]:
   await c.locator('#ch49-transfer-one').fill('10');await c.locator('#ch49-transfer-two').fill(str(rho));await c.locator('#ch49-transfer-reason').fill(why);await c.locator('#ch49-transfer-submit').click()
   if rho!=2.512e-6 or not why:assert await c.locator('[data-gate="transfer"]').is_visible()
  assert await c.locator('[data-gate="paper-claim"]').is_visible();await shot(mode+'-paper');assert await c.locator('#ch49-continue').is_disabled()
  async with context.expect_page()as new:await c.locator('#ch49-paper').click()
  paper=await new.value;await paper.wait_for_load_state();assert '纸笔'in await paper.locator('body').inner_text();await paper.screenshot(path=str(O/f'{name}-{mode}-paper-sheet.png'),full_page=True);await paper.close();await page.bring_to_front();await c.locator('#ch49-paper-claim').click();assert await c.locator('#ch49-continue').is_enabled();await resume()
  await gate(0);assert await c.locator('#ch49-prediction-reason').input_value()==reason and (not await c.locator('#ch49-prediction-reason').is_editable());await gate(3);assert rev1 in await c.locator('#ch49-revision-one-record').inner_text();await gate(4);assert rev2 in await c.locator('#ch49-revision-two-record').inner_text();await gate(2)
  ids=await c.locator('#ch49-replay-trial option').evaluate_all('(es)=>es.map(e=>e.value)');assert len(ids)==6
  for j,(trial_id,value)in enumerate(zip(ids,SEQUENCES[mode])):
   await c.locator('#ch49-replay-trial').select_option(trial_id);await c.locator('#ch49-replay').click()
   from ch49_geometry import CAPTURE,validate as geometry
   drawing=await page.evaluate(CAPTURE)
   with(O/f'{name}-native-captures.jsonl').open('a')as f:f.write(json.dumps(dict(mode=mode,setting=value,drawing=drawing),ensure_ascii=False)+'\n')
   g=geometry(mode,value,drawing);frames.append(g);assert not g['layout_issues'],g['layout_issues']
   if j in[0,1,2,5]:await shot(f'{mode}-review-{j}')
  await c.locator('#ch49-conclusion summary').click();assert await c.locator('#ch49-conclusion').get_attribute('open')is not None;await shot(mode+'-conclusion');await c.locator('#ch49-conclusion summary').click()
  await c.locator('#ch49-teacher').check();await c.locator('#ch49-teacher-tools summary').click();question='请引用'+mode+'两条记录和自己原理由解释系统偏差。';await c.locator('#ch49-teacher-question').fill(question);await c.locator('#ch49-teacher-question-add').click();assert question in await c.locator('#ch49-teacher-question-list').inner_text();await c.locator('#ch49-hide-conclusion').check();assert not await c.locator('#ch49-conclusion').is_visible();await c.locator('#ch49-hide-conclusion').uncheck();assert await c.locator('#ch49-conclusion').is_visible();assert '非全班平台'in await c.locator('#ch49-teacher-tools').inner_text();await shot(mode+'-teacher-tools');await c.locator('#ch49-teacher').uncheck()
  await gate(6);log=await dump(mode+'-complete');s=log['modes'][mode];assert s['prediction']['reason']==reason and s['prediction']['active_seconds']>=30 and len(s['revisions'])==2 and len(s['transfers'])==4 and[a['numericVerified']for a in s['transfers']]==[False,False,True,True]and[a['reasonPresent']for a in s['transfers']]==[True,True,False,True]and s['paperClaims'][0]['completionVerified']is False and len(s['teacherQuestions'])==1
  if mode=='topology':await c.locator('#ch49-continue').click()
 raw=await download('#ch49-csv',f'{name}-all-raw.csv');counts=validate(raw,predictions);log=await dump('all');assert len([t for t in log['trials']if t['complete']is True])==12 and len([t for t in log['trials']if t['complete']is False])==6;assert{t['cancel_reason']for t in log['trials']if not t['complete']}=={'cancel','reset','leave-beat'};assert not log['causalVerified']and not log['completionVerified']
 # The supplemental controls are observed only after complete trials, never counted as new trials.
 await gate(2);await c.locator('#ch49-processing summary').click();preset=await download('#ch49-preset-csv',f'{name}-preset-raw.csv');preset_check=validate_curve(preset)
 from ch49_geometry import CAPTURE_PRESET,CAPTURE_BOUNDARY,validate_preset,validate_boundary
 pd=await page.evaluate(CAPTURE_PRESET);(O/f'{name}-preset-native.json').write_text(json.dumps(pd,ensure_ascii=False,indent=2)+'\n');preset_geometry=validate_preset(pd);assert not preset_geometry['layout_issues'];await shot('independent-preset')
 await c.locator('#ch49-boundary summary').click()
 for kind in ['no-excitation','empty-jaws']:
  await c.locator('#ch49-boundary-kind').select_option(kind);await c.locator('#ch49-boundary-show').click();assert await c.locator('#ch49-boundary-raw').is_visible();await c.locator('#ch49-boundary-explain').click();assert 'null'not in await c.locator('#ch49-boundary-values').inner_text() and '未定义'not in await c.locator('#ch49-boundary-values').inner_text();await c.locator('#ch49-boundary-condition').fill('无激励时IA为0不能相除；空夹面不是样品，必须d_corr>0且有效L>0。');await c.locator('#ch49-boundary-explain').click();txt=await c.locator('#ch49-boundary-values').inner_text();assert 'null'in txt or'未定义'in txt;bd=await page.evaluate(CAPTURE_BOUNDARY);br=await c.locator('#ch49-boundary-raw').inner_text();(O/f'{name}-boundary-{kind}-native.json').write_text(json.dumps(dict(drawing=bd,raw=br,explanation=txt),ensure_ascii=False,indent=2)+'\n');boundaries.append(validate_boundary(kind,bd,br,txt));await shot('boundary-'+kind);assert await count()==6
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(200);sw=await page.evaluate('document.documentElement.scrollWidth');assert sw<=w,(w,sw);viewport=c.locator('#ch49-geometry').locator('..');dims=await viewport.evaluate('e=>({client:e.clientWidth,scroll:e.scrollWidth,svg:e.querySelector("svg").getBoundingClientRect().width})');assert dims['svg']>=780-.5;await viewport.evaluate('e=>{e.scrollLeft=e.scrollWidth}');await shot(f'layout-{w}x{h}');layouts.append(dict(width=w,height=h,root_width=sw,scientific_viewport=dims,actual_device=False))
 await page.set_viewport_size(dict(width=1440,height=1000));await seek('finish');assert await page.locator('.ch49-final').is_visible()and not await page.locator('.card.fin').count();await page.wait_for_timeout(700);await shot('finish')
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch49.json').read_text())
 for beat in lesson['beats']:
  if'question'not in beat:continue
  await seek(beat['id']);await original.wait_question(page,beat['question']);assert await page.locator('.ch49-question-condition').is_visible();await page.wait_for_timeout(650);await shot(beat['id']);await original.answer(page,original.step(beat['question']))
 await seek('final1')
 for q in lesson['practice']:
  await original.wait_question(page,q);assert await page.locator('.ch49-question-condition').is_visible();await page.wait_for_timeout(650);await shot(q['id']);await original.answer(page,original.step(q))
 replay=[];media_diagrams=[];ids=await page.evaluate('BEATS.map(b=>b.id)')
 for bid in ids:
  if bid in['measureR','micrometer','q1','q2','final1','finish']:continue
  await seek(bid);end=await page.evaluate('P.end')
  for t in[round(end*.55,2),round(end-.3,2)]:assert await page.evaluate(original.ENV['SAME_FRAME'],[ids.index(bid),t]);replay.append(dict(beat=bid,t=t,same=True))
  await page.evaluate('()=>{P.t=P.end-.3;evalTo(P.t)}');await shot('media-late-'+bid)
  if bid=='error':
   from ch49_geometry import CAPTURE_MEDIA,validate_media
   md=await page.evaluate(CAPTURE_MEDIA,bid);(O/f'{name}-vernier-media-native.json').write_text(json.dumps(md,ensure_ascii=False,indent=2)+'\n');media_diagrams.append(validate_media(bid,md))
 assert len(frames)==12 and len(native)==5 and not errors and not missing,(errors,missing)
 result=dict(browser=name,passed=True,complete_trials=12,incomplete_trials=6,gates=14,questions=7,csv=counts,preset=preset_check,preset_geometry=preset_geometry,boundaries=boundaries,geometry_states=len(frames),geometry_checks=sum(f['checks']for f in frames),visible_scalars=sum(f['visible_scalars']for f in frames),layout_issues=[],native_controls=native,pauses=pauses,layouts=layouts,replay=replay,media_diagrams=[media_micro]+media_diagrams,errors=errors,missing=missing,console=console,scope=__doc__)
 (O/f'{name}-geometry-visible.json').write_text(json.dumps(frames,ensure_ascii=False,indent=2)+'\n');await browser.close();return result
async def main():
 h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch49-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    try:result=await run(pw,name)
    except Exception:
     (O/f'{name}-failure-dom.html').write_text(await ACTIVE_PAGE.content())
     await ACTIVE_PAGE.screenshot(path=str(O/f'{name}-failure.png'))
     raise
    results.append(result);(O/'interaction-results.json').write_text(json.dumps(dict(production_sha256=h,results=results),ensure_ascii=False,indent=2)+'\n');print(name,'student UI PASS',result['geometry_states'],result['geometry_checks'],flush=True)
  assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch49-lab.js').read_bytes()).hexdigest()
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps(dict(production_sha256=h,results=results,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
