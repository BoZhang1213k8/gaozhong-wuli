"""ch19授权冻结版独立审核，仅写自有证据，禁止修改课件。"""
import ast, hashlib, json, math, os, re, subprocess, sys, time, traceback
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'books/gaozhong-wuli/review/ch19-independent'
FREEZE=ROOT/'books/gaozhong-wuli/review/ch19/freeze.json'
EXPECTED_FREEZE='05d2cce59de2302ad4d77950317e1a10b9e7cfbef4b31b7067fc2b11ef73c287'
F=json.loads(FREEZE.read_text())
EXCEPTIONS={'tools/gaozhong-wuli/e2e_audit.py':'bd48f6b61add8ce21b203c83985af64cbddc749752b25e843cc57c082f087302','books/gaozhong-wuli/review/volume1-final/registered18/delivery-audit.json':'20637716db2ec6ee0382e130732a496089fe7d0fe244f3c885d95ae70a7c84f2'}
PROTECTED={}
for k in ['protected_initial_sha256','protected_legacy_evidence_sha256','evidence_files_sha256','course_files_sha256','authorized_shared_tool_sha256','core_sha256']:PROTECTED.update(F[k])
PROTECTED.update(EXCEPTIONS)
PROTECTED[str(FREEZE.relative_to(ROOT))]=EXPECTED_FREEZE
MODE=sys.argv[1] if len(sys.argv)>1 else 'static'
BROWSER=sys.argv[2] if len(sys.argv)>2 else 'chromium'
for k in list(os.environ):
 if 'proxy' in k.lower():os.environ.pop(k)
os.environ['NO_PROXY']='127.0.0.1,localhost'
def hashes():return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() if (ROOT/p).is_file() else None for p in PROTECTED}
raw=(ROOT/'site/gaozhong-wuli/ch19/audio/zh/timings.js').read_text()
T=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
N=json.loads((ROOT/'content/gaozhong-wuli/ch19/narration.zh.json').read_text())['beats']
W=json.loads((ROOT/'content/gaozhong-wuli/ch19/narration.zh.timings.json').read_text())
LECTURES=[b for b in T if b not in ['q1','q2','final1','finish']]
R={'schema':'ch19-independent-v1','mode':MODE,'browser':BROWSER,'authorized_exceptions':EXCEPTIONS,'sha_before':hashes(),'checks':[],'failures':[],'geometry':[],'layout':[],'questions':[],'replay':[],'playback':[],'sheets':[],'warnings':[],'errors':[]}
def check(name,ok,detail=None):
 x={'name':name,'ok':bool(ok),'detail':detail};R['checks'].append(x)
 if not ok:R['failures'].append(x)
def save():
 R['sha_after']=hashes();R['sha_unchanged']=R['sha_before']==R['sha_after']==PROTECTED
 (OUT/f'{MODE}-{BROWSER}.json').write_text(json.dumps(R,ensure_ascii=False,indent=2))
def assigned(path,name):
 return next(ast.literal_eval(n.value) for n in ast.parse((ROOT/path).read_text()).body if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id==name for x in n.targets))
