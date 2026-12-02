"""Isolated renderer bounds and event graphs; never counted as gated learning-loop evidence."""
import asyncio,json,math
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch25-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900})
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch25/?beat=1');await page.locator('.inquiry-card').wait_for()
   cases=[]
   specs=[('speed',i*.5) for i in range(9)]+[('slack',1+i*.1) for i in range(7)]+[('cut',.3)]
   for mode,value in specs:
    end=math.sqrt(value*value-1)/2 if mode=='slack' and value>1 else .8
    for t in sorted(set([0,end/2,end]+([.3-1e-6,.3,.3+1e-6] if mode=='cut' else []))):
     # Rebuild ensures replaying backward also uses fresh TW; not a gate bypass in learner UI.
     await page.evaluate("""([mode,value,t])=>{setPlaying(false);P.gen++;clearCards();reset();C25LAB.demonstrate(mode,value,'绘图定点检查：不计教学闭环')(n=>n==='cut'?.3:0,1.2);evalTo(mode==='slack'?.8*t/C25LAB.model(value,mode).end:t)}""",[mode,value,t])
     state=await page.locator('[data-lab=ch25]').evaluate("""p=>{
      const box=e=>{const b=e.getBBox(),m=e.getCTM(),pm=p.getCTM(),x=b.x+(m.e-pm.e)/pm.a,y=b.y+(m.f-pm.f)/pm.d;return {x,y,w:b.width,h:b.height}};
      const texts=[...p.querySelectorAll('text')].filter(e=>getComputedStyle(e).visibility!='hidden').map(e=>({text:e.textContent,...box(e)}));
      const vectors=[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d'),...box(e)}));
      return {time:+p.dataset.time,T:+p.dataset.tension,phase:p.dataset.phase,texts,vectors,
        graphs:[...p.querySelectorAll('path[data-plot]')].map(e=>({role:e.dataset.plot,d:e.getAttribute('d')}))};
     }""")
     assert abs(state['time']-t)<1e-8,(mode,value,t,state)
     for b in state['texts']:
      assert b['x']>=65 and b['x']+b['w']<=865 and b['y']>=30 and b['y']+b['h']<=870,(mode,value,t,b)
     for i,a in enumerate(state['texts']):
      for b in state['texts'][i+1:]:
       overlap_x=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x'])
       overlap_y=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])
       assert overlap_x<=1 or overlap_y<=1,(mode,value,t,'text overlap',a,b)
     for b in state['vectors']:
      if not b['d']:continue
      assert b['x']>=65 and b['x']+b['w']<=865 and b['y']>=240 and b['y']+b['h']<610,(mode,value,t,b)
     label=next(b for b in state['texts'] if b['text'].startswith('|a|'))
     for b in state['vectors']:
      if not b['d']:continue
      assert label['y']+label['h']<b['y'] or label['x']+label['w']<b['x'] or b['x']+b['w']<label['x'] or b['y']+b['h']<label['y'],(mode,value,t,label,b)
     if mode=='cut' and t>=.3:
      graph=next(g['d'] for g in state['graphs'] if g['role']=='Tension')
      assert 'L600 784L600 820' in graph,graph # same-time vertical jump, not a sloping decay
     cases.append({'mode':mode,'value':value,'t':t,'phase':state['phase'],'T':state['T']})
    if (mode,value) in [('speed',0),('speed',3),('speed',4),('slack',1.6),('cut',.3)]:
     await page.wait_for_timeout(500);await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{value}.png')))
   assert not errors,errors
   results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'errors':errors,'scope':'isolated drawing and event graph, not learning-loop validation'})
   await browser.close()
 (OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps([{'browser':r['browser'],'states':r['states'],'passed':r['passed']} for r in results]))
if __name__=='__main__':asyncio.run(main())
