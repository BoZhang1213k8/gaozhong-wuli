"""Actual native range/21 acquisition buttons and lab-only old first-rAF timestamp; not teaching flow."""
import asyncio,hashlib,json,math,os,time,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch37_csv_checks import close
from ch37_layout_test import truth
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch37-interaction-pilot';OUT=Path(os.environ.get('CH37_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in ['chromium','firefox']:
    browser=await getattr(pw,name).launch();page=await browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch37/?beat=1');await page.locator('.inquiry-card').wait_for();cases=[];buttons=[]
    for idx,(mode,values)in enumerate([('origin',[0,100,200]),('clock',[10,20,40])],1):
     await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false)}',idx);c=page.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_role('textbox',name='预测理由',exact=True).fill('独立原生事件检查，不计教学闭环');await c.locator('[data-action=predict]').click();par=c.get_by_role('slider',name='实验参数',exact=True);slider=c.get_by_role('slider',name='回看时间',exact=True)
     for v in values:
      await par.fill(f'{v:g}');await c.locator('[data-action=run]').click();await page.wait_for_function('document.querySelector(".inquiry-card").dataset.running==="false"');await c.locator('[data-role=events]').evaluate('e=>e.open=true');targets=sorted(set(q for i in range(21)for q in [math.nextafter(i/50,-math.inf),i/50,math.nextafter(i/50,math.inf)]if 0<=q<=.4))
      for t in targets:
       serialized=await slider.evaluate('(e,t)=>{const q=e.cloneNode();q.value=String(t);return q.value}',t);await slider.fill(serialized);d=await page.locator('[data-lab=ch37]').evaluate('e=>({...e.dataset})');actual=float(d['time']);assert actual==float(serialized),(actual,serialized);z=truth(mode,v,actual)
       for k in ['y_down','u','K','Ep','E']:close(float(d[k]),z[k])
       ids=[i for i in range(1,20)if(i+1)/50<=actual];assert int(d['availableCount'])==len(ids)
       exact=next((i for i in range(21)if i/50==actual),None);assert d['samplekind']==('continuous'if exact is None else 'dot-'+str(exact))
       cases.append({'mode':mode,'control':v,'requested':t,'native_serialized':serialized,'actual':actual,'sample_kind':d['samplekind'],'available_count':len(ids)})
      for i in range(21):
       await c.locator(f'[data-event-id="dot-{i}"]').click();d=await page.locator('[data-lab=ch37]').evaluate('e=>({...e.dataset})');assert float(d['time'])==i/50 and d['samplekind']=='dot-'+str(i);buttons.append({'mode':mode,'control':v,'i':i,'actual':float(d['time'])})
      await c.locator('[data-action=reset]').click()
    await page.evaluate('()=>{CHAPTER.guardStep=j=>j;seek(1,false)}');c=page.locator('.inquiry-card');await c.locator('input[type=radio]').first.check();await c.get_by_role('textbox',name='预测理由',exact=True).fill('首帧旧时戳只能由UI钳为0，不改科学sampler');await c.locator('[data-action=predict]').click()
    await page.evaluate('()=>{const native=window.requestAnimationFrame;let first=true;window.requestAnimationFrame=cb=>native.call(window,t=>{if(first&&cb.name==="step"){first=false;window.__injectedLabClock=true;cb(t-1000);window.__firstLabState={...document.querySelector("[data-lab=ch37]").dataset};window.__firstRows=document.querySelectorAll(".inquiry-card tbody tr").length}else cb(t)});window.__restoreRAF=()=>{window.requestAnimationFrame=native}}')
    began=time.monotonic();await c.locator('[data-action=run]').click();await page.wait_for_function('document.querySelector(".inquiry-card").dataset.running==="false"');wall=time.monotonic()-began;assert 1.9<=wall<=4.5,wall
    injection=await page.evaluate('()=>({injected:!!window.__injectedLabClock,state:window.__firstLabState,rows:window.__firstRows})');assert injection['injected']and float(injection['state']['time'])==0 and int(injection['state']['availableCount'])==0 and injection['rows']==0;assert await c.locator('tbody tr').count()==1 and await c.get_attribute('data-complete-runs')=='1';assert not errors,errors;await page.evaluate('window.__restoreRAF()');await browser.close()
    results.append({'browser':name,'passed':True,'native_probes':len(cases),'event_button_checks':len(buttons),'cases':cases,'buttons':buttons,'negative_first_raf':injection,'natural_complete_wall_s':wall,'physical_end_s':.4,'errors':errors,'source_sha256':h,'scope':__doc__})
  assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();(OUT/'native-event-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['native_probes'],r['event_button_checks'])for r in results])
 except Exception:
  (OUT/'native-event-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
