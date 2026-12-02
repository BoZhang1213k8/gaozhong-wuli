"""Real two-inquiry learning flow and original questions, not an isolated renderer harness."""
import asyncio,csv,io,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch35_csv_checks import validate
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch35-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch35/'
def near(a,b,tol=5e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch35]').evaluate("p=>({dataset:{...p.dataset},text:p.textContent,plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')})),vectors:[...p.querySelectorAll('[data-vector]')].map(e=>({role:e.dataset.vector,d:e.getAttribute('d'),display:getComputedStyle(e).display}))})")
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
 for index in [2,3,10,13]:
  await page.goto(BASE+f'?beat={index}&t=20');await page.locator('.inquiry-card').wait_for();assert await page.evaluate('P.i')==1 and await page.evaluate('P.audio===null')
 card=page.locator('.inquiry-card');act=lambda n:card.locator(f'[data-action="{n}"]');role=lambda n:card.locator(f'[data-role="{n}"]');parameter=card.locator('[aria-label="实验参数"]');text=page.get_by_role('textbox',name='预测理由',exact=True)
 assert await parameter.is_disabled() and await act('csv').is_disabled();await act('predict').click();assert '请选择预测' in await role('feedback').inner_text()
 await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
 await text.fill('a');await text.focus()
 for key in ['Space','f','c','Enter','Home']:await text.press(key)
 assert await text.input_value()=='a fc\n' and await page.evaluate('P.i')==1
 await page.context.add_init_script('window.print=()=>{window.__printed=true}')
 async with page.expect_popup() as pi:await act('paper').click()
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1;assert '参考答案' not in await popup.locator('body').inner_text();await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 snapshots=[];counts=[]
 for idx,(mode,values,answers) in enumerate([('speed',[0,1,2,3,4,2],[24,8]),('force',[-4,-3,-2,-1,0,2,4,-2],[18,24])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled();await card.locator('input[type=radio]').first.check();await text.fill('我预测初速翻倍动能只翻倍，负力一定做负功，负速度就会有负动能，保留逗号,和双引号"以及换行\n作为原判断');await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  await act('run').click();await page.wait_for_timeout(80);await act('reset').click();assert await card.locator('tbody tr').count()==0 and await act('csv').is_disabled()
  for n,v in enumerate(values):
   print(name,mode,v,'run',flush=True)
   await parameter.fill(f'{v:g}');await act('run').click();assert await parameter.is_disabled()
   try:await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   except Exception:
    diag={'browser':name,'mode':mode,'value':v,'errors':errors,'missing':missing,'console':console,'state':await page.evaluate('()=>({i:P.i,gen:P.gen,playing:P.playing,beat:BEATS[P.i].id,stage:{...document.querySelector("[data-lab=ch35]").dataset},card:document.querySelector(".inquiry-card").textContent})')}
    (OUT/'interaction-failure.json').write_text(json.dumps(diag,ensure_ascii=False,indent=2));await page.screenshot(path=str(OUT/'interaction-failure.png'));raise
   if n==0:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text();slider=page.get_by_role('slider',name='回看时间',exact=True)
   for command in ['end','zero','middle']:
    if command=='end':
     await slider.focus();await slider.press('End')
    elif command=='zero':await slider.focus();await slider.press('Home')
    elif command=='middle':await slider.fill(await slider.evaluate("(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}",float(await slider.get_attribute("max"))/2))
    z=await snapshot(page);assert z['dataset']['mode']==mode
    assert table==await card.locator('tbody').inner_text();snapshots.append({'value':v,**z})
    assert await slider.get_attribute('step')=='any'
    expected=0 if command=='zero' else float(await slider.get_attribute('max'))*(.5 if command=='middle' else 1);assert abs(float(z['dataset']['time'])-expected)<1e-12
    if command=='end':
     assert float(z['dataset']['time'])==4
     near(float(z['dataset']['vx']),0 if mode=='speed' else 2+2*v)
    if command=='end':await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible();await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  evidence='=SUM(1,2) 只是学生证据文本，不执行公式；比较首停前后累计功以及负恒向力反向前后的功与动能\n保留逗号,与双引号\"'
  await page.get_by_role('textbox',name='实验证据',exact=True).fill(evidence)
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('先辨认同一地面系与不同力律，摩擦首停后为零但以前累计功保留，恒向力反向后可做正功，初末相等不代表中途恒定')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-vector-head=v]').evaluate('e=>e.getClientRects().length')==0;await act('vectors').check();await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx;assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));counts.append(validate(rows,mode,values))
  # Actual sample schedules are 81 uniform nodes, plus nonbinary events not on that grid.
  groups={}
  for row in rows:groups.setdefault(row['trial'],[]).append(row)
  seq=list(groups.values());a=seq[values.index(values[-1])];b=seq[-1];physical=list(rows[0])[:35]
  assert len(a)==len(b) and all(all(ra[k]==rb[k] for k in physical if k!='trial') for ra,rb in zip(a,b))
  assert all(row['written_evidence']=="'"+evidence and json.loads(row['learning_trace'])[-1]['evidence']==evidence and ',' in row['prediction_reason'] and '\n' in row['prediction_reason'] and '"' in row['prediction_reason'] for row in rows)
  assert all(len(row)==41 and row['prediction_choice']=='0' and len(row['prediction_reason'])>=4 and len(row['written_evidence'])>=6 and len(row['written_reconstruction'])>=6 and len(json.loads(row['transfer_inputs']))==2 and len(json.loads(row['learning_trace']))>=5 for row in rows)
  async with page.expect_download() as ji:await act('log').click()
  log=await ji.value;lp=OUT/(name+'-'+mode+'-learning.json');await log.save_as(str(lp));trace=json.loads(lp.read_text());assert trace['mode']==mode and trace['entries'][-1]['evidence']==evidence
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5
  paper=await popup.locator('body').inner_text()
  if mode=='force':assert all(v not in paper for v in ['路程5 m','W=F·x=18 J','K末=24 J'])
  await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='formula';ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['formula','theorem','brake','process']:
   await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch35.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  left=await page.locator('#scene').text_content()
  if bid=='q1':assert all(term not in left for term in ['Ek = ½ × 2 × 3²','Ek=½×2×3²','9 J'])
  if bid=='q2':assert all(term not in left for term in ['Ek′/Ek = (20/10)²','速度变为 2 倍','4 倍'])
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('最后检查参数与教师开关保持');await act('predict').click();await parameter.fill('2.5');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)');assert await parameter.input_value()=='2.5' and await parameter.is_disabled() and await act('lock').is_checked() and not await act('vectors').is_checked() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors;assert not missing,missing;await browser.close();return {'browser':name,'passed':True,'csv_rows':sum(c['rows'] for c in counts),'modes':counts,'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 source_hash=hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch35-lab.js").read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);assert source_hash==hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch35-lab.js").read_bytes()).hexdigest();r["source_sha256"]=source_hash;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
