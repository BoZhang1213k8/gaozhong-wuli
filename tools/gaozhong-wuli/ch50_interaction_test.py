"""Fresh Chromium/Firefox, actual student controls and downloads. No kernel calls, clock shim, guard override or learning-state injection."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch50_science import COLUMNS,SEQUENCES,VALUES,validate_csv,validate_source_csv
from ch50_geometry import CAPTURE,validate as geometry
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch50-interaction-pilot';O=Path(os.environ['CH50_TEST_OUT']);O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
 global ACTIVE_PAGE
 browser=await getattr(pw,name).launch();ctx=await browser.new_context(viewport={'width':1600,'height':1100},accept_downloads=True);p=await ctx.new_page();ACTIVE_PAGE=p;p.set_default_timeout(15000)
 errors=[];missing=[];warnings=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);p.on('console',lambda m:warnings.append(dict(type=m.type,text=m.text))if m.type in['warning','error']else None)
 await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch50/?review');await p.wait_for_function('typeof Ch50UI!=="undefined"');await p.locator('#cover').click();await p.bring_to_front()
 c=p.locator('#ch50-app');predictions={};frames=[];pauses=[]
 async def seek(bid,play=False):await p.evaluate('a=>seek(BEATS.findIndex(b=>b.id===a[0]),a[1])',[bid,play]);await p.wait_for_timeout(150)
 async def snap():return await p.evaluate('Ch50UI.snapshot()')
 async def download(selector,filename):
  async with p.expect_download()as d:await p.locator(selector).click()
  path=O/(name+'-'+filename);await(await d.value).save_as(str(path));return path
 async def shot(label):await p.screenshot(path=str(O/f'{name}-{label}.png'),full_page=True)
 async def resume():
  if not await p.evaluate('P.playing'):await p.locator('#bPlay').click()
  await p.locator('#ch50-resume').click()
 async def blank():assert not await p.locator('#ch50-geometry').count()
 async def count(mode):return sum(t['complete']and t['mode']==mode for t in(await snap())['trials'])
 await seek('finish',True);assert await p.evaluate('BEATS[P.i].id')=='series';await blank()
 empty=await download('#ch50-main-csv','empty.csv');assert list(csv.reader(io.StringIO(empty.read_text(encoding='utf-8-sig'))))==[COLUMNS]
 for mode in['series','parallel']:
  if mode=='parallel':await p.wait_for_function("BEATS[P.i].id==='parallel'",timeout=10000)
  await p.wait_for_function('m=>Ch50UI.snapshot().sections[m].mediaEnded',arg=mode,timeout=120000);await blank();await shot(mode+'-prediction')
  reason=('=1+1, "首次预测"\n电流经过电阻被逐段消耗，所以后面电流更小。'if mode=='series'else'−1+1, "首次预测"\n电源总电流固定，接第二支路会抢走原支路电流。');predictions[mode]=reason
  await p.locator('#ch50-predict-choice').select_option(index=1);await p.locator('#ch50-predict-reason').fill(reason);await p.locator('#ch50-predict-save').click();assert (await snap())['sections'][mode]['prediction']is None
  await resume();await p.wait_for_timeout(400)
  for action in['help','player','player-help']:
   if action=='help':await p.locator('#ch50-lab-help').click()
   elif action=='player':await p.locator('#bPlay').click()
   else:await p.locator('#bHelp').click()
   await p.wait_for_timeout(250);a=(await snap())['sections'][mode]['predictionSeconds'];await p.wait_for_timeout(650);b=(await snap())['sections'][mode]['predictionSeconds'];assert a==b,(action,a,b)
   if action=='help':await p.locator('#ch50-help-close').click()
   elif action=='player':await p.locator('#bPlay').click()
   else:await p.keyboard.press('Escape')
   await p.wait_for_timeout(300);assert(await snap())['sections'][mode]['predictionSeconds']==b;await resume();pauses.append(dict(mode=mode,action=action,explicit_recovery=True))
  await p.wait_for_function('m=>Ch50UI.snapshot().sections[m].predictionSeconds>=30',arg=mode,timeout=40000);await p.locator('#ch50-predict-save').click();await blank()
  await p.locator('#ch50-condition-save').click();assert not(await snap())['sections'][mode]['condition'];await p.locator('#ch50-condition-confirm').check();await p.locator('#ch50-condition-save').click()
  control=p.locator('#ch50-r2')
  for value in VALUES[mode]:await control.select_option(str(value));assert await count(mode)==0
  for action in['cancel','reset','leave']:
   await control.select_option(str(SEQUENCES[mode][0]));await resume();await p.locator('#ch50-trial-start').click();await p.wait_for_timeout(180);assert await control.is_disabled()
   if action=='leave':await seek('intro');await seek(mode,True)
   else:await p.locator('#ch50-trial-'+action).click()
   await p.wait_for_timeout(4300);assert await count(mode)==0
  for j,value in enumerate(SEQUENCES[mode]):
   await control.select_option(str(value));await resume();await p.locator('#ch50-trial-start').click();assert await control.is_disabled();await p.wait_for_timeout(100);assert await count(mode)==j
   if j==0:
    await p.locator('#ch50-lab-help').click();await p.wait_for_timeout(4500);assert await count(mode)==j;await p.locator('#ch50-help-close').click();await p.wait_for_timeout(300);assert await count(mode)==j;await resume()
   await p.wait_for_function('a=>Ch50UI.snapshot().trials.filter(t=>t.complete&&t.mode===a[0]).length===a[1]',arg=[mode,j+1],timeout=10000);await shot(mode+'-trial-'+str(j))
  rev1=('证据一：R₂=2和6两行原ID显示I0=I1=I2=I3，同一稳态没有电荷持续堆积，电流不逐段消耗。'if mode=='series'else'证据一：open/6/3三行原ID满足I0=I1+I2，节点总流增加，原支路2A不被固定总流分蛋糕。')
  rev2=('证据二：U1+U2=12V，P1+P2=UI，R2=0局部U2/P2为0但R1仍限流；功率和电压不等于电流消耗。'if mode=='series'else'证据二：有限正支路才严格小于各支阻。I1保持2A需固定U=12V与R1=6，理想源稳态；E12/r1反例中端压下降，不能推广全部电池。')
  await p.locator('#ch50-rebuild1-save').click();assert not(await snap())['sections'][mode]['rebuild1'];await p.locator('#ch50-rebuild1').fill(rev1);await p.locator('#ch50-rebuild1-save').click()
  await p.locator('#ch50-rebuild2').fill(rev1);await p.locator('#ch50-rebuild2-save').click();assert not(await snap())['sections'][mode]['rebuild2'];await p.locator('#ch50-rebuild2').fill(rev2);await p.locator('#ch50-rebuild2-save').click()
  a,b=(2,6)if mode=='series'else(1.5,4.5)
  for x,y,why in[(a,99,'先按原判断尝试。'),(0,b,'混淆真零的尝试。'),(a,b,''),(a,b,'新条件先画节点，再写守恒与欧姆定律，代入单位。')]:
   await p.locator('#ch50-transfer-first').fill(str(x));await p.locator('#ch50-transfer-second').fill(str(y));await p.locator('#ch50-transfer-reason').fill(why);await p.locator('#ch50-transfer-save').click()
   if x!=a or y!=b or not why:assert not(await snap())['sections'][mode]['transfer']
  await shot(mode+'-paper-claim')
  async with ctx.expect_page()as new:await p.locator('#ch50-paper-claim').click()
  paper=await new.value;await paper.wait_for_load_state();assert '纸笔'in await paper.locator('body').inner_text();await paper.screenshot(path=str(O/f'{name}-{mode}-paper.png'),full_page=True);await paper.close();await p.bring_to_front()
  data=await snap();s=data['sections'][mode];assert s['prediction']['reason']==reason and s['prediction']['effectiveSeconds']>=30 and len(s['transferAttempts'])==4 and not s['paper']['completed'];assert s['rebuild1']['text']==rev1 and s['rebuild2']['text']==rev2
  ids=[t['record_id']for t in data['trials']if t['mode']==mode and t['complete']]
  for j,(rid,value)in enumerate(zip(ids,SEQUENCES[mode])):
   await p.locator('#ch50-replay').select_option(rid);drawing=await p.evaluate(CAPTURE);g=geometry(mode,value,drawing);assert len(g['points'])==6
   frames.append(g)
   with(O/f'{name}-native-captures.jsonl').open('a')as f:f.write(json.dumps(dict(mode=mode,setting=value,drawing=drawing),ensure_ascii=False)+'\n')
   await shot(mode+'-replay-'+str(j))
  await p.locator('#ch50-equations summary').click();await shot(mode+'-equations');await p.locator('#ch50-equations summary').click()
  if mode=='parallel':
   await p.locator('#ch50-source-cases summary').click();source=await download('#ch50-source-csv','source.csv');validate_source_csv(source);await shot('source-counterexample')
  await p.locator('#ch50-continue').click()
 raw=await download('#ch50-main-csv','all-raw.csv');counts=validate_csv(raw,predictions);await p.locator('#ch50-latest-summary').fill('新总结不覆盖首次理由。');trace=await download('#ch50-trace-json','all-session.json');d=json.loads(trace.read_text());assert len(d['trials'])==18 and sum(t['complete']for t in d['trials'])==12;
 from datetime import datetime
 timing=[]
 for t in d['trials']:
  if t['complete']:
   wall=(datetime.fromisoformat(t['endedAt'].replace('Z','+00:00'))-datetime.fromisoformat(t['startedAt'].replace('Z','+00:00'))).total_seconds()
   assert wall>=3.999 and t['effectiveSeconds']>=4 and t['effectiveSeconds']<=wall+.005,(t['record_id'],wall,t['effectiveSeconds'])
   timing.append(dict(record_id=t['record_id'],wall_seconds=wall,effective_seconds=t['effectiveSeconds']))
 (O/f'{name}-trial-clock-audit.json').write_text(json.dumps(timing,indent=2)+'\n');assert all(t['reason']==predictions[t['mode']]for t in d['trials']);assert not d['causalVerified']and not d['completionVerified'];assert sum(sum(g)for g in d['gates'].values())==14
 lesson=json.loads((R/'books/gaozhong-wuli/curriculum23/ch50.json').read_text())
 for beat in lesson['beats']:
  if'question'not in beat:continue
  await seek(beat['id']);await original.wait_question(p,beat['question']);await p.wait_for_timeout(650);await shot(beat['id']);await original.answer(p,original.step(beat['question']))
 await seek('final1')
 for q in lesson['practice']:
  await original.wait_question(p,q);await p.wait_for_timeout(650);await shot(q['id']);await original.answer(p,original.step(q))
 for bid in['intro','compare','application','methodcard','review','wrap']:
  await seek(bid);await p.wait_for_timeout(400);await shot('media-'+bid)
  if bid=='methodcard':
   for kind in['series-open','parallel-short']:
    await p.locator('#ch50-boundary-select').select_option(kind);await p.locator('#ch50-boundary-confirm').click();assert not await p.locator('#ch50-boundary-reveal').is_visible();await p.locator('#ch50-boundary-condition').fill('理想稳态；断路非零压，理想源短路条件互相冲突，不做实物短路。');await p.locator('#ch50-boundary-confirm').click();assert await p.locator('#ch50-boundary-reveal').is_visible();await shot('boundary-'+kind)
  if bid=='application':
   assert await p.locator('#ch50-meter-voltmeter,#ch50-meter-ammeter').count()==2
   g=await p.locator('#ch50-am-g').evaluate('e=>({x:e.cx.baseVal.value,r:e.r.baseVal.value})');wire=await p.locator('#ch50-meter-ammeter line').evaluate_all('es=>es.map(e=>[e.x1.baseVal.value,e.y1.baseVal.value,e.x2.baseVal.value,e.y2.baseVal.value])');assert [250,140,g['x']-g['r'],140]in wire,('ammeter circle gap',g,wire)
   meter=await p.locator('#ch50-content').inner_text();assert '30/599'in meter and '2970'in meter and '3000'in meter
   (O/f'{name}-meter-native.html').write_text(await p.locator('#ch50-content').inner_html())
 await seek('finish');await shot('finish');assert not await p.locator('.card.fin').count()
 assert not errors and not missing,(errors,missing)
 result=dict(browser=name,passed=True,complete_trials=12,incomplete_trials=6,gates=14,questions=7,csv=counts,geometry_states=12,geometry_checks=sum(x['checks']for x in frames),pauses=pauses,errors=errors,missing=missing,warnings=warnings,scope=__doc__)
 (O/f'{name}-geometry-visible.json').write_text(json.dumps(frames,ensure_ascii=False,indent=2)+'\n');await browser.close();return result
async def main():
 h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch50-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    try:result=await run(pw,name)
    except Exception:
     (O/f'{name}-failure-dom.html').write_text(await ACTIVE_PAGE.content());await ACTIVE_PAGE.screenshot(path=str(O/f'{name}-failure.png'),full_page=True);raise
    results.append(result);(O/'interaction-results.json').write_text(json.dumps(dict(production_sha256=h,results=results),ensure_ascii=False,indent=2)+'\n');print(name,'student UI PASS',flush=True)
  assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch50-lab.js').read_bytes()).hexdigest()
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps(dict(production_sha256=h,results=results,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