LAYOUT=assigned('tools/gaozhong-wuli/ch12_layout_review.py','GEOMETRY')
DOM=r'''()=>{const p=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse();const pt=(e,x,y)=>{const z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]};const vis=e=>{let o=1;for(let a=e;a&&a!==scene.parentElement;a=a.parentElement){let s=getComputedStyle(a);o*=+s.opacity;if(s.display==='none'||s.visibility==='hidden'||o<.1)return false}return true};const point=e=>{const v=(e.getAttribute('d')||'').match(/M\s*([-+\d.e]+)[, ]+([-+\d.e]+)/i);return v?pt(e,+v[1],+v[2]):null};const vector=e=>{const ps=[...e.querySelectorAll('path')];return {id:e.getAttribute('data-vector'),visible:vis(e),start:ps.length?point(ps[0]):null,end:ps.length>1?point(ps[1]):null,ds:ps.map(z=>z.getAttribute('d')),opacities:ps.map(z=>getComputedStyle(z).opacity)}};return {texts:[...p.querySelectorAll('text')].filter(vis).map(e=>e.textContent),vectors:[...p.querySelectorAll('[data-vector]')].map(vector),cabin:[...p.querySelectorAll('[data-cabin]')].map(e=>pt(e,0,0)),persons:[...p.querySelectorAll('[data-person]')].map(e=>({id:e.getAttribute('data-person'),origin:pt(e,0,0)})),floor:[...p.querySelectorAll('[data-floor]')].map(e=>pt(e,0,0)),com:[...p.querySelectorAll('[data-com]')].map(e=>pt(e,+e.getAttribute('cx'),+e.getAttribute('cy'))),paths:[...p.querySelectorAll('path')].filter(vis).map(e=>({d:e.getAttribute('d'),matrix:[e.getCTM().a,e.getCTM().b,e.getCTM().c,e.getCTM().d,e.getCTM().e,e.getCTM().f]})),scales:[...p.querySelectorAll('[data-scale]')].map(e=>({point:pt(e,+e.getAttribute('x'),+e.getAttribute('y')),width:+e.getAttribute('width')}))}}'''
SOL=[{'id':'c-down-brake','answer':2,'derivation':'向下运动但减速，a向上；两力模型N−mg=ma>0，因此N>mg。'}, {'id':'c-zero-speed','answer':2,'derivation':'a=(600−50×10)/50=+2；v零不等于a零。'}, {'id':'p-1','answer':['690'],'derivation':'支持N=60(10+1.5)=690 N，人对地板压力与N等大。'}, {'id':'p-2','answer':['-1','-3'],'derivation':'a=(360−40×10)/40=−1 m/s²；3s内Δv=−3 m/s。'}, {'id':'p-3','answer':['0','1500'],'derivation':'自由段只重力N0，v²=2×10×20=400；向下10m制动a_up=400/20=20，N=50(10+20)=1500。'}, {'id':'p-4','answer':['50','2'],'derivation':'600+400=2mg→m50；600−400=2ma→a2。'}, {'id':'p-5','answer':2,'derivation':'地板不能拉人，失接触N0，人仅重力a_y−10，非−15；G仍500。'}]
R['independent_solutions']=SOL
R['textbook_baseline']='books/gaozhong-wuli/review/ch19-independent/textbook-baseline.json'
def sheet(paths,name):
 for j in range(0,len(paths),6):
  chunk=paths[j:j+6];can=Image.new('RGB',(1600,530*math.ceil(len(chunk)/2)),'#eee');dr=ImageDraw.Draw(can)
  for i,p in enumerate(chunk):
   im=Image.open(p).convert('RGB');im.thumbnail((800,500));x=i%2*800;y=i//2*530;can.paste(im,(x,y+28));dr.text((x+4,y+4),p.stem,fill='black')
  dest=OUT/f'{name}-{j//6+1}.jpg';can.save(dest,quality=94);R['sheets'].append(str(dest.relative_to(ROOT)))
def close(a,b,tol=.003):return abs(a-b)<tol
def delta(v):return [b-a for a,b in zip(v['start'],v['end'])] if v['start'] and v['end'] else [0,0]
def map_to(b,t):
 m=T[b]['marks']
 if b in ['liftup','liftdown']:xs=[0,1,3,4];names=['start','cruise','brake','end']
 elif b=='crouch':xs=[0,.5,1,2,2.5,3];names=['start','brake','hold','rise','settle','end']
 elif b=='boundary':return m['release']+(m['limit']-m['release'])*t/.5
 elif b=='intro':return m['change']+6*t
 if t<0:return m[names[0]]-.01
 for j in range(len(xs)-1):
  if t<xs[j+1]:return m[names[j]]+(m[names[j+1]]-m[names[j]])*(t-xs[j])/(xs[j+1]-xs[j])
 return m[names[-1]]+(t-xs[-1])
def lift(t,sgn):
 if t<0:return 0,0,0,0,500
 t=min(4,t)
 if t<1:y=t*t;v=2*t;a=2
 elif t<3:y=1+2*(t-1);v=2;a=0
 elif t<4:u=t-3;y=5+2*u-u*u;v=2-2*u;a=-2
 else:y=6;v=0;a=0
 return t,sgn*y,sgn*v,sgn*a,500+50*sgn*a
