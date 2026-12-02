"""第19课制作端：真实播放字幕、几何、力学、题卡与媒体；仅写本课证据。"""
import ast,json,os,sys,math,re,hashlib,subprocess,time,traceback
from pathlib import Path
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch19';MODE=sys.argv[1] if len(sys.argv)>1 else 'preview'
for k in list(os.environ):
 if 'proxy' in k.lower():os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
FILES=[ROOT/'site/gaozhong-wuli/ch19/index.html',ROOT/'site/gaozhong-wuli/ch19/audio/zh/timings.js',ROOT/'content/gaozhong-wuli/ch19/narration.zh.json']
def hashes():return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in FILES}
Traw=FILES[1].read_text();TM=json.loads(Traw[Traw.index('{'):Traw.rindex('}')+1]);LECTURES=[b for b in TM if b not in ['q1','q2','final1','finish']]
DOM=next(ast.literal_eval(n.value) for n in ast.parse((ROOT/'books/gaozhong-wuli/review/ch18/self-audit.py').read_text()).body if isinstance(n,ast.Assign) and any(isinstance(a,ast.Name) and a.id=='DOM' for a in n.targets))
PHYS=r'''()=>{const r=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse();const pt=(e,x=0,y=0)=>{const z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]};const xy=e=>{const m=(e.getAttribute('d')||'').match(/M\s*([-+\d.e]+)[, ]+([-+\d.e]+)/i);return m?pt(e,+m[1],+m[2]):null};return {text:r.textContent,people:[...r.querySelectorAll('[data-person]')].map(e=>({id:e.dataset.person,position:pt(e)})),cabin:r.querySelector('[data-cabin]')?pt(r.querySelector('[data-cabin]')):null,floor:r.querySelector('[data-floor]')?pt(r.querySelector('[data-floor]')):null,com:r.querySelector('[data-com]')?pt(r.querySelector('[data-com]'),+r.querySelector('[data-com]').getAttribute('cx'),+r.querySelector('[data-com]').getAttribute('cy')):null,legs:r.querySelector('[data-squat]')?[...r.querySelector('[data-squat]').querySelectorAll('path')].at(-1).getAttribute('d'):null,vectors:[...r.querySelectorAll('[data-vector]')].map(e=>{const paths=[...e.querySelectorAll('path')];return {id:e.dataset.vector,start:paths[0]?xy(paths[0]):null,end:paths[1]?xy(paths[1]):null,paths:paths.map(p=>p.getAttribute('d'))}})};}'''
ANS={'q1':['2'],'q2':['2'],'final1':['=690','=-1,-3','=0,1500','=50,2','2']}
R={'mode':MODE,'sha_before':hashes(),'checks':[],'failures':[],'samples':[],'geometry':[],'questions':[],'media':[],'errors':[],'warnings':[],'sheets':[]}
def check(name,ok,detail=None):
 d={'name':name,'passed':bool(ok),'detail':detail};R['checks'].append(d)
 if not ok:R['failures'].append(d)
def save():
 R['sha_after']=hashes();R['sha_unchanged']=R['sha_after']==R['sha_before'];R['passed']=not R['failures'] and not R['errors'] and R['sha_unchanged'] and 'exception' not in R
 (OUT/(MODE+'.json')).write_text(json.dumps(R,ensure_ascii=False,indent=2))
def shot(pg,name,stage=False):
 p=OUT/(name+'.png');(pg.locator('#stage') if stage else pg).screenshot(path=str(p));return p
def sheet(files,name,n=6):
 for k in range(0,len(files),n):
  part=files[k:k+n];sh=Image.new('RGB',(1560,470*math.ceil(len(part)/2)),'#ddd');dr=ImageDraw.Draw(sh)
  for j,p in enumerate(part):
   im=Image.open(p).convert('RGB');im.thumbnail((760,425));x=j%2*780;y=j//2*470;sh.paste(im,(x+10,y+30));dr.text((x+10,y+8),p.stem,fill='black')
  dst=OUT/f'{name}-{k//n+1}.jpg';sh.save(dst,quality=94);R['sheets'].append(str(dst.relative_to(ROOT)))
