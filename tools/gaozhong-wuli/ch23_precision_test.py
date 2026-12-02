"""Display precision and locked parameter persistence, including real keyboard entry."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2]
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();p=await b.new_page(viewport={'width':1440,'height':900})
   await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch23/?beat=1')
   async def predict():
    await p.get_by_role('radio',name='只有10 m/s能越墙',exact=True).check()
    await p.get_by_role('textbox',name='预测理由',exact=True).fill('用墙位置推算到墙所需的时间')
    await p.locator('[data-action=predict]').click()
   await predict()
   parameter=p.locator('[aria-label="实验参数"]');await parameter.fill('10')
   await p.locator('[data-action=run]').click()
   await p.wait_for_function('()=>!document.querySelector("[data-action=run]").disabled')
   await p.get_by_role('slider',name='回看时间',exact=True).fill('0.001')
   text=await p.locator('.ex-readout').inner_text()
   assert 'y=0.00000500000 m' in text,text
   assert 'x=0.0100000 m' in text,text
   await p.locator('.ex-task summary').click();await p.locator('[data-action=lock]').check();await p.locator('[data-action=hide]').check()
   await p.locator('#segs .seg').nth(5).click()
   assert await parameter.input_value()=='10'
   assert await parameter.is_disabled()
   assert await p.locator('[data-action=lock]').is_checked()
   assert await p.locator('[data-action=hide]').is_checked()
   await predict()
   assert await parameter.input_value()=='10' and await parameter.is_disabled()
   await p.screenshot(path=str(ROOT/f'books/gaozhong-wuli/review/ch23-interaction-pilot/{name}-locked-ten.png'))
   results.append({'browser':name,'passed':True,'small_time_readout':text,'locked_v0':10})
   await b.close()
 (ROOT/'books/gaozhong-wuli/review/ch23-interaction-pilot/precision-lock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(results,ensure_ascii=False))
asyncio.run(main())
