"""Real two-inquiry learning flow and original questions, not an isolated renderer harness."""
import asyncio,csv,io,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch28-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch28/'
def near(a,b,tol=5e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch28]').evaluate('''p=>({mode:p.dataset.mode,t:+p.dataset.time,phase:p.dataset.phase,r:+p.dataset.r,speed:+p.dataset.speed,area:+p.dataset.area,sectorDt:+p.dataset.sectorDt,sectorArea:+p.dataset.sectorArea,K:+p.dataset.energyK,U:+p.dataset.energyU,
 ball:p.querySelector('[data-role=ball]').getAttribute('transform'),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d')})),Kbar:+p.querySelector('[data-role=K-bar]').getAttribute('width'),Ubar:['x','width'].map(k=>+p.querySelector('[data-role=U-bar]').getAttribute(k)),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')}))})''')
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);errors=[];missing=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None);page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
 for index in [2,3,10,13]:
  await page.goto(BASE+f'?beat={index}&t=20');await page.locator('.inquiry-card').wait_for();assert await page.evaluate('P.i')==1 and await page.evaluate('P.audio===null')
 card=page.locator('.inquiry-card');act=lambda n:card.locator(f'[data-action="{n}"]');role=lambda n:card.locator(f'[data-role="{n}"]');parameter=card.locator('[aria-label="实验参数"]');text=page.get_by_role('textbox',name='预测理由',exact=True)
 assert await parameter.is_disabled() and await act('csv').is_disabled();await act('predict').click();assert '请选择预测' in await role('feedback').inner_text()
 await page.locator('#segs .seg').nth(10).click();assert await page.evaluate('P.i')==1
 await text.fill('a');await text.focus()
 for key in ['Space','f','c','Enter','Home']:await text.press(key)
 assert await text.input_value()=='a fc\n' and await page.evaluate('P.i')==1
 await page.context.add_init_script('window.print=()=>{window.__printed=true}')
 async with page.expect_popup() as pi:await act('paper').click()
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1;assert 'T²/a³' not in await popup.locator('body').inner_text();await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 snapshots=[];counts=[]
 for idx,(mode,values,answers) in enumerate([('launch',[.8,1.2,1,.4,1.5,0],[1,.75]),('scale',[1,2,.5,1.5],[64,.5])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled();await card.locator('input[type=radio]').first.check();await text.fill('我预测轨道总是闭合而且沿着椭圆一样快周期也会跟半长轴成正比');await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  for n,v in enumerate(values):
   await parameter.fill(f'{v:g}');await act('run').click();assert await parameter.is_disabled();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   if n==0 or mode=='launch' and n<4:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text();slider=page.get_by_role('slider',name='回看时间',exact=True)
   for command in ['end','zero','middle']:
    if command=='zero':await slider.focus();await slider.press('Home')
    elif command=='middle':await slider.fill('0.5')
    z=await snapshot(page);assert z['mode']==mode;expected=await page.evaluate('([v,mode,t])=>C28LAB.sample(C28LAB.model(v,mode),t)',[v,mode,z['t']]);s=await page.evaluate('([v,mode])=>{const s=C28LAB.model(v,mode);return {end:s.end,h:s.h,energy:s.energy}}',[v,mode]);near(z['K']+z['U'],s['energy']);near(z['area'],s['h']*z['t']/2);near(z['Kbar'],z['K']*180);near(z['Ubar'][0],650+min(0,z['U'])*180);near(z['Ubar'][1],abs(z['U'])*180)
    xy=list(map(float,z['ball'].split('translate(')[1].split(')')[0].split(',')));near(xy[0],420+60*expected['x']);near(xy[1],(480 if mode=='launch' else 440)-60*expected['y'])
    for vector in z['vectors']:
     role_name=vector['role'];mag=expected['speed'] if role_name=='velocity' else math.hypot(expected['Fx'],expected['Fy']) if role_name=='force' else math.hypot(expected['ax'],expected['ay']);d=vector['d']
     if mag<.0001:assert d=='';continue
     tip=list(map(float,d.split('L')[0][1:].split()));tx,ty=(xy[0]+20*expected['vx'],xy[1]-20*expected['vy']) if role_name=='velocity' else (xy[0]+15*expected['Fx'],xy[1]-15*expected['Fy']) if role_name=='force' else (750+1.5*expected['ax'],430-1.5*expected['ay']);near(tip[0],tx);near(tip[1],ty)
    for plot in z['plots']:
     nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));vmax=4 if plot['key']=='speed' else 2.1 if mode=='launch' else 12.5;near(nums[-2],(145 if plot['key']=='speed' else 510)+240*z['t']/s['end']);near(nums[-1],835-70*expected[plot['key']]/vmax)
    if v==1 and mode=='launch':near(z['speed'],1);near(z['r'],1)
    if command=='end' and v==.4:assert z['phase']=='pre-impact';near(z['r'],.15)
    if command=='end' and v==1.5 and mode=='launch':assert z['phase']=='hyperbola'
    assert table==await card.locator('tbody').inner_text();snapshots.append({'value':v,**z})
    if command=='end':await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible();await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==41*len(values)
  grouped={}
  for row in rows:
   grouped.setdefault(row['trial'],[]).append(row);r={k:float(v) for k,v in row.items() if k not in ['mode','sample_kind','phase'] and v!=''};x,y=r['x_m'],r['y_up_m'];radius=math.hypot(x,y);near(radius,r['r_m']);near(r['Fnet_x_N'],r['mass_kg']*r['ax_m_s2']);near(r['Fnet_y_up_N'],r['mass_kg']*r['ay_up_m_s2']);near(r['ax_m_s2'],-x/radius**3);near(r['ay_up_m_s2'],-y/radius**3);near(x*r['vy_up_m_s']-y*r['vx_m_s'],r['initial_r_m']*r['initial_v_m_s']);near(r['swept_area_m2'],r['areal_rate_m2_s']*r['t_s']);near(r['K_J']+r['U_J'],.05*r['initial_v_m_s']**2-.1/r['initial_r_m']);assert radius>=.15-1e-8
   if row['phase'] in ['hyperbola','radial'] or mode=='launch' and r['control_value']==0:assert row['ideal_ellipse_a_m']=='' and row['ideal_ellipse_period_s']==''
  for rs in grouped.values():
   assert all(float(a['t_s'])<float(b['t_s']) for a,b in zip(rs,rs[1:]));last=rs[-1]
   if last['phase']=='pre-impact':assert last['sample_kind']=='pre-impact';near(float(last['r_m']),.15)
   if mode=='scale':assert last['sample_kind']=='one-period';near(float(last['t_s'])**2/float(last['control_value'])**3,4*math.pi**2,1e-7)
  counts.append({'mode':mode,'rows':len(rows),'passed':True})
  await page.get_by_role('textbox',name='实验证据',exact=True).fill('两组实测位置速率和面积随时间的数据不同同一组等时扫掠面积相同但弧长不相同')
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('先判断轨道是否有效和中心是否相同碰体或开放轨道不强行当成具有完整周期的椭圆')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  if mode=='launch':assert 'T²/a³' not in await card.locator('.ex-task ol').inner_text()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-role=velocity]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check();await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx;assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='ellipse';ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['ellipse','area','third','method']:
   await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch28.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('最后检查参数与教师开关保持');await act('predict').click();await parameter.fill('1.1');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)');assert await parameter.input_value()=='1.1' and await parameter.is_disabled() and await act('lock').is_checked() and not await act('vectors').is_checked() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors;assert not missing,missing;await browser.close();return {'browser':name,'passed':True,'csv_rows':sum(c['rows'] for c in counts),'modes':counts,'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
