"""Actual regenerated audio media clock; isolated from the separate full learning flow, not human listening."""
import asyncio,hashlib,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch33-interaction-pilot'
async def main():
 changed=json.loads((OUT/'source-consistency.json').read_text())['changed_beats'];assert changed
 h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   browser=await getattr(pw,name).launch();page=await browser.new_page();await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch33/');await page.wait_for_function('typeof BEATS!=="undefined"');samples=[]
   for bid in changed:
    await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),true)}',bid)
    await page.wait_for_function('P.audio && P.audio.currentTime>.2');a=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');await page.wait_for_timeout(900);z=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})')
    assert z['audio']>a['audio']+.4 and not z['paused'] and not z['error'] and not z['afail'];assert abs(z['t']-z['audio'])<.25;samples.append({'beat':bid,'first':a,'later':z})
   await browser.close();results.append({'browser':name,'passed':True,'samples':samples,'source_sha256':h,'scope':__doc__})
 assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch33-lab.js').read_bytes()).hexdigest()
 (OUT/'media-clock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],len(r['samples'])) for r in results])
if __name__=='__main__':asyncio.run(main())
