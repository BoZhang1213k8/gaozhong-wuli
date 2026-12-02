"""第十七课修订冻结版独立终验：只写自有证据，不修改课程。"""
import ast
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import time
import traceback
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch17-independent'
CORE = {
    'site/gaozhong-wuli/ch17/index.html': 'b1faea264247f7eb0f4ba8f5cda5c0c6ec7d477e90f0b2173f847d446ad645d9',
    'site/gaozhong-wuli/ch17/audio/zh/timings.js': 'eb133ce0b9e51d4973a866560209c73cd09c9db5f22fb9778312a8f4a5fed6db',
    'content/gaozhong-wuli/ch17/narration.zh.json': 'f5add71928f81f4e53e1a88da35cf4d338212e95a1c3c43c3b339a0ab4e5f05e',
}
for key in list(os.environ):
    if 'proxy' in key.lower():
        os.environ.pop(key)
os.environ['NO_PROXY'] = '127.0.0.1,localhost'
F = json.loads((ROOT / 'books/gaozhong-wuli/review/ch17/freeze.json').read_text())
PROTECTED = {**F['course_sha256'], **F['protected_sha256'], **F['evidence_sha256']}
def hashes():
    return {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in PROTECTED}
MODE = 'audio' if '--audio' in sys.argv else 'audit'
R = {'auditor': 'units-reviewer', 'mode': MODE, 'authorized_core': CORE, 'sha_before': hashes(), 'checks': [], 'failures': [], 'geometry': [], 'layout': [], 'questions': [], 'replay': [], 'playback': [], 'sheets': [], 'independence': '教材基线先独立形成；之后曾收到制作侧未冻结提示，不采纳为证据或预设答案；本轮由实际题干独推并实际测量。'}
def check(name, ok, detail=None):
    item = {'name': name, 'ok': bool(ok), 'detail': detail}
    R['checks'].append(item)
    if not ok:
        R['failures'].append(item)
        raise AssertionError(name + '：' + str(detail))
def save():
    R['sha_after'] = hashes()
    R['sha_unchanged'] = R['sha_before'] == R['sha_after'] == PROTECTED
    R['status'] = '自动运行结束，须人工审图与合并结论' if 'exception' not in R else '运行中断，须先甄别课程问题或自有脚本误报'
    (OUT / (MODE + '.json')).write_text(json.dumps(R, ensure_ascii=False, indent=2))

def assigned(path, name):
    return next(ast.literal_eval(n.value) for n in ast.parse((ROOT / path).read_text()).body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in n.targets))
