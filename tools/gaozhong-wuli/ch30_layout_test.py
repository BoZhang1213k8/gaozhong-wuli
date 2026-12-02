"""Isolated full slider-domain SVG QA. Does not complete learning gates."""
import asyncio,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch30-interaction-pilot';NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
async def bounds(p,label,limit=865):
 state=await p.evaluate(BOX)
 for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<880,(label,'bounds',a)
 for i,a in enumerate(state['texts']):
  for z in state['texts'][i+1:]:
   x=min(a['x']+a['w'],z['x']+z['w'])-max(a['x'],z['x']);y=min(a['y']+a['h'],z['y']+z['h'])-max(a['y'],z['y']);assert x<=1 or y<=1,(label,'text overlap',a,z)
 for a in state['vectors']:
  if a['d']:assert a['x']>=65 and a['x']+a['w']<=865 and a['y']>265 and a['y']+a['h']<529,(label,a)
 return state
async def main():
 results=[];source_hash=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch30-lab.js').read_bytes()).hexdigest()
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch30/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode in ['height','binary']:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="height"?C30LAB.heightLab:C30LAB.binaryLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('独立绘图检查不计课堂证据');await card.locator('[data-action=predict]').click()
    for v in (list(range(-1,13)) if mode=='height' else [i/1000 for i in range(1,1001)]):
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{v:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(25)
     s=await page.evaluate('([v,mode])=>C30LAB.model(v,mode)',[v,mode]);end=s['end'];slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"');ts=[0,end/4,end/2,end] if s['valid'] else [0]
     for t in ts:
      await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);p=page.locator('[data-lab=ch30]');actual=float(await p.get_attribute('data-time'));assert abs(actual-t)<1e-8,(mode,v,t,actual);await bounds(p,(mode,v,t));z=await page.evaluate('([v,mode,t])=>C30LAB.sample(C30LAB.model(v,mode),t)',[v,mode,t]);plots=await p.evaluate('p=>[...p.querySelectorAll("path[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))');maxerr=0;maxrelative=0
      for obj in ['A','B']:
       for role in ['body','label']:
        tr=await p.locator('[data-role='+role+'-'+obj+']').get_attribute('transform');xy=list(map(float,tr.split('translate(')[1].split(')')[0].split(',')));x=365+6e-6*z['x'+obj];y=410-6e-6*z['y'+obj]
        if role=='label':x=x+21 if obj=='B' and mode=='height' else x;y=y+6 if obj=='A' else max(300,min(520,y+6))
        assert abs(xy[0]-x)<1e-7 and abs(xy[1]-y)<1e-7,(mode,v,t,role,obj,xy,x,y)
      if not s['valid']:
       assert all(not plot['d'] for plot in plots);assert not await p.get_attribute('data-energy-k');assert await p.locator('[data-role=velocity-B]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';cases.append({'mode':mode,'value':v,'t':actual,'valid':False,'max_graph_fullscale_error':0,'max_graph_relative_error_nonzero':0});continue
      for vector in await p.locator('path[data-role]').all():
       role=await vector.get_attribute('data-role');d=await vector.get_attribute('d');kind,obj=role.split('-');keys={'velocity':('vx','vy'),'force':('Fx','Fy'),'acceleration':('ax','ay')}[kind];vx,vy=z[keys[0]+obj],z[keys[1]+obj];scale=.010 if kind=='velocity' else 10 if kind=='acceleration' else .014 if mode=='height' else 3e-24
       if math.hypot(vx,vy)*scale<.0001:assert not d;continue
       tip=list(map(float,d.split('L')[0][1:].split()));x,y=(740,430) if kind=='acceleration' else (365+6e-6*z['x'+obj],410-6e-6*z['y'+obj]);assert abs(tip[0]-(x+scale*vx))<1e-7 and abs(tip[1]-(y-scale*vy))<1e-7,(mode,v,t,role,tip)
      text=await p.locator('[data-role=force-read]').text_content();nums=list(map(float,re.findall(NUM,text)))[:2]
      for value,expected in zip(nums,[math.hypot(z['FxB'],z['FyB']),math.hypot(z['axB'],z['ayB'])]):assert abs(value-expected)<=abs(expected)*.01+1e-10,(mode,v,t,text,z)
      for plot in plots:
       nums=list(map(float,re.findall(NUM,plot['d'])));pts=list(zip(nums[::2],nums[1::2]));velocity=plot['key']=='vxB';base=145 if velocity else 510;vmax=1e4 if velocity or mode=='height' else 2e25;samples=[]
       for a,b in zip(pts,pts[1:]):
        for q in [.25,.5,.75]:
         xx=a[0]+q*(b[0]-a[0]);yy=a[1]+q*(b[1]-a[1]);samples.append([end*(xx-base)/240,(795-yy)*vmax/40])
       vals=await page.evaluate('([v,mode,ts,key])=>{const s=C30LAB.model(v,mode);return ts.map(t=>C30LAB.sample(s,t)[key])}',[v,mode,[z[0] for z in samples],plot['key']])
       for (tt,value),expected in zip(samples,vals):
        err=abs(value-expected)/vmax;rel=abs(value-expected)/abs(expected) if abs(expected)>1e-6*vmax else 0;maxerr=max(maxerr,err);maxrelative=max(maxrelative,rel);assert err<=.01 and rel<=.01,(mode,v,t,plot['key'],err,rel)
      cases.append({'mode':mode,'value':v,'t':actual,'valid':True,'max_graph_fullscale_error':maxerr,'max_graph_relative_error_nonzero':maxrelative})
     if v in [-1,0,2,6,12,.001,.01,.1,.5,1]:
      await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{v:g}.png')))
    print(name,mode,len(cases),flush=True)
   statics=[]
   for fn in ['earth','weighing','neptune']:
    await page.evaluate('fn=>{P.gen++;clearCards();reset();C30LAB[fn](()=>0,10)}',fn);await page.wait_for_timeout(300);await bounds(page.locator('[data-explanation='+fn+']'),fn,1530);await page.screenshot(path=str(OUT/(name+'-'+fn+'.png')));statics.append(fn)
   assert not errors,errors;assert source_hash==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch30-lab.js').read_bytes()).hexdigest();results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'all_slider_values':1014,'static_bounds':statics,'errors':errors,'source_sha256':source_hash,'scope':'isolated SVG QA only; nonzero relative tolerance 1%, near-zero fullscale tolerance 1%'});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
if __name__=='__main__':asyncio.run(main())
