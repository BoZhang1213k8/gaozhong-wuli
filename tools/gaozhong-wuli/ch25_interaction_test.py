"""Two real inquiry gates; SVG, actual downloads, printing, keyboard, original questions, replay."""
import asyncio,csv,io,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch25-interaction-pilot'
BASE='http://127.0.0.1:8765/gaozhong-wuli/ch25/'

def near(a,b,tol=2e-9):assert abs(a-b)<tol,(a,b)
def verify_row(r):
    z={k:float(v) for k,v in r.items() if k not in ['mode','sample_kind','phase']}
    near(math.hypot(z['vx_m_s'],z['vy_up_m_s']),z['speed_m_s'])
    near(z['Fnet_x_N'],z['mass_kg']*z['ax_m_s2']);near(z['Fnet_y_up_N'],z['mass_kg']*z['ay_up_m_s2'])
    near(math.hypot(z['Fnet_x_N'],z['Fnet_y_up_N']),z['T_actual_N']);near(z['N_N'],z['weight_N'])
    near(z['K_J'],.5*z['mass_kg']*z['speed_m_s']**2)
    near(z['x_m']**2+z['y_up_m']**2,z['distance_to_O_m']**2)
    if r['phase']=='circle':
        near(z['distance_to_O_m'],1);near(z['T_actual_N'],z['v0_m_s']**2)
        near(z['ax_m_s2'],-z['v0_m_s']**2*z['x_m']);near(z['ay_up_m_s2'],-z['v0_m_s']**2*z['y_up_m'])
    else:near(z['T_actual_N'],0)

