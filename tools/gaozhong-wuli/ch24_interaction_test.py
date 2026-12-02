"""Actual three-gate lesson, prescribed motion, CSV, original questions and playback checks."""
import asyncio
import csv
import io
import json
import math
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch24-interaction-pilot'
BASE='http://127.0.0.1:8765/gaozhong-wuli/ch24/'

async def run(pw,name):
    browser=await getattr(pw,name).launch()
    page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors,missing,console=[],[],[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
    page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
    for index in [2,3,10,15]:
        await page.goto(BASE+f'?beat={index}&t=20')
        await page.locator('.inquiry-card').wait_for()
        assert await page.evaluate('P.i')==1
        assert await page.evaluate('P.audio===null')
    card=page.locator('.inquiry-card')
    act=lambda n:card.locator(f'[data-action="{n}"]')
    role=lambda n:card.locator(f'[data-role="{n}"]')
    parameter=card.locator('[aria-label="实验参数"]')
    assert await parameter.is_disabled()
    assert await act('csv').is_disabled()
    await act('predict').click();assert '请选择预测' in await role('feedback').inner_text()
    await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
    await page.screenshot(path=str(OUT/(name+'-locked.png')))
    text=page.get_by_role('textbox',name='预测理由',exact=True)
    await text.fill('a');await text.focus()
    for key in ['Space','f','c','Enter','Home']:await text.press(key)
    assert await text.input_value()=='a fc\n'
    assert await page.evaluate('P.i')==1
    assert 'θ=ωt' not in await card.locator('.ex-task ol').inner_text()
    await page.context.add_init_script('window.print=()=>{window.__printed=true}')
    async with page.expect_popup() as pi:await act('paper').click()
    popup=await pi.value;await popup.wait_for_function('window.__printed===true')
    assert await popup.locator('li').count()==1;assert 'v=ωr' not in await popup.locator('body').inner_text();await popup.close()
    all_rows=[];snapshots=[];modes=[]
    specs=[('disk',[.2,.6],[.3,.9]),('axle',[1,1.5],[1,.6]),('belt',[2,4],[4,.2])]
    async def experiment(v):
        await parameter.fill(str(v));await act('run').click()
        assert await parameter.is_disabled()
        await page.wait_for_function('()=>!document.querySelector("[data-action=run]").disabled')
    for idx,(mode,values,answers) in enumerate(specs,1):
        assert await page.evaluate('P.i')==idx
        assert await parameter.is_disabled()
        await page.locator('#segs .seg').nth(12).click();assert await page.evaluate('P.i')==idx
        await card.locator('input[type=radio]').first.check()
        await page.get_by_role('textbox',name='预测理由',exact=True).fill('我先猜两者相同然后用实测数据检验')
        await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
        assert not await card.locator('.iq-answer').is_visible()
        for n,v in enumerate(values):
            await experiment(v)
            if not n:
                assert not await role('rebuild').is_visible()
                if mode=='belt':
                    assert abs(float(await page.locator('[data-lab=ch24]').get_attribute('data-slip'))-.3)<1e-9
                    await page.screenshot(path=str(OUT/(name+'-belt-slip.png')))
        assert await role('rebuild').is_visible()
        assert '完整4 s' in await card.locator('caption').inner_text()
        assert not await card.locator('.iq-answer').is_visible()
        await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
        async with page.expect_download() as info:await act('csv').click()
        download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path))
        rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==164
        for r in rows:
            t,radius,w,theta,arc,x,y,vx,vy,speed=map(float,[r['t_s'],r['r_m'],r['omega_rad_s'],r['theta_clockwise_rad'],r['arc_m'],r['x_local_m'],r['y_local_up_m'],r['vx_m_s'],r['vy_up_m_s'],r['speed_m_s']])
            assert abs(theta-w*t)<3e-10,r
            assert abs(arc-radius*theta)<1e-10,r
            assert abs(math.hypot(vx,vy)-speed)<1e-10,r
            assert abs(x*vx+y*vy)<1e-10,r
            ax,ay,Fx,Fy,m=map(float,[r['ax_m_s2'],r['ay_up_m_s2'],r['Fnet_x_N'],r['Fnet_y_up_N'],r['mass_kg']])
            assert abs(ax+w*w*x)<6e-11*(1+w*w) and abs(ay+w*w*y)<6e-11*(1+w*w),r
            assert abs(Fx-m*ax)<1e-10 and abs(Fy-m*ay)<1e-10,r
            if mode=='belt':assert abs(float(r['belt_minus_Brim_m_s'])-(.6-.15*float(r['parameter'])))<1e-10
        all_rows.extend(rows)
        await page.get_by_role('slider',name='回看时间',exact=True).fill('2')
        svg=await page.evaluate("""() => {
          const p=document.querySelector('#scene [data-lab=ch24]');
          return {mode:p.dataset.mode,t:+p.dataset.time,value:+p.dataset.value,slip:p.dataset.slip,
            balls:[...p.querySelectorAll('g[data-point]')].map(e=>[e.dataset.point,e.getAttribute('transform')]),
            vectors:[...p.querySelectorAll('path[data-point]:not([data-plot])')].map(e=>[e.dataset.point,e.getAttribute('d')]),
            graphs:[...p.querySelectorAll('path[data-plot]')].map(e=>({point:e.dataset.point,plot:e.dataset.plot,d:e.getAttribute('d')})),
            extra:[...p.querySelectorAll('[data-role=acceleration], [data-role=force]')].map(e=>[e.dataset.role,e.getAttribute('d')]),
            beltFirst:p.querySelector('[data-role=belt-mark]') ? ['cx','cy'].map(k=>+p.querySelector('[data-role=belt-mark]').getAttribute(k)) : null};
        }""")
        assert svg['mode']==mode and svg['t']==2
        for point,transform in svg['balls']:
            rA=.3 if mode=='belt' else .2;rB=.6
            if mode=='belt':rB=.15
            wA=math.pi/2 if mode=='disk' else 1 if mode=='axle' else 2
            wB=wA if mode=='disk' else values[-1]
            radius=rA if point=='A' else rB;w=wA if point=='A' else wB
            cx=255 if mode=='belt' and point=='A' else 625 if mode=='belt' else 400
            cy=420 if mode=='belt' else 400;scale=300 if mode=='belt' else 230
            coords=transform.split('translate(')[1].split(')')[0].split(',')
            actual=list(map(float,coords));expected=[cx+radius*math.cos(2*w)*scale,cy+radius*math.sin(2*w)*scale]
            assert max(abs(a-b) for a,b in zip(actual,expected))<1e-8,(mode,point,actual,expected)
            tip=next(d for p,d in svg['vectors'] if p==point).split('L')[0][1:].split()
            expected_tip=[expected[0]-radius*w*math.sin(2*w)*70,expected[1]+radius*w*math.cos(2*w)*70]
            assert all(abs(a-b)<1e-8 for a,b in zip(map(float,tip),expected_tip)),(mode,point,tip,expected_tip)
        for vector,d in svg['extra']:
            w=math.pi/2 if mode=='disk' else values[-1];r=.15 if mode=='belt' else .6
            tip=list(map(float,d.split('L')[0][1:].split()));origin_y=335 if vector=='acceleration' else 520
            expected_tip=[750-10*r*w*w*math.cos(2*w),origin_y-10*r*w*w*math.sin(2*w)]
            assert all(abs(a-b)<1e-8 for a,b in zip(tip,expected_tip)),(vector,tip,expected_tip)
        if mode=='belt':
            nx=45/370;ny=-math.sqrt(1-nx*nx)
            expected_mark=[255+90*nx+360*(-ny),420+90*ny+360*nx]
            assert max(abs(a-b) for a,b in zip(svg['beltFirst'],expected_mark))<.1,(svg['beltFirst'],expected_mark)
        for g in svg['graphs']:
            point=g['point'];r=(.3 if point=='A' else .15) if mode=='belt' else .2 if point=='A' else .6
            w=math.pi/2 if mode=='disk' else (1 if mode=='axle' else 2) if point=='A' else values[-1]
            start_y=820 if g['plot']=='arc' else 820-112*r*w/1.6
            end_y=820-112*(r*w*2 if g['plot']=='arc' else r*w)/(8 if g['plot']=='arc' else 1.6)
            c=g['d'].replace('M','').replace('L',' ').split()
            assert all(abs(a-b)<1e-8 for a,b in zip(map(float,c),[(145 if g['plot']=='arc' else 510),start_y,(265 if g['plot']=='arc' else 630),end_y])),(mode,g)
        snapshots.append(svg)
        await page.screenshot(path=str(OUT/(name+'-'+mode+'-motion.png')))
        if mode=='belt':
            await experiment(5)
            assert abs(float(await page.locator('[data-lab=ch24]').get_attribute('data-slip'))+.15)<1e-9
            await page.screenshot(path=str(OUT/(name+'-belt-reverse.png')))
        await page.get_by_role('textbox',name='实验证据',exact=True).fill('第一组与第二组的参数不同同一时刻的转角和速率记录支持我的修正')
        await page.get_by_role('textbox',name='重构理由',exact=True).fill('需要分清是同一刚体还是独立轮并且检验是否有相对滑动不能只看外形')
        await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
        if idx<3:assert 'u=ωBrB' not in await card.locator('.ex-task ol').inner_text()
        await card.locator('.ex-task summary').click()
        await act('lock').check();assert await parameter.is_disabled()
        await act('lock').uncheck();await act('hide').check()
        assert 'θ=ωt' not in await card.locator('.ex-task ol').inner_text()
        assert not await card.locator('.iq-answer').is_visible()
        if idx==1:
            await page.locator('#segs .seg').nth(12).click()
            assert await page.evaluate('P.i')==1
            assert await act('hide').is_checked()
            await card.locator('.ex-task summary').click()
            await act('hide').uncheck()
            await card.locator('input[type=radio]').first.check()
            await page.get_by_role('textbox',name='预测理由',exact=True).fill('重新进入需要重新预测并记录实验')
            await act('predict').click()
            for v in values:await experiment(v)
            await page.get_by_role('textbox',name='实验证据',exact=True).fill('记录两组不同参数与同一时刻的读数作为证据')
            await page.get_by_role('textbox',name='重构理由',exact=True).fill('依据物理约束而不是外形判断相等关系')
            await act('rebuild').click()
        else:
            assert await act('finish').is_disabled()
            assert await page.evaluate('CHAPTER.guardStep(15)')==idx
            await act('hide').uncheck()
        await act('equations').check();assert await role('equations').is_visible()
        numbers=card.locator('input[type=number]')
        await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click()
        assert await act('finish').is_disabled()
        await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled()
        await numbers.nth(0).fill('99');assert await act('finish').is_disabled()
        await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled()
        await act('transfer').click()
        if idx==1:
            await page.context.add_init_script('window.print=()=>{window.__printed=true}')
            async with page.expect_popup() as pi:await act('paper').click()
            popup=await pi.value;await popup.wait_for_function('window.__printed===true')
            assert await popup.locator('li').count()==5;await popup.close()
        await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')))
        await act('finish').click()
        modes.append({'mode':mode,'rows':len(rows),'passed':True})
    assert await page.evaluate('BEATS[P.i].id')=='linear'
    ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
    for i,bid in enumerate(ids):
        if asks[i]:continue
        await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
        for t in [round(duration*.55,2),round(duration-.3,2)]:
            same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t)
            replay.append({'beat':bid,'t':t,'same':same})
    demos=[]
    for bid in ['linear','angular','period','drive','direction']:
        await page.evaluate('i=>{seek(i,false);P.t=P.end;evalTo(P.end)}',ids.index(bid))
        await page.wait_for_timeout(500)
        assert 't=4.000 s' in await page.locator('#ui .ex-readout').inner_text()
        if bid=='direction':
            neighbor=await page.locator('#scene [data-lab=ch24]').evaluate('(p)=>[...p.querySelectorAll("circle")].find(e=>e.getAttribute("r")=="6")?.getAttribute("cx")')
            assert neighbor is not None
        demos.append({'beat':bid,'end':4})
        await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
    data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch24.json').read_text())
    quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
    for bid,q in quizzes.items():
        await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
        if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
        await lesson.answer(page,lesson.step(q))
    await page.evaluate('i=>seek(i,false)',ids.index('final1'))
    for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
    await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
    # Re-entry honors the parameter value and teacher lock; fresh prediction required.
    await page.evaluate('()=>seek(1,false)')
    await card.locator('input[type=radio]').nth(1).check();await page.get_by_role('textbox',name='预测理由',exact=True).fill('最后检查参数与教师开关保持')
    await act('predict').click();await parameter.fill('0.7')
    await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck()
    await page.evaluate('()=>seek(1,false)')
    assert await act('lock').is_checked() and not await act('vectors').is_checked()
    assert await parameter.input_value()=='0.7' and await parameter.is_disabled()
    layouts=[]
    for w,h in [(900,600),(844,390),(390,844)]:
        await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100)
        box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1
        assert await page.evaluate('document.documentElement.scrollWidth')<=w
        layouts.append({'viewport':[w,h],'card':box})
        if w==844:await page.screenshot(path=str(OUT/(name+'-landscape.png')))
    assert not errors,errors
    assert not missing,missing
    await browser.close()
    return {'browser':name,'passed':True,'modes':modes,'csv_rows':len(all_rows),'snapshots':snapshots,'replay':replay,'original_questions':7,'demonstrations':demos,'layouts':layouts,'errors':errors,'missing':missing,'console':console}

async def main():
    results=[]
    async with async_playwright() as pw:
        for name in ['chromium','firefox']:
            r=await run(pw,name);results.append(r)
            (OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            print(json.dumps({'browser':name,'passed':True,'csv_rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