def snap(pg,b,t):
 pg.evaluate('''([b,t])=>{setPlaying(false);seek(BEATS.findIndex(x=>x.id===b),false);P.t=t;evalTo(t)}''',[b,t]);return pg.evaluate(PHYS)
def at(b,t):
 names=['start','cruise','brake','end'];ts=[0,1,3,4]
 if b=='crouch':names=['start','brake','hold','rise','settle','end'];ts=[0,.5,1,2,2.5,3]
 if b=='boundary':return TM[b]['marks']['release']+t/.5*(TM[b]['marks']['limit']-TM[b]['marks']['release'])
 m=TM[b]['marks']
 if t<0:return max(0,m[names[0]]-.1)
 for i in range(len(ts)-1):
  if t<ts[i+1]:return m[names[i]]+(t-ts[i])/(ts[i+1]-ts[i])*(m[names[i+1]]-m[names[i]])
 return m[names[-1]]+(t-ts[-1])
def lift(t,d):
 if t<0:return [0,0,0,0,500]
 t=min(4,t)
 if t<1:y=t*t;v=2*t;a=2
 elif t<3:y=1+2*(t-1);v=2;a=0
 elif t<4:u=t-3;y=5+2*u-u*u;v=2-2*u;a=-2
 else:y=6;v=0;a=0
 return [t,d*y,d*v,d*a,500+50*d*a]
def squat(t):
 if t<0:return [0,0,0,0]
 t=min(t,3)
 if t<.5:y=-t*t;v=-2*t;a=-2
 elif t<1:u=t-.5;y=-.25-u+u*u;v=-1+2*u;a=2
 elif t<2:y=-.5;v=0;a=0
 elif t<2.5:u=t-2;y=-.5+u*u;v=2*u;a=2
 elif t<3:u=t-2.5;y=-.25+u-u*u;v=1-2*u;a=-2
 else:y=0;v=0;a=0
 return [t,y,v,a]
def close(a,b,tol=.001):return abs(a-b)<tol
def vector(d,key):return next(x for x in d['vectors'] if x['id']==key)
def delta(v):return [v['end'][i]-v['start'][i] for i in [0,1]] if v['end'] and v['start'] else [0,0]
def question_answer(pg,s,wrong=False):
 if s.startswith('='):
  for i,a in enumerate(s[1:].split(',')):pg.locator('input.box').nth(i).fill('999' if wrong else a)
  pg.get_by_role('button',name=re.compile('^检查')).click()
 else:pg.locator('button.opt').nth(0 if wrong else int(s)-1).click()
def layout():
 with sync_playwright() as pw:
  for bn in (['chromium'] if MODE=='preview' else ['chromium','firefox']):
   br=getattr(pw,bn).launch();pg=br.new_page(viewport={'width':1280,'height':800});pg.on('pageerror',lambda e:R['errors'].append(str(e)));pg.on('console',lambda m:R['errors'].append(m.text) if m.type=='error' else R['warnings'].append(m.text) if m.type=='warning' else None);pg.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');pg.locator('#cover').click();pg.evaluate('setPlaying(false);setCaptions(true)');pg.evaluate('document.fonts.ready')
   for width,height in [(1280,800),(1920,1080)]:
    pg.set_viewport_size({'width':width,'height':height});frames=[]
    for bid in LECTURES:
     tm=TM[bid];points=[('open',.4),('mid',tm['dur']/2),('end',tm['dur']-.25)]
     if MODE!='preview':
      points += [(f'cue-{i}',min(c[0]+.35,tm['dur']-.1)) for i,c in enumerate(tm['cues'])]+[(f'mark-{m}-{j}',max(.01,t+dt)) for m,t in tm['marks'].items() for j,dt in enumerate([-.15,0,.04,.3])]+[('hold',tm['dur']+.25)]
      if bid in ['liftup','liftdown','crouch','boundary']:
       max_t=4 if bid.startswith('lift') else 3 if bid=='crouch' else .5
       points += [('action-'+str(t),at(bid,t)) for t in [0,max_t*.1,max_t*.25,max_t*.5,max_t*.75,max_t-.001,max_t]]
     for label,t in points:
      pg.evaluate('''([bid,t])=>{setPlaying(false);seek(BEATS.findIndex(x=>x.id===bid),false);P.t=t;evalTo(t);if(P.audio)P.audio.currentTime=Math.min(t,TIMINGS[bid].dur-.01);setPlaying(true)}''',[bid,t]);pg.wait_for_timeout(90);d=pg.evaluate(DOM);d.update(browser=bn,viewport=[width,height],label=label);R['samples'].append(d)
      check('真实playing+CC '+str((bn,width,bid,label)),d['playing'] and d['cc'])
      check('实际字幕与文字矩形 '+str((bn,width,bid,label)),not d['ccOverlaps'] and not d['textOverlaps'],{'caption':d['ccOverlaps'],'text':d['textOverlaps']})
      check('所有文字在舞台内 '+str((bn,width,bid,label)),all(z['rect']['x']>=-1 and z['rect']['right']<=width+1 for z in d['texts']))
      if label in ['open','mid','end']:frames.append(shot(pg,f'{MODE}-{bn}-{width}-{bid}-{label}'))
      pg.evaluate('setPlaying(false)')
     save()
    sheet(frames,f'{MODE}-{bn}-{width}-sheet')
   br.close()
