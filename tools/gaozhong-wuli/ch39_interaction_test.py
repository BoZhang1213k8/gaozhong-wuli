"""Two real student UI loops per browser; 12 static ideal settings, not apparatus data or causal learning-effect grading."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch39_csv_checks import validate,expected,close
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch39-interaction-pilot';O=Path(os.environ.get('CH39_TEST_OUT',str(M)));O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(12000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch39/?review');await page.wait_for_function('typeof Ch39UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');assert len(ids)==26
 c=page.locator('.ch39-control');counts=[];predictions={};snapshots=[];replay=[]
 async def seek(bid):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);await page.wait_for_function('id=>BEATS[P.i].id===id',arg=bid)
  if bid.startswith(('a-','b-')):await c.wait_for()
 async def blocked(target,want):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',target);assert await page.evaluate('BEATS[P.i].id')==want
 async def completed(bid):assert await page.evaluate('id=>!!Ch39UI.state.complete[id]',bid),bid
 await blocked('finish','a-predict');assert await c.locator('#ch39-export-csv').is_disabled()
 for prefix,mode,values,answers in [('a','distance',[40,60,80,120,160,80],[.4,.1]),('b','charge',[-4,-2,0,2,4,2],[.3,-.3])]:
  pred=prefix+'-predict';await seek(pred);assert await page.evaluate('!Ch39UI.state.view.g')
  await c.locator('#ch39-predict-save').click();assert not await page.evaluate('id=>!!Ch39UI.state.complete[id]',pred)
  await c.locator('select').select_option('1');await c.locator('#ch39-predict-save').click();assert not await page.evaluate('id=>!!Ch39UI.state.complete[id]',pred)
  text='=1+1, "原预测"\n我认为距离加倍力变一半，等记录检验。'if prefix=='a'else'右体电荷更大，所以右体受力更大；保留待检验。'
  predictions[pred]=text;await c.locator('textarea').fill(text);await c.locator('#ch39-predict-save').click();await completed(pred)
  await blocked('finish',prefix+'-fixed');assert '约2秒' in await c.inner_text();await c.locator('#ch39-fixed-next').click();await completed(prefix+'-fixed');await blocked('finish',prefix+'-observe')
  control=c.locator('#ch39-control');assert await c.locator('#ch39-observe-next').is_disabled();assert await c.locator('input[type=range]').count()==1
  before=await page.evaluate('Ch39UI.state.trials.length');await c.locator('#ch39-run').click();await page.wait_for_timeout(250);await c.locator('#ch39-reset').click();await page.wait_for_timeout(2100);assert await page.evaluate('Ch39UI.state.trials.length')==before
  lock=c.locator('[data-role=locked]');await lock.check();assert await control.is_disabled();await lock.uncheck()
  for value in values:
   before=await page.evaluate('Ch39UI.state.trials.length');await control.fill(str(value));d=await page.evaluate('({...Ch39UI.state.view.g.dataset})');z=expected(mode,value)
   for k,w in z.items():
    if k=='k_N_m2_C2':continue
    if isinstance(w,str):assert d[k]==w
    else:close(float(d[k]),w)
   await c.locator('#ch39-run').click();assert await control.is_disabled();await page.wait_for_timeout(250);assert await page.evaluate('Ch39UI.state.trials.length')==before
   assert await page.evaluate('JSON.stringify({...Ch39UI.state.view.g.dataset})')==json.dumps(d,separators=(',',':'),ensure_ascii=False)
   await page.wait_for_function('!Ch39UI.state.running');assert await page.evaluate('Ch39UI.state.trials.length')==before+1
   snapshots.append({'mode':mode,'control':value,'dataset':d});await page.screenshot(path=str(O/f'{name}-{mode}-{value}.png'));await c.locator('#ch39-reset').click();await c.locator('#ch39-replay').click();assert await page.evaluate('Ch39UI.state.trials.length')==before+1
  assert await c.locator('[data-role=records] tr').count()==7
  # Force display switch is presentation only; neither static data nor plot changes.
  show=c.locator('[data-role=showVectors]');before=await page.evaluate('({data:{...Ch39UI.state.view.g.dataset},csv:Ch39UI.exportCSV(),plot:[...Ch39UI.state.view.p.querySelectorAll("path[data-quantity]")].map(e=>e.getAttribute("d"))})');await show.uncheck();assert await page.locator('[data-role=force-1]').last.is_hidden();await show.check();after=await page.evaluate('({data:{...Ch39UI.state.view.g.dataset},csv:Ch39UI.exportCSV(),plot:[...Ch39UI.state.view.p.querySelectorAll("path[data-quantity]")].map(e=>e.getAttribute("d"))})');assert before==after
  await c.locator('#ch39-observe-next').click();await completed(prefix+'-observe')
  for q in [1,2]:
   bid=f'{prefix}-rebuild{q}';await blocked('finish',bid);assert text in await c.locator('.ch39-original').text_content();assert await page.evaluate('Ch39UI.state.view.model.control')==values[-1]
   await c.locator('#ch39-rebuild-save').click();assert not await page.evaluate('id=>!!Ch39UI.state.complete[id]',bid)
   hide=c.locator('[data-role=hideExplanations]');await hide.check();assert await c.locator('[data-ch39-explanation]').first.is_hidden();await hide.uncheck();await c.locator('textarea').fill('五组静态记录显示距离加倍力为四分之一，F·r²恒定；q₂跨零，大小非负但分量反向。两力等大反向，作用不同物体，夹具外力未画，不能当作同体平衡。');await c.locator('#ch39-rebuild-save').click();await completed(bid)
  await blocked('finish',prefix+'-transfer');inputs=c.locator('input[type=text]');await inputs.nth(0).fill(str(answers[0]));await inputs.nth(1).fill('99');await c.locator('#ch39-transfer-check').click();assert not await page.evaluate('id=>!!Ch39UI.state.complete[id]',prefix+'-transfer')
  await inputs.nth(1).fill(str(answers[1]));await c.locator('#ch39-transfer-check').click();assert not await page.evaluate('id=>!!Ch39UI.state.complete[id]',prefix+'-transfer');await c.locator('textarea').fill('先将μC化成C，代入中心距平方；异种相吸。两力作用于左右不同对象，静止需要未画出的夹具力平衡。');await c.locator('#ch39-transfer-check').click();await completed(prefix+'-transfer')
  await blocked('finish',prefix+'-paper');assert '同节'in await c.inner_text();await c.locator('#ch39-paper-next').click();await completed(prefix+'-paper')
 await seek('b-paper')
 async with page.expect_download()as dl:await c.locator('#ch39-paper-download').click()
 p=O/f'{name}-paper-tasks.txt';await(await dl.value).save_as(str(p));assert 'A（10分钟）'in p.read_text()and'B（10分钟）'in p.read_text()and'不代表完成'in p.read_text()
 async with page.expect_download()as dl:await c.locator('#ch39-export-csv').click()
 p=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(p));rows=list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))));assert len(rows)==12
 for mode,values in [('distance',[40,60,80,120,160,80]),('charge',[-4,-2,0,2,4,2])]:
  rr=[r for r in rows if r['mode']==mode];counts.append(validate(rr,mode,values));p=O/f'{name}-{mode}-raw.csv'
  with p.open('w',encoding='utf-8-sig',newline='')as f:w=csv.DictWriter(f,fieldnames=rr[0].keys());w.writeheader();w.writerows(rr)
  assert {k:v for k,v in rr[values.index(values[-1])].items()if k!='trial'}=={k:v for k,v in rr[-1].items()if k!='trial'}
 async with page.expect_download()as dl:await c.locator('#ch39-export-log').click()
 p=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(p));log=json.loads(p.read_text());assert len(log['trials'])==12
 for k,v in predictions.items():assert log['learning'][k]['reason']==v
 for k in['a-paper','b-paper']:assert log['learning'][k]['taskRecorded']and not log['learning'][k]['completionVerified']
 assert len([l for l in log['log']if l['action']=='transfer-attempt'])==6
 for bid in['intro','law','sphere','direction','ratio','methodcard','review','wrap']:
  await seek(bid);end=await page.evaluate('P.end')
  for t in[round(end*.55,2),round(end-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[ids.index(bid),t]);assert same,(bid,t);replay.append({'beat':bid,'t':t,'same':same})
 await seek('ratio')
 for key in['superposition','torsion','atom']:
  await c.locator('#ch39-example-'+key).click();await page.wait_for_timeout(80);assert await page.evaluate('Ch39UI.state.trials.length')==12;await page.screenshot(path=str(O/f'{name}-example-{key}.png'));await c.locator('#ch39-example-back').click()
 data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch39.json').read_text())
 for b in data['beats']:
  if 'question'not in b:continue
  await seek(b['id']);await lesson.wait_question(page,b['question']);left=await page.locator('#scene').text_content();assert '正确答案'not in left
  if b['id']=='q1':await lesson.answer(page,lesson.step(b['question']),wrong=True)
  await lesson.answer(page,lesson.step(b['question']))
 await seek('final1')
 for q in data['practice']:
  await lesson.wait_question(page,q);assert await page.evaluate('!Ch39UI.state.view.p.isConnected')
  if q['id']=='p-5':assert await page.locator('[data-ch39-p5-condition]').is_visible()
  await lesson.answer(page,lesson.step(q))
 await seek('finish');await page.locator('.card.fin').wait_for();await seek('a-predict');await c.locator('[data-role=teacher]').check();await seek('b-observe');await c.locator('[data-role=teacher]').uncheck()
 layouts=[]
 for w,h in[(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(150);box=await c.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'))
 assert not errors and not missing,(errors,missing);await browser.close();return{'browser':name,'passed':True,'csv_rows':12,'columns':24,'modes':counts,'complete_trials':12,'original_questions':7,'states':snapshots,'replay':replay,'layouts':layouts,'errors':errors,'missing':missing,'console':console,'scope':__doc__}
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch39-lab.js',R/'site/gaozhong-wuli/ch39/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS 12 static rows/24 columns',flush=True)
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps({'source_hashes':hashes,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
