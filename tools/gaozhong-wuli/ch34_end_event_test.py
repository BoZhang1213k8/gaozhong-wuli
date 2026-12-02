"""Real native range at exact/adjacent turning times and T. UI event restoration is not kernel clamping."""
import asyncio,hashlib,json,math
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch34-interaction-pilot'
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch34/?beat=1');card=page.locator('.inquiry-card');await card.wait_for();await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('原生事件回看核验不计完整实测');await card.locator('[data-action=predict]').click();cases=[]
   for A in [.5,.5625,.625,1,17/16,2]:
    await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{A:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30);slider=card.get_by_role('slider',name='回看时间',exact=True);assert await slider.get_attribute('step')=='any';table=await card.locator('tbody').inner_text()
    await slider.focus();await slider.press('End');end=await page.locator('[data-lab=ch34]').evaluate('p=>({...p.dataset})');assert float(end['time'])==4 and end['samplekind']=='final' and float(end['vy'])==0 and float(end['speed'])==1
    await slider.press('Home');initial=await page.locator('[data-lab=ch34]').evaluate('p=>({...p.dataset})');assert float(initial['time'])==0 and initial['samplekind']=='initial'
    turns=[]
    if A>.5625:
     turn=2*(1-.5625/A)
     for offset in [0,-64*math.ulp(1.0)*4,64*math.ulp(1.0)*4]:
      target=turn+offset;raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw);z=await page.locator('[data-lab=ch34]').evaluate('p=>({...p.dataset})');native=await slider.input_value();turns.append({'target':target,'native_value':native,'ui':z})
      if offset==0:assert float(z['time'])==turn and z['samplekind']=='turning' and float(z['vy'])==0 and float(z['speed'])==1
      else:assert float(z['time'])!=turn and z['samplekind']=='uniform' and float(z['vy'])!=0
     scientific=await page.evaluate('([A,t])=>C34LAB.sample(C34LAB.model(A),t)',[A,turn-64*math.ulp(1.0)*4]);assert scientific['t']!=turn and scientific['samplekind']=='uniform'
    assert await card.locator('tbody').inner_text()==table and await card.locator('tbody tr').count()==0
    cases.append({'A':A,'native_End':end,'native_Home':initial,'turning':turns});await card.locator('[data-action=reset]').click()
   assert await card.locator('[data-action=csv]').is_disabled();assert not await card.locator('[data-role=rebuild]').is_visible();results.append({'browser':name,'passed':True,'cases':cases,'source_sha256':h,'scope':__doc__});await browser.close()
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch34-lab.js').read_bytes()).hexdigest();(OUT/'end-event-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],len(r['cases'])) for r in results])
if __name__=='__main__':asyncio.run(main())
