"""Native range exact first-stop/turn/end and outside-restoration-band neighbours, not synthetic learning evidence."""
import asyncio,hashlib,json,math
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch35-interaction-pilot'
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch35-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900});await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch35/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for mode,values in [('speed',[0,1,2.25,4]),('force',[-4,-3.5,-3,-2,-1.5,-1,-.5,0,4])]:
    await page.evaluate('mode=>{setPlaying(false);P.gen++;clearCards();reset();const l=mode==="speed"?C35LAB.speedLab:C35LAB.forceLab;l.stage();l.ask(()=>{});}',mode)
    card=page.locator('.inquiry-card');await card.locator('input[type=radio]').first.check();await card.get_by_role('textbox',name='预测理由',exact=True).fill('原生事件精确与带外邻点核验不计实测');await card.locator('[data-action=predict]').click()
    for control in values:
     await card.get_by_role('slider',name='实验参数',exact=True).fill(f'{control:g}');await card.locator('[data-action=run]').click();await page.wait_for_timeout(30)
     slider=card.get_by_role('slider',name='回看时间',exact=True);assert await slider.get_attribute('step')=='any';table=await card.locator('tbody').inner_text()
     await slider.focus();await slider.press('End');end=await page.locator('[data-lab=ch35]').evaluate('p=>({...p.dataset})');assert float(end['time'])==4
     assert float(end['vx'])==(0 if mode=='speed' else 2+2*control)
     if mode=='speed':assert float(end['friction'])==0 and float(end['ax'])==0
     if mode=='force' and control==-1:assert end['samplekind']=='zero-speed' and float(end['ax'])==-.5
     await slider.press('Home');initial=await page.locator('[data-lab=ch35]').evaluate('p=>({...p.dataset})');assert float(initial['time'])==0
     event=control if mode=='speed' else -4/control if control<0 else None;probes=[]
     if event is not None and 0<=event<=4:
      offsets=[0]+([-64*math.ulp(1.)*4] if event>0 else [])+([64*math.ulp(1.)*4] if event<4 else [])
      for offset in offsets:
       target=event+offset;raw=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',target);await slider.fill(raw);z=await page.locator('[data-lab=ch35]').evaluate('p=>({...p.dataset})')
       if offset==0:
        assert float(z['time'])==event and float(z['vx'])==0 and z['samplekind']==('first-stop' if mode=='speed' else 'turn' if event<4 else 'zero-speed')
        if mode=='speed':assert float(z['ax'])==0 and float(z['friction'])==0
        else:assert float(z['ax'])==control/2
       else:
        assert float(z['time'])!=event and z['samplekind']=='uniform'
        if mode=='force':assert float(z['vx'])!=0 and (float(z['vx'])>0)==(offset<0)
        elif offset<0:assert float(z['vx'])>0 and float(z['friction'])==-2
        else:assert float(z['vx'])==0 and float(z['friction'])==0
       scientific=await page.evaluate('([mode,c,t])=>Ch35Lab.createModel(mode,c).sample(t)',[mode,control,target])
       assert scientific['t']==target and (scientific['event'] is not None)==(offset==0)
       probes.append({'target':target,'native':await slider.input_value(),'ui':z,'scientific':scientific})
      await card.locator('[data-event-time]').click();z=await page.locator('[data-lab=ch35]').evaluate('p=>({...p.dataset})');assert float(z['time'])==event and float(z['vx'])==0
     assert table==await card.locator('tbody').inner_text() and await card.locator('tbody tr').count()==0
     cases.append({'mode':mode,'control':control,'end':end,'initial':initial,'event_probes':probes});await card.locator('[data-action=reset]').click()
    assert await card.locator('[data-action=csv]').is_disabled() and not await card.locator('[data-role=rebuild]').is_visible()
   results.append({'browser':name,'passed':True,'cases':cases,'source_sha256':h,'scope':__doc__});await browser.close()
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch35-lab.js').read_bytes()).hexdigest();(OUT/'end-event-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],len(r['cases'])) for r in results])
if __name__=='__main__':asyncio.run(main())
