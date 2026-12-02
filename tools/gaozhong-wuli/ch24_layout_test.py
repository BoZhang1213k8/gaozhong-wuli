"""Isolated drawing QA after force-label coordinate fix; not a replacement for gated learning-loop tests."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch24-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900})
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch24/?beat=1');await page.locator('.inquiry-card').wait_for()
   cases=[]
   for value in [1,2,4,5,6]:
    # Deliberately exercise only the public renderer, not the lesson gates or completion state.
    await page.evaluate("""v=>{setPlaying(false);P.gen++;clearCards();reset();C24LAB.demonstrate('belt',v,'带轮布局定点复查：不计教学闭环')(()=>0,4.4);evalTo(0)}""",value)
    for t in [0,.5,.95,1,2,3,4]:
     await page.evaluate('t=>evalTo(t)',t)
     state=await page.locator('[data-lab=ch24]').evaluate("""p=>{
      const text=[...p.querySelectorAll('text')].find(e=>e.textContent.startsWith('B |F合|'));
      const local=text.getBBox(),matrix=text.transform.baseVal.consolidate().matrix,h=p.querySelector('[data-role=force]').getBBox();
      const b={x:local.x+matrix.e,y:local.y+matrix.f,width:local.width,height:local.height};
      const v=p.querySelector('path[data-point=B]:not([data-plot])'),vb=v.getBBox(),sb=v.previousElementSibling.getBBox();
      return {label:{x:b.x,y:b.y,w:b.width,h:b.height},head:{x:h.x,y:h.y,w:h.width,h:h.height},text:text.textContent,velocityRight:Math.max(vb.x+vb.width,sb.x+sb.width)};
     }""")
     b,h=state['label'],state['head']
     assert b['x']>625+(45**2+(0.15*6*70)**2)**.5+6,state # continuous full-speed velocity sweep bound
     assert b['x']>state['velocityRight']+6,state
     assert b['x']+b['w']<865,state # card begins870
     assert b['y']+b['h']<h['y']-5 or b['x']+b['w']<h['x'] or h['x']+h['w']<b['x'],state
     cases.append({'omegaB':value,'t':t,**state})
    await page.wait_for_timeout(500)
    await page.locator('.paused-mark').evaluate('(e)=>e.style.display="none"')
    await page.screenshot(path=str(OUT/(name+f'-belt-layout-{value}.png')))
   assert not errors,errors
   results.append({'browser':name,'passed':True,'cases':cases,'errors':errors,'scope':'isolated renderer/label bounds; not learning-loop evidence'})
   await browser.close()
 (OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps([{'browser':r['browser'],'passed':r['passed'],'states':len(r['cases'])} for r in results]))
asyncio.run(main())
