"""Actual inquiry with three required trials, vector decomposition, stop/reversal, CSV and original course."""
import asyncio,csv,io,json,math
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch26-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch26/'
def near(a,b,tol=3e-9):assert abs(a-b)<tol,(a,b)
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 errors,missing,console=[],[],[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
 page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
 for index in [2,3,10,12]:
  await page.goto(BASE+f'?beat={index}&t=20');await page.locator('.inquiry-card').wait_for()
  assert await page.evaluate('P.i')==1 and await page.evaluate('P.audio===null')
 card=page.locator('.inquiry-card');act=lambda n:card.locator(f'[data-action="{n}"]');role=lambda n:card.locator(f'[data-role="{n}"]');parameter=card.locator('[aria-label="实验参数"]')
 assert await parameter.is_disabled() and await act('csv').is_disabled()
 await act('predict').click();assert '请选择预测' in await role('feedback').inner_text()
 await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
 text=page.get_by_role('textbox',name='预测理由',exact=True);await text.fill('a');await text.focus()
 for key in ['Space','f','c','Enter','Home']:await text.press(key)
 assert await text.input_value()=='a fc\n' and await page.evaluate('P.i')==1
 await page.context.add_init_script('window.print=()=>{window.__printed=true}')
 async with page.expect_popup() as pi:await act('paper').click()
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1
 assert 'aₙ=rω²' not in await popup.locator('body').inner_text();await popup.close()
 await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 await card.locator('input[type=radio]').first.check();await text.fill('我预测速度为零时加速度也会为零再用同一时刻的数据检验')
 await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
 snapshots=[]
 for n,v in enumerate([0,-2,2]):
  await parameter.fill(str(v));await act('run').click();assert await parameter.is_disabled()
  await page.wait_for_function('()=>!document.querySelector("[data-action=run]").disabled')
  if n<2:assert not await role('rebuild').is_visible()
  if v==-2:
   table=await card.locator('tbody').inner_text()
   for t in [.49,.5,.51,1]:
    await page.get_by_role('slider',name='回看时间',exact=True).fill(str(t))
    z=await page.locator('[data-lab=ch26]').evaluate("""p=>({t:+p.dataset.time,phase:p.dataset.phase,an:+p.dataset.normal,at:+p.dataset.tangent,total:+p.dataset.total,
     ball:p.querySelector('[data-role=ball]').getAttribute('transform'),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d')})),graphs:[...p.querySelectorAll('path[data-plot]')].map(e=>({role:e.dataset.plot,d:e.getAttribute('d')}))})""")
    near(z['t'],t);near(z['an'],(1-2*t)**2);near(z['at'],-2);near(z['total'],math.hypot(z['an'],2))
    assert z['phase']==('instant-rest' if t==.5 else 'reverse' if t>.5 else 'forward')
    theta=t-t*t;coords=list(map(float,z['ball'].split('translate(')[1].split(')')[0].split(',')));near(coords[0],285+145*math.sin(theta));near(coords[1],420-145*math.cos(theta))
    w=1-2*t;sn,cs=math.sin(theta),math.cos(theta);anx,any=-w*w*sn,-w*w*cs;atx,aty=-2*cs,2*sn;ax,ay=anx+atx,any+aty
    for vector in z['vectors']:
     if t==.5 and vector['role'] in ['velocity','normal']:assert vector['d']=='';continue
     tip=list(map(float,vector['d'].split('L')[0][1:].split()));r=vector['role']
     tx,ty=(coords[0]+25*w*cs,coords[1]+25*w*sn) if r=='velocity' else (coords[0]+18*ax,coords[1]-18*ay) if r=='friction' else (710+18*anx,410-18*any) if r=='normal' else (710+18*atx,410-18*aty) if r=='tangent' else (710+18*ax,410-18*ay)
     near(tip[0],tx);near(tip[1],ty)
    assert table==await card.locator('tbody').inner_text()
    snapshots.append(z)
    if t in [.5,1]:await page.screenshot(path=str(OUT/(name+f'-stop-reverse-{t}.png')))
  if v==2:
   z=await page.locator('[data-lab=ch26]').evaluate('(p)=>({t:+p.dataset.time,f:+p.dataset.friction,phase:p.dataset.phase})')
   near(z['t'],(12**.25-1)/2);near(z['f'],4);assert z['phase']=='incipient-slip';snapshots.append(z)
   await page.screenshot(path=str(OUT/(name+'-incipient-slip.png')))
 assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible()
 await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
 async with page.expect_download() as info:await act('csv').click()
 download=await info.value;path=OUT/(name+'-turntable-raw.csv');await download.save_as(str(path))
 rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==52
 for row in rows:
  r={k:float(v) for k,v in row.items() if k not in ['sample_kind','phase']};t,a=r['t_s'],r['alpha_rad_s2'];theta=t+.5*a*t*t;w=1+a*t
  near(r['x_m'],math.sin(theta));near(r['y_up_m'],math.cos(theta));near(r['omega_clockwise_rad_s'],w);near(r['speed_m_s'],abs(w))
  near(r['an_m_s2'],w*w);near(r['at_clockwise_m_s2'],a);near(r['a_total_m_s2'],math.hypot(w*w,a));near(r['friction_actual_N'],r['a_total_m_s2'])
  near(r['ax_m_s2'],r['an_x_m_s2']+r['at_x_m_s2']);near(r['ay_up_m_s2'],r['an_y_up_m_s2']+r['at_y_up_m_s2']);near(r['Fnet_x_N'],r['ax_m_s2']);near(r['Fnet_y_up_N'],r['ay_up_m_s2']);near(r['K_J'],.5*w*w)
  assert r['friction_actual_N']<=4+1e-9
 assert rows[-1]['sample_kind']=='incipient-slip'
 await page.get_by_role('textbox',name='实验证据',exact=True).fill('角加速度负二组在零点五秒速度为零法向为零切向为负二总加速度大小二而不是零')
 await page.get_by_role('textbox',name='重构理由',exact=True).fill('水平实际摩擦同时提供法向和切向加速度需用矢量合成的总摩擦与上限比较而不只用向心分量')
 await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
 await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck()
 await act('vectors').uncheck();assert await page.locator('[data-role=velocity]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check()
 await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled();assert await page.evaluate('CHAPTER.guardStep(12)')==1
 assert 'aₙ=rω²' not in await card.locator('.ex-task ol').inner_text();await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
 numbers=card.locator('input[type=number]');await numbers.nth(0).fill('2');await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled()
 await numbers.nth(1).fill('1');await act('transfer').click();assert await act('finish').is_enabled()
 await numbers.nth(0).fill('3');assert await act('finish').is_disabled();await numbers.nth(0).fill('2');assert await act('finish').is_disabled();await act('transfer').click()
 async with page.expect_popup() as pi:await act('paper').click()
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close()
 await page.screenshot(path=str(OUT/(name+'-reconstruction.png')));await act('finish').click();assert await page.evaluate('BEATS[P.i].id')=='difference'
 ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
 for bid in ['difference','formula','compare','general']:
  await page.evaluate('i=>{seek(i,false);P.t=P.end;evalTo(P.end)}',ids.index(bid));await page.wait_for_timeout(500)
  if bid=='difference':
   z=await page.locator('[data-delta]').evaluate('(p)=>({delta:+p.dataset.delta,dt:+p.dataset.dt,a:+p.dataset.quotient})');near(z['delta'],.08);near(z['dt'],.04);near(z['a'],4*math.sin(.04)/.04)
  if bid in ['formula','general']:assert 't=1.000 s' in await page.locator('.ex-readout').inner_text()
  await page.locator('.paused-mark').evaluate('(e)=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch26.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('检查教师开关和参数值保持');await act('predict').click();await parameter.fill('-1.5');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)')
 assert await act('lock').is_checked() and not await act('vectors').is_checked() and await parameter.input_value()=='-1.5' and await parameter.is_disabled() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors
 assert not missing,missing
 await browser.close();return {'browser':name,'passed':True,'csv_rows':len(rows),'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'csv_rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
