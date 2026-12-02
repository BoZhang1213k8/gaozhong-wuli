"""Display-only regression after two title baseline changes. Restore original completed session; no new trials or independent kernel suite."""
import asyncio,json,hashlib,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch46_science import VALUES
from ch46_geometry import CAPTURE,validate
R=Path(__file__).resolve().parents[2];O=R/'books/gaozhong-wuli/review/ch46-interaction-pilot';OUT=O/'runtime-004-label-only';OUT.mkdir(exist_ok=False)
source=R/'site/gaozhong-wuli/lib/ch46-lab.js';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();before=sha(source)
BBOX="""() => {const root=document.querySelector('#ch46-canvas');const a=root.querySelector('[data-ch46="a"] [data-part="y-label"]');const energy=root.querySelector('[data-ch46="energy-bars"]');const title=[...energy.querySelectorAll('text')].find(t=>t.textContent==='能量 / J（负值向左）');const scale=[...energy.querySelectorAll('text')].find(t=>t.textContent==='固定3×10¹⁹ px/J');return [a,title,scale].map(e=>{const b=e.getBBox();return {text:e.textContent,x:b.x,y:b.y,w:b.width,h:b.height}})}"""
async def main():
 results=[]
 try:
  async with async_playwright()as pw:
   for name in ['chromium','firefox']:
    log=json.loads((O/f'runtime-002/{name}-learning-log.json').read_text());browser=await getattr(pw,name).launch();page=await browser.new_page(viewport=dict(width=1440,height=900));errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.add_init_script('localStorage.setItem("gaozhong-wuli:ch46:inquiry:v1",'+json.dumps(json.dumps(log,ensure_ascii=False))+')');await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch46/?review');await page.wait_for_function('typeof Ch46UI!=="undefined"');await page.locator('#cover').click();c=page.locator('#ui');states=[];boxes=[];captures=[]
    async def snap():return await page.evaluate('Ch46UI.snapshot()')
    async def check():
     states.append(validate(await snap(),await page.evaluate(CAPTURE)));b=await page.evaluate(BBOX);assert b[0]['y']+b[0]['h']<b[1]['y'],b;assert b[1]['y']+b[1]['h']<b[2]['y'],b;boxes.append(b)
    for prefix,mode in [('a','longitudinal'),('b','transverse')]:
     await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',prefix+'-observe');control=c.locator('#ch46-parameter');await control.focus();await control.press('Home')
     for i,value in enumerate(VALUES[mode]):
      if i:await control.press('ArrowRight')
      assert(await snap())['parameter_value']==value;await check()
     trials=[t for t in log['trials']if t['complete']is True and t['mode']==mode]
     for trial in trials:
      await c.locator('#ch46-review-trial').select_option(trial['id']);model=(await snap())['model']
      for fraction in [0,.25,.5,.75,1]:
       await c.locator('#ch46-time').fill(str(model['t_end_s']*fraction));await check()
     settings=[(10,[1]),(12,[.5,.75,1])]if prefix=='a'else[(-.8,[1]),(.8,[1]),(1.6,[1]),(.4,[.25,.5,.75,1])]
     for U,fractions in settings:
      trial=next(t for t in trials if t['parameter_value']==U);await c.locator('#ch46-review-trial').select_option(trial['id']);m=(await snap())['model']
      for fraction in fractions:
       t=m['t_end_s']*fraction;await c.locator('#ch46-time').fill(str(t));await page.locator('#ch46-readout').scroll_into_view_if_needed();file=f'{name}-event-{prefix}-{U}-{fraction}.png';await page.screenshot(path=str(OUT/file));captures.append(file)
    assert len(states)==103
    for w,h in [(900,600),(844,390),(390,844)]:
     await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;file=f'{name}-{w}x{h}.png';await page.screenshot(path=str(OUT/file));captures.append(file)
    final=await snap();assert final['trials']==log['trials'];assert not errors;assert sha(source)==before
    results.append(dict(browser=name,passed=True,states=len(states),geometry_checks=sum(s['checks']for s in states),visible_scalars=sum(s['visible_scalars']for s in states),label_boxes=boxes,exact_original_trials_preserved=True,new_trials=0,captures=captures,errors=errors));await browser.close();(OUT/'label-regression.json').write_text(json.dumps(dict(source_sha256=before,results=results,scope=__doc__),ensure_ascii=False,indent=2)+'\n');print(name,'103 actual geometry states, label bboxes and14 captures passed',flush=True)
 except Exception:
  (OUT/'failure.txt').write_text(traceback.format_exc());raise
asyncio.run(main())