def physics():
 with sync_playwright() as pw:
  for bn in ['chromium','firefox']:
   br=getattr(pw,bn).launch();pg=br.new_page();pg.on('pageerror',lambda e:R['errors'].append(str(e)));pg.on('console',lambda m:R['errors'].append(m.text) if m.type=='error' else R['warnings'].append(m.text) if m.type=='warning' else None);pg.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');pg.locator('#cover').click();pg.evaluate('setPlaying(false)');images=[]
   for bid,direction in [('liftup',1),('liftdown',-1)]:
    for t in [-.01,0,.001,.2,.5,.999,1,1.001,2,2.999,3,3.001,3.5,3.999,4,4.01]:
     z=snap(pg,bid,at(bid,t));et,y,v,a,n=lift(t,direction);floor=(650 if direction==1 else 390)-35*y;R['geometry'].append({'browser':bn,'beat':bid,'physical_t':t,'dom':z})
     check('实际电梯CTM位置 '+str((bn,bid,t)),close(z['cabin'][1],floor,.0001) and close(z['people'][0]['position'][1],floor,.0001),z)
     check('实际电梯数值同钟 '+str((bn,bid,t)),f't = {et:.2f} s；y = {y:.2f} m' in z['text'] and f'vᵧ = {v:.2f} m/s' in z['text'] and f'aᵧ = {a:.0f} m/s²' in z['text'] and f'N = {n:.0f} N' in z['text'],z['text'])
     for key,expected in [('gravity',[0,100]),('support',[0,-.2*n]),('velocity',[0,-35*v]),('acceleration',[0,-30*a])]:check('真实矢量共同标度 '+str((bn,bid,t,key)),all(close(e,x,.0001) for e,x in zip(delta(vector(z,key)),expected)),vector(z,key))
     if t in [0,1,3,4]:images.append(shot(pg,f'physics-{bn}-{bid}-{t}'))
    for t in [.3,.7,1.5,2.5,3.3,3.7]:
     h=.1;ys=[-snap(pg,bid,at(bid,t+u))['cabin'][1]/35 for u in [-h,0,h]];expected=lift(t,direction);vel=(ys[2]-ys[0])/(2*h);acc=(ys[2]-2*ys[1]+ys[0])/h**2;check('CTM一阶差分 '+str((bn,bid,t)),close(vel,expected[2]),[vel,expected[2]]);check('CTM二阶差分 '+str((bn,bid,t)),close(acc,expected[3]),[acc,expected[3]])
   for t in [-.01,0,.25,.499,.5,.501,.75,.999,1,1.001,1.5,1.999,2,2.001,2.25,2.499,2.5,2.501,2.75,3,3.01]:
    z=snap(pg,'crouch',at('crouch',t));et,y,v,a=squat(t);R['geometry'].append({'browser':bn,'beat':'crouch','physical_t':t,'dom':z});check('质心实际位置与同钟 '+str((bn,t)),close(z['com'][1],460-120*y) and f't = {et:.2f} s；y质心 = {y:.2f} m' in z['text'] and f'vᵧ = {v:.2f} m/s；aᵧ = {a} m/s²' in z['text'] and f'N = {500+50*a} N' in z['text'],z)
    check('双脚接秤 '+str((bn,t)),'L438 630' in z['legs'] and 'L482 630' in z['legs'],z['legs']);check('质心受力真实箭头 '+str((bn,t)),all(close(e,x) for e,x in zip(delta(vector(z,'support')),[0,-.2*(500+50*a)])) and all(close(e,x) for e,x in zip(delta(vector(z,'gravity')),[0,100])))
    if t in [0,.5,1,2,2.5,3]:images.append(shot(pg,f'physics-{bn}-crouch-{t}'))
   for t in [.25,.75,1.5,2.25,2.75]:
    h=.1;ys=[-snap(pg,'crouch',at('crouch',t+u))['com'][1]/120 for u in [-h,0,h]];ev=squat(t);check('质心CTM一阶差分 '+str((bn,t)),close((ys[2]-ys[0])/(2*h),ev[2]));check('质心CTM二阶差分 '+str((bn,t)),close((ys[2]-2*ys[1]+ys[0])/h**2,ev[3]))
   for t in [0,.001,.1,.25,.4,.5]:
    z=snap(pg,'boundary',at('boundary',t));yp=z['people'][0]['position'][1];yf=z['floor'][1];check('人地板独立CTM轨迹 '+str((bn,t)),close(yp,380+500*t*t) and close(yf,380+750*t*t) and yf>=yp,z);check('失接触无支持箭且重力不变 '+str((bn,t)),not any(vector(z,'support')['paths']) and delta(vector(z,'gravity'))==[0,100]);R['geometry'].append({'browser':bn,'beat':'boundary','t':t,'dom':z});images.append(shot(pg,f'physics-{bn}-boundary-{t}'))
   for t in [.1,.25,.4]:
    h=.025;zs=[snap(pg,'boundary',at('boundary',t+u)) for u in [-h,0,h]]
    for key,expect in [('people',-10),('floor',-15)]:
     ys=[-(z['people'][0]['position'][1] if key=='people' else z['floor'][1])/100 for z in zs];check('独立运动二阶差分 '+str((bn,key,t)),close((ys[2]-2*ys[1]+ys[0])/h**2,expect))
   for t in [0,.25,.499,.5,.501,.75,1]:
    wall=TM['intro']['marks']['change']+min(6,TM['intro']['dur']-TM['intro']['marks']['change']-.5)*t;z=snap(pg,'intro',wall);et,y,v,a=squat(t);check('开场质心真实模型 '+str((bn,t)),close(z['com'][1],430-120*y) and f'{500+50*a} N' in z['text'],z)
   for t in [.25,.75]:
    h=.1;ys=[-snap(pg,'intro',TM['intro']['marks']['change']+min(6,TM['intro']['dur']-TM['intro']['marks']['change']-.5)*(t+u))['com'][1]/120 for u in [-h,0,h]];ev=squat(t);check('开场质心CTM一阶差分 '+str((bn,t)),close((ys[2]-ys[0])/(2*h),ev[2]));check('开场质心CTM二阶差分 '+str((bn,t)),close((ys[2]-2*ys[1]+ys[0])/h**2,ev[3]))
   z=snap(pg,'apparent',TM['apparent']['dur']-.2);s=vector(z,'support-on-person');p=vector(z,'pressure-on-scale');check('支持压力不同对象等大反向 '+bn,delta(s)==[0,-100] and delta(p)==[0,100] and close(s['start'][1],490) and close(p['start'][1],575),z)
   z=snap(pg,'free',TM['free']['marks']['zero']+.01);check('完全失重N零mg不变 '+bn,not any(vector(z,'support')['paths']) and delta(vector(z,'gravity'))==[0,100],z)
   for bid in TM:
    narr=json.loads(FILES[2].read_text())['beats'][bid];marks=re.findall(r'\[\[(.*?)\]\]',narr);check('所有旁白标记存在 '+bid,all(k in TM[bid]['marks'] for k in marks))
   sheet(images,'physics-'+bn+'-sheet');br.close()
