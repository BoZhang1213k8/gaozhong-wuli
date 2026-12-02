"""Two real student UI loops/browser; static projection and scientific-time plate acceleration; no classroom efficacy claim."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch44_csv_checks import expected,metadata,close,validate,COLUMNS
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch44-interaction-pilot';O=Path(os.environ.get('CH44_TEST_OUT',str(M)));O.mkdir(parents=True,exist_ok=True)
VALUES={'projection':[0,45,90,135,180,90],'acceleration':[.02,.04,.06,.08,.10,.04]}
def verify(actual,want):
 for k,w in want.items():
  a=actual[k]
  if w is None:assert a is None,(k,a)
  elif isinstance(w,str):assert a==w,(k,a,w)
  else:assert type(a)in(int,float);close(a,w)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(12000);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in['warning','error']else None)
 await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch44/?review');await page.wait_for_function('typeof Ch44UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');assert len(ids)==28;c=page.locator('#ui');predictions={};states=[];replay=[];counts=[]
 async def snap():return await page.evaluate('Ch44UI.snapshot()')
 async def ncomplete():return await page.evaluate('Ch44UI.snapshot().trials.filter(t=>t.complete===true).length')
 async def seek(bid):await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
 async def blocked(target,want):await seek(target);assert await page.evaluate('BEATS[P.i].id')==want
 async def passed(bid):assert(await snap())['complete'].get(bid)is True,bid
 async def cont():await c.locator('#ch44-continue').click()
 await blocked('formula','a-predict');await blocked('finish','a-predict');
 async with page.expect_download() as empty_dl:await c.locator('#ch44-export-csv').click()
 empty_path=O/f'{name}-empty.csv';await(await empty_dl.value).save_as(str(empty_path));empty_rows=list(csv.reader(io.StringIO(empty_path.read_text(encoding='utf-8-sig'))));assert len(empty_rows)==1 and len(empty_rows[0])==len(COLUMNS)
 for prefix,mode,answers in [('a','projection',[-.3,-45]),('b','acceleration',[1000,20])]:
  letter=prefix.upper();pred=prefix+'-predict';await blocked('finish',pred)
  if prefix=='b':await blocked('unit',pred)
  assert await c.locator('#ch44-predict-save').is_disabled();assert not(await snap())['complete'].get(pred)
  await c.locator('#ch44-predict-choice').select_option(index=1);text='=1+1, "原判断"\nE和L都固定，转连线不影响U=EL，电势差一定正。'if prefix=='a'else'电压固定，板距增大加速路程长，到板前末速肯定更大。';predictions[letter]=text;await c.locator('#ch44-predict-reason').fill(text)
  assert await c.locator('#ch44-predict-save').is_disabled();assert not(await snap())['complete'].get(pred)
  await c.locator('#ch44-resume').click();await page.wait_for_timeout(30300);await c.locator('#ch44-predict-save').click();await cont();await passed(pred)
  await blocked('finish',prefix+'-fixed');assert await c.locator('#ch44-continue').is_disabled();await c.locator('#ch44-fixed-ack').check();await cont();await passed(prefix+'-fixed')
  await blocked('finish',prefix+'-observe');await blocked('formula'if prefix=='a'else'unit',prefix+'-observe');assert await c.locator('#ch44-continue').is_disabled();control=c.locator('#ch44-parameter');assert await control.count()==1
  before=await ncomplete();await c.locator('#ch44-run').click();await page.wait_for_timeout(200);await c.locator('#ch44-reset').click();await page.wait_for_timeout(2100 if prefix=='a'else 4100);assert await ncomplete()==before
  await c.locator('#ch44-run').click();await page.wait_for_timeout(100);await seek(pred);await page.wait_for_timeout(2100 if prefix=='a'else 4100);assert await ncomplete()==before;await seek(prefix+'-observe')
  if prefix=='b':
   await c.locator('#ch44-run').click();await page.wait_for_timeout(100);await c.locator('#ch44-u').fill('0.25');await page.wait_for_timeout(4200);assert await ncomplete()==before;assert(await snap())['viewOnly']
  await control.fill(str(VALUES[mode][-2]));locked_value=(await snap())['parameter_value'];await c.locator('#ch44-lock').check();assert await control.is_disabled();await c.locator('#ch44-reset').click();assert(await snap())['parameter_value']==locked_value;await c.locator('#ch44-lock').uncheck()
  for j,value in enumerate(VALUES[mode]):
   before=await ncomplete();await control.fill(str(value));s=await snap();verify(s['model'],metadata(mode,value));verify(s['sample'],expected(mode,value,s['sample']['t_s']if prefix=='b'else None));await c.locator('#ch44-run').click();assert await control.is_disabled();await page.wait_for_timeout(250);assert await ncomplete()==before;mid=await snap();verify(mid['sample'],expected(mode,value,mid['sample']['t_s']if prefix=='b'else None))
   if j==0:
    await c.locator('#ch44-pause').click();paused=(await snap())['sample'];await page.wait_for_timeout(350);assert paused==(await snap())['sample'];assert await ncomplete()==before;await c.locator('#ch44-resume').click();await page.locator('#bPlay').click();await page.wait_for_timeout(150);assert(await snap())['paused'];frozen=(await snap())['sample'];await page.wait_for_timeout(300);assert frozen==(await snap())['sample'];await page.locator('#bPlay').click();assert(await snap())['paused'];await c.locator('#ch44-resume').click();await page.locator('#bHelp').click();await page.wait_for_timeout(150);assert(await snap())['paused'];held=(await snap())['sample'];await page.wait_for_timeout(250);assert held==(await snap())['sample'];await page.keyboard.press('Escape');await page.wait_for_timeout(100);assert(await snap())['paused'];await c.locator('#ch44-resume').click()
   await page.wait_for_function('!Ch44UI.snapshot().running');assert await ncomplete()==before+1;end=await snap();verify(end['sample'],expected(mode,value,end['sample']['t_s']if prefix=='b'else None));assert (end['sample']['t_s']is None and end['sample']['K_J']is None)if prefix=='a'else(end['sample']['t_s']==value/20 and end['sample']['vx_m_per_s']==40)
   if prefix=='b':assert end['u']==1;close(mid['sample']['t_s'],mid['u']*value/20)
   states.append(dict(mode=mode,parameter=value,mid=mid['sample'],terminal=end['sample']));await page.screenshot(path=str(O/f'{name}-{mode}-{j}-{value}.png'));await c.locator('#ch44-reset').click();assert await ncomplete()==before+1
   u=c.locator('#ch44-u')
   if prefix=='a':assert await u.is_disabled()
   else:await u.focus();await u.press('End');assert await ncomplete()==before+1
  baseline=await page.evaluate('({sample:Ch44UI.snapshot().sample,trials:Ch44UI.snapshot().trials.filter(t=>t.complete)})')
  for key in(['e','f']if prefix=='a'else['e','f','v','a']):
   await c.locator('#ch44-show-'+key).uncheck();assert await page.locator('[data-ch44="'+(key.upper()if key in['e','f']else key)+'"]').last.is_hidden();await c.locator('#ch44-show-'+key).check()
  await c.locator('#ch44-show-explanation').uncheck();assert not(await snap())['showExplanation'];await c.locator('#ch44-show-explanation').check()
  assert baseline==await page.evaluate('({sample:Ch44UI.snapshot().sample,trials:Ch44UI.snapshot().trials.filter(t=>t.complete)})');await cont();await passed(prefix+'-observe')
  for formal in(['formula','direction','projection']if prefix=='a'else['unit']):await seek(formal)
  for q in[1,2]:
   bid=f'{prefix}-rebuild{q}';await blocked('finish',bid);assert text in await c.text_content();await c.locator('#ch44-rebuild-save').click();assert not(await snap())['complete'].get(bid)
   await c.locator('#ch44-rebuild-reason').fill('A带符号投影而非斜长决定U，90°U与投影零、比值0/0未定义但场力非零，135/180°U负而场仍+x。B固定U仅静电力功且v0=0，qU=ΔK不变所以末速不变；a减而科学时间增，用v-t面积与斜率交叉，4秒慢放不是科学秒。');await c.locator('#ch44-rebuild-save').click();await cont();await passed(bid)
  await blocked('finish',prefix+'-transfer');await c.locator('#ch44-transfer-first').fill(str(answers[0]));await c.locator('#ch44-transfer-second').fill('99');await c.locator('#ch44-transfer-check').click();assert not(await snap())['complete'].get(prefix+'-transfer');await c.locator('#ch44-transfer-second').fill(str(answers[1]));await c.locator('#ch44-transfer-check').click();assert not(await snap())['complete'].get(prefix+'-transfer')
  await c.locator('#ch44-transfer-reason').fill('A新L=.6、cos120=-.5，Δx=-.3m，U=150*(-.3)=-45V，场方向仍+x。B新U50、d.05，E=1000N/C；仅电功且静止出发，v²=2qU/m=400，v=20m/s。');await c.locator('#ch44-transfer-check').click();await cont();await passed(prefix+'-transfer')
  await blocked('finish',prefix+'-paper');await c.locator('#ch44-paper-ack').click();await cont();await passed(prefix+'-paper')
 await seek('b-paper')
 async with page.expect_download()as dl:await c.locator('#ch44-paper-download').click()
 p=O/f'{name}-paper-tasks.txt';await(await dl.value).save_as(str(p));assert '10'in p.read_text()and'20'in p.read_text()and'教师'in p.read_text()
 async with page.expect_download()as dl:await c.locator('#ch44-export-csv').click()
 p=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(p));rows=list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))));assert len(rows)==492
 for mode,values in VALUES.items():
  rr=[r for r in rows if r['mode']==mode];counts.append(validate(rr,mode,values))
  with(O/f'{name}-{mode}-raw.csv').open('w',encoding='utf-8-sig',newline='')as f:w=csv.DictWriter(f,fieldnames=rr[0].keys());w.writeheader();w.writerows(rr)
  n=1 if mode=='projection'else 81;repeat=90 if mode=='projection'else .04;repeated=[r for r in rr if float(r['parameter_value'])==repeat];assert len(repeated)==2*n
  skip=['trial_id','ui_started_iso','ui_completed_iso'];assert[{k:v for k,v in r.items()if k not in skip}for r in repeated[:n]]==[{k:v for k,v in r.items()if k not in skip}for r in repeated[n:]]
 async with page.expect_download()as dl:await c.locator('#ch44-export-json').click()
 p=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(p));log=json.loads(p.read_text());assert len([t for t in log['trials']if t['complete']is True])==12
 for letter,text in predictions.items():assert log['learning']['predictions'][letter]['reason']==text and log['learning']['predictions'][letter]['elapsed_ms']>=30000 and log['learning']['predictions'][letter]['causalVerified']is False
 for letter in['A','B']:assert log['learning']['paper'][letter]['completionVerified']is False;assert len(log['learning']['transfers'][letter]['attempts'])==3
 for bid in['intro','formula','direction','projection','unit','nonuniform','conditions','methodcard','review','wrap']:
  await seek(bid);end=await page.evaluate('P.end')
  for t in[round(end*.55,2),round(end-.3,2)]:assert await page.evaluate(lesson.ENV['SAME_FRAME'],[ids.index(bid),t]);replay.append(dict(beat=bid,t=t,same=True))
 assert await ncomplete()==12;data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch44.json').read_text())
 for b in data['beats']:
  if'question'not in b:continue
  await seek(b['id']);await lesson.wait_question(page,b['question']);scene=await page.locator('#scene').text_content();assert not any(s in scene for s in['正确答案','100 / 0.2','E = 500','电势差为零','U = 0'])
  if b['id']=='q1':await lesson.answer(page,lesson.step(b['question']),wrong=True)
  await lesson.answer(page,lesson.step(b['question']))
 await seek('final1')
 for q in data['practice']:
  await lesson.wait_question(page,q);assert await page.locator('#ch44-panel').count()==0;assert await page.locator('[data-ch44="science"]').count()==0;await lesson.answer(page,lesson.step(q))
 await seek('finish');await page.locator('#ch44-panel[data-beat="finish"]').wait_for();await seek('a-predict');await c.locator('#ch44-teacher').check();await seek('b-observe');await c.locator('#ch44-teacher').uncheck();layouts=[]
 for w,h in[(900,600),(844,390),(390,844)]:await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append(dict(viewport=[w,h]));await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'))
 assert not errors and not missing,(errors,missing);await browser.close();return dict(browser=name,passed=True,csv_rows=492,columns=len(COLUMNS),complete_trials=12,original_questions_unchanged=7,current_questions=7,modes=counts,states=states,replay=replay,layouts=layouts,errors=errors,missing=missing,console=console,scope=__doc__)
async def main():
 paths=[R/'site/gaozhong-wuli/lib/ch44-lab.js',R/'site/gaozhong-wuli/ch44/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in paths};results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    r=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());r['source_hashes']=hashes;results.append(r);(O/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS12 trials/492 rows/actual bound columns/7 original questions',flush=True)
 except Exception:
  (O/'interaction-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
