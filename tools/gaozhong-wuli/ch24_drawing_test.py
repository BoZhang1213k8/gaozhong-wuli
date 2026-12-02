import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch24-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();p=await b.new_page(viewport={'width':1440,'height':900})
   errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
   await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch24/?beat=1');await p.locator('.inquiry-card').wait_for()
   await p.screenshot(path=str(OUT/f'{name}-final-prediction.png'))
   await p.evaluate("()=>{setPlaying(false);P.gen++;clearCards();reset();C24LAB.demonstrate('disk',.6,'同盘同尺度：最终绘图定点检查')(()=>0,4.4);evalTo(2)}")
   await p.wait_for_timeout(500);await p.locator('.paused-mark').evaluate('(e)=>e.style.display="none"')
   assert 'r / m' not in await p.locator('[data-lab=ch24]').text_content()
   assert 't=2.000 s' in await p.locator('.ex-readout').inner_text()
   assert await p.locator('[data-role=extra-vectors]').is_visible()
   await p.screenshot(path=str(OUT/f'{name}-final-disk.png'))
   assert not errs,errs
   results.append({'browser':name,'passed':True,'errors':errs,'scope':'latest static drawing and initial gate; full loop is in interaction-results'})
   await b.close()
 (OUT/'final-drawing-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
asyncio.run(main())