def questions():
 with sync_playwright() as pw:
  for bn in ['chromium','firefox']:
   br=getattr(pw,bn).launch();pg=br.new_page();pg.on('pageerror',lambda e:R['errors'].append(str(e)));pg.on('console',lambda m:R['errors'].append(m.text) if m.type=='error' else R['warnings'].append(m.text) if m.type=='warning' else None);pg.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');pg.locator('#cover').click();pg.evaluate('setPlaying(false);setCaptions(true)')
   for width,height in [(1280,800),(1920,1080)]:
    pg.set_viewport_size({'width':width,'height':height});pg.locator('#bRestart').click();frames=[]
    for bid,answers in ANS.items():
     pg.locator('#segs button').nth(list(TM).index(bid)).click()
     for j,s in enumerate(answers):
      pg.locator('.card.quiz').wait_for();pg.wait_for_timeout(350);question_answer(pg,s,True);pg.locator('.fb.no').wait_for();first=pg.evaluate('JSON.stringify(SCORE)');question_answer(pg,s);pg.locator('.fb.ok').wait_for();pg.wait_for_timeout(400);check('七题错到对首分保持 '+str((bn,width,bid,j)),pg.evaluate('JSON.stringify(SCORE)')==first)
      geom=pg.evaluate("()=>{const r=e=>{const x=e.getBoundingClientRect();return {x:x.x,y:x.y,right:x.right,bottom:x.bottom,width:x.width,height:x.height,text:e.textContent}};return {stage:r(document.getElementById('stage')),items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(r),caption:document.getElementById('caption').textContent,playing:P.playing,cc:captions}}")
      st=geom['stage'];check('题卡真实矩形完整 '+str((bn,width,bid,j)),all(not q['width'] or not q['height'] or q['x']>=st['x']-1 and q['right']<=st['right']+1 and q['y']>=st['y']-1 and q['bottom']<=st['bottom']+1 for q in geom['items']),geom);check('题卡CC启用且引擎字幕抑制 '+str((bn,width,bid,j)),geom['cc'] and not geom['caption'])
      R['questions'].append({'browser':bn,'viewport':[width,height],'beat':bid,'question':j+1,'answer':s,'feedback':pg.locator('.fb').inner_text(),'first_score':json.loads(first),'geometry':geom});frames.append(shot(pg,f'question-{bn}-{width}-{bid}-{j+1}'));pg.locator('.card .btn.go').click()
    pg.wait_for_timeout(300);check('七题完成卡 '+str((bn,width)),pg.locator('.fin').count()==1 and pg.evaluate('Object.keys(SCORE).length===7'));check('完成进度 '+str((bn,width)),pg.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY)).done.includes(19)'));frames.append(shot(pg,f'finish-{bn}-{width}'));sheet(frames,f'questions-{bn}-{width}-sheet',4);pg.keyboard.press('r');check('完成卡R重播清分 '+str((bn,width)),pg.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
    pg.locator('#segs button').nth(list(TM).index('q1')).click();question_answer(pg,'2',True);question_answer(pg,'2');pg.locator('#segs button').nth(1).click();pg.locator('#segs button').nth(list(TM).index('q1')).click();question_answer(pg,'2');check('回访首错保留 '+str((bn,width)),pg.evaluate("SCORE['c-down-brake'].right===0"));pg.locator('#bRestart').click();check('重启清分 '+str((bn,width)),pg.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
   br.close()
def synchrony():
 narr=json.loads(FILES[2].read_text())['beats'];words=json.loads((ROOT/'content/gaozhong-wuli/ch19/narration.zh.timings.json').read_text())
 clean=lambda s:re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
 for bid in TM:
  plain=re.sub(r'\[\[.*?\]\]','',narr[bid]);check('旁白字幕词缓存一致 '+bid,clean(plain)==clean(''.join(c[1] for c in TM[bid]['cues']))==clean(''.join(w[1] for w in words[bid]['words'])))
  for mark,t in TM[bid]['marks'].items():check('标记对齐实际词起点 '+bid+'/'+mark,min(abs(w[0]-t) for w in words[bid]['words'])<.002)
  dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch19/audio/zh/{bid}.mp3')]))
  check('实际媒体时长 '+bid,close(dur,TM[bid]['dur'],.08))
 with sync_playwright() as pw:
  for bn in ['chromium','firefox']:
   br=getattr(pw,bn).launch();pg=br.new_page();pg.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');pg.locator('#cover').click();pg.evaluate('setPlaying(false);setCaptions(true)');pg.add_style_tag(content='.paused-mark{display:none!important}')
   for width,height in [(1280,800),(1920,1080)]:
    pg.set_viewport_size({'width':width,'height':height});frames=[]
    for bid in ['liftup','liftdown','crouch','boundary']:
     for mark,t in TM[bid]['marks'].items():
      for dt in [-.001,0,.001]:
       z=snap(pg,bid,t+dt);pg.wait_for_timeout(35);actual=pg.locator('#caption').inner_text();expected=next((c[1] for c in reversed(TM[bid]['cues']) if c[0]<=t+dt+.05),'');check('共享引擎字幕预读行为记录 '+str((bn,width,bid,mark,dt)),actual==expected,{'wall':t+dt,'caption':actual,'expected':expected,'dom':z});R['geometry'].append({'browser':bn,'viewport':[width,height],'beat':bid,'mark':mark,'delta':dt,'wall':t+dt,'caption':actual,'dom':z})
       if dt==0:frames.append(shot(pg,f'sync-{bn}-{width}-{bid}-{mark}'))
    sheet(frames,f'sync-{bn}-{width}-sheet');save()
   br.close()
def audio():
 for bid in TM:
  cmd=['ffmpeg','-v','error','-i',str(ROOT/f'site/gaozhong-wuli/ch19/audio/zh/{bid}.mp3'),'-f','null','-'];p=subprocess.run(cmd,capture_output=True);check('完整ffmpeg解码 '+bid,p.returncode==0 and not p.stderr,{'command':cmd,'returncode':p.returncode,'stderr':p.stderr.decode()})
 with sync_playwright() as pw:
  for bn in ['chromium','firefox']:
   br=getattr(pw,bn).launch();pg=br.new_page();pg.on('pageerror',lambda e:R['errors'].append(str(e)));pg.on('console',lambda m:R['errors'].append(m.text) if m.type=='error' else R['warnings'].append(m.text) if m.type=='warning' else None);pg.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');pg.locator('#cover').click();pg.evaluate('setPlaying(false);setSpeed(1.5);setCaptions(true)')
   for bid in TM:
    pg.evaluate('''bid=>{setPlaying(false);seek(BEATS.findIndex(x=>x.id===bid),false);window.ch19Media={ended:false};const a=P.audio;window.ch19Clip=a;a.addEventListener('ended',()=>{window.ch19Media.ended=true;window.ch19Media.final=a.currentTime;});setPlaying(true)}''',bid);samples=[];start=time.monotonic()
    while time.monotonic()-start<TM[bid]['dur']/1.5+10:
     d=pg.evaluate('''()=>({beat:BEATS[P.i].id,t:P.t,playing:P.playing,waiting:P.waiting,afail:P.afail,audio:{t:ch19Clip.currentTime,dur:ch19Clip.duration,error:ch19Clip.error?.code||null,ended:ch19Clip.ended},ended:ch19Media.ended})''');samples.append(d)
     if d['ended']:break
     pg.wait_for_timeout(150)
    check('浏览器从零完整到ended '+str((bn,bid)),samples and samples[0]['audio']['t']<.3 and samples[-1]['ended'] and all(not z['afail'] and not z['audio']['error'] for z in samples),{'first':samples[0],'last':samples[-1]});active=[s for s in samples if s['beat']==bid and s['playing'] and not s['audio']['ended'] and s['audio']['t']>.2];check('媒体与画面实际时钟 '+str((bn,bid)),active and all(abs(z['t']-z['audio']['t'])<.65 for z in active));R['media'].append({'browser':bn,'beat':bid,'samples':samples,'wall_seconds':time.monotonic()-start});save();print('played',bn,bid,'failures',len(R['failures']),flush=True)
   br.close()
try:
 if MODE in ['preview','layout']:layout()
 elif MODE=='physics':physics()
 elif MODE=='questions':questions()
 elif MODE=='sync':synchrony()
 elif MODE=='audio':audio()
 else:raise RuntimeError('unknown mode')
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':MODE,'passed':R['passed'],'checks':len(R['checks']),'failures':len(R['failures']),'samples':len(R['samples']),'questions':len(R['questions']),'media':len(R['media']),'errors':R['errors'],'exception':R.get('exception')},ensure_ascii=False),flush=True)
sys.exit(0 if R['passed'] else 1)
