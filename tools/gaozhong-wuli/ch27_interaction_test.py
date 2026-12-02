"""Actual two-gate classroom flow: contact/free trajectories, downloads, vectors, printing and original course."""
import asyncio,csv,io,json,math,re
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch27-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch27/'
def near(a,b,tol=3e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch27]').evaluate("""p=>({mode:p.dataset.mode,t:+p.dataset.time,phase:p.dataset.phase,N:+p.dataset.normal,K:+p.dataset.energyK,U:+p.dataset.energyU,
  ball:p.querySelector('[data-role=ball]').getAttribute('transform'),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d')})),
  Ubar:['x','width'].map(k=>+p.querySelector('[data-role=U-bar]').getAttribute(k)),Kbar:+p.querySelector('[data-role=K-bar]').getAttribute('width'),
  plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')}))})""")
async def run(pw,name):
 browser=await getattr(pw,name).launch();page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 errors,missing,console=[],[],[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:missing.append(r.url) if r.status>=400 and not r.url.endswith('favicon.ico') else None)
 page.on('console',lambda m:console.append({'type':m.type,'text':m.text}) if m.type in ['warning','error'] else None)
 for index in [2,3,10,13]:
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
 assert 'mg−N=' not in await popup.locator('body').inner_text();await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 snapshots=[];counts=[];allrows=[]
 for idx,(mode,answers) in enumerate([('exterior',[4,15]),('interior',[2,12.5])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled()
  await card.locator('input[type=radio]').first.check();await text.fill('我预测只要初速更大就压得更紧并且能沿着原来的圆弧运动')
  await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  for n,v in enumerate([2,4,3,0]):
   await parameter.fill(str(v));await act('run').click();assert await parameter.is_disabled();await page.wait_for_function('()=>!document.querySelector("[data-action=run]").disabled')
   if n==0:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text()
   for t in ([0,.2,.4] if v in [2,3] else [.6]):
    await page.get_by_role('slider',name='回看时间',exact=True).fill(str(t));z=await snapshot(page)
    near(z['t'],t);assert z['mode']==mode
    if t==0:
     required=10-v*v/.9 if mode=='exterior' else v*v/.9-10;near(z['N'],max(0,required))
    if v==3 and t>0:assert z['phase']==('free' if mode=='exterior' else 'contact')
    if v==0 and mode=='exterior':assert z['phase']=='rest';near(z['N'],10)
    near(z['K']+z['U'],.5*v*v+9);near(z['Kbar'],z['K']*5);near(z['Ubar'][0],600+min(0,z['U'])*5);near(z['Ubar'][1],abs(z['U'])*5)
    if v==4 and mode=='exterior':assert z['U']<0 and z['Ubar'][0]<600
    assert table==await card.locator('tbody').inner_text()
    # Use actual current model only for expected rendering; separate CSV/Newton checks below are independent.
    expected=await page.evaluate('([v,mode,t])=>C27LAB.sample(C27LAB.model(v,mode),t)',[v,mode,t])
    xy=list(map(float,z['ball'].split('translate(')[1].split(')')[0].split(',')));near(xy[0],200+120*expected['x']);near(xy[1],350-120*expected['y'])
    for vector in z['vectors']:
     r=vector['role'];d=vector['d'];mag=math.hypot(expected['vx'],expected['vy']) if r=='velocity' else expected['N'] if r=='normal' else 10 if r=='weight' else math.hypot(expected['ax'],expected['ay'])
     if mag<.0001:assert d=='';continue
     tip=list(map(float,d.split('L')[0][1:].split()))
     tx,ty=(xy[0]+10*expected['vx'],xy[1]-10*expected['vy']) if r=='velocity' else (xy[0]+1.5*expected['normalX'],xy[1]-1.5*expected['normalY']) if r=='normal' else (xy[0]+10,xy[1]+15) if r=='weight' else (730+1.5*expected['ax'],430-1.5*expected['ay'])
     near(tip[0],tx);near(tip[1],ty)
    for plot in z['plots']:
     nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));near(nums[-2],(145 if plot['key']=='speed' else 510)+240*t/.6);near(nums[-1],820-90*(expected['speed']/8 if plot['key']=='speed' else expected['N']/80))
    snapshots.append({'value':v,**z})
    if v==3 and t==.2 or v==0 or v==4:await page.screenshot(path=str(OUT/(name+f'-{mode}-v{v}-t{t}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible()
  await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==(101 if mode=='exterior' else 94)
  bytrial={}
  for row in rows:
   bytrial.setdefault(row['trial'],[]).append(row)
   r={k:float(v) for k,v in row.items() if k not in ['mode','sample_kind','phase']};x,y,vx,vy=r['x_m'],r['y_up_m'],r['vx_m_s'],r['vy_up_m_s'];N=r['N_actual_N'];t=r['t_s'];v0=r['v0_m_s']
   near(r['Fnet_x_N'],r['mass_kg']*r['ax_m_s2']);near(r['Fnet_y_up_N'],r['mass_kg']*r['ay_up_m_s2']);near(math.hypot(r['N_x_N'],r['N_y_up_N']),N);assert N>=-1e-8
   near(r['Fnet_y_up_N'],r['N_y_up_N']-r['weight_N']);near(r['speed_m_s'],math.hypot(vx,vy));near(r['K_J'],.5*(vx*vx+vy*vy));near(r['U_J'],10*y);near(r['K_J']+r['U_J'],.5*v0*v0+9)
   if row['phase'] in ['contact','rest']:
    near(x*x+y*y,.9**2);sign=1 if mode=='exterior' else -1;near(r['N_x_N'],sign*N*x/.9);near(r['N_y_up_N'],sign*N*y/.9)
   else:near(N,0);near(r['ax_m_s2'],0);near(r['ay_up_m_s2'],-10)
  for trial,rs in bytrial.items():
   assert all(float(a['t_s'])<float(b['t_s']) for a,b in zip(rs,rs[1:]));event=next((r for r in rs if r['sample_kind']=='loss-of-contact'),None)
   if event:
    for r in rs:
     if r['phase'] not in ['free','pre-impact']:continue
     dt=float(r['t_s'])-float(event['t_s']);near(float(r['x_m']),float(event['x_m'])+float(event['vx_m_s'])*dt);near(float(r['y_up_m']),float(event['y_up_m'])+float(event['vy_up_m_s'])*dt-5*dt*dt)
   if mode=='interior' and float(rs[0]['v0_m_s'])<3:
    last=rs[-1];assert last['sample_kind']=='pre-impact';near(float(last['t_s']),2*math.sqrt(9-float(last['v0_m_s'])**2)/10);near(float(last['x_m'])**2+float(last['y_up_m'])**2,.81)
  counts.append({'mode':mode,'rows':len(rows),'passed':True});allrows.extend(rows)
  await page.get_by_role('textbox',name='实验证据',exact=True).fill('最高点两组实际支持力与轨迹不同速度增大不意味着实际支持力总增大需要比较方向和接触条件')
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('圆心方向相同但支持力方向随支承面不同负需求表示接触模型失效不能只截零并继续圆周')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  if idx==1:assert 'N+mg=' not in await card.locator('.ex-task ol').inner_text()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck()
  await act('vectors').uncheck();assert await page.locator('[data-role=velocity]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check()
  await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx
  assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled()
  await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled()
  await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='loop'
 ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
 for bid in ['loop','bridge','train']:
  await page.evaluate('i=>{seek(i,false);P.t=P.end;evalTo(P.end)}',ids.index(bid));await page.wait_for_timeout(500)
  if bid!='train':assert float(await page.locator('[data-lab=ch27]').get_attribute('data-time'))==0
  await page.locator('.paused-mark').evaluate('(e)=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch27.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('最后检查教师开关与参数保持');await act('predict').click();await parameter.fill('2.5');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)')
 assert await act('lock').is_checked() and not await act('vectors').is_checked() and await parameter.input_value()=='2.5' and await parameter.is_disabled() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors
 assert not missing,missing
 await browser.close();return {'browser':name,'passed':True,'csv_rows':len(allrows),'modes':counts,'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'csv_rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
