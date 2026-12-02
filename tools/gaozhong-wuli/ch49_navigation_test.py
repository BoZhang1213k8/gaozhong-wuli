"""Fresh contexts: deep-link/seekInto cannot create learning records. Teacher source media still plays; no completion is injected."""
import asyncio,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
O=Path(os.environ['CH49_TEST_OUT']);O.mkdir(exist_ok=True,parents=True)
async def main():
 results=[]
 async with async_playwright()as pw:
  for name in ['chromium','firefox']:
   b=await getattr(pw,name).launch();ctx=await b.new_context(accept_downloads=True,viewport={'width':1440,'height':900});p=await ctx.new_page();p.set_default_timeout(15000)
   async def mount():await p.locator('#ch49-lab').wait_for(timeout=120000)
   async def no_science():assert await p.locator('#ch49-needle-voltage,#ch49-needle-current,#ch49-section-inferred,#ch49-rho-curve').count()==0
   await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch49/?beat=11&t=100000');assert await p.evaluate('BEATS[P.i].id')=='measureR';await p.wait_for_timeout(700);assert await p.locator('#ch49-lab').count()==0;await no_science()
   # Deep-link paused frame is not an eligible lab; real play must first reach source-media end.
   await p.locator('#bPlay').click();await mount();assert await p.locator('#ch49-run').is_disabled();await no_science()
   await p.locator('#ch49-teacher').check();clock=await p.locator('#ch49-prediction-clock').inner_text();await p.wait_for_timeout(700);assert clock==await p.locator('#ch49-prediction-clock').inner_text()
   await p.locator('#ch49-mode').select_option('zero');assert await p.evaluate('BEATS[P.i].id')=='micrometer';await mount();assert await p.locator('#ch49-mode option[value=zero]').evaluate('e=>e.disabled')is False
   await p.locator('[data-gate-nav="5"]').click();assert await p.locator('#ch49-transfer-submit').is_disabled();await p.locator('[data-gate-nav="6"]').click();assert await p.locator('#ch49-paper-claim').is_disabled();await p.locator('#ch49-teacher').click();assert await p.evaluate('BEATS[P.i].id')=='measureR';await mount();assert not await p.locator('#ch49-teacher').is_checked();assert await p.locator('#ch49-mode option[value=zero]').evaluate('e=>e.disabled')is True
   await p.evaluate('seekInto(11,.999)');assert await p.evaluate('BEATS[P.i].id')=='measureR';await mount();assert await p.locator('#ch49-predict').is_disabled();await no_science()
   await p.locator('#ch49-teacher').check();await p.evaluate('seek(11,false)');assert '0 / 14'in await p.locator('.ch49-final').inner_text();assert not await p.locator('.card.fin').count();await p.wait_for_timeout(700);await p.screenshot(path=str(O/f'{name}-teacher-finish-uncompleted.png'))
   async with p.expect_download()as dl:await p.locator('#ch49-finish-json').click()
   dest=O/f'{name}-teacher-preview-session.json';await(await dl.value).save_as(str(dest));d=json.loads(dest.read_text());assert not d['trials']and not d['causalVerified']and not d['completionVerified']
   for s in d['modes'].values():assert s['prediction']is None and not s['conditions']and not any(s['revisions'])and not s['transfers']and not s['paperClaims']
   results.append(dict(browser=name,passed=True,paused_deeplink_no_lab=True,source_media_not_bypassed=True,deep_link_cannot_create_completion=True,seekInto_cannot_create_completion=True,teacher_cross_mode_preview_only=True,teacher_finish_completed_gates=0,empty_trials=True,scope=__doc__));(O/'navigation-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');await b.close();print(name,'navigation PASS',flush=True)
if __name__=='__main__':asyncio.run(main())
