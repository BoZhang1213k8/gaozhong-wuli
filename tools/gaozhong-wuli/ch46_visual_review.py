"""Capture exact event/review times using actual exported session; no new complete trial or scientific suite."""
import asyncio,json,os,hashlib,traceback
from pathlib import Path
from playwright.async_api import async_playwright
R=Path(__file__).resolve().parents[2];O=Path(os.environ['CH46_TEST_OUT']);STORAGE='gaozhong-wuli:ch46:inquiry:v1'
async def main():
 result=[]
 async with async_playwright()as pw:
  for name in ['chromium','firefox']:
   log=json.loads((O/f'{name}-learning-log.json').read_text());browser=await getattr(pw,name).launch();page=await browser.new_page(viewport=dict(width=1440,height=900));await page.add_init_script('localStorage.setItem('+json.dumps(STORAGE)+','+json.dumps(json.dumps(log,ensure_ascii=False))+')');await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch46/?review');await page.wait_for_function('typeof Ch46UI!=="undefined"');await page.locator('#cover').click();c=page.locator('#ui');captures=[]
   for prefix,mode in [('a','longitudinal'),('b','transverse')]:
    await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',prefix+'-observe')
    trials=[t for t in log['trials']if t['complete']is True and t['mode']==mode]
    settings=[(10,[1]),(12,[.5,.75,1])]if prefix=='a'else[(-.8,[1]),(.8,[1]),(1.6,[1]),(.4,[.25,.5,.75,1])]
    for U,fractions in settings:
     trial=next(t for t in trials if t['parameter_value']==U);await c.locator('#ch46-review-trial').select_option(trial['id']);model=(await page.evaluate('Ch46UI.snapshot()'))['model']
     for fraction in fractions:
      t=model['t_end_s']*fraction;await c.locator('#ch46-time').fill(str(t));await page.locator('#ch46-readout').scroll_into_view_if_needed();await page.screenshot(path=str(O/f'{name}-event-{prefix}-{U}-{fraction}.png'));captures.append(dict(prefix=prefix,U_V=U,fraction=fraction,t_s=t))
   # Actual teacher navigation is not permission to submit or complete downstream answers.
   assert len([t for t in (await page.evaluate('Ch46UI.snapshot()'))['trials']if t['complete']is True])==14
   await browser.close();result.append(dict(browser=name,captures=captures,no_new_trials=True));(O/'visual-event-captures.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':asyncio.run(main())
