"""Isolated all-control SVG + true polyline interpolation QA; never learning evidence."""
import asyncio,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
from ch26_layout_test import BOX
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch29-interaction-pilot'
NUM=r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?'
async def bounds(page,p,label,limit=865):
 state=await p.evaluate(BOX)
 for a in state['texts']:assert a['x']>=60 and a['x']+a['w']<=limit and a['y']>=30 and a['y']+a['h']<880,(label,'bounds',a)
 for i,a in enumerate(state['texts']):
  for z in state['texts'][i+1:]:
   x=min(a['x']+a['w'],z['x']+z['w'])-max(a['x'],z['x']);y=min(a['y']+a['h'],z['y']+z['h'])-max(a['y'],z['y']);assert x<=1 or y<=1,(label,'text overlap',a,z)
 for a in state['vectors']:
  if a['d']:assert a['x']>=65 and a['x']+a['w']<=865 and a['y']>270 and a['y']+a['h']<550,(label,a)
 return state
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)))
   await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch29/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode in ['pair','tunnel']:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="pair"?C29LAB.pairLab:C29LAB.tunnelLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('独立绘图检查不计课堂证据');await card.locator('[data-action=predict]').click()
    for v in ([i/10 for i in range(7,31)] if mode=='pair' else [i/4 for i in range(11)]):
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{v:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
     s=await page.evaluate('([v,mode])=>C29LAB.model(v,mode)',[v,mode]);end=s['end'];slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"');ts=[0,end/2,end]
     if mode=='tunnel':
      for event in [s['entryTime'],s['centerTime']]:
       if event is not None and 0<event<end:ts.extend([event-1e-6,event,event+1e-6])
     for t in ts:
      await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);p=page.locator('[data-lab=ch29]');actual=float(await p.get_attribute('data-time'));assert abs(actual-t)<1e-10,(mode,v,t,actual);await bounds(page,p,(mode,v,t))
      z=await page.evaluate('([v,mode,t])=>C29LAB.sample(C29LAB.model(v,mode),t)',[v,mode,t])
      if mode=='pair':
       for obj in ['A','B']:
        tr=await p.locator('[data-role=label-'+obj+']').get_attribute('transform');xy=list(map(float,tr.split('translate(')[1].split(')')[0].split(',')));assert abs(xy[0]-(300+120*z['x'+obj]))<1e-8 and xy[1]==470
      else:
       text=await p.locator('[data-role=force-read]').text_content();nums=list(map(float,re.findall(NUM,text)))[:2]
       for value,expected in zip(nums,[z['F'],z['a']]):assert abs(value-expected)<=1e-12+abs(expected)*.01,(mode,v,t,text,z)
      for vector in await p.locator('path[data-role]').all():
       role=await vector.get_attribute('data-role');d=await vector.get_attribute('d');kind,obj=role.split('-');key=({'velocity':'v','force':'F','acceleration':'a'}[kind]+obj) if mode=='pair' else {'velocity':'v','force':'F','acceleration':'a'}[kind];value=z[key]
       if abs(value)<.0001:assert not d;continue
       tip=list(map(float,d.split('L')[0][1:].split()));x=(300+120*z['x'+obj]) if mode=='pair' else 360+120*z['x']
       if mode=='pair':tx,ty=(x+200*value,300 if obj=='A' else 520) if kind=='velocity' else (x+6e-8*value,384 if obj=='A' else 416) if kind=='force' else (740+100*value,345 if obj=='A' else 465)
       else:tx,ty=(x+150*value,400) if kind=='velocity' else (x+2500*value,384) if kind=='force' else (740+200*value,430)
       assert abs(tip[0]-tx)<1e-7 and abs(tip[1]-ty)<1e-7,(mode,v,t,role,tip,tx,ty)
      plots=await p.evaluate('p=>[...p.querySelectorAll("path[data-plot]")].map(e=>({key:e.dataset.plot,d:e.getAttribute("d")}))');maxerr=0;maxrelative=0
      for plot in plots:
       nums=list(map(float,re.findall(NUM,plot['d'])));pts=list(zip(nums[::2],nums[1::2]));velocity=plot['key'] in ['v','vB'];base=145 if velocity else 510;vmax=1 if velocity else 8e8 if mode=='pair' else .03;samples=[]
       for a,b in zip(pts,pts[1:]):
        for q in [.25,.5,.75]:
         xx=a[0]+q*(b[0]-a[0]);yy=a[1]+q*(b[1]-a[1]);value=(795-yy)/40 if velocity else (835-yy)*8e8/80 if mode=='pair' else (795-yy)*.03/40;samples.append([end*(xx-base)/240,value])
       vals=await page.evaluate('([v,mode,ts,key])=>{const s=C29LAB.model(v,mode);return ts.map(t=>C29LAB.sample(s,t)[key])}',[v,mode,[z[0] for z in samples],plot['key']])
       for (tt,value),expected in zip(samples,vals):
        err=abs(value-expected)/vmax;rel=abs(value-expected)/abs(expected) if abs(expected)>1e-6*vmax else 0;maxerr=max(maxerr,err);maxrelative=max(maxrelative,rel);assert err<=.01 and rel<=.01,(mode,v,t,plot['key'],err,rel)
      if mode=='tunnel' and s['centerTime'] is not None and t==s['centerTime']:assert z['x']==z['a']==z['F']==0 and z['v']!=0
      cases.append({'mode':mode,'value':v,'t':actual,'max_graph_fullscale_error':maxerr,'max_graph_relative_error_nonzero':maxrelative})
     if v in [.5,.7,.8,1,1.2,2,2.4,2.5,3,0]:
      await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+f'-layout-{mode}-{v:g}.png')))
   statics=[]
   for bid,fn,selector in [('comparison','comparison','[data-comparison=ch29]'),('outside','outside','[data-outside=ch29]')]:
    await page.evaluate('fn=>{P.gen++;clearCards();reset();C29LAB[fn](()=>0,10)}',fn);await page.wait_for_timeout(300);await bounds(page,page.locator(selector),bid,1530);await page.screenshot(path=str(OUT/(name+'-'+bid+'.png')));statics.append(bid)
   assert not errors,errors;results.append({'browser':name,'passed':True,'states':len(cases),'cases':cases,'static_bounds':statics,'errors':errors,'scope':'isolated all-control SVG QA only; graph nonzero relative tolerance 1%, near-zero fullscale 1%'});await browser.close();(OUT/'layout-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),flush=True)
if __name__=='__main__':asyncio.run(main())
