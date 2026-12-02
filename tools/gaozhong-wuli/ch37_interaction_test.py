"""Actual two-inquiry UI flow, real downloaded CSV, original seven questions; not bypass harness."""
import os
import asyncio,csv,io,json,hashlib,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
from ch37_csv_checks import validate,expected,close
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch37-interaction-pilot';OUT=Path(os.environ.get('CH37_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True);BASE='http://127.0.0.1:8765/gaozhong-wuli/ch37/'
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text})if m.type in ['warning','error']else None)
 for i in [2,3,10,13]:
  await page.goto(BASE+f'?beat={i}&t=20');await page.locator('.inquiry-card').wait_for();assert await page.evaluate('P.i')==1 and await page.evaluate('P.audio===null')
 c=page.locator('.inquiry-card');act=lambda n:c.locator(f'[data-action="{n}"]');role=lambda n:c.locator(f'[data-role="{n}"]');par=c.locator('[aria-label=实验参数]');reason=c.get_by_role('textbox',name='预测理由',exact=True)
 assert await act('vectors').is_checked();assert await page.locator('[data-vector-head=v]').evaluate('e=>e.getClientRects().length')==0
 assert await par.is_disabled()and await act('csv').is_disabled();assert not await role('rebuild').is_visible();await act('predict').click();assert await par.is_disabled()
 await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
 await reason.fill('a');await reason.focus()
 for key in ['Space','f','c','Enter','Home']:await reason.press(key)
 assert await reason.input_value()=='a fc\n'and await page.evaluate('P.i')==1
 await page.context.add_init_script('window.print=()=>{window.__printed=true}')
 async with page.expect_popup()as pi:await act('paper').click()
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');prepaper=await popup.locator('body').inner_text();assert '0.108 J'not in prepaper and '1.04 J/kg'not in prepaper;await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 counts=[];states=[];evidence='=SUM(1,2) 纸带21点与19个可估计中点,保留逗号和双引号"\n下一行'
 for idx,(mode,values,answers)in enumerate([('origin',[0,50,100,150,200,100],[.7,.108]),('clock',[10,15,20,25,40,20],[4,1.04])],1):
  assert await page.evaluate('P.i')==idx and await par.is_disabled();await c.locator('input[type=radio]').first.check();await reason.fill('我原来以为第一个记录点就是静止释放点，残差都来自摩擦,保留引号"\n原话待订正');await act('predict').click();assert not await par.is_disabled();assert not await c.locator('.iq-answer').is_visible()
  await act('run').click();await page.wait_for_timeout(80);await act('reset').click();assert await c.locator('tbody tr').count()==0 and await act('csv').is_disabled()
  for n,v in enumerate(values):
   print(name,mode,v,flush=True);await par.fill(f'{v:g}');await act('run').click();assert await par.is_disabled();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   if n==0:assert not await role('rebuild').is_visible()
   tab=await c.locator('tbody').inner_text();slider=c.get_by_role('slider',name='回看时间',exact=True);assert await slider.get_attribute('step')=='any'
   for t in [.4,0,.2]:
    if t==.4:await slider.focus();await slider.press('End')
    elif t==0:await slider.focus();await slider.press('Home')
    else:await slider.fill('0.2')
    data=await page.locator('[data-lab=ch37]').evaluate('e=>({...e.dataset})');close(float(data['time']),t);
    if t==.2 and(mode=='origin'or v==20):assert '残差=≈0J/kg'in await c.locator('.ex-readout').inner_text()
    assert tab==await c.locator('tbody').inner_text();states.append({'mode':mode,'control':v,'t':t,'dataset':data})
   await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible();await act('rebuild').click();assert not await c.locator('.iq-answer').is_visible()
  await c.get_by_role('textbox',name='实验证据',exact=True).fill(evidence);await c.get_by_role('textbox',name='重构理由',exact=True).fill('记录起点不是释放点；对称差分只用相邻位置和独立已知周期。初末点没有对称邻点不能估计；误设分析周期不改变原始纸带。不能用守恒预期倒改周期自证。');await act('rebuild').click();assert await c.locator('.iq-answer').is_visible()
  await c.locator('.ex-task summary').click();await act('lock').check();assert await par.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-vector-head=v]').evaluate('e=>e.getClientRects().length')==0;await act('vectors').check();await act('hide').check();assert not await c.locator('.iq-answer').is_visible()and await act('finish').is_disabled();assert await page.evaluate('CHAPTER.guardStep(13)')==idx;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  inputs=c.locator('input[type=number]');await inputs.nth(0).fill(str(answers[0]));await inputs.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await inputs.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await inputs.nth(0).fill('99');assert await act('finish').is_disabled();await inputs.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_download()as di:await act('csv').click()
  dl=await di.value;p=OUT/(name+'-'+mode+'-raw.csv');await dl.save_as(str(p));rows=list(csv.DictReader(io.StringIO(p.read_text(encoding='utf-8-sig'))));counts.append(validate(rows,mode,values))
  groups={}
  for row in rows:groups.setdefault(row['trial'],[]).append(row)
  seq=list(groups.values());a=seq[values.index(values[-1])];b=seq[-1];assert len(a)==len(b)
  physical=list(rows[0])[:29];assert all(all(x[k]==y[k]for k in physical if k!='trial')for x,y in zip(a,b))
  assert all(row['written_evidence']=="'"+evidence and json.loads(row['learning_trace'])[-1]['evidence']==evidence and ','in row['prediction_reason']and '\n'in row['prediction_reason']and '"'in row['prediction_reason']and len(json.loads(row['transfer_inputs']))==2 for row in rows)
  async with page.expect_download()as ji:await act('log').click()
  log=await ji.value;lp=OUT/(name+'-'+mode+'-learning.json');await log.save_as(str(lp));trace=json.loads(lp.read_text());assert trace['mode']==mode and trace['entries'][-1]['evidence']==evidence
  async with page.expect_popup()as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');paper=await popup.locator('body').inner_text();assert '0.108 J'not in paper and '1.04 J/kg'not in paper;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');assert len(ids)==14;replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);d=await page.evaluate('P.end')
  for t in [round(d*.55,2),round(d-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['principle','error','methodcard']:await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch37.json').read_text())
 for b in data['beats']:
  if 'question'not in b:continue
  q=b['question'];await page.evaluate('i=>seek(i,false)',ids.index(b['id']));await lesson.wait_question(page,q);left=await page.locator('#scene').text_content()
  assert not any(t in left for t in ['正确答案：','2 m/s','质量可以约去']),(b['id'],left)
  if b['id']=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await c.locator('input[type=radio]').first.check();await reason.fill('重播检查参数持久与新的预测门禁');await act('predict').click();await par.fill('150');await c.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)');assert await par.input_value()=='150'and await par.is_disabled()and await act('lock').is_checked()and not await act('vectors').is_checked()and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await c.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors and not missing,(errors,missing);await browser.close();return{'browser':name,'passed':True,'csv_rows':sum(c['rows']for c in counts),'modes':counts,'states':states,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in ['chromium','firefox']:
    r=await run(pw,name);assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();r['source_sha256']=h;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'PASS',r['csv_rows'],flush=True)
 except Exception:
  (OUT/'interaction-test-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
