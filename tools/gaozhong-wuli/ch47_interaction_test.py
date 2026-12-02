"""Real student UI flows in Chromium/Firefox; no private state injection, fake clock, hidden-tab shim or product science API calls. Results do not certify teaching efficacy."""
import asyncio,csv,hashlib,io,json,math,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch47_science import COLUMNS,SEQUENCES
from ch47_csv_checks import validate
from ch47_geometry import CAPTURE,validate as geometry
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch47-interaction-pilot';O=Path(os.environ['CH47_TEST_OUT']);O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
 browser=await getattr(pw,name).launch();context=await browser.new_context(viewport={'width':1440,'height':900},accept_downloads=True);page=await context.new_page();page.set_default_timeout(15000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append(dict(type=m.type,text=m.text))if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch47/?review');await page.wait_for_function('typeof Ch47UI!=="undefined"');await page.locator('#cover').click();await page.bring_to_front();c=page.locator('#ch47-lab');predictions={};frames=[];pause_checks=[];native=[];layouts=[]
 async def seek(bid,play=False):await page.evaluate('a=>seek(BEATS.findIndex(b=>b.id===a[0]),a[1])',[bid,play])
 async def dump(label):
  async with page.expect_download()as dl:await c.locator('#ch47-json').click()
  p=O/f'{name}-{label}-session.json';await(await dl.value).save_as(str(p));return json.loads(p.read_text())
 async def count():return await c.locator('#ch47-replay-trial option').count()
 async def shot(label):await page.screenshot(path=str(O/f'{name}-{label}.png'))
 async def gate(i):await c.locator(f'[data-gate-nav="{i}"]').click()
 async def resume():
  if await c.locator('#ch47-resume').is_enabled():await c.locator('#ch47-resume').click()
 async def current():return await page.evaluate('BEATS[P.i].id')
 await seek('finish',True);assert await current()=='source','student navigation must stop at A';assert await c.is_visible();assert await c.locator('#ch47-predict').is_disabled();assert await c.locator('[data-graph]').count()==0
 async with page.expect_download()as dl:await c.locator('#ch47-csv').click()
 empty=O/f'{name}-empty.csv';await(await dl.value).save_as(str(empty));assert list(csv.reader(io.StringIO(empty.read_text(encoding='utf-8-sig'))))==[COLUMNS]
 for mode,bid,answer in [('capacity','source',(7200,2700)),('section','micro',(3,60))]:
  await seek('finish',True);assert await current()==bid
  reason='=1+1, "原判断"\n电流只要标着2 A就会一直流，容量表示电子库存。'if mode=='capacity'else'−1+1, "原判断"\n截面增大一定是电子更快，平均速度不变说明电场力为零。';predictions[mode]=reason
  await shot(mode+'-predict-blank');assert await c.locator('#ch47-predict').is_disabled();assert await c.locator('[data-graph]').count()==0
  await c.locator('#ch47-teacher').check();await gate(5);assert await c.locator('#ch47-transfer-submit').is_disabled();await gate(6);assert await c.locator('#ch47-paper-claim').is_disabled();assert await c.locator('#ch47-continue').is_disabled();await gate(0);await c.locator('#ch47-teacher').uncheck()
  await c.locator('#ch47-prediction-choice').select_option('proportional');await c.locator('#ch47-prediction-reason').fill(reason)
  before=await c.locator('#ch47-prediction-clock').inner_text();await c.locator('#ch47-help-button').click();await page.wait_for_timeout(550);helpclock=await c.locator('#ch47-prediction-clock').inner_text();await page.wait_for_timeout(550);assert await c.locator('#ch47-prediction-clock').inner_text()==helpclock;await c.locator('#ch47-help-close').click();assert await c.locator('#ch47-predict').is_disabled();await resume();await page.wait_for_function("!document.querySelector('#ch47-predict').disabled",timeout=40000);await c.locator('#ch47-predict').click();assert await c.locator('[data-gate="conditions"]').is_visible();assert await c.locator('[data-graph]').count()==0
  await c.locator('#ch47-conditions').check();await c.locator('#ch47-confirm').click();assert await c.locator('[data-gate="six-complete-trials"]').is_visible();assert not await c.locator('#ch47-conclusion').get_attribute('open')
  control=c.locator('#ch47-parameter');await control.fill('4');await c.locator('#ch47-lock').check();assert await control.is_disabled();await c.locator('#ch47-reset').click();assert await control.input_value()=='4'and await c.locator('#ch47-lock').is_checked();await c.locator('#ch47-lock').uncheck()
  # Native keyboard traverses all nine canonical controls; this is not a claim that all18 UI trials ran.
  await control.focus();await control.press('Home')
  for k in range(9):
   if k:await control.press('ArrowRight')
   assert float(await control.input_value())==k/2;assert await c.locator('[data-graph]').count()==0;native.append(dict(mode=mode,parameter=k/2,blank_before_run=True))
  # Every cancellation has a persistent incomplete JSON record, never a CSV completion.
  for action in ['cancel','reset','leave']:
   await control.fill('0');await c.locator('#ch47-run').click();await page.wait_for_timeout(180);assert await control.is_disabled()
   if action=='leave':await seek('definition',False);assert await c.count()==0;await seek(bid,True);control=c.locator('#ch47-parameter');await gate(2)
   else:await c.locator('#ch47-'+action).click()
   await page.wait_for_timeout(4300);assert await count()==0
  await resume()
  for j,value in enumerate(SEQUENCES[mode]):
   assert await count()==j;await control.fill(str(value));await c.locator('#ch47-run').click();assert await control.is_disabled();await page.wait_for_timeout(120);assert await count()==j
   if j==0:
    # Local help, player pause, and shared help all require explicit recovery.
    for action in ['help','player','player-help']:
     if action=='help':await c.locator('#ch47-help-button').click()
     elif action=='player':await page.locator('#bPlay').click()
     else:await page.locator('#bHelp').click()
     beforepause=await c.locator('#ch47-live-status').inner_text();await page.wait_for_timeout(700);assert await count()==j
     if action=='help':await c.locator('#ch47-help-close').click()
     elif action=='player':await page.locator('#bPlay').click()
     else:await page.keyboard.press('Escape')
     await page.wait_for_timeout(150);assert await c.locator('#ch47-resume').is_enabled();assert await count()==j;pause_checks.append(dict(mode=mode,trigger=action,explicit_recovery=True));await resume()
   await page.wait_for_function('n=>document.querySelector("#ch47-replay-trial").options.length===n',arg=j+1,timeout=16000);await shot(f'{mode}-trial-{j}');assert await count()==j+1
  assert await c.locator('[data-gate="reconstruct-one"]').is_visible();assert reason in await c.locator('[data-gate="reconstruct-one"]').text_content();await c.locator('#ch47-reconstruct').click();assert await c.locator('[data-gate="reconstruct-one"]').is_visible()
  rev1='证据一：0与1区分电压和电流、预算和电子库存；截面变大增加通过体积和载流子数，不必加快平均漂移。';rev2='证据二：截止前后I竖跳而Q连续；正截面平均电场力与碰撞力平衡，零截面微观量null而非零场。'
  await c.locator('#ch47-revision-one').fill(rev1);await c.locator('#ch47-reconstruct').click();assert rev1 in await c.locator('#ch47-previous-revision').inner_text();await c.locator('#ch47-reconstruct-two').click();assert await c.locator('[data-gate="reconstruct-two"]').is_visible();await c.locator('#ch47-revision-two').fill(rev2);await c.locator('#ch47-reconstruct-two').click()
  for one,two,why in [(answer[0],99,''),(answer[0],answer[1],''),(answer[0],answer[1],'由给定条件重新计算：容量预算Q=C-It；截面I=neS|v|，电流向右而电子均漂向左。')]:
   await c.locator('#ch47-transfer-one').fill(str(one));await c.locator('#ch47-transfer-two').fill(str(two));await c.locator('#ch47-transfer-reason').fill(why);await c.locator('#ch47-transfer-submit').click()
   if not why:assert await c.locator('[data-gate="transfer"]').is_visible()
  assert await c.locator('[data-gate="paper-claim"]').is_visible();await shot(mode+'-paper');assert await c.locator('#ch47-continue').is_disabled()
  async with context.expect_page()as new:await c.locator('#ch47-paper').click()
  paper=await new.value;await paper.wait_for_load_state();assert '纸笔'in await paper.locator('body').inner_text();await paper.screenshot(path=str(O/f'{name}-{mode}-paper-sheet.png'),full_page=True);await paper.close();await page.bring_to_front();await c.locator('#ch47-paper-claim').click();assert await c.locator('#ch47-continue').is_enabled();await resume()
  # Revisit preserves the first prediction and two distinct revisions without certification.
  await gate(0);assert await c.locator('#ch47-prediction-reason').input_value()==reason and await c.locator('#ch47-prediction-reason').is_disabled();await gate(3);assert rev1 in await c.locator('#ch47-revision-one-record').inner_text();await gate(4);assert rev2 in await c.locator('#ch47-revision-two-record').inner_text();await gate(2)
  ids=await c.locator('#ch47-replay-trial option').evaluate_all('(es)=>es.map(e=>e.value)');assert len(ids)==6
  for j,(id,value)in enumerate(zip(ids,SEQUENCES[mode])):
   await c.locator('#ch47-replay-trial').select_option(id);end=7200 if mode=='capacity'else 20;tt=[end*f for f in [0,.25,.5,.75,1]]
   if mode=='capacity'and value and 7200/value<=end:
    cut=7200/value;tt.extend([cut,math.nextafter(cut,-math.inf)]);after=math.nextafter(cut,math.inf)
    if after<=end:tt.append(after)
   for t in sorted(set(tt)):
    await c.locator('#ch47-replay-time').fill(await page.evaluate('t=>String(t)',t));assert float(await c.locator('#ch47-replay-time').input_value())==t;await c.locator('#ch47-replay').click();drawing=await page.evaluate(CAPTURE);
    with (O/f'{name}-native-captures.jsonl').open('a')as record:record.write(json.dumps(dict(mode=mode,parameter=value,t_s=t,drawing=drawing),ensure_ascii=False)+'\n')
    g=geometry(mode,value,t,drawing);frames.append(g);assert not g['layout_issues'],g['layout_issues']
    if t in[0,end/2,end]:await shot(f'{mode}-review-{j}-{t:g}')
   assert await count()==6
  before_invalid=await c.locator('#ch47-geometry').inner_html();status_before_invalid=await c.locator('#ch47-live-status').inner_text()
  for bad in ['', '-1', str((7200 if mode=='capacity'else 20)+1)]:
   await c.locator('#ch47-replay-time').fill(bad);await c.locator('#ch47-replay').click();assert await c.locator('#ch47-geometry').inner_html()==before_invalid;assert await c.locator('#ch47-live-status').inner_text()==status_before_invalid;assert await count()==6
  if mode=='section':
   for id,color,label in [('v','#d1741a','v̄x'),('electric','#c8402f','电场力'),('net',None,'平均合力'),('a',None,'平均 ax')]:
    await c.locator('#ch47-vector-'+id).uncheck();d=await page.evaluate(CAPTURE);assert not[r for r in d['texts']if r['text'].startswith(label)]
    if color:assert not[p for p in d['paths']if p.get('stroke')==color and not p.get('data-graph')]
    await c.locator('#ch47-vector-'+id).check()
   await shot('section-vectors-all');
  await c.locator('#ch47-conclusion summary').click();assert await c.locator('#ch47-conclusion').get_attribute('open')is not None;await shot(mode+'-conclusion');await c.locator('#ch47-conclusion summary').click()
  await gate(6);log=await dump(mode+'-complete');s=log['modes'][mode];assert s['prediction']['reason']==reason and s['prediction']['active_seconds']>=30 and len(s['revisions'])==2 and len(s['transfers'])==3 and [a['numericVerified']for a in s['transfers']]==[False,False,True]and s['paperClaims'][0]['completionVerified']is False
  if mode=='capacity':await c.locator('#ch47-continue').click()
 await c.locator('#ch47-summary').fill('@SUM(A1), 本次导出总结，不是试次当时总结');
 async with page.expect_download()as dl:await c.locator('#ch47-csv').click()
 raw=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(raw));counts=validate(raw,predictions);log=await dump('all');assert len([t for t in log['trials']if t['complete']is True])==12;assert len([t for t in log['trials']if t['complete']is False])==6;assert {t['cancel_reason']for t in log['trials']if not t['complete']}=={'cancel','reset','leave-beat'};assert log['causalVerified']is False and log['completionVerified']is False
 for mode in ['capacity','section']:
  for r in log['modes'][mode]['revisions']:assert r['causalVerified']is False
 await gate(2)
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(180);sw=await page.evaluate('document.documentElement.scrollWidth');assert sw<=w,(w,sw);boxes=await c.evaluate('n=>Object.fromEntries(["#ch47-geometry","#ch47-live-status","#ch47-conclusion","footer"].map(s=>{const r=n.querySelector(s).getBoundingClientRect();return [s,{top:r.top,bottom:r.bottom}]}))');assert boxes['#ch47-geometry']['bottom']<=boxes['footer']['top']and boxes['#ch47-live-status']['bottom']<=boxes['footer']['top'],boxes;await shot(f'layout-{w}x{h}');layouts.append(dict(width=w,height=h,document_width=sw,actual_device=False))
 await page.set_viewport_size(dict(width=1440,height=900));await seek('finish',False);assert await page.locator('.ch47-final').is_visible();assert not await page.locator('.card.fin').count();await page.wait_for_timeout(700);await shot('finish')
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch47.json').read_text())
 for b in lesson['beats']:
  if 'question'not in b:continue
  await seek(b['id']);await original.wait_question(page,b['question']);await page.wait_for_timeout(700);await shot(b['id']);await original.answer(page,original.step(b['question']))
 await seek('final1')
 for q in lesson['practice']:
  await original.wait_question(page,q);await page.wait_for_timeout(700);await shot(q['id']);await original.answer(page,original.step(q))
 replay=[];ids=await page.evaluate('BEATS.map(b=>b.id)')
 for bid in ids:
  if bid in['source','micro','q1','q2','final1','finish']:continue
  await seek(bid);end=await page.evaluate('P.end')
  for t in [round(end*.55,2),round(end-.3,2)]:assert await page.evaluate(original.ENV['SAME_FRAME'],[ids.index(bid),t]);replay.append(dict(beat=bid,t=t,same=True))
  await page.evaluate('()=>{P.t=P.end-.3;evalTo(P.t)}');await shot('media-late-'+bid)
 result=dict(browser=name,passed=True,complete_trials=12,incomplete_trials=6,gates=14,questions=7,csv=counts,geometry_states=len(frames),geometry_checks=sum(f['checks']for f in frames),visible_scalars=sum(f['visible_scalars']for f in frames),layout_issues=[dict(mode=f['mode'],parameter=f['parameter'],t_s=f['t_s'],issues=f['layout_issues'])for f in frames if f['layout_issues']],native_controls=native,pauses=pause_checks,layouts=layouts,replay=replay,errors=errors,missing=missing,console=console,scope=__doc__)
 (O/f'{name}-geometry-visible.json').write_text(json.dumps(frames,ensure_ascii=False,indent=2)+'\n');assert len(frames)==66 and len(native)==18;assert not errors and not missing,(errors,missing);await browser.close();return result
async def main():
 h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch47-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    result=await run(pw,name);results.append(result);(O/'interaction-results.json').write_text(json.dumps(dict(production_sha256=h,results=results),ensure_ascii=False,indent=2)+'\n');print(name,'UI PASS',result['geometry_states'],result['geometry_checks'],'layout observations',len(result['layout_issues']),flush=True)
  assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch47-lab.js').read_bytes()).hexdigest()
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps(dict(production_sha256=h,results=results,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
