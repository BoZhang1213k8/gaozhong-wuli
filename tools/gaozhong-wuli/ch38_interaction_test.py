"""Two actual student learning loops in each browser; deterministic records are not laboratory measurements or teacher causal grading."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch38_csv_checks import validate,expected,close
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch38-interaction-pilot';OUT=Path(os.environ.get('CH38_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True);BASE='http://127.0.0.1:8765/gaozhong-wuli/ch38/'
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(12000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in['warning','error']else None)
 await page.goto(BASE+'?review');await page.wait_for_function('typeof Ch38UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');assert len(ids)==26
 async def seek(bid):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
  await page.wait_for_function('id=>BEATS[P.i].id===id',arg=bid)
  if bid.startswith(('a-','b-')):await page.locator('.inquiry-card').wait_for()
 async def complete(bid):
  assert await page.evaluate('id=>!!Ch38UI.state.complete[id]',bid),bid
 async def go_blocked(target,want):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',target);assert await page.evaluate('BEATS[P.i].id')==want
 await go_blocked('finish','a-predict');c=page.locator('.inquiry-card');assert await c.locator('#ch38-export-csv').is_disabled();states=[];counts=[];prediction={}
 for prefix,mode,values,answers in [('a','transfer',[-8,-4,0,4,8,4],[1,-3]),('b','total',[-8,0,2,4,8,2],[-1,3])]:
  pred=prefix+'-predict';await seek(pred);assert await page.evaluate('!Ch38UI.state.view.g')
  await c.get_by_role('button',name='保存预测并继续',exact=True).click();assert not await page.evaluate('id=>!!Ch38UI.state.complete[id]',pred)
  await c.locator('select').select_option('1');await c.get_by_role('button',name='保存预测并继续',exact=True).click();assert not await page.evaluate('id=>!!Ch38UI.state.complete[id]',pred)
  text='=1+1, "原判断"\n暂时认为得到电子带正电；保留错误，稍后核对。'if prefix=='a'else'总电荷应当永远是零；等五组记录检验。'
  prediction[pred]=text;await c.locator('textarea').fill(text);await c.get_by_role('button',name='保存预测并继续',exact=True).click();await complete(pred)
  await go_blocked('finish',prefix+'-fixed');await c.get_by_role('button',name='确认唯一变量，进入观察',exact=True).click();await complete(prefix+'-fixed');await go_blocked('finish',prefix+'-observe')
  par=c.locator('[data-role=control]');track=c.locator('[data-role=progress]');assert await c.locator('#ch38-observe-next').is_disabled()
  before_abort=await page.evaluate('Ch38UI.state.trials.length');await c.locator('#ch38-run').click();await page.wait_for_timeout(300);await c.locator('#ch38-reset').click();await page.wait_for_timeout(2100);assert await page.evaluate('Ch38UI.state.trials.length')==before_abort
  lock=c.locator('[data-role=teacher-locked]');hide=c.locator('[data-role=teacher-hideExplanations]');await lock.check();assert await par.is_disabled();await lock.uncheck()
  for value in values:
   before=await page.evaluate('Ch38UI.state.trials.length');await par.fill(str(value));assert await track.is_disabled();assert await c.locator('[data-action=review-event]').count()==1
   await c.locator('#ch38-run').click();assert await par.is_disabled();assert await track.is_disabled();await page.wait_for_timeout(250);assert await page.evaluate('Ch38UI.state.trials.length')==before
   await page.wait_for_function('!Ch38UI.state.running');assert await page.evaluate('Ch38UI.state.trials.length')==before+1
   table=await c.locator('table').inner_text()
   for p in [0,.5,1]:
    if p==0:await track.focus();await track.press('Home')
    elif p==1:await track.focus();await track.press('End')
    else:await track.fill('0.5')
    d=await page.evaluate('({...Ch38UI.state.view.g.dataset})');z=expected(mode,value,p)
    for k in['progress','NA','NB','NC','QA_e','QB_e','QC_e','Qt_e']:assert float(d[k])==z[k]
    assert await c.locator('table').inner_text()==table;assert await page.evaluate('Ch38UI.state.trials.length')==before+1;states.append({'mode':mode,'control':value,'progress':p,'dataset':d})
   await page.screenshot(path=str(OUT/f'{name}-{mode}-{value}.png'));await c.locator('#ch38-reset').click();assert await page.evaluate('Ch38UI.state.trials.length')==before+1
  assert await c.locator('#ch38-observe-next').is_enabled();await c.locator('#ch38-observe-next').click();await complete(prefix+'-observe')
  for q in [1,2]:
   bid=f'{prefix}-rebuild{q}';await go_blocked('finish',bid);assert text in await c.locator('.ch38-original').text_content();await c.get_by_role('button',name='保存重构理由',exact=True).click();assert not await page.evaluate('id=>!!Ch38UI.state.complete[id]',bid)
   await hide.check();assert await c.locator('[data-ch38-explanation]').first.is_hidden();await hide.uncheck();await c.locator('textarea').fill('五组原始库存显示 ΔQ=−eΔN。固定正背景不动，完整 A+B+C 含途中电子；总电荷等初值，不必等零。原先判断需修正。');await c.get_by_role('button',name='保存重构理由',exact=True).click();await complete(bid)
  await go_blocked('finish',prefix+'-transfer');inputs=c.locator('input[type=text]');await inputs.nth(0).fill(str(answers[0]));await inputs.nth(1).fill('99');await c.locator('#ch38-transfer-check').click();assert not await page.evaluate('id=>!!Ch38UI.state.complete[id]',prefix+'-transfer')
  await inputs.nth(1).fill(str(answers[1]));await c.locator('#ch38-transfer-check').click();assert not await page.evaluate('id=>!!Ch38UI.state.complete[id]',prefix+'-transfer');await c.locator('textarea').fill('纸上先列初末库存与完整系统边界，ΔQ=−eΔN，C 内电子不能漏掉。');await c.locator('#ch38-transfer-check').click();await complete(prefix+'-transfer')
  await go_blocked('finish',prefix+'-paper');assert '同节离屏完成'in await c.inner_text();await c.get_by_role('button',name='已记录纸笔任务，继续',exact=True).click();await complete(prefix+'-paper')
 # Only final combined export counts as raw evidence; split by mode without editing fields for analysis.
 await seek('b-paper')
 async with page.expect_download()as di:await c.locator('#ch38-paper-download').click()
 paper=OUT/f'{name}-paper-tasks.txt';await(await di.value).save_as(str(paper));pt=paper.read_text();assert 'A10+B10=20分钟'in pt and '记下或下载任务不表示已经完成'in pt
 async with page.expect_download()as di:await c.locator('#ch38-export-csv').click()
 raw=OUT/f'{name}-all-raw.csv';await(await di.value).save_as(str(raw));rows=list(csv.DictReader(io.StringIO(raw.read_text(encoding='utf-8-sig'))));assert len(rows)==1076
 for mode,values in [('transfer',[-8,-4,0,4,8,4]),('total',[-8,0,2,4,8,2])]:
  rr=[r for r in rows if r['mode']==mode];counts.append(validate(rr,mode,values));p=OUT/f'{name}-{mode}-raw.csv'
  with p.open('w',encoding='utf-8-sig',newline='')as f:w=csv.DictWriter(f,fieldnames=rr[0].keys());w.writeheader();w.writerows(rr)
  groups={}
  for r in rr:groups.setdefault(r['trial'],[]).append(r)
  gg=list(groups.values());aa=gg[values.index(values[-1])];bb=gg[-1];assert [[r[k]for k in list(r)[:33]if k!='trial']for r in aa]==[[r[k]for k in list(r)[:33]if k!='trial']for r in bb]
 async with page.expect_download()as di:await c.locator('#ch38-export-log').click()
 logpath=OUT/f'{name}-learning-log.json';await(await di.value).save_as(str(logpath));log=json.loads(logpath.read_text());assert len(log['trials'])==12
 for k,v in prediction.items():assert log['learning'][k]['reason']==v
 for k in['a-paper','b-paper']:assert log['learning'][k]=='task recorded; offscreen completion unverified'
 assert len([l for l in log['log']if l['action']=='transfer-attempt'])==6
 replay=[]
 for bid in['intro','two','conservation','quantum','electroscope','methodcard','review','wrap']:
  await seek(bid);end=await page.evaluate('P.end')
  for t in [round(end*.55,2),round(end-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[ids.index(bid),t]);assert same,(bid,t);replay.append({'beat':bid,'t':t,'same':same})
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch38.json').read_text())
 for b in data['beats']:
  if 'question'not in b:continue
  await seek(b['id']);await lesson.wait_question(page,b['question']);left=await page.locator('#scene').text_content();assert not any(t in left for t in['正确答案','同种相斥','2 个元电荷'])
  if b['id']=='q1':await lesson.answer(page,lesson.step(b['question']),wrong=True)
  await lesson.answer(page,lesson.step(b['question']))
 await seek('final1')
 for q in data['practice']:
  await lesson.wait_question(page,q);assert await page.evaluate('!Ch38UI.state.view.p.isConnected');stage_text=await page.locator('#scene').text_content();assert not any(t in stage_text for t in ['五道原有练习','先独立作答，再查看反馈','静态说明 / 纸笔思考']);await lesson.answer(page,lesson.step(q))
 await seek('finish');await page.locator('.card.fin').wait_for();await seek('a-predict');await c.locator('[data-role=teacher-teacher]').check();await seek('b-observe');assert not await page.evaluate('Ch38UI.state.teacher===false');await c.locator('[data-role=teacher-teacher]').uncheck()
 layouts=[]
 for w,hh in[(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':hh});await page.wait_for_timeout(150);box=await c.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,hh],'card':box});await page.screenshot(path=str(OUT/f'{name}-{w}x{hh}.png'))
 assert not errors and not missing,(errors,missing);await browser.close();return{'browser':name,'passed':True,'csv_rows':len(rows),'modes':counts,'complete_trials':12,'original_questions':7,'states':states,'replay':replay,'layouts':layouts,'errors':errors,'missing':missing,'console':console,'scope':__doc__}
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();r['source_sha256']=h;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS',r['csv_rows'],flush=True)
 except Exception:
  (OUT/'interaction-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
