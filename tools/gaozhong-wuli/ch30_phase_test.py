"""Supplementary 16-angle rendering sweep; not full learning evidence."""
import asyncio,json,math,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
from ch30_layout_test import bounds,ROOT,OUT
async def main():
 results=[];h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch30-lab.js').read_bytes()).hexdigest()
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();p=await browser.new_page(viewport={'width':1440,'height':900});await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch30/?beat=1');await p.locator('.inquiry-card').wait_for();cases=[]
   for mode,values in [('height',[1,2,6,12]),('binary',[.001,.01,.1,.3,.5,1])]:
    await p.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="height"?C30LAB.heightLab:C30LAB.binaryLab;l.stage();l.ask(()=>{});}',mode);card=p.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('相位绘图验证不计课堂证据');await card.locator('[data-action=predict]').click()
    for value in values:
     await card.get_by_role('slider',name='实验参数',exact=True).fill(str(value));await card.locator('[data-action=run]').click();await p.wait_for_timeout(25);s=await p.evaluate('([v,m])=>C30LAB.model(v,m)',[value,mode]);slider=card.get_by_role('slider',name='回看时间',exact=True);await slider.evaluate('e=>e.step="any"')
     for k in range(17):
      t=s['end']*k/16;await slider.evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}))}',t);stage=p.locator('[data-lab=ch30]');actual=float(await stage.get_attribute('data-time'));assert abs(actual-t)<1e-8;await bounds(stage,(mode,value,k));z=await p.evaluate('([v,m,t])=>C30LAB.sample(C30LAB.model(v,m),t)',[value,mode,actual]);vectors=[]
      for e in await stage.locator('path[data-role]').all():
       role=await e.get_attribute('data-role');d=await e.get_attribute('d');kind,obj=role.split('-');keys={'velocity':('vx','vy'),'force':('Fx','Fy'),'acceleration':('ax','ay')}[kind];vx,vy=z[keys[0]+obj],z[keys[1]+obj];scale=.010 if kind=='velocity' else 10 if kind=='acceleration' else .014 if mode=='height' else 3e-24
       if math.hypot(vx,vy)*scale<.0001:assert not d;continue
       tip=list(map(float,d.split('L')[0][1:].split()));x,y=(740,430) if kind=='acceleration' else (365+6e-6*z['x'+obj],410-6e-6*z['y'+obj]);assert abs(tip[0]-x-scale*vx)<1e-7 and abs(tip[1]-y+scale*vy)<1e-7;vectors.append(role)
      cases.append({'mode':mode,'value':value,'phase_fraction':k/16,'t':actual,'vectors_checked':vectors})
      if k in [3,11,12] and value in [12,1]:await p.locator('.paused-mark').evaluate('e=>e.style.display="none"');await p.screenshot(path=str(OUT/(name+f'-phase-{mode}-{value:g}-{k}.png')))
   assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch30-lab.js').read_bytes()).hexdigest();results.append({'browser':name,'passed':True,'states':len(cases),'source_sha256':h,'cases':cases,'scope':'isolated 16-angle sweep, 10 representative initial conditions only'});await browser.close();print(name,len(cases),flush=True);(OUT/'phase-results.json').write_text(json.dumps(results,indent=2)+'\n')
if __name__=='__main__':asyncio.run(main())
