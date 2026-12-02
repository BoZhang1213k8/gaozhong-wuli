"""Isolated rendering bounds, label collisions and quotient convergence; not gated learning evidence."""
import asyncio,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch26-interaction-pilot'
BOX="""p=>{
 const box=e=>{const b=e.getBBox(),m=e.getCTM(),pm=p.getCTM();return {x:b.x+(m.e-pm.e)/pm.a,y:b.y+(m.f-pm.f)/pm.d,w:b.width,h:b.height}};
 return {texts:[...p.querySelectorAll('text')].filter(e=>getComputedStyle(e).visibility!='hidden').map(e=>({text:e.textContent,...box(e)})),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d'),...box(e)}))};
}"""
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch26/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for alpha in [i*.5 for i in range(-4,5)]:
    end=await page.evaluate('a=>C26LAB.model(a).end',alpha);stop=await page.evaluate('a=>C26LAB.model(a).stopTime',alpha)
    times=[0,end/2,end]+([stop] if stop is not None else [])
    for t in sorted(set(times)):
     await page.evaluate("""([a,t])=>{setPlaying(false);P.gen++;clearCards();reset();C26LAB.demonstrate(a)(()=>0,1.4);evalTo(t/C26LAB.model(a).end)}""",[alpha,t])
     p=page.locator('[data-lab=ch26]');state=await p.evaluate(BOX);actual=float(await p.get_attribute('data-time'));assert abs(actual-t)<1e-9
     for b in state['texts']:assert b['x']>=65 and b['x']+b['w']<=865 and b['y']>=30 and b['y']+b['h']<870,(alpha,t,b)
     for i,a in enumerate(state['texts']):
      for b in state['texts'][i+1:]:
       x=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']);y=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']);assert x<=1 or y<=1,(alpha,t,'text overlap',a,b)
     for b in state['vectors']:
      if b['d']:assert b['x']>=65 and b['x']+b['w']<=865 and b['y']>250 and b['y']+b['h']<600,(alpha,t,b)
     plots=await p.evaluate('(p)=>[...p.querySelectorAll("path[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))')
     max_error=0
     for plot in plots:
      nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])))
      if plot['key']=='an':
       assert 'Q' in plot['d'];x0,y0,xc,yc,x1,y1=nums
       for i in range(21):
        q=i/20;xx=(1-q)**2*x0+2*(1-q)*q*xc+q*q*x1;yy=(1-q)**2*y0+2*(1-q)*q*yc+q*q*y1
        time=(xx-510)/240;actual=(820-yy)/90*4;expected=(1+alpha*time)**2;assert abs(actual-expected)<1e-9
      else:
       pts=list(zip(nums[::2],nums[1::2]));xbase=145 if plot['key']=='speed' else 510;vmax=2 if plot['key']=='speed' else 4
       for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        time=((x0+x1)/2-xbase)/240;actual=(820-(y0+y1)/2)/90*vmax
        expected=abs(1+alpha*time) if plot['key']=='speed' else math.hypot((1+alpha*time)**2,alpha)
        error=abs(actual-expected)/expected if expected else abs(actual-expected);max_error=max(max_error,error)
        assert error<=.01,(alpha,t,plot['key'],time,error)
     cases.append({'alpha':alpha,'t':t,'phase':await p.get_attribute('data-phase'),'max_graph_interpolation_relative_error':max_error})
    if alpha in [-2,0,2]:await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('(e)=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{alpha}.png')))
   for mode in ['difference','compare']:
    for t in [0,.5,1]:
     await page.evaluate("""([mode,t])=>{setPlaying(false);P.gen++;clearCards();reset();C26LAB[mode](()=>0,1.4);evalTo(t)}""",[mode,t]);state=await page.locator('#scene > g').first.evaluate(BOX)
     for b in state['texts']:assert b['x']>=60 and b['x']+b['w']<1510 and b['y']>=30 and b['y']+b['h']<875,(mode,t,b)
     for i,a in enumerate(state['texts']):
      for b in state['texts'][i+1:]:
       x=min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x']);y=min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y']);assert x<=1 or y<=1,(mode,t,'text overlap',a,b)
     cases.append({'mode':mode,'clip_t':t})
    await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('(e)=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}.png')))
   assert not errors,errors
   results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'errors':errors,'scope':'isolated drawing only'});await browser.close()
 (OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps([{'browser':r['browser'],'passed':r['passed'],'states':r['states']} for r in results]))
if __name__=='__main__':asyncio.run(main())
