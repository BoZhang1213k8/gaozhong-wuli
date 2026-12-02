"""Real two-inquiry learning flow and original questions, not an isolated renderer harness."""
import asyncio,csv,io,json,math,re,hashlib
from pathlib import Path
from playwright.async_api import async_playwright
import e2e_volume23 as lesson
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch29-interaction-pilot';BASE='http://127.0.0.1:8765/gaozhong-wuli/ch29/'
def near(a,b,tol=5e-8):assert abs(a-b)<tol,(a,b)
async def snapshot(page):
 return await page.locator('[data-lab=ch29]').evaluate("""p=>({mode:p.dataset.mode,t:+p.dataset.time,phase:p.dataset.phase,coordinate:+p.dataset.coordinate,F:+p.dataset.force,K:+p.dataset.energyK,U:+p.dataset.energyU,
 bodies:[...p.querySelectorAll('[data-role=body-A],[data-role=body-B],[data-role=probe]')].map(e=>({role:e.dataset.role,transform:e.getAttribute('transform')})),vectors:[...p.querySelectorAll('path[data-role]')].map(e=>({role:e.dataset.role,d:e.getAttribute('d'),visibility:getComputedStyle(e).visibility})),Kbar:+p.querySelector('[data-role=K-bar]').getAttribute('width'),Ubar:['x','width'].map(k=>+p.querySelector('[data-role=U-bar]').getAttribute(k)),plots:[...p.querySelectorAll('[data-plot]')].map(e=>({key:e.dataset.plot,d:e.getAttribute('d')}))})""")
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
 popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==1;assert 'F=GMm/d²' not in await popup.locator('body').inner_text();await popup.close();await page.screenshot(path=str(OUT/(name+'-prediction.png')))
 snapshots=[];counts=[]
 for idx,(mode,values,answers) in enumerate([('pair',[1.2,2.4,.8,3],[.75,5]),('tunnel',[.5,2,1,0,2.5,1.25],[2,1])],1):
  assert await page.evaluate('P.i')==idx and await parameter.is_disabled();await card.locator('input[type=radio]').first.check();await text.fill('我预测距离翻倍力减半而且大球受力更大球内继续套全部质量点化公式');await act('predict').click();assert '暂不判对错' in await role('feedback').inner_text()
  for n,v in enumerate(values):
   await parameter.fill(f'{v:g}');await act('run').click();assert await parameter.is_disabled();await page.wait_for_function('!document.querySelector("[data-action=run]").disabled')
   if n==0:assert not await role('rebuild').is_visible()
   table=await card.locator('tbody').inner_text();slider=page.get_by_role('slider',name='回看时间',exact=True)
   for command in ['end','zero','middle']:
    if command=='zero':await slider.focus();await slider.press('Home')
    elif command=='middle':await slider.fill('0.5')
    z=await snapshot(page);assert z['mode']==mode;expected=await page.evaluate('([v,mode,t])=>C29LAB.sample(C29LAB.model(v,mode),t)',[v,mode,z['t']]);s=await page.evaluate('([v,mode])=>{const s=C29LAB.model(v,mode);return {end:s.end,energy:s.energy}}',[v,mode]);near(z['K']+z['U'],s['energy'],max(1e-8,abs(s['energy'])*1e-12));escale=2e-7 if mode=='pair' else 2500;near(z['Kbar'],z['K']*escale);near(z['Ubar'][0],650+min(0,z['U'])*escale);near(z['Ubar'][1],abs(z['U'])*escale)
    for body in z['bodies']:
     xy=list(map(float,body['transform'].split('translate(')[1].split(')')[0].split(',')));key='xA' if body['role']=='body-A' else 'xB' if body['role']=='body-B' else 'x';near(xy[0],(300 if mode=='pair' else 360)+120*expected[key]);near(xy[1],400)
    for vector in z['vectors']:
     role_name=vector['role'];kind,obj=role_name.split('-');key=({'velocity':'v','force':'F','acceleration':'a'}[kind]+obj) if mode=='pair' else {'velocity':'v','force':'F','acceleration':'a'}[kind];value=expected[key];d=vector['d']
     if abs(value)<.0001:assert d=='';continue
     tip=list(map(float,d.split('L')[0][1:].split()));x=300+120*expected['x'+obj] if mode=='pair' else 360+120*expected['x']
     if mode=='pair':tx,ty=(x+200*value,300 if obj=='A' else 520) if kind=='velocity' else (x+6e-8*value,384 if obj=='A' else 416) if kind=='force' else (740+100*value,345 if obj=='A' else 465)
     else:tx,ty=(x+150*value,400) if kind=='velocity' else (x+2500*value,384) if kind=='force' else (740+200*value,430)
     near(tip[0],tx);near(tip[1],ty)
    for plot in z['plots']:
     nums=list(map(float,re.findall(r'[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?',plot['d'])));velocity=plot['key'] in ['v','vB'];base=145 if velocity else 510;near(nums[-2],base+240*z['t']/s['end']);py=795-40*expected[plot['key']] if velocity else 835-80*expected['FA']/8e8 if mode=='pair' else 795-40*expected['F']/.03;near(nums[-1],py)
    if command=='end' and mode=='pair' and v==.8:assert z['phase']=='pre-contact';near(z['coordinate'],.6)
    if mode=='tunnel' and v==0:near(z['coordinate'],0);near(z['F'],0);assert z['phase']=='center-rest'
    assert table==await card.locator('tbody').inner_text();snapshots.append({'value':v,**z})
    if command=='end':await page.screenshot(path=str(OUT/(name+f'-{mode}-{v:g}.png')))
  assert await role('rebuild').is_visible() and not await card.locator('.iq-answer').is_visible();await act('rebuild').click();assert not await card.locator('.iq-answer').is_visible()
  async with page.expect_download() as info:await act('csv').click()
  download=await info.value;path=OUT/(name+'-'+mode+'-raw.csv');await download.save_as(str(path));rows=list(csv.DictReader(io.StringIO(path.read_text(encoding='utf-8-sig'))));assert len(rows)>=41*len(values)
  grouped={}
  for row in rows:
   grouped.setdefault(row['trial'],[]).append(row);r={k:float(v) for k,v in row.items() if k not in ['mode','sample_kind','phase'] and v!=''};x=r['x_A_or_probe_m'];force=r['F_A_or_probe_N'];acc=r['a_A_or_probe_m_s2'];M=r['mass_source_kg'];m=r['mass_other_kg'];G=r['G_m3_kg_s2'];radius=r['center_distance_m'];d0=r['initial_center_distance_m'];near(force,(M if mode=='pair' else m)*acc,max(1e-10,abs(force)*1e-11))
   if mode=='pair':
    near(force,-r['F_B_N'],abs(force)*1e-11);near(force,G*M*m/radius**2,abs(force)*1e-11);near(M*x+m*r['x_B_m'],0,1e-3);near(M*r['v_A_or_probe_m_s']+m*r['v_B_m_s'],0,1e-3);near(r['K_J']+r['U_J'],-G*M*m/d0,1e-3);assert radius>=.6-1e-10
   else:
    near(radius,abs(x));near(force,-G*M*m*x/(radius**3 if radius>=1 else 1));near(r['K_J']+r['U_J'],-G*M*m/d0 if d0>=1 else G*M*m*(d0*d0-3)/2);assert int(row['point_center_model_applicable'])==int(radius>=1)
    for k in ['x_B_m','v_B_m_s','a_B_m_s2','F_B_N','radius_B_m']:assert row[k]==''
    if row['sample_kind']=='center-crossing':near(x,0);near(force,0);assert row['phase']=='center-crossing' and r['v_A_or_probe_m_s']!=0
  for rs in grouped.values():
   assert all(float(a['t_s'])<float(b['t_s']) for a,b in zip(rs,rs[1:]));last=rs[-1];near(float(rs[0]['t_s']),0)
   if last['phase']=='pre-contact':assert last['sample_kind']=='pre-contact';near(float(last['center_distance_m']),.6)
   if mode=='tunnel':near(float(last['t_s']),4)
  counts.append({'mode':mode,'rows':len(rows),'passed':True})
  await page.get_by_role('textbox',name='实验证据',exact=True).fill('初态距离不同引力不同同组两球力相等加速度不同球心零力不表示没有速度')
  await page.get_by_role('textbox',name='重构理由',exact=True).fill('先判断球外或球内的等效条件接触之后不能任意穿透球心不能继续套全部质量点化公式')
  await act('rebuild').click();assert await card.locator('.iq-answer').is_visible()
  if mode=='pair':assert 'F=GMm/d²' not in await card.locator('.ex-task ol').inner_text()
  await card.locator('.ex-task summary').click();await act('lock').check();assert await parameter.is_disabled();await act('lock').uncheck();await act('vectors').uncheck();assert await page.locator('[data-role=velocity-A]').evaluate('e=>getComputedStyle(e).visibility')=='hidden';await act('vectors').check();await act('hide').check();assert not await card.locator('.iq-answer').is_visible();assert await act('finish').is_disabled() and await page.evaluate('CHAPTER.guardStep(13)')==idx;assert await card.locator('.ex-task li').count()==1;await act('hide').uncheck();await act('equations').check();assert await role('equations').is_visible()
  numbers=card.locator('input[type=number]');await numbers.nth(0).fill(str(answers[0]));await numbers.nth(1).fill('99');await act('transfer').click();assert await act('finish').is_disabled();await numbers.nth(1).fill(str(answers[1]));await act('transfer').click();assert await act('finish').is_enabled();await numbers.nth(0).fill('99');assert await act('finish').is_disabled();await numbers.nth(0).fill(str(answers[0]));assert await act('finish').is_disabled();await act('transfer').click()
  async with page.expect_popup() as pi:await act('paper').click()
  popup=await pi.value;await popup.wait_for_function('window.__printed===true');assert await popup.locator('li').count()==5;await popup.close();await page.screenshot(path=str(OUT/(name+'-'+mode+'-reconstruction.png')));await act('finish').click()
 assert await page.evaluate('BEATS[P.i].id')=='law';ids=await page.evaluate('BEATS.map(b=>b.id)');asks=await page.evaluate('BEATS.map(b=>!!b.ask)');replay=[]
 for i,bid in enumerate(ids):
  if asks[i]:continue
  await page.evaluate('i=>seek(i,false)',i);duration=await page.evaluate('P.end')
  for t in [round(duration*.55,2),round(duration-.3,2)]:
   same=await page.evaluate(lesson.ENV['SAME_FRAME'],[i,t]);assert same,(name,bid,t);replay.append({'beat':bid,'t':t,'same':same})
  if bid in ['law','square','sphere','localg']:
   await page.wait_for_timeout(500);await page.locator('.paused-mark').evaluate('e=>e.style.display="none"');await page.screenshot(path=str(OUT/(name+'-'+bid+'-end.png')))
 data=json.loads((ROOT/'books/gaozhong-wuli/curriculum23/ch29.json').read_text());quizzes={b['id']:b['question'] for b in data['beats'] if b['kind']=='quiz'}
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
 source_hash=hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch29-lab.js").read_bytes()).hexdigest();results=[]
 async with async_playwright() as pw:
  for name in ['chromium','firefox']:
   r=await run(pw,name);assert source_hash==hashlib.sha256((ROOT/"site/gaozhong-wuli/lib/ch29-lab.js").read_bytes()).hexdigest();r["source_sha256"]=source_hash;results.append(r);(OUT/'interaction-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'browser':name,'passed':True,'rows':r['csv_rows'],'replay':len(r['replay'])}),flush=True)
if __name__=='__main__':asyncio.run(main())
