"""Real uninterrupted native audio at 1x in teacher-preview only; no student completion proof, no media/clock patches."""
import asyncio,hashlib,json,os,time,traceback
from pathlib import Path
from playwright.async_api import async_playwright
R=Path(__file__).resolve().parents[2];O=Path(os.environ['CH51_TEST_OUT'])
async def run(pw,name):
 b=await getattr(pw,name).launch();ctx=await b.new_context(viewport={'width':1600,'height':1050});p=await ctx.new_page();errors=[];missing=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None)
 await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch51/?review');await p.wait_for_function('typeof Ch51UI!=="undefined"');await p.locator('#cover').click();await p.bring_to_front()
 e=p.locator('#ch51-teacher-preview')
 if await e.get_attribute('type')=='checkbox':await e.check()
 else:await e.click()
 before=await p.evaluate('Ch51UI.snapshot()');results=[]
 ids=await p.evaluate('BEATS.map(b=>b.id)');assert len(ids)==12
 for index,beat in enumerate(ids):
  await p.evaluate('i=>seek(i,true)',index);await p.wait_for_timeout(60)
  initial=await p.evaluate('({i:P.i,gen:P.gen,src:P.audio&&P.audio.src,t:P.audio&&P.audio.currentTime,rate:P.audio&&P.audio.playbackRate})');assert initial['i']==index and initial['t'] is not None and initial['t']<.3 and initial['rate']==1,initial
  start=time.monotonic();samples=[];flags=set()
  while True:
   v=await p.evaluate('({i:P.i,gen:P.gen,src:P.audio&&P.audio.src,t:P.audio&&P.audio.currentTime,duration:P.audio&&P.audio.duration,ended:P.audio&&P.audio.ended,error:P.audio&&P.audio.error&&P.audio.error.code,playing:P.playing,caption:document.getElementById("caption").textContent})')
   assert v['i']==index and v['gen']==initial['gen'] and v['src']==initial['src'] and not v['error'],v
   samples.append({'wall_s':time.monotonic()-start,**v})
   for label,fraction in [('open',0),('mid',.5),('late',.9)]:
    if label not in flags and (fraction==0 or(v['duration']and v['t']>=fraction*v['duration'])):
     await p.screenshot(path=str(O/f'{name}-{index:02d}-{beat}-{label}.png'),full_page=True);flags.add(label)
   if v['ended']:
    assert v['duration'] and time.monotonic()-start>=v['duration']-.45,(beat,'media not watched from near0',samples[-1]);break
   assert time.monotonic()-start<120,(beat,'media timeout')
   await p.wait_for_timeout(350)
  await p.wait_for_timeout(700);await p.screenshot(path=str(O/f'{name}-{index:02d}-{beat}-end.png'),full_page=True)
  results.append({'beat':beat,'initial':initial,'wall_s':time.monotonic()-start,'samples':samples})
  (O/f'{name}-media-partial.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
 after=await p.evaluate('Ch51UI.snapshot()');assert after['trials']==before['trials'] and after['gates']==before['gates']
 assert not errors and not missing,(errors,missing)
 result={'browser':name,'beats':len(results),'results':results,'student_trial_and_gate_unchanged':True,'page_errors':errors,'missing':missing,'scope':__doc__};(O/f'{name}-media.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');await b.close();return {'browser':name,'real_beats':12,'wall_seconds':sum(x['wall_s']for x in results),'student_records_created':0}
async def main():
 O.mkdir(parents=True,exist_ok=True);p=R/'site/gaozhong-wuli/lib/ch51-lab.js';h=hashlib.sha256(p.read_bytes()).hexdigest()
 results=[]
 async with async_playwright()as pw:
  for name in ['chromium','firefox']:results.append(await run(pw,name))
 assert hashlib.sha256(p.read_bytes()).hexdigest()==h
 (O/'media-results.json').write_text(json.dumps({'production_js_sha256':h,'results':results,'human_hearing':False,'scope':__doc__},ensure_ascii=False,indent=2)+'\n');print(json.dumps(results))
if __name__=='__main__':asyncio.run(main())