async def run(pw,name):
    browser=await getattr(pw,name).launch()
    page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors,missing,console=[],[],[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
    page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
    for index in [2,3,10,13]:
        await page.goto(BASE+f'?beat={index}&t=20')
        await page.locator('.inquiry-card').wait_for()
        assert await page.evaluate('P.i')==1 and await page.evaluate('P.audio===null')
    card=page.locator('.inquiry-card');act=lambda n:card.locator(f'[data-action="{n}"]');role=lambda n:card.locator(f'[data-role="{n}"]')
    parameter=card.locator('[aria-label="实验参数"]')
    assert await parameter.is_disabled() and await act('csv').is_disabled()
    await act('predict').click();assert '请选择预测' in await role('feedback').inner_text()
    await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
    await page.screenshot(path=str(OUT/(name+'-locked.png')))
    text=page.get_by_role('textbox',name='预测理由',exact=True);await text.fill('a');await text.focus()
    for key in ['Space','f','c','Enter','Home']:await text.press(key)
    assert await text.input_value()=='a fc\n' and await page.evaluate('P.i')==1
    assert 'T=mv²/R' not in await card.locator('.ex-task ol').inner_text()
    await page.context.add_init_script('window.print=()=>{window.__printed=true}')
    async with page.expect_popup() as pi:await act('paper').click()
    popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1
    assert 'T=mv²/R' not in await popup.locator('body').inner_text();await popup.close()
    all_rows=[];snapshots=[];modes=[]
    async def experiment(v):
        await parameter.fill(str(v));await act('run').click();assert await parameter.is_disabled()
        await page.wait_for_function('()=>!document.querySelector("[data-action=run]").disabled')
    for idx,(mode,values,answers) in enumerate([('speed',[2,4,1,3],[2,4]),('slack',[1,1.4],[.4,.8])],1):
        assert await page.evaluate('P.i')==idx and await parameter.is_disabled()
        await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==idx
        await card.locator('input[type=radio]').first.check()
        await page.get_by_role('textbox',name='预测理由',exact=True).fill('我猜只要系着绳就能沿原圆转动再用实验检验')
        await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
        for n,v in enumerate(values):
            await experiment(v)
            if not n:assert not await role('rebuild').is_visible()
            if mode=='speed' and v==4:
                near(float(await page.locator('[data-lab=ch25]').get_attribute('data-tension')),0)
                await page.screenshot(path=str(OUT/(name+'-broken.png')))
        assert await role('rebuild').is_visible();assert '终态' in await card.locator('caption').inner_text()
        assert not await card.locator('.iq-answer').is_visible()
        await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
        async with page.expect_download() as info:await act('csv').click()
        download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path))
        rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==(68 if mode=='speed' else 28)
        for r in rows:verify_row(r)
        if mode=='slack':
            near(float(rows[-1]['t_s']),math.sqrt(.96)/2);assert rows[-1]['sample_kind']=='pre-taut'
            near(float(rows[-1]['distance_to_O_m']),1.4)
        all_rows.extend(rows)
        await page.get_by_role('slider',name='回看时间',exact=True).fill('0.4')
        svg=await page.evaluate("""() => {
          const p=document.querySelector('#scene [data-lab=ch25]');
          return {mode:p.dataset.mode,t:+p.dataset.time,phase:p.dataset.phase,T:+p.dataset.tension,
            ball:p.querySelector('[data-role=ball]').getAttribute('transform'),
            vectors:[...p.querySelectorAll('path[data-role]')].map(e=>[e.dataset.role,e.getAttribute('d')]),
            graphs:[...p.querySelectorAll('path[data-plot]')].map(e=>({plot:e.dataset.plot,d:e.getAttribute('d')}))};
        }""")
        v=values[-1] if mode=='speed' else 2;t=.4
        x,y,vx,vy,ax,ay=(math.sin(v*t),math.cos(v*t),v*math.cos(v*t),-v*math.sin(v*t),-v*v*math.sin(v*t),-v*v*math.cos(v*t)) if mode=='speed' else (v*t,1,v,0,0,0)
        coords=list(map(float,svg['ball'].split('translate(')[1].split(')')[0].split(',')))
        near(coords[0],240+x*150);near(coords[1],430-y*150)
        for role_name,d in svg['vectors']:
            # Zero vectors intentionally have no arrowheads.
            if not d:continue
            tip=list(map(float,d.split('L')[0][1:].split()))
            tx,ty=(coords[0]+vx*20,coords[1]-vy*20) if role_name=='velocity' else (coords[0]+ax*8,coords[1]-ay*8) if role_name=='tension' else (730+ax*8,430-ay*8)
            near(tip[0],tx);near(tip[1],ty)
        for g in svg['graphs']:
            pairs=[list(map(float,p.split())) for p in re.findall(r'[ML]([^ML]+)',g['d'])]
            near(pairs[-1][0],(145 if g['plot']=='speed' else 510)+240*t/.8)
            near(pairs[-1][1],820-(v/4*90 if g['plot']=='speed' else (v*v if mode=='speed' else 0)/10*90))
        snapshots.append(svg);await page.screenshot(path=str(OUT/(name+'-'+mode+'-motion.png')))
        await page.get_by_role('textbox',name='实验证据',exact=True).fill('两次改变初始条件后实际拉力和轨迹不同这些读数检验了我的原预测')
        await page.get_by_role('textbox',name='重构理由',exact=True).fill('需要先检验绳完整且拉紧才用原圆的径向方程不能把需要的力当成实际力')
        await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
        if idx==1:assert '松绳' not in await card.locator('.ex-task ol').inner_text()
        await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled()
        await act('lock').uncheck();await act('vectors').uncheck()
        assert await page.locator('[data-role=velocity]').evaluate("e=>getComputedStyle(e).visibility")=='hidden'
        await act('vectors').check();await act('hide').check()
        assert not await card.locator('.iq-answer').is_visible() and await act('finish').is_disabled()
        assert await page.evaluate('CHAPTER.guardStep(13)')==idx
        assert 'T=mv²/R' not in await card.locator('.ex-task ol').inner_text()
        await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
        numbers=card.locator('input[type=number]')
        await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled()
        await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled()
        await numbers.nth(0).fill('99');assert await act('finish').is_disabled()
        await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
        async with page.expect_popup() as pi:await act('paper').click()
        popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close()
        await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')))
        await act('finish').click();modes.append({'mode':mode,'rows':len(rows),'passed':True})
    assert await page.evaluate('BEATS[P.i].id')=='direction'
    ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
    for i,bid in enumerate(ids):
        if asks[i]:continue
        await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
        for t in [round(duration*.55,2),round(duration-.3,2)]:
            same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t)
            replay.append({'beat':bid,'t':t,'same':same})
    demos=[]
    for bid in ['direction','law','limit','source']:
        await page.evaluate('i=>{seek(i,false);P.t=P.end;evalTo(P.end)}',ids.index(bid));await page.wait_for_timeout(500)
        if bid!='source':
            assert 't=0.800 s' in await page.locator('#ui .ex-readout').inner_text()
            phase=await page.locator('[data-lab=ch25]').get_attribute('data-phase')
            assert phase=={'direction':'cut-free','law':'circle','limit':'broken'}[bid]
        demos.append({'beat':bid,'passed':True});await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
    audio_events=[]
    for clip_t,expected in [(10,'circle'),(13.724,'circle'),(13.725,'cut-free'),(13.726,'cut-free')]:
        await page.evaluate('([i,t])=>{seek(i,false);P.t=t;evalTo(t)}',[ids.index('direction'),clip_t])
        z=await page.locator('[data-lab=ch25]').evaluate('(p)=>({t:+p.dataset.time,T:+p.dataset.tension,phase:p.dataset.phase})')
        assert z['phase']==expected,(clip_t,z)
        near(z['T'],4 if expected=='circle' else 0)
        if clip_t==13.725:near(z['t'],.3)
        audio_events.append({'clip_t':clip_t,**z})
    data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch25.json').read_text())
    quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
    for bid,q in quizzes.items():
        await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
        if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
        await lesson.answer(page,lesson.step(q))
    await page.evaluate('i=>seek(i,false)',ids.index('final1'))
    for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
    await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
    # Re-entry preserves parameter/teacher switches but requires fresh evidence.
    await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check()
    await page.get_by_role('textbox',name='预测理由',exact=True).fill('最后检查教师开关和参数保持')
    await act('predict').click();await parameter.fill('2.5');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck()
    await page.evaluate('()=>seek(1,false)')
    assert await act('lock').is_checked() and not await act('vectors').is_checked() and await parameter.input_value()=='2.5'
    assert await parameter.is_disabled() and await act('csv').is_disabled()
    layouts=[]
    for w,h in [(900,600),(844,390),(390,844)]:
        await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100)
        box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1
        assert await page.evaluate('document.documentElement.scrollWidth')<=w
        layouts.append({'viewport':[w,h],'card':box})
        await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
    assert not errors,errors
    assert not missing,missing
    await browser.close()
    return {'browser':name,'passed':True,'modes':modes,'csv_rows':len(all_rows),'snapshots':snapshots,'replay':replay,'original_questions':7,'demonstrations':demos,'audio_event_checks':audio_events,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
    results=[]
    async with async_playwright() as pw:
        for name in ['chromium','firefox']:
            r=await run(pw,name);results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            print(json.dumps({'browser':name,'passed':True,'csv_rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
