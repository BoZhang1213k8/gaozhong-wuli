"""Real two-inquiry learning flow and original questions, not an isolated renderer harness."""
import asyncio,csv,io,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch31_csv_checks import validate
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch31-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch31/'
def near(a,b,tol=5e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch31]').evaluate("p=>({dataset:{...p.dataset},text:p.textContent,plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')})),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d'),visibility:getComputedStyle(e).visibility}))})")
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
 for idx,(mode,values,answers) in enumerate([('launch',[.5,.8,1,1.1,0,.7],[8,11.31370849898476]),('sync',[.8,1,1.2,.1],[4,.5])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled();await card.locator('input[type=radio]').first.check();await text.fill('我预测越快越容易稳定环绕而且所有同周期的卫星都能对地静止');await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  for n,v in enumerate(values):
   await parameter.fill(f'{v:g}');await act('run').click();assert await parameter.is_disabled();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   if n==0:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text();slider=page.get_by_role('slider',name='回看时间',exact=True)
   for command in ['end','zero','middle']:
    if command=='zero':await slider.focus();await slider.press('Home')
    elif command=='middle':await slider.fill(f"{round(float(await slider.get_attribute('max'))/2,3):.15g}")
    z=await snapshot(page);assert z['dataset']['mode']==mode
    assert table==await card.locator('tbody').inner_text();snapshots.append({'value':v,**z})
    if command=='end':await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible();await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==(246 if mode=='launch' else 124);counts.append(validate(rows,mode))
  await page.get_by_role('textbox',name='实验证据',exact=True).fill('比较速度不同导致碰体有界与开放有限处仍有引力而圆轨道半径改变导致相对地面向不同方向漂移')
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('先检查球外无接触及观测窗实际完整周期对地静止还需赤道顺行圆轨道不能只凭同周期')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-role=velocity]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check();await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx;assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='first';ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['first','second','orbit','weightless']:
   await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch31.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  left=await page.locator('#scene').text_content()
  if bid=='q1':assert '7.9' not in left
  if bid=='q2':assert all(term not in left for term in ['高轨低速','线速度越小','周期越长'])
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('最后检查参数与教师开关保持');await act('predict').click();await parameter.fill('0.6');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)');assert await parameter.input_value()=='0.6' and await parameter.is_disabled() and await act('lock').is_checked() and not await act('vectors').is_checked() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors;assert not missing,missing;await browser.close();return {'browser':name,'passed':True,'csv_rows':sum(c['rows'] for c in counts),'modes':counts,'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 source_hash=hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch31-lab.js").read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);assert source_hash==hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch31-lab.js").read_bytes()).hexdigest();r["source_sha256"]=source_hash;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
