"""Main real Chromium/Firefox student flows. Candidate UI bindings must match ready before running. No efficacy certification."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch46_science import verify,reference,state,expected_model,SEQUENCES,times,VALUES
from ch46_csv_checks import validate,COLUMNS
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch46-interaction-pilot';O=Path(os.environ['CH46_TEST_OUT']);O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
    browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(15000);errors=[];missing=[];console=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append(dict(type=m.type,text=m.text))if m.type in ['warning','error']else None)
    await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch46/?review');await page.wait_for_function('typeof Ch46UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');c=page.locator('#ui');predictions={};states=[]
    async def snap():return await page.evaluate('Ch46UI.snapshot()')
    async def count():return len([t for t in (await snap())['trials']if t['complete']is True])
    async def seek(bid):await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
    async def blocked(target,want):await seek(target);assert await page.evaluate('BEATS[P.i].id')==want
    async def cont():await c.locator('#ch46-continue').click()
    async def passed(bid):assert (await snap())['complete'].get(bid)is True,bid
    await blocked('finish','a-predict')
    async with page.expect_download()as dl:await c.locator('#ch46-export-csv').click()
    empty=O/f'{name}-empty.csv';await(await dl.value).save_as(str(empty));ee=list(csv.reader(io.StringIO(empty.read_text(encoding='utf-8-sig'))));assert ee==[COLUMNS]
    for prefix,mode,answers in [('a','longitudinal',[40,14142.13562373095]),('b','transverse',[.005,.025])]:
        letter=prefix.upper();pred=prefix+'-predict';await blocked('finish',pred);assert await c.locator('#ch46-predict-save').is_disabled();assert await page.locator('[data-ch46="trajectory"]').count()==0
        text='=1+1, "原判断"\n阻滞电压增大也总能穿过去，速度到零说明力消失。'if prefix=='a'else'离开电场还会继续弯曲，电压再大也不会碰板。';predictions[mode]=text
        await c.locator('#ch46-predict-choice').select_option(index=1);await c.locator('#ch46-predict-reason').fill(text);assert await c.locator('#ch46-predict-save').is_disabled()
        await c.locator('#ch46-resume').click();await page.wait_for_timeout(30300);await c.locator('#ch46-predict-save').click();await cont();await passed(pred)
        await blocked('finish',prefix+'-fixed');assert await c.locator('#ch46-continue').is_disabled();await c.locator('#ch46-fixed-ack').check();await cont();await passed(prefix+'-fixed')
        await blocked('finish',prefix+'-observe');assert await c.locator('#ch46-continue').is_disabled();assert await page.locator('[data-ch46="trajectory"]').count()==1;assert 'L' not in await page.locator('[data-ch46="trajectory"]').get_attribute('d');assert await c.locator('#ch46-show-explanation').is_disabled();control=c.locator('#ch46-parameter');assert await control.count()==1
        before=await count();await control.fill(str(SEQUENCES[mode][0]));await c.locator('#ch46-run').click();assert (await snap())['running'];await page.wait_for_timeout(150);await c.locator('#ch46-reset').click();await page.wait_for_timeout(4300);assert await count()==before
        await control.fill(str(SEQUENCES[mode][0]));await c.locator('#ch46-run').click();assert (await snap())['running'];await page.wait_for_timeout(150);await seek(pred);await page.wait_for_timeout(4300);assert await count()==before;await seek(prefix+'-observe')
        await control.fill(str(SEQUENCES[mode][-2]));locked=(await snap())['parameter_value'];await c.locator('#ch46-lock').check();assert await control.is_disabled();await c.locator('#ch46-reset').click();assert (await snap())['parameter_value']==locked;await c.locator('#ch46-lock').uncheck()
        for j,value in enumerate(SEQUENCES[mode]):
            before=await count();await control.fill(str(value));s=await snap();verify(s['model'],expected_model(mode,value));verify(s['sample'],state(reference(mode,value),0));await c.locator('#ch46-run').click();assert await control.is_disabled();await page.wait_for_timeout(150);assert await count()==before
            if j==0:
                await c.locator('#ch46-pause').click();await page.wait_for_timeout(4300);assert (await snap())['paused']and await count()==before;await c.locator('#ch46-resume').click()
                await page.locator('#bPlay').click();await page.wait_for_timeout(4300);assert (await snap())['paused']and await count()==before;await page.locator('#bPlay').click();assert (await snap())['paused'];await c.locator('#ch46-resume').click()
                await page.locator('#bHelp').click();await page.wait_for_timeout(4300);assert (await snap())['paused']and await count()==before;await page.keyboard.press('Escape');assert (await snap())['paused'];await c.locator('#ch46-resume').click()
            await page.wait_for_function('!Ch46UI.snapshot().running');assert await count()==before+1;end=await snap();verify(end['model'],expected_model(mode,value));verify(end['sample'],state(reference(mode,value),reference(mode,value)['t_end']));states.append(dict(mode=mode,parameter=value,sample=end['sample']))
            await page.screenshot(path=str(O/f'{name}-{mode}-{j}.png'));await c.locator('#ch46-reset').click();assert await count()==before+1
        baseline=(await snap())['trials']
        for key,vector in [('e','E'),('f','F'),('v','v'),('a','a')]:
            await c.locator('#ch46-show-'+key).uncheck();assert await page.locator('[data-ch46="'+vector+'"]').last.is_hidden();await c.locator('#ch46-show-'+key).check()
        await c.locator('#ch46-show-explanation').uncheck();assert not(await snap())['showExplanation'];await c.locator('#ch46-show-explanation').check();assert baseline==(await snap())['trials'];await cont();await passed(prefix+'-observe')
        for n in [1,2]:
            bid=f'{prefix}-rebuild{n}';await blocked('finish',bid);assert text in await c.text_content();await c.locator('#ch46-rebuild-save').click();assert not(await snap())['complete'].get(bid)
            await c.locator('#ch46-rebuild-reason').fill('A阻滞力始终向左，转向瞬间速度零但力不零；B场内vx恒定，离场后合力零而vy不零，沿切线直线，不再继续弯曲。');await c.locator('#ch46-rebuild-save').click();await cont();await passed(bid)
        bid=prefix+'-transfer';await blocked('finish',bid);await c.locator('#ch46-transfer-first').fill(str(answers[0]));await c.locator('#ch46-transfer-second').fill('99');await c.locator('#ch46-transfer-save').click();assert not(await snap())['complete'].get(bid)
        await c.locator('#ch46-transfer-second').fill(str(answers[1]));await c.locator('#ch46-transfer-save').click();assert not(await snap())['complete'].get(bid)
        await c.locator('#ch46-transfer-reason').fill('A新初速2e4m/s，K0/q=40V，阻滞20V还能通过，末速sqrt(2e8)m/s；B离场y=.005m、vy1000m/s，后程.2m用时2e-5s，屏点.025m，场外力为零但vy保持。');await c.locator('#ch46-transfer-save').click();await cont();await passed(bid)
        await blocked('finish',prefix+'-paper');await c.locator('#ch46-paper-ack').click();await cont();await passed(prefix+'-paper')
    await seek('b-paper')
    async with page.expect_download()as dl:await c.locator('#ch46-paper-download').click()
    paper=O/f'{name}-paper.txt';await(await dl.value).save_as(str(paper));assert '10'in paper.read_text()and'20'in paper.read_text()
    async with page.expect_download()as dl:await c.locator('#ch46-export-csv').click()
    raw=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(raw));counts=validate(raw,predictions)
    async with page.expect_download()as dl:await c.locator('#ch46-export-json').click()
    dest=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(dest));log=json.loads(dest.read_text());assert len([t for t in log['trials']if t['complete']is True])==14
    for letter,mode in [('A','longitudinal'),('B','transverse')]:
        assert log['learning']['predictions'][letter]['reason']==predictions[mode]and log['learning']['predictions'][letter]['elapsed_ms']>=30000 and log['learning']['predictions'][letter]['causalVerified']is False
        assert log['learning']['paper'][letter]['completionVerified']is False and len(log['learning']['transfers'][letter]['attempts'])==3
    data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch46.json').read_text())
    for b in data['beats']:
        if'question'not in b:continue
        await seek(b['id']);await original.wait_question(page,b['question']);await page.screenshot(path=str(O/f'{name}-{b["id"]}.png'));await original.answer(page,original.step(b['question']))
    await seek('final1')
    for q in data['practice']:
        await original.wait_question(page,q);assert await page.locator('#ch46-panel').count()==0;await page.screenshot(path=str(O/f'{name}-{q["id"]}.png'));await original.answer(page,original.step(q))
    await seek('finish');await page.locator('#ch46-panel[data-beat="finish"]').wait_for();assert await count()==14
    from ch46_geometry import CAPTURE,validate as validate_geometry
    geometry=[];native=0;time_reviews=0
    for prefix,mode in [('a','longitudinal'),('b','transverse')]:
        await seek(prefix+'-observe');control=c.locator('#ch46-parameter');await control.focus();await control.press('Home')
        for index,value in enumerate(VALUES[mode]):
            if index:await control.press('ArrowRight')
            actual=await snap();assert actual['parameter_value']==value;verify(actual['model'],expected_model(mode,value));verify(actual['sample'],state(reference(mode,value),0));native+=1
            geometry.append(validate_geometry(actual,await page.evaluate(CAPTURE)))
        for trial in [t for t in (await snap())['trials']if t['complete']is True and t['mode']==mode]:
            await c.locator('#ch46-review-trial').select_option(trial['id']);m=reference(mode,trial['parameter_value'])
            for fraction in [0,.25,.5,.75,1]:
                t=(await snap())['model']['t_end_s']*fraction;await c.locator('#ch46-time').fill(str(t));actual=await snap();assert actual['viewOnly'] and not actual['running'];geometry.append(validate_geometry(actual,await page.evaluate(CAPTURE)));time_reviews+=1
            assert await count()==14
    assert native==33 and time_reviews==70
    (O/f'{name}-geometry-visible.json').write_text(json.dumps(dict(native_keyboard_settings=native,reviewed_times=time_reviews,states=geometry,checks=sum(x['checks']for x in geometry),visible_scalars=sum(x['visible_scalars']for x in geometry)),ensure_ascii=False,indent=2)+'\n')
    beat_captures=[];replay=[]
    for bid in ids:
        if bid=='final1':continue
        await seek(bid);await page.screenshot(path=str(O/f'{name}-beat-{bid}.png'));beat_captures.append(bid)
        if bid in ['intro','accelerate','deflect','gravity','screen','methodcard','review','wrap']:
            end=await page.evaluate('P.end')
            for t in [round(end*.55,2),round(end-.3,2)]:
                assert await page.evaluate(original.ENV['SAME_FRAME'],[ids.index(bid),t]);replay.append(dict(beat=bid,t=t,same=True))
    late=[]
    for bid in ['intro','accelerate','deflect','gravity','screen','methodcard','review','wrap','finish','drift-tubes','oscilloscope']:
        await seek(bid)
        if bid not in ['finish','drift-tubes','oscilloscope']:await page.evaluate('()=>{P.t=P.end-.3;evalTo(P.t)}')
        await page.screenshot(path=str(O/f'{name}-late-{bid}.png'));late.append(bid)
    await seek('b-observe');layouts=[]
    for w,h in [(900,600),(844,390),(390,844)]:
        await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'));layouts.append([w,h])
    assert not errors and not missing,(errors,missing);await browser.close();return dict(browser=name,passed=True,complete_trials=14,csv=counts,states=states,questions=7,late_frame_captures=late,layouts=layouts,beat_captures=beat_captures,replay=replay,native_keyboard_settings=native,reviewed_scientific_times=time_reviews,geometry_states=len(geometry),geometry_checks=sum(x['checks']for x in geometry),visible_scalars=sum(x['visible_scalars']for x in geometry),errors=errors,missing=missing,console=console,scope=__doc__)
async def main():
    files=[R/'site/gaozhong-wuli/lib/ch46-lab.js',R/'site/gaozhong-wuli/ch46/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in files};results=[]
    try:
        async with async_playwright()as pw:
            for name in ['chromium','firefox']:
                result=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());results.append(result);(O/'interaction-results.json').write_text(json.dumps(dict(source_hashes=hashes,results=results),ensure_ascii=False,indent=2)+'\n');print(name,'14 complete trials/1414x37 raw/7 question/103 SVG states PASS',flush=True)
    except Exception:
        (O/'interaction-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
