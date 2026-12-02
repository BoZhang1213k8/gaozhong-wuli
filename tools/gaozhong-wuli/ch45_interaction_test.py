"""Main real Chromium/Firefox student flows. Candidate UI bindings must match ready before running. No efficacy certification."""
import asyncio,csv,hashlib,io,json,os,traceback
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as original
from ch45_science import verify
from ch45_csv_checks import validate,VALUES,COLUMNS
R=Path(__file__).resolve().parents[2];M=R/'books/gaozhong-wuli/review/ch45-interaction-pilot';O=Path(os.environ['CH45_TEST_OUT']);O.mkdir(parents=True,exist_ok=True)
async def run(pw,name):
    browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(15000);errors=[];missing=[];console=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url)if r.status>=400 and not r.url.endswith('favicon.ico')else None);page.on('console',lambda m:console.append(dict(type=m.type,text=m.text))if m.type in ['warning','error']else None)
    await page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch45/?review');await page.wait_for_function('typeof Ch45UI!=="undefined"');await page.locator('#cover').click();await page.locator('#bPlay').click();ids=await page.evaluate('BEATS.map(b=>b.id)');c=page.locator('#ui');predictions={};states=[]
    async def snap():return await page.evaluate('Ch45UI.snapshot()')
    async def count():return len([t for t in (await snap())['trials']if t['complete']is True])
    async def seek(bid):await page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid)
    async def blocked(target,want):await seek(target);assert await page.evaluate('BEATS[P.i].id')==want
    async def cont():await c.locator('#ch45-continue').click()
    async def passed(bid):assert (await snap())['complete'].get(bid)is True,bid
    await blocked('finish','a-predict')
    async with page.expect_download()as dl:await c.locator('#ch45-export-csv').click()
    empty=O/f'{name}-empty.csv';await(await dl.value).save_as(str(empty));ee=list(csv.reader(io.StringIO(empty.read_text(encoding='utf-8-sig'))));assert ee==[COLUMNS]
    for prefix,mode,answers in [('a','connected',[2.95e-11,8.85e-9]),('b','isolated',[200,25000])]:
        letter=prefix.upper();pred=prefix+'-predict';await blocked('finish',pred);assert await c.locator('#ch45-predict-save').is_disabled();assert await page.locator('[data-ch45="science"]').count()==0
        text='=1+1, "原判断"\n接着电源，板距变大所以电压会变大，电荷量不变。'if prefix=='a'else'断开电源后仍应保持200V，板距变大电场必然减弱。';predictions[mode]=text
        await c.locator('#ch45-predict-choice').select_option(index=1);await c.locator('#ch45-predict-reason').fill(text);assert await c.locator('#ch45-predict-save').is_disabled()
        await c.locator('#ch45-resume').click();await page.wait_for_timeout(30300);await c.locator('#ch45-predict-save').click();await cont();await passed(pred)
        await blocked('finish',prefix+'-fixed');assert await c.locator('#ch45-continue').is_disabled();await c.locator('#ch45-fixed-ack').check();await cont();await passed(prefix+'-fixed')
        await blocked('finish',prefix+'-observe');assert await c.locator('#ch45-continue').is_disabled();assert await page.locator('[data-ch45$="-line"]').count()==0;assert await c.locator('#ch45-show-explanation').is_disabled();control=c.locator('#ch45-parameter');assert await control.count()==1
        before=await count();await control.fill('0.002');await c.locator('#ch45-run').click();assert (await snap())['running'];await page.wait_for_timeout(150);await c.locator('#ch45-reset').click();await page.wait_for_timeout(2200);assert await count()==before
        await control.fill('0.002');await c.locator('#ch45-run').click();assert (await snap())['running'];await page.wait_for_timeout(150);await seek(pred);await page.wait_for_timeout(2200);assert await count()==before;await seek(prefix+'-observe')
        await control.fill('0.01');locked=(await snap())['parameter_value'];await c.locator('#ch45-lock').check();assert await control.is_disabled();await c.locator('#ch45-reset').click();assert (await snap())['parameter_value']==locked;await c.locator('#ch45-lock').uncheck()
        for j,value in enumerate(VALUES):
            before=await count();await control.fill(str(value));s=await snap();verify(s['model'],mode,value);verify(s['sample'],mode,value,True);await c.locator('#ch45-run').click();assert await control.is_disabled();await page.wait_for_timeout(150);assert await count()==before
            if j==0:
                await c.locator('#ch45-pause').click();await page.wait_for_timeout(2200);assert (await snap())['paused']and await count()==before;await c.locator('#ch45-resume').click()
                await page.locator('#bPlay').click();await page.wait_for_timeout(2200);assert (await snap())['paused']and await count()==before;await page.locator('#bPlay').click();assert (await snap())['paused'];await c.locator('#ch45-resume').click()
                await page.locator('#bHelp').click();await page.wait_for_timeout(2200);assert (await snap())['paused']and await count()==before;await page.keyboard.press('Escape');assert (await snap())['paused'];await c.locator('#ch45-resume').click()
            await page.wait_for_function('!Ch45UI.snapshot().running');assert await count()==before+1;end=await snap();verify(end['model'],mode,value);verify(end['sample'],mode,value,True);states.append(dict(mode=mode,parameter=value,sample=end['sample']))
            await page.screenshot(path=str(O/f'{name}-{mode}-{j}.png'));await c.locator('#ch45-reset').click();assert await count()==before+1
        baseline=(await snap())['trials']
        for key,vector in [('e','E'),('f','F-left'),('f','F-right')]:
            await c.locator('#ch45-show-'+key).uncheck();assert await page.locator('[data-ch45="'+vector+'"]').last.is_hidden();await c.locator('#ch45-show-'+key).check()
        await c.locator('#ch45-show-explanation').uncheck();assert not(await snap())['showExplanation'];await c.locator('#ch45-show-explanation').check();assert baseline==(await snap())['trials'];await cont();await passed(prefix+'-observe')
        for n in [1,2]:
            bid=f'{prefix}-rebuild{n}';await blocked('finish',bid);assert text in await c.text_content();await c.locator('#ch45-rebuild-save').click();assert not(await snap())['complete'].get(bid)
            await c.locator('#ch45-rebuild-reason').fill('先判约束：接源固定U，断源且无漏电固定Q。C由结构决定；固定Q时U随d增大但E=Q/(ε0S)不变，外力功解释储能增加。');await c.locator('#ch45-rebuild-save').click();await cont();await passed(bid)
        bid=prefix+'-transfer';await blocked('finish',bid);await c.locator('#ch45-transfer-first').fill(str(answers[0]));await c.locator('#ch45-transfer-second').fill('99');await c.locator('#ch45-transfer-check').click();assert not(await snap())['complete'].get(bid)
        await c.locator('#ch45-transfer-second').fill(str(answers[1]));await c.locator('#ch45-transfer-check').click();assert not(await snap())['complete'].get(bid)
        await c.locator('#ch45-transfer-reason').fill('接源新U300V，C=ε0S/d=2.95e-11F，Q=CU=8.85e-9C；断源新充100V保持Q4.425nC，d翻倍U200V，E25000N/C。');await c.locator('#ch45-transfer-check').click();await cont();await passed(bid)
        await blocked('finish',prefix+'-paper');await c.locator('#ch45-paper-ack').click();await cont();await passed(prefix+'-paper')
    await seek('b-paper')
    async with page.expect_download()as dl:await c.locator('#ch45-paper-download').click()
    paper=O/f'{name}-paper.txt';await(await dl.value).save_as(str(paper));assert '10'in paper.read_text()and'20'in paper.read_text()
    async with page.expect_download()as dl:await c.locator('#ch45-export-csv').click()
    raw=O/f'{name}-all-raw.csv';await(await dl.value).save_as(str(raw));counts=validate(raw,predictions)
    async with page.expect_download()as dl:await c.locator('#ch45-export-json').click()
    dest=O/f'{name}-learning-log.json';await(await dl.value).save_as(str(dest));log=json.loads(dest.read_text());assert len([t for t in log['trials']if t['complete']is True])==12
    for letter,mode in [('A','connected'),('B','isolated')]:
        assert log['learning']['predictions'][letter]['reason']==predictions[mode]and log['learning']['predictions'][letter]['elapsed_ms']>=30000 and log['learning']['predictions'][letter]['causalVerified']is False
        assert log['learning']['paper'][letter]['completionVerified']is False and len(log['learning']['transfers'][letter]['attempts'])==3
    data=json.loads((R/'books/gaozhong-wuli/curriculum23/ch45.json').read_text())
    for b in data['beats']:
        if'question'not in b:continue
        await seek(b['id']);await original.wait_question(page,b['question']);await page.screenshot(path=str(O/f'{name}-{b["id"]}.png'));await original.answer(page,original.step(b['question']))
    await seek('final1')
    for q in data['practice']:
        await original.wait_question(page,q);assert await page.locator('#ch45-panel').count()==0;await page.screenshot(path=str(O/f'{name}-{q["id"]}.png'));await original.answer(page,original.step(q))
    await seek('finish');await page.locator('#ch45-panel[data-beat="finish"]').wait_for();assert await count()==12
    geometry=[];visible=[]
    for prefix,mode in [('a','connected'),('b','isolated')]:
        await seek(prefix+'-observe');control=c.locator('#ch45-parameter');await c.locator('#ch45-show-explanation').check();await control.focus();await control.press('Home')
        for index,value in enumerate([k/2000 for k in range(4,21)]):
            if index:await control.press('ArrowRight')
            actual=await snap();assert actual['parameter_value']==value;verify(actual['model'],mode,value);verify(actual['sample'],mode,value,True)
            drawing=await page.evaluate("""()=>{const s=document.querySelector('[data-ch45="science"]');const attrs=e=>e?Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])):null;return {plates:[...s.querySelectorAll('[data-ch45="plate"]')].map(attrs),vectors:['E','F-left','F-right'].map(k=>{const g=s.querySelector('[data-ch45="'+k+'"]');return {key:k,attrs:attrs(g),shaft:attrs(g.querySelector('[data-part="shaft"]')),head:attrs(g.querySelector('[data-part="head"]'))}}),bars:[...s.querySelectorAll('[data-ch45="energy-bar"]')].map(attrs),plots:[...s.querySelectorAll('[data-ch45$="-plot"]')].map(g=>({attrs:attrs(g),line:attrs(g.querySelector('path')),markers:[...g.querySelectorAll('circle')].map(attrs)})),readout:document.querySelector('#ch45-readout').textContent,scene:s.textContent}}""")
            from ch45_science import expected,close
            import re
            m=expected(mode,value);checks=0
            for plate in drawing['plates']:
                side=plate['data-side'];x=0 if side=='left'else value;q=m['Q_positive_C']if side=='left'else m['Q_negative_C']
                for key,want in [('x',160+32000*x-4),('data-x-m',x),('data-Q-C',q),('width',8),('height',155)]:close(float(plate[key]),want);checks+=1
            assert len(drawing['plates'])==2
            for vector in drawing['vectors']:
                key=vector['key'];quantity,scale,x,y,unit={'E':('Ex_N_per_C',.002,745,310,'N/C'),'F-left':('F_left_x_N',160000,720,370,'N'),'F-right':('F_right_x_N',160000,945,435,'N')}[key];v=m[quantity];assert vector['attrs']['data-unit']==unit
                for actualnum,want in [(float(vector['attrs']['data-value']),v),(float(vector['attrs']['data-px-per-unit']),scale),(float(vector['shaft']['x1']),x),(float(vector['shaft']['x2']),x+scale*v),(float(vector['shaft']['y1']),y),(float(vector['shaft']['y2']),y)]:close(actualnum,want);checks+=1
                points=[float(v)for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',vector['head']['points'])];close(points[0],x+scale*v);close(points[1],y);checks+=2
            assert len(drawing['bars'])==4
            for bar in drawing['bars']:
                valueJ=m[bar['data-quantity']];assert bar['data-unit']=='J'
                for key,want in [('data-value',valueJ),('data-px-per-J',5e7),('x',390+min(0,valueJ*5e7)),('width',abs(valueJ)*5e7),('height',12)]:close(float(bar[key]),want);checks+=1
            assert len(drawing['plots'])==3
            for plot in drawing['plots']:
                attr=plot['attrs'];assert attr['data-trend-visible']=='true'and plot['line']is not None
                kind=attr['data-ch45'];xkey='inverse_d_per_m'if kind=='c-inverse-d-plot'else'd_m';ykey='C_F'if kind=='c-inverse-d-plot'else'U_V'if kind=='u-d-plot'else'Q_C'
                x0=float(attr['data-x0']);top=float(attr['data-y-top']);width=float(attr['data-width']);height=float(attr['data-height']);xmin=float(attr['data-x-min']);xmax=float(attr['data-x-max']);ymin=float(attr['data-y-min']);ymax=float(attr['data-y-max'])
                assert attr['data-x-label']in ['1/d / m⁻¹','d / m'];assert attr['data-y-label']in ['C / F','U / V','Q / C']
                def xy(xx,yy):return x0+(xx-xmin)*width/(xmax-xmin),top+height-(yy-ymin)*height/(ymax-ymin)
                allmodels=sorted([expected(mode,k/2000)for k in range(4,21)],key=lambda z:z[xkey]);points=[float(v)for v in re.findall(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?',plot['line']['d'])];assert len(points)==34
                for j,z in enumerate(allmodels):
                    px,py=xy(z[xkey],z[ykey]);close(points[j*2],px);close(points[j*2+1],py);checks+=2
                marked=[marker for marker in plot['markers']if 'data-axis-value'in marker];assert len(marked)==1;marker=marked[0];px,py=xy(m[xkey],m[ykey]);close(float(marker['cx']),px);close(float(marker['cy']),py);checks+=2
            # Parse the rendered scalar text, not data-* attributes, to verify visible signs/precision.
            text=drawing['readout'].replace('−','-');labels={'d':'d_m','C':'C_F','Q':'Q_C','U':'U_V','Eₓ':'Ex_N_per_C','φ左':'phi_left_V','F左ₓ':'F_left_x_N','F右ₓ':'F_right_x_N','E场':'field_energy_J','ΔE场':'delta_energy_J','W源':'W_source_J','W外':'W_external_J'}
            for label,key in labels.items():
                match=re.search(r'(?:^|[\n；])'+re.escape(label)+r'=([-+]?[0-9.]+(?:e[-+]?\d+)?)',text);assert match,(label,text);number=float(match.group(1));want=m[key]
                if want==0:assert number==0
                else:assert number*want>0 and abs(number-want)<=abs(want)*.01,(key,number,want)
                visible.append(dict(mode=mode,d_m=value,label=label,value=number,expected=want))
            geometry.append(dict(mode=mode,d_m=value,checks=checks,drawing=drawing))
        assert await count()==12
    (O/f'{name}-geometry-visible.json').write_text(json.dumps(dict(native_keyboard_settings=34,states=geometry,visible_readouts=visible),ensure_ascii=False,indent=2)+'\n')
    beat_captures=[];replay=[]
    for bid in ids:
        if bid=='final1':continue
        await seek(bid);await page.screenshot(path=str(O/f'{name}-beat-{bid}.png'));beat_captures.append(bid)
        if bid in ['intro','charge','definition','parallel','energy','uncharged','area-dielectric','methodcard','review','wrap']:
            end=await page.evaluate('P.end')
            for t in [round(end*.55,2),round(end-.3,2)]:
                assert await page.evaluate(original.ENV['SAME_FRAME'],[ids.index(bid),t]);replay.append(dict(beat=bid,t=t,same=True))
    await seek('b-observe')
    layouts=[]
    for w,h in [(900,600),(844,390),(390,844)]:
        await page.set_viewport_size(dict(width=w,height=h));await page.wait_for_timeout(150);assert await page.evaluate('document.documentElement.scrollWidth')<=w;await page.screenshot(path=str(O/f'{name}-{w}x{h}.png'));layouts.append([w,h])
    assert not errors and not missing,(errors,missing);await browser.close();return dict(browser=name,passed=True,complete_trials=12,csv=counts,states=states,original_questions=7,layouts=layouts,beat_captures=beat_captures,replay=replay,errors=errors,missing=missing,console=console,scope=__doc__)
async def main():
    files=[R/'site/gaozhong-wuli/lib/ch45-lab.js',R/'site/gaozhong-wuli/ch45/index.html'];hashes={str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest()for p in files};results=[]
    try:
        async with async_playwright()as pw:
            for name in ['chromium','firefox']:
                result=await run(pw,name);assert all(hashlib.sha256((R/p).read_bytes()).hexdigest()==h for p,h in hashes.items());results.append(result);(O/'interaction-results.json').write_text(json.dumps(dict(source_hashes=hashes,results=results),ensure_ascii=False,indent=2)+'\n');print(name,'12 static trials/12x54/raw and first reasons/7 original questions PASS',flush=True)
    except Exception:
        (O/'interaction-failure.json').write_text(json.dumps(dict(source_hashes=hashes,exception=traceback.format_exc()),ensure_ascii=False,indent=2)+'\n');raise
if __name__=='__main__':asyncio.run(main())
