"""Learning loop, critical events, actual SVG/data and original lesson regression."""
import asyncio
import csv
import io
import json
import math
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch23-interaction-pilot'
BASE = 'http://127.0.0.1:8765/gaozhong-wuli/ch23/'

async def run(pw, name):
    browser = await getattr(pw, name).launch()
    page = await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors, missing, console = [], [], []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
    page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
    page.set_default_timeout(10000)
    for index in [3, 10, 13]:
        await page.goto(BASE+f'?beat={index}&t=10')
        await page.locator('.inquiry-card').wait_for()
        assert await page.evaluate('BEATS[P.i].id')=='explore'
        assert await page.evaluate('P.audio === null')
        assert not await page.locator('.iq-answer').is_visible()
    card=page.locator('.inquiry-card')
    act=lambda n:card.locator('[data-action="'+n+'"]')
    role=lambda n:card.locator('[data-role="'+n+'"]')
    parameter=card.locator('[aria-label="实验参数"]')
    assert await parameter.is_disabled()
    assert await act('csv').is_disabled()
    await act('predict').click()
    assert '请选择预测' in await role('feedback').inner_text()
    labels=await page.locator('#segs .seg').evaluate_all('(es)=>es.map(e=>e.title)')
    assert not any('匀速' in s or '抛物线' in s or '自由落体' in s for s in labels), labels
    await page.locator('#segs .seg').nth(4).click()
    assert await page.evaluate('P.i')==1
    await page.screenshot(path=str(OUT/(name+'-locked.png')))
    playing_before=await page.evaluate('P.playing')
    text=page.get_by_role('textbox',name='预测理由',exact=True)
    await text.fill('a');await text.focus()
    await text.press('Space');await text.press('f');await text.press('c');await text.press('Enter');await text.press('Home')
    assert await text.input_value()=='a fc\n'
    assert await page.evaluate('P.i')==1
    assert await page.evaluate('P.playing')==playing_before
    await page.get_by_role('radio',name='两次都能越墙',exact=True).check()
    await page.get_by_role('textbox',name='预测理由',exact=True).fill('因为都有向前速度所以都能越墙')
    await act('predict').click()
    assert '暂不判对错' in await role('feedback').inner_text()
    assert not await card.locator('.iq-answer').is_visible()
    async def experiment(value):
        await parameter.fill(str(value))
        await act('run').click()
        assert await parameter.is_disabled()
        await page.wait_for_function('() => !document.querySelector("[data-action=run]").disabled')
    await experiment(6)
    assert not await role('rebuild').is_visible()
    assert '撞墙' in await card.locator('tbody').inner_text()
    await page.get_by_role('slider',name='回看时间',exact=True).fill('0.8')
    state=await page.evaluate("""() => {
      const p=document.querySelector('#scene [data-lab="ch23"]');
      return {ball:p.querySelector('[data-role="ball"]').getAttribute('transform'),t:p.dataset.time,paths:[...p.querySelectorAll(':scope > path[stroke-width="3"]')].map(e=>e.getAttribute('d'))};
    }""")
    assert state['ball']=='translate(221.8,271.2) rotate(0) scale(1)',state
    assert abs(float(state['t'])-.8)<1e-8
    assert 'M145 220Q183.4 220 221.8 271.2' in state['paths'],state
    await page.screenshot(path=str(OUT/(name+'-flight.png')))
    await experiment(10)
    assert await role('rebuild').is_visible()
    assert '落地' in await card.locator('tbody').inner_text()
    assert not await card.locator('.iq-answer').is_visible()
    await act('rebuild').click()
    assert not await card.locator('.iq-answer').is_visible()
    async with page.expect_download() as info:
        await act('csv').click()
    download=await info.value
    path=OUT/(name+'-raw.csv'); await download.save_as(str(path))
    rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))))
    assert len(rows)==36,len(rows)
    for r in rows:
        v,t,x,y=map(float,[r['v0_m_s'],r['t_s'],r['x_m'],r['y_down_m']])
        assert abs(x-v*t)<1e-7,r
        assert abs(y-5*t*t)<2e-7,r
        assert abs(float(r['vx_m_s'])-v)<1e-7
        assert abs(float(r['vy_down_m_s'])-10*t)<1e-7
        assert abs(float(r['K_J'])+float(r['U_J'])-(.5*v*v+200))<1e-7
    boundary=[]
    for value,event,xy in [(4,'foot-contact',(8,20)),(8,'top-contact',(8,5)),(0,'ground',(0,20))]:
        await experiment(value)
        state=await page.evaluate("() => {const p=document.querySelector('#scene [data-lab=ch23]');return {event:p.dataset.event,t:p.dataset.time,ball:p.querySelector('[data-role=ball]').getAttribute('transform')}}")
        assert state['event']==event,state
        expected=f'translate({145+xy[0]*16},{220+xy[1]*16}) rotate(0) scale(1)'
        assert state['ball']==expected,state
        boundary.append({'v0':value,**state})
        await page.screenshot(path=str(OUT/(name+f'-v{value}.png')))
    await page.get_by_role('textbox',name='实验证据',exact=True).fill('6米每秒在墙面终止10米每秒越墙落地')
    await page.get_by_role('textbox',name='重构理由',exact=True).fill('同一位置的时间不同所以不能拿同一时刻的高度比较')
    await act('rebuild').click()
    assert await card.locator('.iq-answer').is_visible()
    await card.locator('.ex-task summary').click()
    await act('lock').check()
    assert await parameter.is_disabled()
    await act('lock').uncheck()
    await act('hide').check()
    assert not await card.locator('.iq-answer').is_visible()
    await act('hide').uncheck()
    await parameter.focus();await parameter.press('ArrowRight')
    assert await parameter.input_value()=='0.5'
    await act('equations').check();assert await role('equations').is_visible()
    transfer=card.locator('input[type=number]')
    await transfer.nth(0).fill('4');await transfer.nth(1).fill('8');await act('transfer').click()
    assert await act('finish').is_disabled()
    await transfer.nth(1).fill('6');await act('transfer').click()
    assert await act('finish').is_enabled()
    await transfer.nth(0).fill('99');assert await act('finish').is_disabled()
    await transfer.nth(0).fill('4');assert await act('finish').is_disabled()
    await act('transfer').click()
    await page.context.add_init_script('window.print=()=>{window.__printed=true}')
    async with page.expect_popup() as popup_info:
        await act('paper').click()
    popup=await popup_info.value;await popup.wait_for_function('window.__printed===true')
    assert await popup.locator('li').count()==5
    await popup.close()
    await page.screenshot(path=str(OUT/(name+'-reconstruction.png')))
    await act('finish').click()
    assert await page.evaluate('BEATS[P.i].id')=='velocity'
    # Original lesson replay and seven questions, only after the real learning loop completed.
    ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)')
    replay=[]
    for i,bid in enumerate(ids):
        if asks[i]:continue
        await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
        for t in [round(duration*.55,2),round(duration-.3,2)]:
            same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t)
            replay.append({'beat':bid,'t':t,'same':same})
    demo=[]
    for bid,final_x in [('velocity',465),('displacement',465),('example',209)]:
        await page.evaluate('i=>{seek(i,false);P.t=P.end;evalTo(P.end)}',ids.index(bid))
        position=await page.locator('#scene [data-lab=ch23] [data-role=ball]').get_attribute('transform')
        assert position==f'translate({final_x},540) rotate(0) scale(1)',(bid,position)
        demo.append({'beat':bid,'final_position':position})
        await page.wait_for_timeout(500)
        assert await page.locator('#ui .ex-readout').count()==1
        assert 't=2.000 s' in await page.locator('#ui .ex-readout').inner_text()
        await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
    data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch23.json').read_text())
    questions={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
    for bid in ['q1','q2']:
        await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,questions[bid])
        if bid=='q1':await lesson.answer(page,lesson.step(questions[bid]),wrong=True)
        await lesson.answer(page,lesson.step(questions[bid]))
    await page.evaluate('i=>seek(i,false)',ids.index('final1'))
    for q in data['practice']:
        await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
    await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
    # Fresh prediction gate, persistent teacher settings, canceled run, responsive bounds.
    await page.evaluate('()=>seek(1,false)')
    assert await parameter.is_disabled()
    await page.get_by_role('radio',name='只有10 m/s能越墙',exact=True).check()
    await page.get_by_role('textbox',name='预测理由',exact=True).fill('到墙时刻不同需要用数据比较')
    await act('predict').click();await parameter.fill('10')
    await card.locator('.ex-task summary').click();await act('hide').check();await act('lock').check()
    await page.keyboard.press('Shift+ArrowRight')
    assert await page.evaluate('P.i')==1
    assert await act('hide').is_checked() and await act('lock').is_checked()
    assert await parameter.input_value()=='10'
    assert await parameter.is_disabled()
    layouts=[]
    for w,h in [(900,600),(844,390),(390,844)]:
        await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100)
        box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1,(w,box)
        assert await page.evaluate('document.documentElement.scrollWidth')<=w
        layouts.append({'viewport':[w,h],'card':box})
        if w==844:await page.screenshot(path=str(OUT/(name+'-landscape.png')))
    assert not errors,errors
    assert not missing,missing
    await browser.close()
    return {'browser':name,'passed':True,'csv_rows':len(rows),'boundaries':boundary,'geometry':state,'replay':replay,'original_questions':7,'demonstrations':demo,'layouts':layouts,'errors':errors,'missing':missing,'console':console}

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    results=[]
    async with async_playwright() as pw:
        for name in ['chromium','firefox']:
            result=await run(pw,name);results.append(result)
            (OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
            print(json.dumps({'browser':name,'passed':True,'csv_rows':result['csv_rows'],'replay':len(result['replay'])}),flush=True)

if __name__=='__main__':asyncio.run(main())
