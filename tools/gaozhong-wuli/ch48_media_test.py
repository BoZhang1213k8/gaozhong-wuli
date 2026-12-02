"""12 real media clocks and12 durations per browser; guard bypass isolated to media-only fresh contexts, never student tests. Not human listening or teaching efficacy."""
import asyncio,hashlib,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch48-interaction-pilot';O=Path(os.environ['CH48_TEST_OUT']);O.mkdir(exist_ok=True,parents=True)
async def main():
 changed=json.loads((M/'source-consistency.json').read_text())['changed_beats'];h=hashlib.sha256((R/'site/gaozhong-wuli/lib/ch48-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    b=await getattr(pw,name).launch();p=await b.new_page();await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch48/');await p.locator('#cover').click();await p.bring_to_front();await p.evaluate('CHAPTER.guardStep=i=>i');ids=await p.evaluate('BEATS.map(b=>b.id)');durations=[];samples=[];assert len(ids)==12
    for i,bid in enumerate(ids):
     await p.evaluate('i=>seek(i,false)',i);d=await p.evaluate('()=>({beat:BEATS[P.i].id,i:P.i,dur:TIMINGS[BEATS[P.i].id].dur,silent:!!TIMINGS[BEATS[P.i].id].silent,end:P.end,audio:!!P.audio})');assert d['beat']==bid and not d['silent']and d['audio']and abs(d['end']-d['dur']-.6)<1e-8,(bid,d);durations.append(d)
    for bid in ids:
     await p.evaluate('bid=>seek(BEATS.findIndex(b=>b.id===bid),true)',bid);await p.wait_for_function('P.audio&&P.audio.currentTime>.2');a=await p.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');await p.wait_for_timeout(900);z=await p.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');assert z['audio']>a['audio']+.4 and not z['paused']and not z['error']and not z['afail'];assert abs(z['t']-z['audio'])<.25;samples.append(dict(beat=bid,regenerated=bid in changed,first=a,later=z))
    results.append(dict(browser=name,passed=True,source_sha256=h,durations=durations,samples=samples,scope=__doc__));(O/'media-clock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'12 clocks /12 durations PASS',flush=True);await b.close()
  assert h==hashlib.sha256((R/'site/gaozhong-wuli/lib/ch48-lab.js').read_bytes()).hexdigest()
 except Exception:
  (O/'media-clock-failure.json').write_text(json.dumps(dict(source_sha256=h,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
