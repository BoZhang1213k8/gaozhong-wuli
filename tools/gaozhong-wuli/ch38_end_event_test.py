"""Actual native range serialization, exact event replay buttons and isolated negative first-rAF injection; not full teaching flow."""
import asyncio,hashlib,json,math,os,time,traceback
from pathlib import Path
from playwright.async_api import async_playwright
from ch38_csv_checks import expected,close
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch38-interaction-pilot';OUT=Path(os.environ.get('CH38_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
async def main():
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    browser=await getattr(pw,name).launch();page=await browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch38/');await page.wait_for_function('typeof Ch38UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();cases=[];buttons=[]
    for mode,idx,values in[('transfer',3,[-8,0,8]),('total',10,[-8,0,8])]:
     await page.evaluate('i=>{CHAPTER.guardStep=j=>j;seek(i,false)}',idx);c=page.locator('.inquiry-card');par=c.locator('[data-role=control]');slider=c.locator('[data-role=progress]')
     for value in values:
      await par.fill(str(value));assert await c.locator('[data-action=review-event]').count()==1;before=await page.evaluate('Ch38UI.state.trials.length');await c.locator('#ch38-run').click();await page.wait_for_function('!Ch38UI.state.running');n=value if mode=='transfer'else 4;ev=[0]+[j/17 for j in range(1,2*abs(n)+1)]+[1];targets=sorted(set(q for p in ev for q in[math.nextafter(p,-math.inf),p,math.nextafter(p,math.inf)]if 0<=q<=1))
      for p in targets:
       serial=await slider.evaluate('(e,p)=>{const q=e.cloneNode();q.value=String(p);return q.value}',p);await slider.fill(serial);d=await page.evaluate('({...Ch38UI.state.view.g.dataset})');actual=float(d['progress']);assert actual==float(serial);z=expected(mode,value,actual)
       for key in['NA','NB','NC','QA_e','QB_e','QC_e','Qt_e']:assert float(d[key])==z[key]
       assert d['eventId']==(z['eventId']or'null')and d['sampleKind']==z['sampleKind'];cases.append({'mode':mode,'control':value,'requested':p,'native_serialized':serial,'actual':actual,'event':d['eventId']})
      for i,p in enumerate(ev):
       eid='initial'if i==0 else'final'if i==len(ev)-1 else('depart-'if i%2 else'arrive-')+str((i+1)//2)
       await c.locator(f'[data-event-id="{eid}"]').click();d=await page.evaluate('({...Ch38UI.state.view.g.dataset})');assert float(d['progress'])==p and d['eventId']==eid;buttons.append({'mode':mode,'control':value,'event':eid,'progress':p})
      assert await page.evaluate('Ch38UI.state.trials.length')==before+1;await c.locator('#ch38-reset').click();assert await c.locator('[data-action=review-event]').count()==1
    await page.evaluate('()=>{CHAPTER.guardStep=j=>j;seek(3,false)}');c=page.locator('.inquiry-card');before=await page.evaluate('Ch38UI.state.trials.length')
    await page.evaluate('''()=>{const native=window.requestAnimationFrame;let first=true;window.requestAnimationFrame=cb=>native.call(window,t=>{if(first&&cb.name==='step'){first=false;window.__injectedLabClock=true;cb(t-1000);window.__firstLabState={...Ch38UI.state.view.g.dataset};window.__firstTrials=Ch38UI.state.trials.length;window.__firstEvents=[...document.querySelectorAll('[data-action=review-event]')].map(e=>e.dataset.eventId)}else cb(t)});window.__restoreRAF=()=>{window.requestAnimationFrame=native;}}''')
    began=time.monotonic();await c.locator('#ch38-run').click();await page.wait_for_function('!Ch38UI.state.running');wall=time.monotonic()-began;assert 1.9<=wall<=4.5;inj=await page.evaluate('()=>({injected:!!window.__injectedLabClock,state:window.__firstLabState,trials:window.__firstTrials,events:window.__firstEvents})');assert inj['injected']and float(inj['state']['progress'])==0 and inj['trials']==before and inj['events']==['initial'];assert await page.evaluate('Ch38UI.state.trials.length')==before+1
    await page.evaluate('window.__restoreRAF()');assert not errors;await browser.close();results.append({'browser':name,'passed':True,'native_probes':len(cases),'event_button_checks':len(buttons),'cases':cases,'buttons':buttons,'negative_first_raf':inj,'natural_complete_wall_s':wall,'progress_end_dimensionless':1,'not_physical_flight_time':True,'source_sha256':h,'errors':errors,'scope':__doc__});(OUT/'native-event-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,len(cases),len(buttons),'PASS',flush=True)
  assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch38-lab.js').read_bytes()).hexdigest()
 except Exception:
  (OUT/'native-event-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