LAYOUT = assigned('tools/gaozhong-wuli/ch12_layout_review.py', 'GEOMETRY')
DOM = r'''()=>{const p=scene.lastElementChild,inv=document.getElementById('stage').getCTM().inverse();const pt=(e,x,y)=>{const z=new DOMPoint(x,y).matrixTransform(e.getCTM()).matrixTransform(inv);return [z.x,z.y]};const vis=e=>{let o=1;for(let a=e;a&&a!==scene.parentElement;a=a.parentElement){let s=getComputedStyle(a);o*=+s.opacity;if(s.display==='none'||s.visibility==='hidden'||o<.1)return false;}return true};const block=p.querySelector('[data-block]');return {texts:[...p.querySelectorAll('text')].filter(vis).map(e=>e.textContent),block:block?pt(block,0,0):null,blockBottom:block?pt(block,0,0)[1]:null,rod:[...p.querySelectorAll('[data-rod]')].map(e=>({left:pt(e,+e.getAttribute('x'),+e.getAttribute('y')),right:pt(e,+e.getAttribute('x')+ +e.getAttribute('width'),+e.getAttribute('y'))})),paths:[...p.querySelectorAll('path')].filter(vis).map(e=>({d:e.getAttribute('d'),transform:e.getAttribute('transform')})),states:[...p.querySelectorAll('[data-state-text]')].map(e=>({id:e.getAttribute('data-state-text'),text:e.textContent})),rects:[...p.querySelectorAll('rect')].filter(vis).map(e=>({x:+e.getAttribute('x'),y:+e.getAttribute('y'),width:+e.getAttribute('width'),height:+e.getAttribute('height')}))}}'''
raw = (ROOT / 'site/gaozhong-wuli/ch17/audio/zh/timings.js').read_text()
T = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
N = json.loads((ROOT / 'content/gaozhong-wuli/ch17/narration.zh.json').read_text())['beats']
W = json.loads((ROOT / 'content/gaozhong-wuli/ch17/narration.zh.timings.json').read_text())
LECTURES = [b for b in T if b not in ['q1', 'q2', 'final1', 'finish']]
SOL = [
    {'id': 'c-basic', 'answer': 2, 'derivation': '力学SI基本量为长度质量时间；对应m kg s。g不是SI基本单位，N是导出单位。'},
    {'id': 'c-check', 'answer': 2, 'derivation': '单位一致仅必要条件，不能确定无量纲系数及适用条件。'},
    {'id': 'p-1', 'answer': ['0.8', '2'], 'derivation': '800/1000=0.8 kg；水平合力1.6 N；a=1.6/0.8=2 m/s²。'},
    {'id': 'p-2', 'answer': ['3000', '25'], 'derivation': '1.5×1000=1500 kg；36/3.6=10 m/s；沿初速取正，a=(0−10)/5=−2 m/s²；f=1500×2=3000 N；首次停车x=(10+0)×5/2=25 m。'},
    {'id': 'p-3', 'answer': 3, 'derivation': '(kg·m/s²)/kg=m/s²。'},
    {'id': 'p-4', 'answer': 2, 'derivation': '1/2无单位，kg×(m/s)²=kg·m²/s²。'},
    {'id': 'p-5', 'answer': 2, 'derivation': '两式均长度量纲；由零初速匀加速规律x=at²/2，而非单位检验决定系数。'},
]
R['independent_solutions'] = SOL

def sheet(paths, name):
    for j in range(0, len(paths), 6):
        chunk = paths[j:j + 6]
        canvas = Image.new('RGB', (1600, 530 * math.ceil(len(chunk) / 2)), '#eeeeee')
        draw = ImageDraw.Draw(canvas)
        for i, p in enumerate(chunk):
            im = Image.open(p).convert('RGB')
            im.thumbnail((800, 500))
            x, y = i % 2 * 800, i // 2 * 530
            canvas.paste(im, (x, y + 28))
            draw.text((x + 4, y + 4), p.stem, fill='black')
        dest = OUT / f'{name}-{j // 6 + 1}.jpg'
        canvas.save(dest, quality=94)
        R['sheets'].append(str(dest.relative_to(ROOT)))

def clean(s):
    return re.sub(r'[\s，。；：、！？,.!?;:（）()“”\[\]]', '', s)

