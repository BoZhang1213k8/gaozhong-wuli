"""Isolated all-control SVG/graph/sector QA. Does not mark learning gates complete."""
import asyncio,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch28-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch28/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode in ['launch','scale']:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="launch"?C28LAB.launch:C28LAB.scaleLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('独立绘图检查不计课堂证据');await card.locator('[data-action=predict]').click()
    for v in ([i/10 for i in range(21)] if mode=='launch' else [.5,.75,1,1.25,1.5,1.75,2]):
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{v:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
     end=await page.evaluate('([v,mode])=>C28LAB.model(v,mode).end',[v,mode]);slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"')
     for t in [0,end/2,end]:
      await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);p=page.locator('[data-lab=ch28]');state=await p.evaluate(BOX);actual=float(await p.get_attribute('data-time'));assert abs(actual-t)<1e-9,(mode,v,t,actual)
      for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=865 and a['y']>=30 and a['y']+a['h']<880,(mode,v,t,a)
      for i,a in enumerate(state['texts']):
       for z in state['texts'][i+1:]:
        x=min(a['x']+a['w'],z['x']+z['w'])-max(a['x'],z['x']);y=min(a['y']+a['h'],z['y']+z['h'])-max(a['y'],z['y']);assert x<=1 or y<=1,(mode,v,t,'text overlap',a,z)
      for a in state['vectors']:
       if a['d']:assert a['x']>=65 and a['x']+a['w']<=865 and a['y']>230 and a['y']+a['h']<585,(mode,v,t,a)
      # Actual render bounds of all geometric tracks and arrows, not just the current point.
      tracks=await p.evaluate('p=>[...p.querySelectorAll("path")].filter(e=>e.getAttribute("stroke")==="#2f6fd0").map(e=>{const b=e.getBBox();return {x:b.x,y:b.y,w:b.width,h:b.height}})')
      plots=await p.evaluate('p=>[...p.querySelectorAll("path[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))');maxerr=0;maxrelative=0
      for plot in plots:
       nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));xbase=145 if plot['key']=='speed' else 510;vmax=4 if plot['key']=='speed' else 2.1 if mode=='launch' else 12.5;x0,y0=nums[:2];samples=[]
       for off in range(2,len(nums),6):
        xc,yc,xd,yd,x1,y1=nums[off:off+6]
        for q in [.25,.5,.75]:
         xx=(1-q)**3*x0+3*(1-q)**2*q*xc+3*(1-q)*q*q*xd+q**3*x1;yy=(1-q)**3*y0+3*(1-q)**2*q*yc+3*(1-q)*q*q*yd+q**3*y1;samples.append([end*(xx-xbase)/240,(835-yy)*vmax/70])
        x0,y0=x1,y1
       vals=await page.evaluate('([v,mode,ts,key])=>{const s=C28LAB.model(v,mode);return ts.map(t=>C28LAB.sample(s,t)[key])}',[v,mode,[z[0] for z in samples],plot['key']])
       for (tt,value),expected in zip(samples,vals):
        err=abs(value-expected)/vmax;rel=abs(value-expected)/abs(expected) if abs(expected)>1e-6 else 0;maxerr=max(maxerr,err);maxrelative=max(maxrelative,rel);assert err<=.01 and rel<=.01,(mode,v,t,plot['key'],err,rel)
      areas=[]
      for path in await p.locator('[data-sector]').all():
       d=await path.get_attribute('d');nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',d)));pts=list(zip(nums[::2],nums[1::2]));area=abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pts,pts[1:]+pts[:1])))/2/60**2;expected=float(await p.get_attribute('data-sector-area'));assert abs(area-expected)/expected<.01 if expected>1e-9 else abs(area)<1e-10,(mode,v,t,area,expected);areas.append(area)
      cases.append({'mode':mode,'value':v,'t':actual,'max_graph_fullscale_error':maxerr,'max_graph_relative_error_nonzero':maxrelative,'polygon_sector_areas':areas})
     if v in [0,.4,.8,1,1.2,1.5,2]:
      await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{v:g}.png')))
   assert not errors,errors;results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'errors':errors,'scope':'isolated all-control SVG QA only'});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
if __name__=='__main__':asyncio.run(main())
