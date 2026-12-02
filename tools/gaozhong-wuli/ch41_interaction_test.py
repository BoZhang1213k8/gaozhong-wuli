"""Two real student UI loops/browser: A static, B scientific-time trajectories; finite technical evidence, not classroom/learning acceptance."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch41_csv_checks import expected,close,validate
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch41-interaction-pilot';O=Path(os.environ.get('CH41_TEST_OUT',str(M)));O.mkdir(parents=True,exist_ok=True)
VALUES={'shield':[-4000,-2000,0,2000,4000,2000],'particle':[-2,-1,-.5,0,.5,1,2,-1]}
def verify_sample(d,z):
 for k,w in z.items():
  a=d[k]
  if w is None:assert a is None,(k,a)
  elif type(w)is bool:assert type(a)is bool and a==w,(k,a,w)
  elif isinstance(w,str):assert a==w,(k,a,w)
  else:assert type(a)in(int,float);close(a,w)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(12000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch41/?review');await page.wait_for_function('typeof Ch41UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');assert len(ids)==29
 c=page.locator('#ui');counts=[];predictions={};snapshots=[];replay=[]
 async def seek(bid):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);await page.wait_for_function('id=>BEATS[P.i].id===id',arg=bid)
 async def blocked(target,want):
  await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',target);assert await page.evaluate('BEATS[P.i].id')==want
 async def completed(bid):assert await page.evaluate('id=>!!Ch41UI.state.complete[id]',bid),bid
 async def sample():return await page.evaluate('Ch41UI.state.view.sample')
 await blocked('balance','a-predict');await blocked('shield','a-predict');await blocked('finish','a-predict');assert await c.locator('#ch41-export-csv').is_disabled()
 for prefix,mode,answers in [('a','shield',[-6000,0]),('b','particle',[-4,.09])]:
  values=VALUES[mode];pred=prefix+'-predict'
  if mode=='particle':await blocked('use',pred)
  await seek(pred);assert await page.evaluate('!Ch41UI.state.view.g')
  await c.locator('#ch41-predict-save').click();assert not await page.evaluate('id=>!!Ch41UI.state.complete[id]',pred)
  await c.locator('#ch41-prediction').select_option('1');await c.locator('#ch41-predict-save').click();assert not await page.evaluate('id=>!!Ch41UI.state.complete[id]',pred)
  text='=1+1, "原判断"\n外施场加倍，空腔合场也加倍；不接地就不能屏蔽。'if prefix=='a'else'带负电就一定能到达上方正收集板；先保留这个判断。'
  predictions[pred]=text;await c.locator('#ch41-predict-reason').fill(text);await c.locator('#ch41-predict-save').click();await completed(pred)
  await blocked('finish',prefix+'-fixed');await c.locator('#ch41-fixed-next').click();await completed(prefix+'-fixed');await blocked('finish',prefix+'-observe');await blocked('shield'if mode=='shield'else'use',prefix+'-observe')
  control=c.locator('#ch41-control');assert await c.locator('#ch41-observe-next').is_disabled();assert await control.count()==1
  before=await page.evaluate('Ch41UI.state.trials.length');await c.locator('#ch41-run').click();await page.wait_for_timeout(250);await c.locator('#ch41-reset').click();await page.wait_for_timeout(4200 if mode=='particle'else 2200);assert await page.evaluate('Ch41UI.state.trials.length')==before
  # Leaving an unfinished run does not append an invisible completed trial.
  await c.locator('#ch41-run').click();await page.wait_for_timeout(100);await seek(pred);await page.wait_for_timeout(4200 if mode=='particle'else 2200);assert await page.evaluate('Ch41UI.state.trials.length')==before;await seek(prefix+'-observe')
  lock=c.locator('#ch41-locked');await lock.check();assert await control.is_disabled();await lock.uncheck()
  for j,value in enumerate(values):
   before=await page.evaluate('Ch41UI.state.trials.length');await control.fill(str(value));s=await sample();verify_sample(s,expected(mode,value,s['t_s']));await c.locator('#ch41-run').click();assert await control.is_disabled();await page.wait_for_timeout(250);assert await page.evaluate('Ch41UI.state.trials.length')==before
   mid=await sample();verify_sample(mid,expected(mode,value,mid['t_s']));assert mid['t_s'] is None if mode=='shield'else 0<mid['t_s']<.6
   if mode=='particle'and j==0:
    await c.locator('#ch41-pause').click();paused=await sample();await page.wait_for_timeout(350);assert paused==await sample();assert await page.evaluate('Ch41UI.state.trials.length')==before;await c.locator('#ch41-pause').click()
   await page.wait_for_function('!Ch41UI.state.running');assert await page.evaluate('Ch41UI.state.trials.length')==before+1;end=await sample();verify_sample(end,expected(mode,value,end['t_s']));snapshots.append(dict(mode=mode,control=value,mid=mid,terminal=end));await page.screenshot(path=str(O/f'{name}-{mode}-{j}-{value}.png'))
   assert end['at_end'];assert end['vy_mps']!=0 if mode=='particle'and value else True
   await c.locator('#ch41-reset').click();await c.locator('#ch41-replay').click();await page.wait_for_timeout(100);assert await page.evaluate('Ch41UI.state.trials.length')==before+1
   # Seek is a view-only review; it cannot manufacture data.
   seekbar=c.locator('#ch41-seek')
   if await seekbar.count()and await seekbar.is_enabled():
    await seekbar.focus();await seekbar.press('End');assert await page.evaluate('Ch41UI.state.trials.length')==before+1
  baseline=await page.evaluate('({csv:Ch41UI.exportCSV(),sample:Ch41UI.state.view.sample})')
  for quantity in(['applied','induced','net']if mode=='shield'else['field','force']):
   toggle=c.locator('#ch41-show-'+quantity);await toggle.uncheck();assert await page.locator('[data-ch41-vector='+quantity+']').last.is_hidden();await toggle.check()
  assert baseline==await page.evaluate('({csv:Ch41UI.exportCSV(),sample:Ch41UI.state.view.sample})')
  await c.locator('#ch41-observe-next').click();await completed(prefix+'-observe')
  for formal in(['balance','shield']if mode=='shield'else['use']):await seek(formal)
  for q in[1,2]:
   bid=f'{prefix}-rebuild{q}';await blocked('finish',bid);assert text in await c.text_content();assert await page.evaluate('Ch41UI.state.view.model.control')==values[-1];await c.locator('#ch41-rebuild-save').click();assert not await page.evaluate('id=>!!Ch41UI.state.complete[id]',bid)
   hide=c.locator('#ch41-hide-explanations');await hide.check();assert await c.locator('[data-ch41-explanation]').first.is_hidden();await hide.uncheck();await c.locator('#ch41-rebuild-reason').fill('A同一P外施与感应贡献反向等大抵消，不是外源消失；闭合无内电荷空腔静电平衡不以接地为必要。B负电受力向上不等于来得及到板：-0.5出口y0.09，-1恰板缘，-2先到板；正电到负侧不是目标，q0场仍在、K0非零。');await c.locator('#ch41-rebuild-save').click();await completed(bid)
  await blocked('finish',prefix+'-transfer');await c.locator('#ch41-transfer-first').fill(str(answers[0]));await c.locator('#ch41-transfer-second').fill('99');await c.locator('#ch41-transfer-check').click();assert not await page.evaluate('id=>!!Ch41UI.state.complete[id]',prefix+'-transfer')
  await c.locator('#ch41-transfer-second').fill(str(answers[1]));await c.locator('#ch41-transfer-check').click();assert not await page.evaluate('id=>!!Ch41UI.state.complete[id]',prefix+'-transfer');await c.locator('#ch41-transfer-reason').fill('A同P叠加：感应贡献-6000抵消外施6000，闭合/空腔无内电荷/静态条件。B新vx2使停留0.3s，y=ay*t²/2，Fy=qEy，ay=Fy/m，临界q=-4nC；q=-2出口y=+0.09m。');await c.locator('#ch41-transfer-check').click();await completed(prefix+'-transfer')
  await blocked('finish',prefix+'-paper');await c.locator('#ch41-paper-next').click();await completed(prefix+'-paper')
 await seek('b-paper')
 async with page.expect_download()as dl:await c.locator('#ch41-paper-download').click()
 p=O/f'{name}-paper-tasks.txt';await(await dl.value).save_as(str(p));assert '10'in p.read_text()and'20'in p.read_text()and'不代表'in p.read_text()
 async with page.expect_download()as dl:await c.locator('#ch41-export-csv').click()
 p=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(p));rows=list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))));assert len(rows)==654
 for mode in VALUES:
  rr=[r for r in rows if r['mode']==mode];counts.append(validate(rr,mode,VALUES[mode]));p=O/f'{name}-{mode}-raw.csv'
  with p.open('w',encoding='utf-8-sig',newline='')as f:w=csv.DictWriter(f,fieldnames=rr[0].keys());w.writeheader();w.writerows(rr)
  group={r['trial']for r in rr};assert len(group)==len(VALUES[mode]);first=[r for r in rr if float(r['control'])==(2000 if mode=='shield'else -1)];n=1 if mode=='shield'else 81;assert len(first)==2*n
  assert [{k:v for k,v in r.items()if k!='trial'}for r in first[:n]]==[{k:v for k,v in r.items()if k!='trial'}for r in first[n:]]
 async with page.expect_download()as dl:await c.locator('#ch41-export-log').click()
 p=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(p));log=json.loads(p.read_text());assert len(log['trials'])==14
 for k,v in predictions.items():assert log['learning'][k]['reason']==v
 for k in['a-paper','b-paper']:assert not log['learning'][k]['completionVerified']
 assert len([l for l in log['log']if l['action']=='transfer-attempt'])==6
 for bid in['intro','balance','shield','prevent','use','tips','boundaries','applications','methodcard','review','wrap']:
  await seek(bid);end=await page.evaluate('P.end')
  for t in[round(end*.55,2),round(end-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[ids.index(bid),t]);assert same,(bid,t);replay.append(dict(beat=bid,t=t,same=same))
 data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch41.json').read_text())
 for b in data['beats']:
  if'question'not in b:continue
  await seek(b['id']);await lesson.wait_question(page,b['question']);assert '正确答案'not in await page.locator('#scene').text_content()
  if b['id']=='q1':await lesson.answer(page,lesson.step(b['question']),wrong=True)
  await lesson.answer(page,lesson.step(b['question']))
 await seek('final1')
 for q in data['practice']:
  await lesson.wait_question(page,q);assert await page.evaluate('Ch41UI.state.view.g===null');assert await page.locator('.ch41-control').count()==0;scene_text=await page.locator('#scene').text_content();assert not any(t in scene_text for t in ['历史基线','授权安全修正','正确答案']);await lesson.answer(page,lesson.step(q))
 await seek('finish');await page.locator('.card.fin').wait_for();await seek('a-predict');await c.locator('#ch41-teacher').check();await seek('b-observe');await c.locator('#ch41-teacher').uncheck();layouts=[]
 for w,h in[(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append(dict(viewport=[w,h]));await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'))
 assert not errors and not missing,(errors,missing);await browser.close();return dict(browser=name,passed=True,csv_rows=654,columns=45,complete_trials=14,original_questions_unchanged=6,authorized_corrected_question='p-3',current_questions=7,modes=counts,states=snapshots,replay=replay,layouts=layouts,errors=errors,missing=missing,console=console,scope=__doc__)
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch41-lab.js',R/'site/gaozhong-wuli/ch41/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS14 complete trials /654 rows /45 columns',flush=True)
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
