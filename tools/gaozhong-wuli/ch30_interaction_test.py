"""Real two-inquiry learning flow and original questions, not an isolated renderer harness."""
import asyncio,csv,io,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch30-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch30/'
def near(a,b,tol=5e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch30]').evaluate("""p=>({mode:p.dataset.mode,t:+p.dataset.time,phase:p.dataset.phase,valid:p.dataset.valid==='true',coordinate:+p.dataset.coordinate,K:p.dataset.energyK===''?null:+p.dataset.energyK,U:p.dataset.energyU===''?null:+p.dataset.energyU,
 bodies:[...p.querySelectorAll('[data-role=body-A],[data-role=body-B]')].map(e=>({role:e.dataset.role,transform:e.getAttribute('transform')})),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d'),visibility:getComputedStyle(e).visibility})),Kbar:+p.querySelector('[data-role=K-bar]').getAttribute('width'),Ubar:['x','width'].map(k=>+p.querySelector('[data-role=U-bar]').getAttribute(k)),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')}))})""")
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
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1;assert 'M+m' not in await popup.locator('body').inner_text();await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 snapshots=[];counts=[]
 for idx,(mode,values,answers) in enumerate([('height',[2,6,0,-1,12],[.125,1]),('binary',[.001,.1,1,.5],[3,1])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled();await card.locator('input[type=radio]').first.check();await text.fill('我预测表面高度就是公式距离而且任何质量比都可把中心当严格不动');await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  for n,v in enumerate(values):
   await parameter.fill(f'{v:g}');await act('run').click();assert await parameter.is_disabled();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   if n==0:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text();slider=page.get_by_role('slider',name='回看时间',exact=True)
   for command in ['end','zero','middle']:
    if command=='zero':await slider.focus();await slider.press('Home')
    elif command=='middle':await slider.fill('0.5' if float(await slider.get_attribute('max'))>0 else '0')
    z=await snapshot(page);assert z['mode']==mode;expected=await page.evaluate('([v,mode,t])=>C30LAB.sample(C30LAB.model(v,mode),t)',[v,mode,z['t']]);s=await page.evaluate('([v,mode])=>{const s=C30LAB.model(v,mode);return {end:s.end,energy:s.energy,valid:s.valid}}',[v,mode]);assert z['valid']==s['valid']
    if s['valid']:
     near(z['K']+z['U'],s['energy'],abs(s['energy'])*1e-12);escale=1.6e-9 if mode=='height' else 4e-31;near(z['Kbar'],z['K']*escale);near(z['Ubar'][0],650+min(0,z['U'])*escale);near(z['Ubar'][1],abs(z['U'])*escale)
    else:
     assert z['K'] is None and z['U'] is None and z['phase'] in ['initial-contact','initial-overlap'];near(z['t'],0)
    for body in z['bodies']:
     xy=list(map(float,body['transform'].split('translate(')[1].split(')')[0].split(',')));obj=body['role'][-1];near(xy[0],365+6e-6*expected['x'+obj]);near(xy[1],410-6e-6*expected['y'+obj])
    for vector in z['vectors']:
     if not s['valid']:assert vector['visibility']=='hidden';continue
     kind,obj=vector['role'].split('-');keys={'velocity':('vx','vy'),'force':('Fx','Fy'),'acceleration':('ax','ay')}[kind];ax,ay=expected[keys[0]+obj],expected[keys[1]+obj];scale=.010 if kind=='velocity' else 10 if kind=='acceleration' else .014 if mode=='height' else 3e-24;d=vector['d']
     if math.hypot(ax,ay)*scale<.0001:assert d=='';continue
     x,y=(740,430) if kind=='acceleration' else (365+6e-6*expected['x'+obj],410-6e-6*expected['y'+obj]);tip=list(map(float,d.split('L')[0][1:].split()));near(tip[0],x+scale*ax);near(tip[1],y-scale*ay)
    for plot in z['plots']:
     if not s['valid']:assert plot['d']=='';continue
     nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));velocity=plot['key']=='vxB';near(nums[-2],(145 if velocity else 510)+240*z['t']/s['end']);vmax=1e4 if velocity or mode=='height' else 2e25;near(nums[-1],795-40*expected[plot['key']]/vmax)
    assert table==await card.locator('tbody').inner_text();snapshots.append({'value':v,**z})
    if command=='end':await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible();await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)==(125 if mode=='height' else 164)
  grouped={}
  for row in rows:
   grouped.setdefault(row['trial'],[]).append(row);r={k:float(v) for k,v in row.items() if k not in ['mode','sample_kind','phase'] and v!=''};valid=int(row['noncontact_circular_valid'])==1;M=r['mass_A_kg'];m=r['mass_B_kg'];G=r['G_m3_kg_s2'];d=r['center_distance_m']
   if not valid:
    for key in ['vx_A_m_s','vy_A_up_m_s','vx_B_m_s','vy_B_up_m_s','ax_A_m_s2','ay_A_up_m_s2','ax_B_m_s2','ay_B_up_m_s2','F_A_x_N','F_A_y_up_N','F_B_x_N','F_B_y_up_N','K_J','U_J','true_period_s','candidate_M_kg','wrong_height_candidate_M_kg']:assert row[key]==''
    assert row['phase'] in ['initial-contact','initial-overlap'];continue
   dx=r['x_B_m']-r['x_A_m'];dy=r['y_B_up_m']-r['y_A_up_m'];near(math.hypot(dx,dy),d,d*1e-11);near(r['F_B_x_N'],m*r['ax_B_m_s2'],G*M*m/d**2*1e-11);near(r['F_B_y_up_N'],m*r['ay_B_up_m_s2'],G*M*m/d**2*1e-11);near(r['F_B_x_N'],-G*M*m*dx/d**3,G*M*m/d**2*1e-11);near(r['F_B_y_up_N'],-G*M*m*dy/d**3,G*M*m/d**2*1e-11);near(r['K_J']+r['U_J'],-G*M*m/(2*d),G*M*m/d*1e-11);near(r['candidate_M_kg'],M if mode=='height' else M+m,(M+m)*1e-11)
   if mode=='binary':
    near(r['F_A_x_N'],-r['F_B_x_N'],G*M*m/d**2*1e-11);near(r['F_A_y_up_N'],-r['F_B_y_up_N'],G*M*m/d**2*1e-11);near((M*r['x_A_m']+m*r['x_B_m'])/((M+m)*d),0);near((M*r['y_A_up_m']+m*r['y_B_up_m'])/((M+m)*d),0);assert row['surface_height_m']=='' and row['wrong_height_candidate_M_kg']==''
   else:
    near(d,r['radius_A_m']+r['surface_height_m']);near(r['wrong_height_candidate_M_kg']/M,(r['surface_height_m']/d)**3);assert row['F_A_x_N']==row['F_A_y_up_N']==''
  for rs in grouped.values():
   assert all(float(a['t_s'])<float(b['t_s']) for a,b in zip(rs,rs[1:]));last=rs[-1];near(float(rs[0]['t_s']),0)
   if last['noncontact_circular_valid']=='1':near(float(last['t_s']),float(last['true_period_s']),float(last['true_period_s'])*1e-11);assert last['sample_kind']=='one-period'
  counts.append({'mode':mode,'rows':len(rows),'passed':True})
  await page.get_by_role('textbox',name='实验证据',exact=True).fill('不同高度应该用球心距离称量同一源而质量比增大中心也运动近似条件改变')
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('先检查无接触球外近圆与轻体条件不是所有初始位置都有无接触周期也不是所有质量比都能固定中心')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  if mode=='height':assert 'M+m' not in await card.locator('.ex-task ol').inner_text()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-role=velocity-B]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check();await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx;assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='earth';ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['earth','sun','neptune','limits']:
   await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch30.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
 for bid,q in quizzes.items():
  await page.evaluate('i=>seek(i,false)',ids.index(bid));await lesson.wait_question(page,q)
  left=await page.locator('#scene').text_content()
  if bid=='q1':assert '卫星质量 m 约去' not in left and '中心天体质量 M 保留' not in left and 'r、T：已知；质量：待辨' in left
  if bid=='q2':assert '先有计算预言' not in left and '理论不仅能解释' not in left and '这个发现过程说明了什么' in left
  if bid=='q1':await lesson.answer(page,lesson.step(q),wrong=True)
  await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('final1'))
 for q in data['practice']:await lesson.wait_question(page,q);await lesson.answer(page,lesson.step(q))
 await page.evaluate('i=>seek(i,false)',ids.index('finish'));await page.locator('.card.fin').wait_for()
 await page.evaluate('()=>seek(1,false)');await card.locator('input[type=radio]').first.check();await text.fill('最后检查参数与教师开关保持');await act('predict').click();await parameter.fill('3');await card.locator('.ex-task summary').click();await act('lock').check();await act('vectors').uncheck();await page.evaluate('()=>seek(1,false)');assert await parameter.input_value()=='3' and await parameter.is_disabled() and await act('lock').is_checked() and not await act('vectors').is_checked() and await act('csv').is_disabled()
 layouts=[]
 for w,h in [(900,600),(844,390),(390,844)]:
  await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);box=await card.bounding_box();assert box and box['x']>=0 and box['x']+box['width']<=w+1;assert await page.evaluate('document.documentElement.scrollWidth')<=w;layouts.append({'viewport':[w,h],'card':box});await page.screenshot(path=str(OUT/(name+f'-{w}x{h}.png')))
 assert not errors,errors;assert not missing,missing;await browser.close();return {'browser':name,'passed':True,'csv_rows':sum(c['rows'] for c in counts),'modes':counts,'snapshots':snapshots,'replay':replay,'original_questions':7,'layouts':layouts,'errors':errors,'missing':missing,'console':console}
async def main():
 source_hash=hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch30-lab.js").read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);assert source_hash==hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch30-lab.js").read_bytes()).hexdigest();r["source_sha256"]=source_hash;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
