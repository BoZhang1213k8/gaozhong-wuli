"""Verify the registered local course, directory layout, and real navigation."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 19
OUT = ROOT / 'books/gaozhong-wuli/review/volume1-final' / ('registered%d' % COUNT)
BASE = 'http://127.0.0.1:8765/gaozhong-wuli/'


def hashes():
    paths = list((ROOT / 'site/gaozhong-wuli').rglob('*'))
    paths += list((ROOT / 'content/gaozhong-wuli').rglob('*'))
    return {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(paths) if p.is_file()}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {'registered_lessons': COUNT, 'sha_before': hashes(), 'directory': [],
              'cover': [], 'navigation': [], 'runtime_inventory': [], 'errors': [], 'missing': [], 'transition_notifications': []}
    try:
        async with async_playwright() as pw:
            for name in ['chromium', 'firefox']:
                browser = await getattr(pw, name).launch()
                page = await browser.new_page()
                page.on('pageerror', lambda e: report['transition_notifications' if str(e) == 'Transition was skipped' else 'errors'].append({'message': str(e), 'url': page.url, 'stack': e.stack}))
                page.on('response', lambda r: report['missing'].append(r.url)
                        if r.status >= 400 and not r.url.endswith('favicon.ico') else None)
                for w, h in [(1440, 900), (390, 844)]:
                    await page.set_viewport_size({'width': w, 'height': h})
                    await page.goto(BASE, wait_until='networkidle')
                    await page.evaluate("() => Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations !== Infinity).map(a=>a.finished.catch(()=>{})))")
                    cover = await page.locator('#cover .lede').inner_text()
                    if COUNT == 19:
                        assert '必修一19节已完成' in cover and '必修二、三待制作' in cover, cover
                    await page.screenshot(path=str(OUT / ('cover-%s-%d.png' % (name, w))), full_page=True)
                    report['cover'].append({'browser': name, 'width': w, 'text': cover})
                    await page.locator('#cover a.go').click()
                    await page.locator('#ch01').wait_for(state='visible')
                    await page.evaluate("() => document.activeViewTransition?.finished.catch(()=>{})")
                    await page.evaluate("() => Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations !== Infinity).map(a=>a.finished.catch(()=>{})))")
                    await page.wait_for_function("() => [...document.querySelectorAll('#units a.ch')].every(e=>getComputedStyle(e).opacity==='1')")
                    row = await page.evaluate('''() => ({
                        cards: [...document.querySelectorAll('#units a.ch')].map(e=>({id:e.id,href:e.getAttribute('href')})),
                        units:document.querySelectorAll('#units .unit').length,
                        width:innerWidth,scroll:document.documentElement.scrollWidth,
                        meta:document.getElementById('meta').textContent
                    })''')
                    assert len(row['cards']) == COUNT and row['units'] == 4, row
                    assert row['scroll'] <= row['width'], row
                    assert [r['href'] for r in row['cards']] == ['ch%02d/' % n for n in range(1, COUNT + 1)]
                    await page.screenshot(path=str(OUT / ('directory-%s-%d.png' % (name, w))), full_page=True)
                    report['directory'].append({'browser': name, **row})
                await page.set_viewport_size({'width': 1280, 'height': 800})
                await page.locator('#ch01').click()
                await page.wait_for_url(BASE + 'ch01/')
                for n in range(1, COUNT + 1):
                    await page.wait_for_function("typeof BEATS !== 'undefined' && typeof P !== 'undefined'")
                    await page.wait_for_load_state('networkidle')
                    await page.evaluate("() => Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations !== Infinity).map(a=>a.finished.catch(()=>{})))")
                    row = await page.evaluate('''() => ({number:CHAPTER.number,title:CHAPTER.title,
                        next:CHAPTER.next||null,beats:BEATS.map(b=>({id:b.id,ask:!!b.ask})),timings:Object.keys(TIMINGS)})''')
                    assert row['number'] == n, row
                    assert sorted(row['timings']) == sorted(b['id'] for b in row['beats']), row
                    narration = json.loads((ROOT / ('content/gaozhong-wuli/ch%02d/narration.zh.json' % n)).read_text())
                    assert sorted(narration['beats']) == sorted(row['timings'])
                    for beat in row['timings']:
                        mp3 = ROOT / ('site/gaozhong-wuli/ch%02d/audio/zh/%s.mp3' % (n, beat))
                        assert mp3.is_file() and mp3.stat().st_size > 0, str(mp3)
                    report['runtime_inventory'].append({'browser': name, **row})
                    await page.evaluate("() => {hideCover();seek(BEATS.findIndex(b=>b.id==='finish'),false);setPlaying(false);}")
                    await page.locator('.card.fin').wait_for()
                    if n < COUNT:
                        assert row['next'] == '../ch%02d/' % (n + 1), row
                        await page.locator('.card.fin button').filter(has_text='下一节').click()
                        await page.wait_for_url(BASE + 'ch%02d/' % (n + 1))
                    else:
                        assert row['next'] is None, row
                        assert await page.locator('.card.fin button').filter(has_text='下一节').count() == 0
                        await page.locator('.card.fin a').click()
                        await page.wait_for_url(BASE + '#ch%02d' % COUNT)
                        assert await page.locator('#ch%02d' % COUNT).count() == 1
                    report['navigation'].append({'browser': name, 'chapter': n, 'passed': True})
                await browser.close()
        assert not report['errors'] and not report['missing'], {'errors': report['errors'], 'missing': report['missing']}
        report['status'] = 'passed'
    except Exception as e:
        report['status'] = 'failed'
        report['exception'] = repr(e)
        raise
    finally:
        report['sha_after'] = hashes()
        report['sha_unchanged'] = report['sha_before'] == report['sha_after']
        report['scope'] = '目录桌面/手机、全部实际顺序导航与终课返回、运行时节拍/旁白/MP3完整性；不替代各课物理/音画独审。'
        (OUT / 'delivery-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps({k: report.get(k) for k in ['registered_lessons', 'status', 'exception', 'sha_unchanged']}, ensure_ascii=False))


if __name__ == '__main__':
    for key in ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']:
        os.environ.pop(key, None)
    asyncio.run(main())