def squat(t):
 if t<0:return 0,0,0,0,500
 t=min(3,t)
 if t<.5:y=-t*t;v=-2*t;a=-2
 elif t<1:u=t-.5;y=-.25-u+u*u;v=-1+2*u;a=2
 elif t<2:y=-.5;v=0;a=0
 elif t<2.5:u=t-2;y=-.5+u*u;v=2*u;a=2
 elif t<3:u=t-2.5;y=-.25+u-u*u;v=1-2*u;a=-2
 else:y=0;v=0;a=0
 return t,y,v,a,500+50*a

def static():
 check('冻结文件SHA',hashlib.sha256(FREEZE.read_bytes()).hexdigest()==EXPECTED_FREEZE)
 bad=[p for p in PROTECTED if R['sha_before'][p]!=PROTECTED[p]];check('有效全量保护身份',not bad,{'count':len(PROTECTED),'mismatches':bad})
 if bad:raise RuntimeError('身份不一致')
 check('15拍11讲授7题15媒体',len(T)==15 and len(LECTURES)==11 and len(SOL)==7 and len(list((ROOT/'site/gaozhong-wuli/ch19/audio/zh').glob('*.mp3')))==15)
 for bid,n in N.items():
  clean=lambda s:re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]','',s)
  plain=re.sub(r'\[\[.*?\]\]','',n)
  check('旁白字幕词缓存 '+bid,clean(plain)==clean(''.join(c[1] for c in T[bid]['cues']))==clean(''.join(w[1] for w in W[bid]['words'])))
  cmd=['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(ROOT/f'site/gaozhong-wuli/ch19/audio/zh/{bid}.mp3')];dur=float(subprocess.check_output(cmd));check('实际MP3时长 '+bid,close(dur,T[bid]['dur'],.08),{'command':cmd,'duration':dur})
  cmd=['ffmpeg','-v','error','-i',str(ROOT/f'site/gaozhong-wuli/ch19/audio/zh/{bid}.mp3'),'-f','null','-'];dec=subprocess.run(cmd,capture_output=True);check('完整MP3解码 '+bid,dec.returncode==0 and not dec.stderr,{'command':cmd,'exit':dec.returncode,'stderr':dec.stderr.decode()})
  for mark in re.findall(r'\[\[(.*?)\]\]',n):check('词标记 '+bid+'/'+mark,min(abs(w[0]-T[bid]['marks'][mark]) for w in W[bid]['words'])<.002)
 cmd=[sys.executable,str(Path.home() / '.cc-switch/skills/papermorph/scripts/lint.py'),'site/gaozhong-wuli','ch19'];res=subprocess.run(cmd,cwd=ROOT,capture_output=True,text=True);check('独立静态lint',res.returncode==0,{'command':cmd,'stdout':res.stdout,'stderr':res.stderr})

def run():
 static()
 if MODE=='static':return
 with sync_playwright() as pw:
  browser=getattr(pw,BROWSER).launch(headless=True)
  R['browser_version']=browser.version;page=browser.new_page(viewport={'width':1280,'height':800})
  page.on('pageerror',lambda e:R['errors'].append(str(e)))
  page.on('console',lambda m:R['warnings' if m.type=='warning' else 'errors'].append(m.text) if m.type in ('warning','error') else None)
  page.on('response',lambda r:R['errors'].append(str(r.status)+' '+r.url) if r.status>=400 else None)
  page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch19/');page.locator('#cover').click();page.evaluate('setPlaying(false);setCaptions(true)');page.evaluate('document.fonts.ready')
  def snap(b,t):
   page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}',[b,t]);d=page.evaluate(DOM);R['geometry'].append({'beat':b,'t':t,'dom':d});return d
  def shot(name):
   p=OUT/f'{BROWSER}-{name}.png';page.screenshot(path=str(p));return p
  if MODE=='audio':
   page.evaluate('setSpeed(1.5)')
   for width,height in [(1280,800),(1920,1080)]:
    page.set_viewport_size({'width':width,'height':height})
    for bid in T:
     if width==1920 and bid not in LECTURES:continue
     page.locator('#segs button').nth(list(T).index(bid)).focus();page.keyboard.press('Enter');start=time.monotonic();samples=[];images=[]
     targets=sorted({.6,T[bid]['dur']-.25,*(c[0]+.5 for c in T[bid]['cues']),*(v+.15 for v in T[bid]['marks'].values())});captured=set()
     while time.monotonic()-start<T[bid]['dur']+10:
      s=page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,playing:P.playing,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,error:P.audio.error?.code||null}:null,cc:document.getElementById('bCC').getAttribute('aria-pressed'),caption:document.getElementById('caption').textContent})")
      s['wall']=time.monotonic()-start;samples.append(s)
      if s['id']!=bid or s['waiting']:break
      if s['audio'] and s['audio']['t']>.1 and s['playing']:
       d=page.evaluate(LAYOUT);d.update({'viewport':[width,height],'browser':BROWSER,'audio':s['audio']});R['layout'].append(d)
       check('实际playing+CC布局 '+str((width,bid,round(d['t'],2))),not d['capOverlaps'] and not d['textOverlaps'],{'cap':d['capOverlaps'],'text':d['textOverlaps']})
       check('实际CC启用 '+str((width,bid,round(d['t'],2))),s['cc']=='true' and not s['audio']['paused'])
       expected=next((c[1] for c in reversed(T[bid]['cues']) if c[0]<=d['t']+.05),'')
       if all(abs(d['t']-c[0])>.15 for c in T[bid]['cues']):check('实际字幕内容 '+str((width,bid,round(d['t'],2))),d['caption']==(expected if bid in LECTURES else ''),{'actual':d['caption'],'expected':expected})
       due=[j for j,t in enumerate(targets) if j not in captured and s['t']>=min(t,T[bid]['dur']-.1)]
       if due:
        captured.update(due);images.append(shot(f'playing-{width}-{bid}-{s["t"]:.3f}'))
      page.wait_for_timeout(100)
     active=[s for s in samples if s['id']==bid and s['audio']];first=active[0] if active else None;maximum=max((s['audio']['t'] for s in active),default=0)
     check('从零完整实播 '+str((width,bid)),first and first['audio']['t']<.4 and maximum>=T[bid]['dur']-.2 and not any(s['afail'] or s['audio']['error'] for s in active),{'first':first,'maximum':maximum,'expected':T[bid]['dur']})
     check('时钟随墙钟前进 '+str((width,bid)),len(active)>2 and any(active[i+1]['audio']['t']>active[i]['audio']['t']+.03 for i in range(len(active)-1)))
     check('媒体与画面同钟 '+str((width,bid)),all(abs(s['t']-s['audio']['t'])<.65 for s in active if s['audio']['t']>.15 and not s['audio']['ended']))
     check('全cue mark目标已实播覆盖 '+str((width,bid)),len(captured)==len(targets),{'captured':len(captured),'target':len(targets)})
     R['playback'].append({'viewport':[width,height],'beat':bid,'wall_seconds':time.monotonic()-start,'samples':samples,'captured_targets':len(captured),'target_count':len(targets)});sheet(images,f'{BROWSER}-playing-sheet-{width}-{bid}');save();print('played',BROWSER,width,bid,'failures',len(R['failures']),flush=True)
   check('零页面资源脚本错',not R['errors'],R['errors']);browser.close();return
  pictures=[]
  for bid,sgn in [('liftup',1),('liftdown',-1),('crouch',0)]:
   ts=[-.01,0,.25,.49,.5,.51,.75,.99,1,1.01,1.5,1.99,2,2.01,2.25,2.49,2.5,2.51,2.75,2.99,3,3.01] if not sgn else [-.01,0,.25,.75,.99,1,1.01,2,2.99,3,3.01,3.5,3.99,4,4.1]
   for tt in ts:
    d=snap(bid,map_to(bid,tt));t,y,v,a,n=lift(tt,sgn) if sgn else squat(tt)
    actual=d['cabin'][0][1] if sgn else d['com'][0][1];expect=(650 if sgn>0 else 390)-35*y if sgn else 460-120*y
    check('真实CTM轨迹 '+str((bid,tt)),close(actual,expect,.002),{'actual':actual,'expected':expect})
    vs={z['id']:z for z in d['vectors']};check('真实支持重力箭 '+str((bid,tt)),close(delta(vs['support'])[1],-.2*n,.004) and close(delta(vs['gravity'])[1],100,.004) and close(delta(vs['support'])[0],0),vs)
    alltxt='\n'.join(d['texts']);check('N显示同钟 '+str((bid,tt)),f'N = {n:.0f} N' in alltxt,alltxt)
    if sgn:
     check('速度加速度箭同钟 '+str((bid,tt)),close(delta(vs['velocity'])[1],-35*v,.003) and close(delta(vs['acceleration'])[1],-30*a,.003),vs)
     check('人脚与秤面同高 '+str((bid,tt)),close(d['persons'][0]['origin'][1],d['scales'][0]['point'][1],.003))
    else:
     pathd=d['paths'][1]['d'] if len(d['paths'])>1 else ''
     check('双脚固定秤面 '+str(tt),'438 630' in alltxt or any('L438 630' in x['d'] and 'L482 630' in x['d'] for x in d['paths']))
    if tt in [0,.25,.5,.75,1,1.5,2,2.5,2.75,3,3.5,4]:pictures.append(shot(f'physics-{bid}-{tt:.2f}'))
   for tt in ([.25,.75,2,3.5] if sgn else [.25,.75,1.5,2.25,2.75]):
    h=.1;ds=[snap(bid,map_to(bid,tt+z)) for z in [-h,0,h]];ys=[-(q['cabin'][0][1]) /35 if sgn else -q['com'][0][1]/120 for q in ds];vv=(ys[2]-ys[0])/(2*h);aa=(ys[2]-2*ys[1]+ys[0])/h**2;expected=lift(tt,sgn) if sgn else squat(tt)
    check('一阶差分独核v '+str((bid,tt)),close(vv,expected[2],.002),{'actual':vv,'expected':expected[2]});check('二阶差分独核a '+str((bid,tt)),close(aa,expected[3],.01),{'actual':aa,'expected':expected[3]})
  for tt in [-.01,0,.1,.25,.4,.5,.55]:
   d=snap('boundary',map_to('boundary',tt));t=max(0,min(.5,tt));py=d['persons'][0]['origin'][1];fy=d['floor'][0][1]
   check('人地板独立下落 '+str(tt),close(py,380+500*t*t,.002) and close(fy,380+750*t*t,.002),{'person':py,'floor':fy,'t':t})
   vs={z['id']:z for z in d['vectors']};check('释放后零支持仍重力 '+str(tt),close(delta(vs['gravity'])[1],100) and close(delta(vs['support'])[1],-100 if tt<0 else 0),vs);check('间隙非负 '+str(tt),fy>=py-.001)
   pictures.append(shot(f'physics-boundary-{tt:.2f}'))
  for tt in [.15,.3,.4]:
   h=.05;ds=[snap('boundary',map_to('boundary',tt+z)) for z in [-h,0,h]]
   for key,ea in [('persons',-10),('floor',-15)]:
    vals=[-(d[key][0]['origin'][1] if key=='persons' else d[key][0][1])/100 for d in ds];acc=(vals[2]-2*vals[1]+vals[0])/h**2;check('独立轨迹差分 '+str((key,tt)),close(acc,ea,.025),{'actual':acc,'expected':ea})
  for bid in LECTURES:
   for t in [.5,T[bid]['dur']/2,T[bid]['dur']-.1]:pictures.append(shot(f'overview-{bid}-{t:.2f}')) if (snap(bid,t) is not None) else None
  for tt in [0,T['free']['marks']['zero']-.1,T['free']['dur']-.1]:
   d=snap('free',tt);vs={z['id']:z for z in d['vectors']};check('free静态零支持与重力 '+str(tt),delta(vs['support'])==[0,0] and close(delta(vs['gravity'])[1],100),vs)
  d=snap('apparent',T['apparent']['dur']-.1);vs={z['id']:z for z in d['vectors']};check('支持压力真实反向等长',delta(vs['support-on-person'])==[0,-100] and delta(vs['pressure-on-scale'])==[0,100],vs);check('压力起点在秤面',close(vs['pressure-on-scale']['start'][1],d['scales'][0]['point'][1]),d)
  sheet(pictures,f'{BROWSER}-physics-and-overview')
  for bid in LECTURES:
   for t in [T[bid]['dur']/2,T[bid]['dur']-.1]:
    direct=snap(bid,t);page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)',bid);page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}',t);stepped=page.evaluate(DOM);check('确定性重播 '+str((bid,t)),direct==stepped);R['replay'].append({'beat':bid,'t':t,'equal':direct==stepped})
  for width,height in [(1280,800),(1920,1080)]:
   page.set_viewport_size({'width':width,'height':height});page.locator('#bRestart').click();frames=[]
   for bid,solutions in [('q1',SOL[:1]),('q2',SOL[1:2]),('final1',SOL[2:])]:
    page.locator('#segs button').nth(list(T).index(bid)).click()
    for sol in solutions:
     page.locator('.prompt').wait_for();page.wait_for_timeout(600);prompt=page.locator('.prompt').inner_text();ans=sol['answer']
     if isinstance(ans,list):
      for i in range(len(ans)):page.locator('input.box').nth(i).fill('999')
      page.get_by_role('button',name=re.compile('^检查')).click()
     else:page.locator('button.opt').nth(0).click()
     page.locator('.fb.no').wait_for();score_wrong=page.evaluate('JSON.parse(JSON.stringify(SCORE))');check('真实错答 '+str((width,sol['id'])),True)
     if isinstance(ans,list):
      for i,a in enumerate(ans):page.locator('input.box').nth(i).fill(a)
      page.get_by_role('button',name=re.compile('^检查')).click()
     else:page.locator('button.opt').nth(ans-1).click()
     page.locator('.fb.ok').wait_for();page.wait_for_timeout(700);check('真实改对首分保留 '+str((width,sol['id'])),page.evaluate('JSON.stringify(SCORE)')==json.dumps(score_wrong,separators=(',',':')))
     geom=page.evaluate("()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,text:e.textContent}};return {stage:box(document.getElementById('stage')),items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(box)}}")
     st=geom['stage'];check('题卡真实边界 '+str((width,sol['id'])),all(not q['width'] or not q['height'] or q['x']>=st['x']-1 and q['right']<=st['right']+1 and q['y']>=st['y']-1 and q['bottom']<=st['bottom']+1 for q in geom['items']),geom)
     frames.append(shot(f'question-{width}-{sol["id"]}'));R['questions'].append({'viewport':[width,height],'id':sol['id'],'prompt':prompt,'answer':ans,'feedback':page.locator('.fb').inner_text(),'score_first_wrong':score_wrong,'score_after_correct':page.evaluate('JSON.parse(JSON.stringify(SCORE))'),'geometry':geom});page.locator('.card .btn.go').click()
   page.wait_for_timeout(700);check('七题完成卡 '+str(width),page.locator('.fin').count()==1 and page.evaluate('Object.keys(SCORE).length===7'));frames.append(shot(f'finish-{width}'));sheet(frames,f'{BROWSER}-questions-sheet-{width}')
   stored=page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))');check('ch19完成进度 '+str(width),19 in stored.get('done',[]),stored)
   links=page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})");check('完成卡目录链接 '+str(width),links['finish']==links['home'],links)
   page.keyboard.press('r');check('完成卡R清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
   page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(0).click();page.locator('.fb.no').wait_for();page.locator('button.opt').nth(1).click();page.locator('#segs button').nth(1).click();page.locator('#segs button').nth(list(T).index('q1')).click();page.locator('button.opt').nth(1).click();check('回访首错保留 '+str(width),page.evaluate("SCORE['c-down-brake'].right===0"));page.locator('#bRestart').click();check('重启清分 '+str(width),page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
  check('零页面资源脚本错',not R['errors'],R['errors']);browser.close()
try:run()
except Exception:R['exception']=traceback.format_exc();print(R['exception'],flush=True)
finally:save()
print(json.dumps({'mode':MODE,'browser':BROWSER,'checks':len(R['checks']),'failures':len(R['failures']),'exception':R.get('exception'),'sha_unchanged':R['sha_unchanged'],'geometry':len(R['geometry']),'layout':len(R['layout']),'questions':len(R['questions']),'replay':len(R['replay']),'playback':len(R['playback']),'sheets':len(R['sheets'])},ensure_ascii=False),flush=True)
