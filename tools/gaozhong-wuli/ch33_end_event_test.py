"""Isolated actual native End event and opacity regression. Scrubbing must NEVER count as a completed trial."""
import asyncio,hashlib,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch33-interaction-pilot'
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest();result=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();p=await b.new_page();await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch33/?beat=1');await p.locator('.inquiry-card').wait_for()
   await p.evaluate('()=>{setPlaying(false);P.gen++;clearCards();reset();C33LAB.speedLab.stage();C33LAB.speedLab.ask(()=>{});}');c=p.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_label('预测理由',exact=True).fill('仅原生末端回归不计完整运行');await c.locator('[data-action=predict]').click();states=[]
   for value in [3.5,0]:
    await c.get_by_label('实验参数',exact=True).fill(f'{value:g}');await c.locator('[data-action=run]').click();await p.wait_for_timeout(30);slider=c.get_by_label('回看时间',exact=True);end=float(await slider.get_attribute('max'));await slider.press('Home');await slider.press('End')
    s=await p.locator('[data-lab=ch33]').evaluate('p=>({...p.dataset})');assert float(s['time'])==end and (s['targetReached']=='true')==(value>0)
    assert float(await p.locator('[data-plot=Fx-x-area]').get_attribute('opacity'))==.18
    if value:
     await slider.fill(await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',end*(1-1e-10)))
     before=await p.locator('[data-lab=ch33]').evaluate('p=>({...p.dataset})');assert before['targetReached']=='false' and float(before['time'])<end
    else:before=None
    assert await c.locator('tbody tr').count()==0 and await c.locator('[data-action=csv]').is_disabled() and not await c.locator('[data-role=rebuild]').is_visible()
    states.append({'value':value,'native_end':s,'distinct_before_end':before,'opacity':.18,'scrub_did_not_record':True})
   await b.close();result.append({'browser':name,'passed':True,'states':states,'source_sha256':h,'scope':__doc__})
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest();(OUT/'end-event-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['passed']) for r in result])
if __name__=='__main__':asyncio.run(main())
