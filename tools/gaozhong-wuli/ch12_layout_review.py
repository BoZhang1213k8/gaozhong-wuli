"""第十二课字幕安全区独立复验；必须显式传入已授权冻结SHA。"""
import argparse
import ast
import difflib
import hashlib
import json
import os
import re
import traceback
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
REVIEW = ROOT / 'books/gaozhong-wuli/review'
INDEX = ROOT / 'site/gaozhong-wuli/ch12/index.html'
OLD = REVIEW / 'ch12-independent-audit.json'
OUT = REVIEW / 'ch12-layout-independent-review.json'
URL = 'http://127.0.0.1:8765/gaozhong-wuli/ch12/'
OLD_SHA = '5ed76e580229e75645e354bbd3ad81dff79a230638bc2c6e35f43b8e28fa2569'
LECTURES = ['intro', 'equivalent', 'experiment', 'parallelogram', 'triangle', 'angle', 'decompose', 'orthogonal', 'slope', 'wrap']
AFFECTED = ['intro', 'experiment', 'parallelogram', 'triangle', 'angle', 'decompose', 'slope']

GEOMETRY = r'''() => {
 const visible=e=>{let opacity=1;for(let a=e;a&&a!==scene.parentElement;a=a.parentElement){const s=getComputedStyle(a);opacity*=+s.opacity;if(s.display==='none'||s.visibility==='hidden'||opacity<.1)return false;}const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
 const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
 const intersect=(a,b)=>({width:Math.min(a.right,b.right)-Math.max(a.x,b.x),height:Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)});
 const c=document.getElementById('caption'),cb=box(c),cv=!c.hidden&&visible(c),p=scene.lastElementChild;
 const texts=[...p.querySelectorAll('text')].filter(visible).map(e=>({text:e.textContent,box:box(e),transform:e.getAttribute('transform'),parentTransform:e.parentElement.getAttribute('transform')}));
 const capOverlaps=cv?texts.map(t=>({...t,intersection:intersect(t.box,cb)})).filter(t=>t.intersection.width>2&&t.intersection.height>2):[];
 const textOverlaps=[];for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const q=intersect(texts[i].box,texts[j].box);if(q.width>2&&q.height>2)textOverlaps.push({a:texts[i],b:texts[j],intersection:q});}
 const shapes=[...p.querySelectorAll('path,line,circle,rect,polygon,polyline')].filter(visible).map(e=>({tag:e.tagName,box:box(e),d:e.getAttribute('d'),stroke:e.getAttribute('stroke'),fill:e.getAttribute('fill')}));
 return {beat:BEATS[P.i].id,t:P.t,playing:P.playing,cc:document.getElementById('bCC').getAttribute('aria-pressed'),caption:c.textContent,captionVisible:cv,captionBox:cb,texts,capOverlaps,textOverlaps,shapes};
}'''


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--sha', required=True, help='team-lead明确授权的新HTML SHA256')
    parser.add_argument('--baseline', type=Path, help='可选旧5ed76e版HTML快照；缺省按已确认十一处坐标逆还原并核SHA')
    args = parser.parse_args()
    for key in list(os.environ):
        if 'proxy' in key.lower():
            os.environ.pop(key)
    os.environ['NO_PROXY'] = '127.0.0.1,localhost'
    old = json.loads(OLD.read_text())
    paths = [ROOT / p for p in old['sha_before']]
    hashes = lambda: {str(p.relative_to(ROOT)): sha(p) for p in paths}
    result = {'auditor': 'composition-layout-reviewer', 'authorized_html_sha': args.sha, 'checks': [], 'failures': [], 'issues': [], 'samples': [], 'questions': [], 'frames': [], 'boundaries': ['仅Chromium；未Firefox、全量性能或MP4', '本轮为字幕/布局/交互复验，非十四段全音频重播或实时听审；旧音频实播结果仅在所有音频及时标SHA不变后继承', '文字与图形bbox候选不能单独等同视觉缺陷；最终另以关键帧截图实看判定']}

    def check(name, ok, detail=None):
        item = {'name': name, 'ok': bool(ok), 'detail': detail}
        result['checks'].append(item)
        if not ok:
            result['failures'].append(item)

    try:
        if sha(INDEX) != args.sha:
            raise RuntimeError('授权新SHA不符，禁止启动浏览器')
        result['sha_before'] = hashes()
        new_source = INDEX.read_text()
        reversals = [
            ("'同一小环，同样保持静止',220,255", "'同一小环，同样保持静止',220,830"),
            ("'G：固定端',210,710", "'G：固定端',210,800"),
            ("'同一点 O → 同方向、同伸长 → 同效果',490,760", "'同一点 O → 同方向、同伸长 → 同效果',170,855"),
            ("'F = √(3² + 4²) = 5 N',230,760", "'F = √(3² + 4²) = 5 N',230,805"),
            ("'F₁ = 3 N',330,705", "'F₁ = 3 N',330,725"),
            ("'首尾相接 → 由最初起点指向最终终点',180,760", "'首尾相接 → 由最初起点指向最终终点',180,830"),
            ("'红虚线：等效合力，非额外作用',190,220", "'红虚线：等效合力，非额外作用',190,835"),
            ("'红：给定力；蓝、绿：替代分力',190,220", "'红：给定力；蓝、绿：替代分力',190,760"),
            ("'先确定方向：向前拉 ＋ 向上提',190,760", "'先确定方向：向前拉 ＋ 向上提',190,835"),
            ("'G∥ = G sin 30° = 5 N',175,250", "'G∥ = G sin 30° = 5 N',175,775"),
            ("'G⊥ = G cos 30° = 5√3 N ≈ 8.66 N',175,310", "'G⊥ = G cos 30° = 5√3 N ≈ 8.66 N',175,835"),
        ]
        old_source = new_source
        for new, previous in reversals:
            if old_source.count(new) != 1:
                raise RuntimeError('逆还原坐标锚点不唯一：' + new)
            old_source = old_source.replace(new, previous, 1)
        restored_sha = hashlib.sha256(old_source.encode()).hexdigest()
        if args.baseline:
            check('原始快照与逆还原逐字一致', args.baseline.read_text() == old_source and sha(args.baseline) == OLD_SHA)
        result['source_diff'] = list(difflib.unified_diff(old_source.splitlines(), new_source.splitlines(), fromfile='逆还原且SHA验证旧5ed76e版', tofile='本轮冻结版', lineterm=''))
        check('逐项十一处纯字坐标逆还原精确恢复旧SHA', restored_sha == OLD_SHA, {'restored_sha': restored_sha, 'changes': reversals, 'method': '未持有原始旧HTML快照；按教案61行逐项逆还原，仅替换已人工核读的文本坐标，SHA必须精确恢复旧冻结版；不是泛化正则盲判'})
        unchanged = {p: h == result['sha_before'][p] for p, h in old['sha_before'].items() if not p.endswith('/index.html')}
        check('旁白时标词缓存及14个MP3全SHA继承', all(unchanged.values()), unchanged)
        result['inherited_previous_review'] = {'file': str(OLD.relative_to(ROOT)), 'old_html_sha': OLD_SHA, 'previous_assertions': len(old['checks']), 'previous_pass': sum(c['ok'] for c in old['checks']), 'previous_fail': len(old['failures']), 'audio_playback_inherited': all(unchanged.values()), 'previous_full_playback_beats': [b['beat'] for b in old['playback']], 'note': '仅明确继承未变化内容；旧14处CC失败必须本轮逐一重测关闭'}
        if not all(c['ok'] for c in result['checks']):
            raise RuntimeError('静态冻结或最小改动约束失败，等待协调人处理')
        ts = (ROOT / 'site/gaozhong-wuli/ch12/audio/zh/timings.js').read_text()
        timings = json.loads(ts[ts.index('{'):ts.rindex('}') + 1])
        tree = ast.parse((ROOT / 'tools/gaozhong-wuli/ch12_composition_audit.py').read_text())
        vector_dom = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'DOM' for t in n.targets))
        solutions = old['independent_solutions']
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            page = browser.new_page(viewport={'width': 1280, 'height': 800})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.type + ':' + m.text) if m.type in ('warning', 'error') else None)
            page.goto(URL)
            page.locator('#cover').click()
            page.evaluate('setPlaying(false)')
            page.evaluate('setCaptions(true)')
            page.evaluate('document.fonts.ready')

            def expected(beat, t):
                text = ''
                cues = timings[beat]['cues']
                for k, cue in enumerate(cues):
                    if cue[0] > t + .05:
                        break
                    end = cue[2] if len(cue) > 2 else timings[beat]['dur'] + 1 if k == len(cues) - 1 else None
                    text = '' if end is not None and t > end else cue[1]
                return text

            def live_sample(beat, t):
                page.evaluate('id=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false)}', beat)
                page.wait_for_function('!P.audio||P.audio.readyState>=2')
                page.evaluate('t=>{P.t=t;evalTo(t);if(P.audio)P.audio.currentTime=t;setCaptions(true);setPlaying(true)}', t)
                page.wait_for_function('([id,caption])=>BEATS[P.i].id===id&&P.playing&&document.getElementById("bCC").getAttribute("aria-pressed")==="true"&&document.getElementById("caption").textContent===caption', arg=[beat, expected(beat, t)])
                page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                data = page.evaluate(GEOMETRY)
                check(f'CC已真正更新 {width} {beat} {t:.3f}', data['playing'] and data['cc'] == 'true' and data['caption'] == expected(beat, data['t']), {'actual_t': data['t'], 'caption': data['caption']})
                check(f'CC真实可见 {width} {beat} {t:.3f}', data['captionVisible'] and bool(data['caption']))
                check(f'CC安全区 {width} {beat} {t:.3f}', not data['capOverlaps'], data['capOverlaps'])
                check(f'相邻可见文字不叠压 {width} {beat} {t:.3f}', not data['textOverlaps'], data['textOverlaps'])
                filename = REVIEW / f'ch12-layout-{width}-{beat}-{t:.3f}.png'
                page.screenshot(path=str(filename))
                data['requested_t'] = t
                data['viewport'] = [width, height]
                data['screenshot'] = str(filename.relative_to(ROOT))
                result['samples'].append(data)
                result['frames'].append(data['screenshot'])
                page.evaluate('setPlaying(false)')

            def card_geometry(label):
                data = page.evaluate('''()=>{const c=document.querySelector('.card'),s=document.getElementById('stage').getBoundingClientRect();return {prompt:c.querySelector('.prompt')?.textContent,stage:{x:s.x,y:s.y,right:s.right,bottom:s.bottom},items:[...c.querySelectorAll('.prompt,.fb,.box,.opts,.acts')].filter(e=>!e.hidden).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}})}}''')
                s = data['stage']
                check('题卡边界 ' + label, all(i['width'] <= 0 or i['height'] <= 0 or i['x'] >= s['x'] - 1 and i['right'] <= s['right'] + 1 and i['y'] >= s['y'] - 1 and i['bottom'] <= s['bottom'] + 1 for i in data['items']), data)
                return data

            for width, height in [(1280, 800), (1920, 1080)]:
                page.set_viewport_size({'width': width, 'height': height})
                for beat in LECTURES:
                    tm = timings[beat]
                    times = {round(min(tm['dur'] - .15, cue[0] + .5), 4) for cue in tm['cues']}
                    times.update(round(min(tm['dur'] - .15, at + .8), 4) for at in tm['marks'].values())
                    times.add(round(tm['dur'] - .2, 4))
                    extra = {'triangle': [('move', 1), ('move', 2)], 'angle': [('turn', 2.5), ('turn', 5), ('turn', 10 * 2 / 3), ('turn', 10 * 5 / 6), ('turn', 10)], 'decompose': [('go', 1.75), ('go', 3.5), ('go', 5.25), ('go', 7), ('effect', 5)]}
                    times.update(round(tm['marks'][mark] + dt, 4) for mark, dt in extra.get(beat, []))
                    for t in sorted(times):
                        live_sample(beat, t)
                page.locator('#bRestart').click()
                for beat, answers in [('q1', solutions[:1]), ('q2', solutions[1:2]), ('final1', solutions[2:])]:
                    page.locator('#segs button').nth(list(timings).index(beat)).click()
                    for solution in answers:
                        label = f'{width}-{solution["id"]}'
                        before = card_geometry(label + '作答前')
                        if isinstance(solution['answer'], list):
                            for i, value in enumerate(solution['answer']):
                                page.locator('input.box').nth(i).fill(value)
                            page.get_by_role('button', name=re.compile('^检查')).click()
                        else:
                            page.locator('button.opt').nth(1).click()
                        page.locator('.fb.ok').wait_for()
                        check('真实正确反馈 ' + label, page.locator('.fb.ok').count() == 1)
                        after = card_geometry(label + '作答后')
                        filename = REVIEW / f'ch12-layout-question-{label}.png'
                        page.screenshot(path=str(filename))
                        result['questions'].append({'label': label, 'solution': solution, 'prompt': before['prompt'], 'geometry': after, 'score': page.evaluate('JSON.parse(JSON.stringify(SCORE))'), 'feedback': page.locator('.fb').inner_text(), 'screenshot': str(filename.relative_to(ROOT))})
                        page.locator('.card .btn.go').click()
                check('双尺寸七题首次全对 ' + str(width), page.locator('.fin').count() == 1 and page.evaluate('Object.keys(SCORE).length===7&&Object.values(SCORE).every(v=>v.right===v.total)'), page.evaluate('JSON.parse(JSON.stringify(SCORE))'))
                page.locator('#bRestart').click()
                page.locator('#segs button').nth(list(timings).index('q1')).click()
                page.locator('input.box').fill('7')
                page.keyboard.press('Enter')
                check('首次错答记录 ' + str(width), page.evaluate("SCORE['c-perpendicular'].right===0"))
                page.locator('input.box').fill('5')
                page.keyboard.press('Enter')
                check('改正不洗分 ' + str(width), page.evaluate("SCORE['c-perpendicular'].right===0") and page.locator('.fb.ok').count() == 1)
                page.locator('#segs button').nth(1).click()
                page.locator('#segs button').nth(list(timings).index('q1')).click()
                page.locator('input.box').fill('5')
                page.keyboard.press('Enter')
                check('回访不洗分 ' + str(width), page.evaluate("SCORE['c-perpendicular'].right===0"))
                page.locator('#bRestart').click()
                check('重启清分 ' + str(width), page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
                page.locator('#segs button').nth(list(timings).index('finish')).click()
                page.locator('.fin button').click()
                check('完成卡重播清分 ' + str(width), page.evaluate('P.i===0&&Object.keys(SCORE).length===0'))
                for beat, mark, delta in [('experiment', 'two', 1), ('experiment', 'one', 1), ('triangle', 'move', 1), ('angle', 'turn', 5), ('angle', 'turn', 10), ('decompose', 'go', 3.5), ('orthogonal', 'part', 1), ('slope', 'part', 1)]:
                    t = timings[beat]['marks'][mark] + delta
                    page.evaluate('([id,t])=>{setPlaying(false);seek(BEATS.findIndex(b=>b.id===id),false);P.t=t;evalTo(t)}', [beat, t])
                    direct = page.evaluate(vector_dom)
                    page.evaluate('id=>seek(BEATS.findIndex(b=>b.id===id),false)', beat)
                    page.evaluate('t=>{for(let s=.05;s<t;s+=.05){P.t=s;evalTo(s)}P.t=t;evalTo(t)}', t)
                    stepped = page.evaluate(vector_dom)
                    check(f'seek步进重播一致 {width} {beat} {t:.3f}', direct == stepped, {'direct': direct, 'stepped': stepped})
                    vs = {color: [v for v in direct['vectors'] if v['visible'] and v['color'] == color] for color in ['#2f6fd0', '#1f8a5f', '#c8402f']}
                    near = lambda a, b: all(abs(x-y) < .04 for x, y in zip(a, b))
                    if beat in ['decompose', 'orthogonal', 'slope']:
                        a, b, r = [vs[c][0] for c in ['#2f6fd0', '#1f8a5f', '#c8402f']]
                        check(f'当前真实箭头矢量和 {width} {beat}', near([a['delta'][i] + b['delta'][i] for i in [0, 1]], r['delta']), [a, b, r])
                    if beat == 'triangle':
                        a, b = vs['#2f6fd0'][0], vs['#1f8a5f'][0]
                        check('当前三角形平移不旋转缩放 ' + str(width), near(a['delta'], [180, 0]) and near(b['delta'], [0, -240]), [a, b])
                    if beat == 'slope':
                        check('当前斜面分量实际方向长度 ' + str(width), near(a['delta'], [-103.923, 60]) and near(b['delta'], [103.923, 180]) and near(r['delta'], [0, 240]), [a, b, r])
                    if beat == 'experiment':
                        active = [s for s in direct['states'] if s['visible']]
                        check(f'当前实验单双力互斥 {width} {t:.3f}', len(active) == 1 and len(active[0]['gauges']) == (2 if mark == 'two' else 1), active)
                    if beat == 'angle':
                        check(f'当前夹角两力恒长 {width} {t:.3f}', all(abs(sum(v['delta'][i]**2 for i in [0, 1]) - 180**2) < .1 for c in ['#2f6fd0', '#1f8a5f'] for v in vs[c]), direct['vectors'])
                        if delta == 10:
                            check('当前180度无非零合力箭头 ' + str(width), not vs['#c8402f'], direct['vectors'])
            check('浏览器错误与警告为空', not errors, errors)
            browser.close()
        result['status'] = '自动复验完成，待关键帧独立实看后定稿'
    except Exception:
        result['exception'] = traceback.format_exc()
        result['status'] = '审计中断，不得当作完整终验'
    finally:
        result['sha_after'] = hashes()
        result['sha_unchanged'] = result.get('sha_before') == result['sha_after']
        result['final_verdict'] = None
        OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({'report': str(OUT), 'checks': len(result['checks']), 'failures': len(result['failures']), 'samples': len(result['samples']), 'status': result['status'], 'exception': result.get('exception')}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
