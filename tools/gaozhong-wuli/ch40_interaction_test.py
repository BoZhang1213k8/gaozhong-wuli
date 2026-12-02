"""Two actual student UI loops in each browser; static field/force records and raw reasoning, not apparatus data or teaching-effect evidence."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch40_csv_checks import expected,close,validate
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch40-interaction-pilot';O=Path(os.environ.get('CH40_TEST_OUT',str(M)));O.mkdir(parents=True,exist_ok=True)
def verify_dataset(d,z):
 for k,w in z.items():
  a=d[k]
  if w is None:assert a=='null',(k,a)
  elif type(w)is bool:assert a==str(w).lower(),(k,a,w)
  elif isinstance(w,str):assert a==w,(k,a,w)
  else:close(float(a),w)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(12000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch40/?review');await page.wait_for_function('typeof Ch40UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');assert len(ids)==26
 c=page.locator('#ui');counts=[];predictions={};snapshots=[];replay=[]
 async def seek(bid):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);await page.wait_for_function('id=>BEATS[P.i].id===id',arg=bid)
 async def blocked(target,want):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',target);assert await page.evaluate('BEATS[P.i].id')==want
 async def completed(bid):assert await page.evaluate('id=>!!Ch40UI.state.complete[id]',bid),bid
 await blocked('finish','a-predict');assert await c.locator('#ch40-export-csv').is_disabled()
 for prefix,mode,answers in [('a','probe',[-6e-6,6e-6]),('b','source',[-1e5,-.0003])]:
  values=[-4,-2,0,2,4,2];pred=prefix+'-predict';await seek(pred);assert await page.evaluate('!Ch40UI.state.view.g')
  await c.locator('#ch40-predict-save').click();assert not await page.evaluate('id=>!!Ch40UI.state.complete[id]',pred)
  await c.locator('#ch40-prediction').select_option('1');await c.locator('#ch40-predict-save').click();assert not await page.evaluate('id=>!!Ch40UI.state.complete[id]',pred)
  text='=1+1, "原判断"\n试探电荷加倍，场强也会加倍；先保留再核记录。'if prefix=='a'else'源电荷变负就使场强大小为负；先保留这个判断。'
  predictions[pred]=text;await c.locator('#ch40-predict-reason').fill(text);await c.locator('#ch40-predict-save').click();await completed(pred)
  await blocked('finish',prefix+'-fixed');await c.locator('#ch40-fixed-next').click();await completed(prefix+'-fixed');await blocked('finish',prefix+'-observe')
  control=c.locator('#ch40-control');assert await c.locator('#ch40-observe-next').is_disabled();assert await c.locator('input[type=range]').count()==1
  before=await page.evaluate('Ch40UI.state.trials.length');await c.locator('#ch40-run').click();await page.wait_for_timeout(250);await c.locator('#ch40-reset').click();await page.wait_for_timeout(2100);assert await page.evaluate('Ch40UI.state.trials.length')==before
  lock=c.locator('[data-role=locked]');await lock.check();assert await control.is_disabled();await lock.uncheck()
  for value in values:
   before=await page.evaluate('Ch40UI.state.trials.length');await control.fill(str(value));d=await page.evaluate('({...Ch40UI.state.view.g.dataset})');verify_dataset(d,expected(mode,value));await c.locator('#ch40-run').click();assert await control.is_disabled();await page.wait_for_timeout(250);assert await page.evaluate('Ch40UI.state.trials.length')==before;verify_dataset(await page.evaluate('({...Ch40UI.state.view.g.dataset})'),expected(mode,value))
   await page.wait_for_function('!Ch40UI.state.running');assert await page.evaluate('Ch40UI.state.trials.length')==before+1;snapshots.append({'mode':mode,'control':value,'dataset':d});await page.screenshot(path=str(O/f'{name}-{mode}-{value}.png'));await c.locator('#ch40-reset').click();await c.locator('#ch40-replay').click();assert await page.evaluate('Ch40UI.state.trials.length')==before+1
  assert await c.locator('[data-role=records] tr').count()==7
  baseline=await page.evaluate('({data:{...Ch40UI.state.view.g.dataset},csv:Ch40UI.exportCSV(),plots:[...Ch40UI.state.view.p.querySelectorAll("path[data-quantity]")].map(e=>e.getAttribute("d"))})')
  field=c.locator('#ch40-show-field-vectors');force=c.locator('#ch40-show-force-vectors');await field.uncheck();assert await page.locator('[data-ch40-vector=field]').last.is_hidden();assert await page.locator('[data-ch40-vector=force]').last.is_visible();await field.check();await force.uncheck();assert await page.locator('[data-ch40-vector=force]').last.is_hidden();assert await page.locator('[data-ch40-vector=field]').last.is_visible();await force.check()
  assert baseline==await page.evaluate('({data:{...Ch40UI.state.view.g.dataset},csv:Ch40UI.exportCSV(),plots:[...Ch40UI.state.view.p.querySelectorAll("path[data-quantity]")].map(e=>e.getAttribute("d"))})')
  await c.locator('#ch40-observe-next').click();await completed(prefix+'-observe')
  for q in[1,2]:
   bid=f'{prefix}-rebuild{q}';await blocked('finish',bid);assert text in await c.text_content();assert await page.evaluate('Ch40UI.state.view.model.control')==2;await c.locator('#ch40-rebuild-save').click();assert not await page.evaluate('id=>!!Ch40UI.state.complete[id]',bid)
   hide=c.locator('[data-role=hideExplanations]');await hide.check();assert await c.locator('[data-ch40-explanation]').first.is_hidden();await hide.uncheck();await c.locator('#ch40-rebuild-reason').fill('A五组显示场强2000不随试探电荷变，受力按q改变；q0时0/0未定义不能断言E0。B源Q控制该点Ex，Q0场力0但q非零时比值合法0。大小非负，分量正负表方向。');await c.locator('#ch40-rebuild-save').click();await completed(bid)
  await blocked('finish',prefix+'-transfer');await c.locator('#ch40-transfer-1').fill(str(answers[0]));await c.locator('#ch40-transfer-2').fill('99');await c.locator('#ch40-transfer-check').click();assert not await page.evaluate('id=>!!Ch40UI.state.complete[id]',prefix+'-transfer')
  await c.locator('#ch40-transfer-2').fill(str(answers[1]));await c.locator('#ch40-transfer-check').click();assert not await page.evaluate('id=>!!Ch40UI.state.complete[id]',prefix+'-transfer');await c.locator('#ch40-transfer-reason').fill('先统一nC/μC为C，给定右正，Fx=qEx带符号；E_abs非负，场由源和位置决定，负试探电荷受力反向。');await c.locator('#ch40-transfer-check').click();await completed(prefix+'-transfer')
  await blocked('finish',prefix+'-paper');await c.locator('#ch40-paper-next').click();await completed(prefix+'-paper')
 await seek('b-paper')
 async with page.expect_download()as dl:await c.locator('#ch40-paper-download').click()
 p=O/f'{name}-paper-tasks.txt';await(await dl.value).save_as(str(p));assert '10'in p.read_text()and'20'in p.read_text()and'下载/记录任务不代表已完成'in p.read_text()
 async with page.expect_download()as dl:await c.locator('#ch40-export-csv').click()
 p=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(p));rows=list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))));assert len(rows)==12
 for mode in['probe','source']:
  rr=[r for r in rows if r['mode']==mode];counts.append(validate(rr,mode,[-4,-2,0,2,4,2]));p=O/f'{name}-{mode}-raw.csv'
  with p.open('w',encoding='utf-8-sig',newline='')as f:w=csv.DictWriter(f,fieldnames=rr[0].keys());w.writeheader();w.writerows(rr)
  assert {k:v for k,v in rr[3].items()if k!='trial'}=={k:v for k,v in rr[5].items()if k!='trial'}
 async with page.expect_download()as dl:await c.locator('#ch40-export-log').click()
 p=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(p));log=json.loads(p.read_text());assert len(log['trials'])==12
 for k,v in predictions.items():assert log['learning'][k]['reason']==v
 for k in['a-paper','b-paper']:assert not log['learning'][k]['completionVerified']
 assert len([l for l in log['log']if l['action']=='transfer-attempt'])==6
 for bid in['intro','field','point','direction','superposition','methodcard','review','wrap']:
  await seek(bid);end=await page.evaluate('P.end')
  for t in[round(end*.55,2),round(end-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[ids.index(bid),t]);assert same,(bid,t);replay.append({'beat':bid,'t':t,'same':same})
 await seek('superposition')
 for key in['midpoint','components','lines']:
  await c.locator('#ch40-example-'+key).click();assert await page.evaluate('Ch40UI.state.trials.length')==12;await page.screenshot(path=str(O/f'{name}-example-{key}.png'));await c.locator('#ch40-example-back').click()
 data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch40.json').read_text())
 for b in data['beats']:
  if'question'not in b:continue
  await seek(b['id']);await lesson.wait_question(page,b['question']);assert '正确答案'not in await page.locator('#scene').text_content()
  if b['id']=='q1':await lesson.answer(page,lesson.step(b['question']),wrong=True)
  await lesson.answer(page,lesson.step(b['question']))
 await seek('final1')
 for q in data['practice']:
  await lesson.wait_question(page,q);assert await page.evaluate('!Ch40UI.state.view.p.isConnected')
  if q['id']=='p-3':
   assert await page.locator('[data-ch40-p3-condition]').is_visible();assert '1/4'not in await page.locator('[data-ch40-p3-condition]').text_content()
  await lesson.answer(page,lesson.step(q))
 await seek('finish');await page.locator('.card.fin').wait_for();await seek('a-predict');await c.locator('[data-role=teacher]').check();await seek('b-observe');await c.locator('[data-role=teacher]').uncheck();layouts=[]
 for w,h in[(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h]});await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'))
 assert not errors and not missing,(errors,missing);await browser.close();return{'browser':name,'passed':True,'csv_rows':12,'columns':24,'complete_trials':12,'original_questions':7,'modes':counts,'states':snapshots,'replay':replay,'layouts':layouts,'errors':errors,'missing':missing,'console':console,'scope':__doc__}
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch40-lab.js',R/'site/gaozhong-wuli/ch40/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS12 static rows/24 columns',flush=True)
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps({'source_hashes':hashes,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
