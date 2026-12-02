"""Verify initial deep links and keyboard navigation do not reveal teaching answers."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch22-interaction-pilot/navigation-results.json'

async def main():
    results = []
    async with async_playwright() as pw:
        for name in ['chromium', 'firefox']:
            browser = await getattr(pw, name).launch()
            page = await browser.new_page()
            for beat in [3, 9, 12]:
                await page.goto(f'http://127.0.0.1:8765/gaozhong-wuli/ch22/?beat={beat}&t=10')
                await page.locator('.c22-lab').wait_for()
                labels = await page.locator('#segs .seg').evaluate_all('(els)=>els.map(e=>({title:e.title,label:e.getAttribute("aria-label")}))')
                assert not any('自由落体相同' in r['title'] or '匀速直线运动' in r['title'] or '自由落体相同' in r['label'] or '匀速直线运动' in r['label'] for r in labels), labels
                state = await page.evaluate("() => ({beat:BEATS[P.i].id, audio:P.audio && P.audio.src, explanationVisible:!document.querySelector('.c22-answer').hidden})")
                assert state == {'beat': 'explore', 'audio': None, 'explanationVisible': False}, state
                await page.keyboard.press('Shift+ArrowRight')
                assert await page.evaluate('BEATS[P.i].id') == 'explore'
                assert not await page.locator('.c22-answer').is_visible()
                results.append({'browser': name, 'requested_beat': beat, 'passed': True, 'state': state})
            await browser.close()
    OUT.write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'cases':len(results),'passed':True}))

asyncio.run(main())
