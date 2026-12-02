"""Supplementary teacher-only layout/native transport checks: never student completion or real-device/print certification."""
import asyncio,json,os
from pathlib import Path
from playwright.async_api import async_playwright
O=Path(os.environ['CH50_TEST_OUT']);O.mkdir(exist_ok=True,parents=True)
async def main():
 results=[]
 async with async_playwright()as pw:
  for name in['chromium','firefox']:
   b=await getattr(pw,name).launch();ctx=await b.new_context(viewport={'width':1600,'height':1100});p=await ctx.new_page();p.set_default_timeout(15000)
   await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch50/?review');await p.locator('#cover').click();await p.locator('#ch50-teacher-toggle').click();layouts=[];native=[]
   for bid in['intro','compare','application','methodcard','review','wrap']:
    await p.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),true)',bid);await p.wait_for_function('P.audio&&P.audio.currentTime>.2');await p.locator('#bPlay').click();assert not await p.evaluate('P.playing');await p.wait_for_timeout(250);t=await p.evaluate('P.t');await p.wait_for_timeout(300);assert abs(await p.evaluate('P.t')-t)<.1
    await p.locator('#bHelp').click();assert await p.locator('#help').is_visible();await p.keyboard.press('Escape');assert not await p.locator('#help').is_visible();await p.locator('#bPlay').click();assert await p.evaluate('P.playing')
    await p.locator('body').click(position={'x':5,'y':5});await p.keyboard.press('Space');assert not await p.evaluate('P.playing');await p.keyboard.press('Space');assert await p.evaluate('P.playing')
    # Reconstructed late frames are screenshots only, not a real-duration playback assertion.
    await p.evaluate('()=>{setPlaying(false);P.t=P.end-.3;evalTo(P.t)}');await p.wait_for_timeout(300);assert not await p.locator('.paused-mark').is_visible();await p.screenshot(path=str(O/f'{name}-native-paused-{bid}.png'),full_page=True);native.append(dict(beat=bid,button=True,keyboard=True,help=True,late_frame_reconstructed=True))
   await p.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)','application')
   for meter in ['voltmeter','ammeter']:
    await p.locator('#ch50-meter-'+meter).screenshot(path=str(O/f'{name}-meter-{meter}-isolated.png'))
   await p.evaluate('seek(1,false)');await p.locator('#ch50-preview-mode').select_option('parallel');await p.locator('#ch50-r2').select_option('3')
   for w,h in[(900,600),(844,390),(390,844)]:
    await p.set_viewport_size({'width':w,'height':h});await p.wait_for_timeout(250);width=await p.evaluate('document.documentElement.scrollWidth');assert width<=w,(w,width)
    dims=await p.locator('#ch50-geometry').locator('..').evaluate('e=>({client:e.clientWidth,scroll:e.scrollWidth,svg:e.querySelector("svg").getBoundingClientRect().width})');assert dims['svg']>=779.5
    await p.locator('#ch50-geometry').locator('..').evaluate('e=>{e.scrollLeft=e.scrollWidth}');await p.screenshot(path=str(O/f'{name}-layout-{w}x{h}.png'),full_page=True);layouts.append(dict(width=w,height=h,root_width=width,scientific_viewport=dims,actual_device=False))
   await p.set_viewport_size({'width':1600,'height':1100})
   for page in['paper','handfill']:
    q=await ctx.new_page();await q.goto('http://127.0.0.1:8765/gaozhong-wuli/ch50/'+page+'.html');assert await q.locator('#ch50-print').is_visible();await q.screenshot(path=str(O/f'{name}-{page}-full.png'),full_page=True);await q.close()
   d=await p.evaluate('Ch50UI.snapshot()');assert not d['trials']and sum(sum(g)for g in d['gates'].values())==0
   results.append(dict(browser=name,passed=True,layouts=layouts,native=native,student_trials=0,gates=0,scope=__doc__));(O/'supplement-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(name,'supplement PASS',flush=True);await b.close()
if __name__=='__main__':asyncio.run(main())
