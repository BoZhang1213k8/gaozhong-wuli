"""Fresh paused deep links and teacher controls cannot create student seconds or completed records."""
import asyncio,json,os
from pathlib import Path
from playwright.async_api import async_playwright
O=Path(os.environ['CH50_TEST_OUT']);O.mkdir(exist_ok=True,parents=True)
async def main():
 results=[]
 async with async_playwright()as pw:
  for name in['chromium','firefox']:
   b=await getattr(pw,name).launch();ctx=await b.new_context(accept_downloads=True,viewport={'width':1600,'height':1100});p=await ctx.new_page();p.set_default_timeout(15000)
   async def state():return await p.evaluate('Ch50UI.snapshot()')
   await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch50/?beat=11&t=100000');await p.wait_for_function('typeof Ch50UI!=="undefined"');assert await p.evaluate('BEATS[P.i].id')=='series';assert not await p.locator('#ch50-geometry').count()
   await p.locator('#bPlay').click();await p.wait_for_timeout(500);assert not(await state())['sections']['series']['mediaEnded'];assert not await p.locator('#ch50-predict-save').count()
   await p.locator('#ch50-teacher-toggle').click();assert(await state())['teacher'];await p.locator('#ch50-preview-mode').select_option('parallel');assert 'B'in await p.locator('#ch50-section-title').inner_text();assert not await p.locator('#ch50-transfer-save,#ch50-paper-claim,#ch50-trial-start').count()
   await p.locator('#ch50-r2').select_option('3');await p.locator('#ch50-lock-r2').check();assert await p.locator('#ch50-r2').is_disabled();await p.locator('#ch50-hide-conclusions').check();assert not await p.locator('#ch50-equations').is_visible();await p.locator('#ch50-hide-conclusions').uncheck();assert await p.locator('#ch50-equations').is_visible();await p.locator('#ch50-lock-r2').uncheck()
   await p.locator('#ch50-question-chain').fill('先押判断，再引用原ID解释电源条件。');await p.locator('#ch50-chain-save').click();assert await p.evaluate("localStorage.getItem('ch50:teacher:questionChain')")=='先押判断，再引用原ID解释电源条件。'
   await p.wait_for_timeout(1200);d=await state();assert all(s['predictionSeconds']==0 for s in d['sections'].values());assert not d['trials'];await p.screenshot(path=str(O/f'{name}-teacher-parallel-preview.png'),full_page=True)
   await p.locator('#ch50-teacher-toggle').click();assert not(await state())['teacher'];assert await p.evaluate('BEATS[P.i].id')=='series';assert not await p.locator('#ch50-geometry').count()
   await p.evaluate('seekInto(11,.999)');assert await p.evaluate('BEATS[P.i].id')=='series';assert not(await state())['sections']['series']['mediaEnded'];assert not await p.locator('#ch50-geometry').count()
   await p.locator('#ch50-teacher-toggle').click();await p.evaluate('seek(11,false)');assert '0 / 14'in await p.locator('#ch50-finish-gates').inner_text();assert not await p.locator('.card.fin').count();await p.screenshot(path=str(O/f'{name}-teacher-finish.png'),full_page=True)
   async with p.expect_download()as dl:await p.locator('#ch50-trace-json').click()
   dest=O/f'{name}-teacher-preview-session.json';await(await dl.value).save_as(str(dest));d=json.loads(dest.read_text());assert not d['trials']and not d['causalVerified']and not d['completionVerified'];assert sum(sum(x)for x in d['gates'].values())==0
   results.append(dict(browser=name,passed=True,teacher_seconds=0,trials=0,gates=0,teacher_controls=True,deeplink_no_bypass=True,seekInto_no_bypass=True,scope=__doc__));(O/'navigation-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');await b.close();print(name,'navigation PASS',flush=True)
if __name__=='__main__':asyncio.run(main())
