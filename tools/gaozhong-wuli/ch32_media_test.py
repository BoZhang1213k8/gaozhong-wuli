"""Media-clock smoke test for regenerated intro/time/limit; not human listening or learning-gate evidence."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch32-interaction-pilot'
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();p=await b.new_page();await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch32/');await p.wait_for_function('typeof BEATS!=="undefined"');samples=[]
   # Isolated media test only: the real full gates have separate interaction evidence.
   for bid in ['intro','time','limit']:
    await p.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),true)}',bid)
    await p.wait_for_function('P.audio && P.audio.currentTime>.2');a=await p.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');await p.wait_for_timeout(900);z=await p.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');assert z['audio']>a['audio']+.4 and not z['paused'] and not z['error'] and not z['afail'];assert abs(z['t']-z['audio'])<.25;samples.append({'beat':bid,'first':a,'later':z})
   await b.close();results.append({'browser':name,'passed':True,'samples':samples,'scope':'isolated regenerated-media clock only; not human listening'})
 (OUT/'media-clock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print([(r['browser'],r['passed']) for r in results])
if __name__=='__main__':asyncio.run(main())
