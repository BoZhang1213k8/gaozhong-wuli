"""12 real media-clock advancements and all29 beat lengths with isolated guard override; not human listening or student flow."""
import asyncio,hashlib,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[2];MATERIALS=ROOT/'books/gaozhong-wuli/review/ch41-interaction-pilot';OUT=Path(os.environ.get('CH41_TEST_OUT',str(MATERIALS)));OUT.mkdir(parents=True,exist_ok=True)
async def main():
 changed=json.loads((MATERIALS/'source-consistency.json').read_text())['changed_beats'];h=hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch41-lab.js').read_bytes()).hexdigest();results=[]
 try:
  async with async_playwright()as pw:
   for name in['chromium','firefox']:
    browser=await getattr(pw,name).launch();page=await browser.new_page();await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch41/');await page.wait_for_function('typeof BEATS!=="undefined"');durations=[];samples=[];ids=await page.evaluate('BEATS.map(b=>b.id)')
    for i,bid in enumerate(ids):
     await page.evaluate('i=>{CHAPTER.guardStep=n=>n;seek(i,false)}',i)
     d=await page.evaluate('()=>({beat:BEATS[P.i].id,i:P.i,dur:TIMINGS[BEATS[P.i].id].dur,silent:!!TIMINGS[BEATS[P.i].id].silent,end:P.end,audio:!!P.audio})');assert d['beat']==bid and abs(d['end']-d['dur']-.6)<1e-9 and d['silent']==((bid.startswith(('a-','b-'))or bid in ['tips','boundaries','applications'])),(bid,d);durations.append(d)
    assert len(durations)==29
    for bid in[b for b in ids if not (b.startswith(('a-','b-'))or b in ['tips','boundaries','applications'])]:
     await page.evaluate('bid=>{CHAPTER.guardStep=i=>i;seek(BEATS.findIndex(b=>b.id===bid),true)}',bid);await page.wait_for_function('P.audio&&P.audio.currentTime>.2');a=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');await page.wait_for_timeout(900);z=await page.evaluate('()=>({t:P.t,audio:P.audio.currentTime,paused:P.audio.paused,error:P.audio.error?.code||null,afail:P.afail})');assert z['audio']>a['audio']+.4 and not z['paused']and not z['error']and not z['afail'];assert abs(z['t']-z['audio'])<.25;samples.append({'beat':bid,'regenerated':bid in changed,'first':a,'later':z})
    await browser.close();results.append({'browser':name,'passed':True,'samples':samples,'durations':durations,'source_sha256':h,'scope':__doc__});(OUT/'media-clock-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'12 media/29 beat PASS',flush=True)
  assert h==hashlib.sha256((ROOT/'site/gaozhong-wuli/lib/ch41-lab.js').read_bytes()).hexdigest()
 except Exception:
  (OUT/'media-clock-failure.json').write_text(json.dumps({'source_sha256':h,'exception':traceback.format_exc()},ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