def run():
    check('307冻结课程保护证据逐文件SHA', R['sha_before'] == PROTECTED, {'course': len(F['course_sha256']), 'protected': len(F['protected_sha256']), 'evidence': len(F['evidence_sha256'])})
    check('main三核心直接授权', all(R['sha_before'][p] == h for p, h in CORE.items()))
    check('实际节拍与讲授结构', len(T) == 15 and len(LECTURES) == 11, list(T))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1280, 'height': 800})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.type + ':' + m.text) if m.type in ('error', 'warning') else None)
        page.on('response', lambda r: errors.append(str(r.status) + ' ' + r.url) if r.status >= 400 else None)
        page.goto('http://127.0.0.1:8765/gaozhong-wuli/ch17/')
        page.locator('#cover').click()
        page.evaluate('setPlaying(false);setCaptions(true)')
        page.evaluate('document.fonts.ready')
        def snap(b, t):
            page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}', [b, t])
            d = page.evaluate(DOM)
            R['geometry'].append({'beat': b, 't': t, 'dom': d})
            return d
        if MODE == 'audio':
            page.evaluate('setSpeed(1.5)')
            for i, b in enumerate(T):
                dec = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(ROOT / f'site/gaozhong-wuli/ch17/audio/zh/{b}.mp3'), '-f', 'null', '-'], capture_output=True)
                check('MP3完整解码 ' + b, dec.returncode == 0 and not dec.stderr, dec.stderr.decode())
                page.locator('#segs button').nth(i).focus()
                page.keyboard.press('Enter')
                start = time.monotonic()
                samples = []
                while time.monotonic() - start < T[b]['dur'] + 8:
                    s = page.evaluate("()=>({id:BEATS[P.i].id,t:P.t,waiting:P.waiting,playing:P.playing,afail:P.afail,audio:P.audio?{t:P.audio.currentTime,dur:P.audio.duration,paused:P.audio.paused,ended:P.audio.ended,error:P.audio.error?.code||null}:null,caption:document.getElementById('caption').textContent})")
                    samples.append(s)
                    if s['id'] != b or s['waiting']:
                        break
                    page.wait_for_timeout(55)
                active = [s for s in samples if s['id'] == b and s['audio']]
                first = active[0] if active else None
                maximum = max((s['audio']['t'] for s in active), default=0)
                check('从零真实完整媒体播放 ' + b, first and first['audio']['t'] < .3 and maximum >= T[b]['dur'] - .12 and not any(s['afail'] or s['audio']['error'] for s in active), {'first': first, 'max': maximum, 'dur': T[b]['dur']})
                check('实际音画时钟 ' + b, all(abs(s['t'] - s['audio']['t']) < .65 for s in active if s['audio']['t'] > .15 and not s['audio']['ended']))
                check('播放中实际字幕 ' + b, all(s['caption'] == ('' if b not in LECTURES else next((c[1] for c in reversed(T[b]['cues']) if c[0] <= s['t'] + .03), '')) for s in active if s['audio']['t'] > .15 and all(abs(s['t'] - c[0]) > .12 for c in T[b]['cues'])))
                R['playback'].append({'beat': b, 'wall_seconds': time.monotonic() - start, 'samples': samples})
                save()
            check('音频浏览器错警HTTP', not errors, errors)
            browser.close()
            return
        for b, n in N.items():
            plain = re.sub(r'\[\[.*?\]\]', '', n)
            check('旁白cue词级缓存一致 ' + b, clean(plain) == clean(''.join(c[1] for c in T[b]['cues'])) == clean(''.join(w[1] for w in W[b]['words'])))
            duration = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', str(ROOT / f'site/gaozhong-wuli/ch17/audio/zh/{b}.mp3')]))
            check('实际媒体时长 ' + b, abs(duration - T[b]['dur']) < .08)
            for mark in re.findall(r'\[\[(.*?)\]\]', n):
                check('mark独立词起点 ' + b + '/' + mark, min(abs(w[0] - T[b]['marks'][mark]) for w in W[b]['words']) < .002)
        frames = []
        for b, mark, old, new in [('intro', 'swap', '120 cm', '1.20 m'), ('convert', 'convert', 'm = 600 g', 'm = 600 g = 0.600 kg')]:
            t0 = T[b]['marks'][mark]
            for dt in [-.2, -.002, 0, .002, .2, 1, 2]:
                d = snap(b, t0 + dt)
                check('原子换算实际字符 ' + str((b, dt)), d['states'][0]['text'] == (new if dt >= .002 else old), d['states'])
                if b == 'intro':
                    check('同杆两端及长度不变 ' + str(dt), d['rod'] == [{'left': [250, 405], 'right': [970, 405]}], d['rod'])
                path = OUT / f'science-{b}-{dt:.3f}.png'
                page.screenshot(path=str(path))
                frames.append(path)
        go = T['motion']['marks']['go']
        span = max(1, T['motion']['dur'] - go - .4)
        def physical(t):
            return snap('motion', go + span * t / 4)
        for t in [-.05, 0, .25, 1, 2, 3, 3.75, 4, 4.1]:
            d = physical(t)
            tt = max(0, min(4, t))
            x, v = 1.5 * tt * tt, 3 * tt
            check('运动真实CTM及接地 ' + str(t), abs(d['block'][0] - (280 + 30 * x)) < .0002 and abs(d['blockBottom'] - 500) < .0002, d['block'])
            check('实际时间速度位移读数 ' + str(t), f't = {tt:.2f} s；v = {v:.2f} m/s；x = {x:.2f} m' in d['texts'], d['texts'])
            check('初态慢放末态语义 ' + str(t), any(('初态定格' if t <= 0 else '末态定格' if t >= 4 else '有限过程慢放') in s for s in d['texts']))
            path = OUT / f'science-motion-{t:.2f}.png'
            page.screenshot(path=str(path))
            frames.append(path)
        for t in [.3, 1, 2, 3, 3.7]:
            h = .1
            xs = [physical(t + z)['block'][0] for z in [-h, 0, h]]
            velocity = (xs[2] - xs[0]) / (2 * h) / 30
            acceleration = (xs[2] - 2 * xs[1] + xs[0]) / h ** 2 / 30
            check('独立CTM位置一阶差分 ' + str(t), abs(velocity - 3 * t) < .001, {'actual': velocity, 'expected': 3 * t})
            check('独立CTM位置二阶差分 ' + str(t), abs(acceleration - 3) < .002, {'actual': acceleration, 'expected': 3})
        sheet(frames, 'science')
        for b in LECTURES:
            for t in [T[b]['dur'] / 2, T[b]['dur'] - .1]:
                direct = snap(b, t)
                page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)', b)
                page.evaluate('t=>{for(let x=.05;x<t;x+=.05){P.t=x;evalTo(x)}P.t=t;evalTo(t)}', t)
                stepped = page.evaluate(DOM)
                check('真实DOM seek重建与步进重播 ' + str((b, t)), direct == stepped)
                R['replay'].append({'beat': b, 't': t, 'equal': direct == stepped})
        for width, height in [(1280, 800), (1920, 1080)]:
            page.set_viewport_size({'width': width, 'height': height})
            for b in LECTURES:
                times = {.7, T[b]['dur'] / 2, T[b]['dur'] - .1}
                times.update(min(T[b]['dur'] - .1, c[0] + .5) for c in T[b]['cues'])
                for mark in T[b]['marks'].values():
                    times.update([max(.05, mark - .03), mark + .002, mark + .3])
                if b == 'motion':
                    times.update(go + span * f for f in [0, .25, .5, .75, 1])
                frames = []
                for t in sorted(times):
                    snap(b, t)
                    page.wait_for_function('P.audio&&P.audio.readyState>=2')
                    page.evaluate('t=>{P.audio.currentTime=Math.min(t,P.audio.duration-.02);P.t=t;evalTo(t);setCaptions(true);setPlaying(true)}', t)
                    page.wait_for_timeout(150)
                    d = page.evaluate(LAYOUT)
                    d['viewport'] = [width, height]
                    d['requested_t'] = t
                    R['layout'].append(d)
                    expected = next((c[1] for c in reversed(T[b]['cues']) if c[0] <= d['t'] + .02), '')
                    check('真实playing CC与字幕 ' + str((width, b, t)), d['playing'] and d['cc'] == 'true' and d['captionVisible'] and d['caption'] == expected)
                    check('实际字幕不遮讲授文本 ' + str((width, b, t)), not d['capOverlaps'], d['capOverlaps'])
                    check('实际文字不相互重叠 ' + str((width, b, t)), not d['textOverlaps'], d['textOverlaps'])
                    path = OUT / f'cc-{width}-{b}-{t:.3f}.png'
                    page.screenshot(path=str(path))
                    frames.append(path)
                    page.evaluate('setPlaying(false)')
                # 每拍保存三个关键帧到人工审图拼图；所有原始帧仍保留。
                picks = [frames[0], frames[len(frames) // 2], frames[-1]]
                sheet(picks, f'cc-sheet-{width}-{b}')
            page.locator('#bRestart').click()
            frames = []
            for b, solutions in [('q1', SOL[:1]), ('q2', SOL[1:2]), ('final1', SOL[2:])]:
                page.locator('#segs button').nth(list(T).index(b)).click()
                for sol in solutions:
                    prompt = page.locator('.prompt').inner_text()
                    answer = sol['answer']
                    if isinstance(answer, list):
                        for i, a in enumerate(answer):
                            page.locator('input.box').nth(i).fill(a)
                        page.get_by_role('button', name=re.compile('^检查')).click()
                    else:
                        page.locator('button.opt').nth(answer - 1).click()
                    try:
                        page.locator('.fb.ok').wait_for(timeout=3000)
                    except Exception:
                        R['pending_question'] = {'expected': sol, 'prompt_before': prompt, 'prompt_now': page.locator('.prompt').inner_text(), 'feedback': page.locator('.fb').inner_text(), 'inputs': page.locator('input.box').evaluate_all('(es)=>es.map(e=>({value:e.value,disabled:e.disabled}))')}
                        page.screenshot(path=str(OUT / 'question-transition-diagnostic.png'))
                        raise
                    # 等入场与反馈动画结束再取人工审图证据，避免淡入首帧被误当作课程缺陷。
                    page.wait_for_timeout(700)
                    check('真实正确提交 ' + str(width) + sol['id'], True)
                    geom = page.evaluate("()=>{let s=document.getElementById('stage').getBoundingClientRect();let box=e=>{let b=e.getBoundingClientRect();return {text:e.textContent,x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};return {stage:box(document.getElementById('stage')),items:[...document.querySelector('.card').querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(box)}}")
                    stage = geom['stage']
                    check('题卡反馈真实边界 ' + str(width) + sol['id'], all(not a['width'] or not a['height'] or a['x'] >= stage['x'] - 1 and a['right'] <= stage['right'] + 1 and a['y'] >= stage['y'] - 1 and a['bottom'] <= stage['bottom'] + 1 for a in geom['items']), geom)
                    path = OUT / f'question-{width}-{sol["id"]}.png'
                    page.screenshot(path=str(path))
                    frames.append(path)
                    R['questions'].append({'viewport': [width, height], 'prompt': prompt, 'solution': sol, 'feedback': page.locator('.fb').inner_text(), 'score': page.evaluate('JSON.parse(JSON.stringify(SCORE))'), 'geometry': geom})
                    page.locator('.card .btn.go').click()
            page.wait_for_timeout(650)
            check('七题完成统计 ' + str(width), page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)') and page.locator('.fin').count() == 1)
            path = OUT / f'finish-{width}.png'
            page.screenshot(path=str(path))
            frames.append(path)
            sheet(frames, f'questions-sheet-{width}')
            stored = page.evaluate('JSON.parse(localStorage.getItem(BOOK_PROGRESS_KEY))')
            check('进度实际写17 ' + str(width), 17 in stored.get('done', []), stored)
            links = page.evaluate("()=>({finish:document.querySelector('.fin a').href,home:document.getElementById('bHome').href})")
            check('完成卡与回目录导航 ' + str(width), links['finish'] == links['home'], links)
            page.keyboard.press('r')
            check('完成卡R重播清分 ' + str(width), page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            page.locator('#segs button').nth(list(T).index('q1')).click()
            page.locator('button.opt').nth(0).click()
            check('首错记录 ' + str(width), page.evaluate("SCORE['c-basic'].right===0"))
            page.locator('button.opt').nth(1).click()
            check('改对不洗分 ' + str(width), page.evaluate("SCORE['c-basic'].right===0") and page.locator('.fb.ok').count() == 1)
            page.locator('#segs button').nth(1).click()
            page.locator('#segs button').nth(list(T).index('q1')).click()
            page.locator('button.opt').nth(1).click()
            check('回访保留首错 ' + str(width), page.evaluate("SCORE['c-basic'].right===0"))
            page.locator('#bRestart').click()
            check('重启清分 ' + str(width), page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
            page.locator('#segs button').nth(list(T).index('finish')).click()
            page.wait_for_timeout(650)
            page.locator('.fin button').click()
            check('完成卡按钮重播清分 ' + str(width), page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
        check('浏览器错警HTTP', not errors, errors)
        browser.close()

try:
    run()
except Exception:
    R['exception'] = traceback.format_exc()
    print(R['exception'], flush=True)
finally:
    save()
print(json.dumps({'mode': MODE, 'checks': len(R['checks']), 'failures': len(R['failures']), 'exception': R.get('exception'), 'sha_unchanged': R['sha_unchanged'], 'geometry': len(R['geometry']), 'layout': len(R['layout']), 'questions': len(R['questions']), 'replay': len(R['replay']), 'playback': len(R['playback']), 'sheets': len(R['sheets'])}, ensure_ascii=False), flush=True)
