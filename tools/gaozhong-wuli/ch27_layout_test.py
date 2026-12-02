"""Isolated SVG bounds/arrow/graph QA. Not a replacement for the gated classroom test."""
import asyncio,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch27-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();page=await b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch27/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode in ['exterior','interior']:
    # Isolated harness invokes the real stage and ask, not marking either lesson complete.
    await page.evaluate("""mode=>{setPlaying(false);P.gen++;clearCards();reset();C27LAB[mode].stage();C27LAB[mode].ask(()=>{});} """,mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('布局专项不计课堂完成');await card.locator('[data-action=predict]').click()
    for v in [i*.5 for i in range(11)]:
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{v:g}');await card.locator('[data-action=run]').click();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
     s=await page.evaluate('([v,mode])=>{const s=C27LAB.model(v,mode);return {end:s.end,release:s.releaseTime}}',[v,mode]);times=[0,s['end']/2,s['end']]
     if s['release'] is not None and s['release']<=s['end']:times.extend([s['release'],max(0,s['release']-1e-6),min(s['end'],s['release']+1e-6)])
     slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"')
     for t in sorted(set(times)):
      await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);p=page.locator('[data-lab=ch27]');state=await p.evaluate(BOX)
      for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=865 and a['y']>=30 and a['y']+a['h']<875,(mode,v,t,a)
      for i,a in enumerate(state['texts']):
       for z in state['texts'][i+1:]:
        x=min(a['x']+a['w'],z['x']+z['w'])-max(a['x'],z['x']);y=min(a['y']+a['h'],z['y']+z['h'])-max(a['y'],z['y']);assert x<=1 or y<=1,(mode,v,t,'text overlap',a,z)
      for a in state['vectors']:
       if a['d']:assert a['x']>=60 and a['x']+a['w']<=865 and a['y']>210 and a['y']+a['h']<540,(mode,v,t,a)
      plots=await p.evaluate('p=>[...p.querySelectorAll("path[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))');maxerr=0;maxrelative=0
      for plot in plots:
       nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));xbase=145 if plot['key']=='speed' else 510;vmax=8 if plot['key']=='speed' else 80
       x0,y0=nums[:2];samples=[]
       for offset in range(2,len(nums),6):
        xc,yc,xd,yd,x1,y1=nums[offset:offset+6]
        for q in [.25,.5,.75]:
         xx=(1-q)**3*x0+3*(1-q)**2*q*xc+3*(1-q)*q*q*xd+q**3*x1;yy=(1-q)**3*y0+3*(1-q)**2*q*yc+3*(1-q)*q*q*yd+q**3*y1;samples.append([(.6*(xx-xbase)/240),(820-yy)*vmax/90])
        x0,y0=x1,y1
       vals=await page.evaluate('([v,mode,ts,key])=>{const s=C27LAB.model(v,mode);return ts.map(t=>C27LAB.sample(s,t)[key])}',[v,mode,[z[0] for z in samples],plot['key']])
       for (tt,actual),expected in zip(samples,vals):
        err=abs(actual-expected)/vmax;rel=abs(actual-expected)/abs(expected) if abs(expected)>1e-6 else 0;maxerr=max(maxerr,err);maxrelative=max(maxrelative,rel);assert err<=.01 and rel<=.01,(mode,v,t,plot['key'],err,rel)
      cases.append({'mode':mode,'v0':v,'t':t,'max_fullscale_graph_error':maxerr,'max_relative_graph_error_nonzero':maxrelative})
     if v in [0,2,3,5]:
      await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{v}.png')))
   await page.evaluate('()=>{setPlaying(false);P.gen++;clearCards();reset();C27LAB.train(()=>0,1)}');state=await page.locator('#scene > g').first.evaluate(BOX)
   for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<1535 and a['y']>=30 and a['y']+a['h']<875,('train',a)
   for i,a in enumerate(state['texts']):
    for z in state['texts'][i+1:]:
     x=min(a['x']+a['w'],z['x']+z['w'])-max(a['x'],z['x']);y=min(a['y']+a['h'],z['y']+z['h'])-max(a['y'],z['y']);assert x<=1 or y<=1,('train',a,z)
   await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-layout-train.png')))
   assert not errors,errors;results.append({'browser':name,'passed':True,'states':len(cases)+1,'cases':cases,'errors':errors,'scope':'isolated SVG QA only'});await b.close()
   (OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases)+1,flush=True)
if __name__=='__main__':asyncio.run(main())
