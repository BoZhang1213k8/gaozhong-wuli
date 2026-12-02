"""Fresh-context default deep-link/seekInto/teacher-preview checks; teacher navigation never creates learning records. Actual background visibility only observed, never forged."""
import asyncio,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
O=Path(os.environ['CH48_TEST_OUT'])
async def main():
 results=[]
 async with async_playwright()as pw:
  for name in['chromium','firefox']:
   b=await getattr(pw,name).launch();ctx=await b.new_context(accept_downloads=True,viewport={'width':1440,'height':900});p=await ctx.new_page();await p.goto('http://127.0.0.1:8765/gaozhong-wuli/ch48/?beat=11&t=100000');await p.locator('#ch48-lab').wait_for();assert await p.evaluate('BEATS[P.i].id')=='definition';await p.wait_for_timeout(700);assert '0.0 / 30.0'in await p.locator('#ch48-prediction-clock').inner_text();assert await p.locator('#ch48-run').is_disabled();assert await p.locator('#ch48-macro-values,#ch48-charge-curve,#ch48-energy-dissipated,#ch48-mean-electron').count()==0
   await p.locator('#ch48-teacher').check();await p.locator('#ch48-mode').select_option('section');assert await p.evaluate('BEATS[P.i].id')=='factors';assert await p.locator('#ch48-mode option[value=section]').evaluate('e=>e.disabled')is False;await p.locator('[data-gate-nav="5"]').click();assert await p.locator('#ch48-transfer-submit').is_disabled();await p.locator('[data-gate-nav="6"]').click();assert await p.locator('#ch48-paper-claim').is_disabled();await p.locator('#ch48-teacher').uncheck();assert await p.evaluate('BEATS[P.i].id')=='definition';assert await p.locator('#ch48-mode option[value=section]').evaluate('e=>e.disabled')is True
   await p.evaluate('seekInto(11,.999)');assert await p.evaluate('BEATS[P.i].id')=='definition';assert await p.locator('#ch48-predict').is_disabled();assert await p.locator('#ch48-macro-values,#ch48-charge-curve,#ch48-energy-dissipated,#ch48-mean-electron').count()==0
   await p.locator('#ch48-teacher').check();await p.evaluate('seek(11,false)');assert '0 / 14'in await p.locator('.ch48-final').inner_text();assert not await p.locator('.card.fin').count();await p.wait_for_timeout(700);await p.screenshot(path=str(O/f'{name}-teacher-finish-uncompleted.png'))
   async with p.expect_download()as dl:await p.locator('#ch48-finish-json').click()
   dest=O/f'{name}-teacher-preview-session.json';await(await dl.value).save_as(str(dest));d=json.loads(dest.read_text());assert not d['trials']and not d['causalVerified']and not d['completionVerified']
   for s in d['modes'].values():assert s['prediction']is None and not s['conditions']and not s['revisions']and not s['transfers']and not s['paperClaims']
   results.append(dict(browser=name,passed=True,deep_link_cannot_create_completion=True,seekInto_cannot_create_completion=True,teacher_cross_mode_preview_only=True,teacher_finish_completed_gates=0,empty_trials=True,scope=__doc__));(O/'navigation-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');await b.close();print(name,'navigation PASS',flush=True)
if __name__=='__main__':asyncio.run(main())
