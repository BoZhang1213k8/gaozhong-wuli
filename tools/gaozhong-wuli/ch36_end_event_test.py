"""Native range, exact event buttons and negative first-rAF clock; isolated from teaching flow."""
import asyncio,hashlib,json,math
from pathlib import Path
from playwright.async_api import async_playwright
from ch36_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch36-interaction-pilot'
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch36-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright()as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch36/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[]
   for idx,(mode,values)in enumerate([('force',[0,12,14,15,16,17,18,19,20]),('return',[0,.25,1,2,3,4])],1):
    await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false)}',idx);c=page.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_role('textbox',name='预测理由',exact=True).fill('独立事件UI检查，不计完整试次');await c.locator('[data-action=predict]').click();par=c.get_by_role('slider',name='实验参数',exact=True);slider=c.get_by_role('slider',name='回看时间',exact=True)
    for v in values:
     await par.fill(f'{v:g}');await c.locator('[data-action=run]').click();await page.wait_for_timeout(30)
     events=await page.evaluate('([mode,v])=>Ch36Lab.createModel(mode,v).events',[mode,v]);targets=[]
     for e in events:
      t=e['t'];targets.extend([q for q in [math.nextafter(t,-math.inf),t,math.nextafter(t,math.inf)]if 0<=q<=2])
     for t in targets:
      serialized=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',t);await slider.fill(serialized);d=await page.locator('[data-lab=ch36]').evaluate('e=>({...e.dataset})');actual=float(d['time']);assert actual==float(serialized),(actual,serialized);z=expected(mode,v,actual)
      for k in ['s','v_s','a_s','K','Ep','E','WF']:close(float(d[k]),z[k])
      cases.append({'mode':mode,'control':v,'requested':t,'native_serialized':serialized,'actual':actual,'sample_kind':d['samplekind'],'v_s':d['v_s']})
     for e in events:
      # Click the actual DOM button by its observed event time, not fabricated rounded text.
      bs=c.locator('[data-event-time]');clicked=False
      for j in range(await bs.count()):
       if float(await bs.nth(j).get_attribute('data-event-time'))==e['t']:
        await bs.nth(j).click();d=await page.locator('[data-lab=ch36]').evaluate('e=>({...e.dataset})');assert float(d['time'])==e['t']and d['samplekind']==e['id'];clicked=True;break
      assert clicked,e
     await c.locator('[data-action=reset]').click();assert await c.locator('tbody tr').count()==0
   # Deliberately deliver an old first timestamp. Scientific API remains strict; UI clock clamps.
   await page.evaluate('()=>{CHAPTER.guardStep=j=>j;seek(1,false)}');c=page.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_role('textbox',name='预测理由',exact=True).fill('首帧时戳早于启动时钟，UI不能把负时间交给科学sample');await c.locator('[data-action=predict]').click();await c.get_by_role('slider',name='实验参数',exact=True).fill('16')
   await page.evaluate('()=>{const native=window.requestAnimationFrame;let first=true;window.requestAnimationFrame=cb=>native.call(window,t=>{if(first&&cb.name==="step"){first=false;window.__injectedLabClock=true;cb(t-1000);window.__firstLabState={...document.querySelector("[data-lab=ch36]").dataset};window.__firstTrialRows=document.querySelectorAll(".inquiry-card tbody tr").length}else cb(t)});window.__restoreRAF=()=>{window.requestAnimationFrame=native}}')
   await c.locator('[data-action=run]').click();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled');assert await c.locator('tbody tr').count()==1;assert not errors,errors;injection=await page.evaluate('()=>({injected:!!window.__injectedLabClock,state:window.__firstLabState,rows:window.__firstTrialRows})');assert injection['injected']and float(injection['state']['time'])==0 and injection['rows']==0;await page.evaluate('window.__restoreRAF()');await browser.close();results.append({'browser':name,'passed':True,'native_probes':len(cases),'cases':cases,'negative_first_raf_completed_one_trial':True,'negative_first_raf_injection':injection,'errors':errors,'source_sha256':h,'scope':__doc__})
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch36-lab.js').read_bytes()).hexdigest();(OUT/'native-event-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['native_probes'])for r in results])
if __name__=='__main__':asyncio.run(main())
