"""Final volume 2/3 delivery audit for the complete 60-lesson course."""
import asyncio, hashlib, json, re
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / 'site/gaozhong-wuli'
BASE = 'http://127.0.0.1:8765/gaozhong-wuli/'
OUT = ROOT / 'books/gaozhong-wuli/review/volume23-final'
COUNT = 60
UNITS = 13

def hashes():
    paths = list(BOOK.rglob('*')) + list((ROOT/'content/gaozhong-wuli').rglob('*'))
    return {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(paths) if p.is_file()}

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {'lessons': COUNT, 'units': UNITS, 'directory': [], 'cover': [], 'navigation': [], 'errors': [], 'missing': [], 'sha_before': hashes()}
    async with async_playwright() as pw:
        for name in ['chromium', 'firefox']:
            browser = await getattr(pw, name).launch()
            page = await browser.new_page(viewport={'width': 1440, 'height': 900})
            page.set_default_timeout(20000)
            page.on('pageerror', lambda e: report['errors'].append({'browser': name, 'message': str(e), 'url': page.url}))
            page.on('response', lambda r: report['missing'].append({'browser': name, 'url': r.url, 'status': r.status}) if r.status >= 400 and not r.url.endswith('favicon.ico') else None)
            for w, h in [(1440, 900), (390, 844)]:
                await page.set_viewport_size({'width': w, 'height': h})
                await page.goto(BASE, wait_until='networkidle')
                await page.evaluate("() => Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(()=>{})))")
                cover = await page.locator('#cover .lede').inner_text()
                assert '共60节已完成' in cover, cover
                await page.screenshot(path=str(OUT / f'cover-{name}-{w}.png'), full_page=True)
                report['cover'].append({'browser': name, 'width': w, 'text': cover})
                await page.locator('#cover a.go').click()
                await page.locator('#ch01').wait_for(state='visible')
                await page.evaluate("() => document.activeViewTransition?.finished.catch(()=>{})")
                await page.evaluate("() => Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(()=>{})))")
                await page.wait_for_function("() => [...document.querySelectorAll('#units a.ch')].every(e => getComputedStyle(e).opacity === '1')")
                row = await page.evaluate('''() => ({
                    cards: [...document.querySelectorAll('#units a.ch')].map(e => ({id:e.id, href:e.getAttribute('href')})),
                    units: document.querySelectorAll('#units .unit').length,
                    width: innerWidth, scroll: document.documentElement.scrollWidth
                })''')
                assert len(row['cards']) == COUNT, row
                assert row['units'] == UNITS, row
                assert row['scroll'] <= row['width'], row
                assert [c['href'] for c in row['cards']] == [f'ch{i:02d}/' for i in range(1, COUNT+1)], row
                await page.screenshot(path=str(OUT / f'directory-{name}-{w}.png'), full_page=True)
                report['directory'].append({'browser': name, 'width': w, **row})
            if name == 'chromium':
                await page.set_viewport_size({'width': 1280, 'height': 800})
                await page.goto(BASE + 'ch01/', wait_until='networkidle')
                for n in range(1, COUNT + 1):
                    await page.wait_for_function("typeof BEATS !== 'undefined' && typeof TIMINGS !== 'undefined'")
                    await page.wait_for_load_state('networkidle')
                    row = await page.evaluate('''() => ({
                        number: CHAPTER.number, title: CHAPTER.title, next: CHAPTER.next || null,
                        ids: BEATS.map(b => b.id), asks: BEATS.filter(b => b.ask).length,
                        timingKeys: Object.keys(TIMINGS)
                    })''')
                    assert row['number'] == n, row
                    assert sorted(row['ids']) == sorted(row['timingKeys']), (n, row)
                    assert row['asks'] == 4, (n, row)
                    if n < COUNT:
                        assert row['next'] == f'../ch{n+1:02d}/', (n, row)
                    else:
                        assert row['next'] is None, row
                    dur = await page.evaluate("() => Object.values(TIMINGS).reduce((s,t)=>s+t.dur,0)")
                    report['navigation'].append({'chapter': n, 'title': row['title'], 'beats': len(row['ids']), 'duration': round(dur, 3), 'next': row['next']})
                    if n < COUNT:
                        await page.goto(BASE + f'ch{n+1:02d}/', wait_until='networkidle')
                durations = [r['duration'] for r in report['navigation'][19:]]
                report['duration_summary_20_60'] = {'min': min(durations), 'max': max(durations), 'avg': round(sum(durations)/len(durations), 3)}
            else:
                for ch in ['ch20/', 'ch60/']:
                    await page.goto(BASE + ch, wait_until='networkidle')
                    assert await page.evaluate("typeof BEATS !== 'undefined'")
                    report['navigation'].append({'browser': 'firefox', 'chapter': ch, 'ok': True})
            await browser.close()
    report['sha_after'] = hashes()
    report['sha_stable'] = report['sha_before'] == report['sha_after']
    assert not report['errors'], report['errors']
    assert not report['missing'], report['missing']
    assert report['sha_stable']
    (OUT/'delivery-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    md = ['# 第二、三册最终交付审计', '', f'- 课程：{COUNT}/60，目录单元：{UNITS}', '- Chromium、Firefox 封面与目录：1440×900、390×844', '- Chromium 全 60 节导航、节拍/音频映射、下一节链：通过', '- Firefox：第 20、60 节实载通过', f"- 第 20—60 节有效成片时长：最短 {report['duration_summary_20_60']['min']:.1f} s，最长 {report['duration_summary_20_60']['max']:.1f} s，平均 {report['duration_summary_20_60']['avg']:.1f} s", '- 页错误、缺失资源：0；审计前后课程与内容 SHA 一致', '- 边界：未做人工逐段听音；Firefox 未全 41 节逐题实答。', '']
    (OUT/'delivery-audit.md').write_text('\n'.join(md))
    print(json.dumps({'directory': report['directory'], 'duration': report['duration_summary_20_60'], 'sha_stable': report['sha_stable']}, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    asyncio.run(main())
