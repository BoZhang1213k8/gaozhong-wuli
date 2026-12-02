"""Actual 12 audio media clocks and true 14-beat durations (isolated guard override); isolated from the separate full learning flow, not human listening."""
import os
import asyncio,hashlib,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch37-interaction-pilot';OUT=Path(os.environ.get('CH37_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
async def main():
 changed=json.loads((MATERIALS/'source-consistency.json').read_text())['changed_beats'];assert changed
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page();await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch37/');await page.wait_for_function('typeof BEATS!=="undefined"');samples=[]
   durations=[]
   ids=await page.evaluate('BEATS.map(b=>b.id)')
   for i,bid in enumerate(ids):
    await page.evaluate('i=>{CHAPTER.guardStep=n=>n;seek(i,false)}',i)
    d=await page.evaluate('()=>({beat:BEATS[P.i].id,i:P.i,dur:TIMINGS[BEATS[P.i].id].dur,silent:!!TIMINGS[BEATS[P.i].id].silent,end:P.end,audio:!!P.audio})');assert d['beat']==bid and abs(d['end']-d['dur']-.6)<1e-9 and d['silent']==(bid in ['originlab','clocklab']);durations.append(d)
   assert len(durations)==14
   for bid in [b for b in ids if b not in ['originlab','clocklab']]:
    await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),true)}',bid)
    await page.wait_for_function('P.audio && P.audio.currentTime>.2');a=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');await page.wait_for_timeout(900);z=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})')
    assert z['audio']>a['audio']+.4 and not z['paused'] and not z['error'] and not z['afail'];assert abs(z['t']-z['audio'])<.25;samples.append({'beat':bid,'regenerated':bid in changed,'first':a,'later':z})
   await browser.close();results.append({'browser':name,'passed':True,'samples':samples,'durations':durations,'source_sha256':h,'scope':__doc__})
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch37-lab.js').read_bytes()).hexdigest()
 (OUT/'media-clock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],len(r['samples'])) for r in results])
if __name__=='__main__':asyncio.run(main())
