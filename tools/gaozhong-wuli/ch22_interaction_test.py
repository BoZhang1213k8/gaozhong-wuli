"""End-to-end assertions for ch22's learning loop, controls and exported physics."""
import asyncio
import csv
import io
import json
import math
import e2e_volume23 as lesson
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'books/gaozhong-wuli/review/ch22-interaction-pilot'
BASE = 'http://127.0.0.1:8765/gaozhong-wuli/ch22/'

async def run(pw, name):
    browser = await getattr(pw, name).launch()
    page = await browser.new_page(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page.set_default_timeout(10000)
    errors, missing, console = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: missing.append(r.url) if r.status >= 400 and not r.url.endswith('favicon.ico') else None)
    page.on('console', lambda m: console.append({'type': m.type, 'text': m.text}) if m.type in ['error', 'warning'] else None)
    await page.goto(BASE)
    await page.evaluate("() => {hideCover(); seek(BEATS.findIndex(b => b.id === 'explore'), false);}")
    card = page.locator('.c22-lab')
    await card.wait_for()
    act = lambda name: card.locator('[data-action="' + name + '"]')
    role = lambda name: card.locator('[data-role="' + name + '"]')
    async def predict(choice='A'):
        await card.locator('[name="c22-prediction"][value="' + choice + '"]').check()
        await page.get_by_role('textbox', name='预测理由', exact=True).fill('因为曲线路程比竖直路程长')
        await act('predict').click()
        assert '暂不判对错' in await role('feedback').inner_text()
        assert not await card.locator('.c22-answer').is_visible()
        assert await act('finish').is_disabled()
    async def experiment(value=None):
        if value is not None:
            await page.get_by_role('slider', name='实验参数', exact=True, include_hidden=True).fill(str(value))
        before = await card.get_attribute('data-trials')
        await act('run').click()
        assert await page.get_by_role('slider', name='实验参数', exact=True, include_hidden=True).is_disabled()
        await page.wait_for_function("() => !document.querySelector('[data-action=run]').disabled")
        assert await card.locator('tbody tr').count() >= 1
        return before
    assert await page.get_by_role('slider', name='实验参数', exact=True, include_hidden=True).is_disabled()
    assert await act('csv').is_disabled()
    assert await act('finish').is_disabled()
    assert not await role('rebuild').is_visible()
    assert not await card.locator('.c22-answer').is_visible()
    await act('predict').click()
    assert '请留下预测' in await role('feedback').inner_text()
    await page.screenshot(path=str(OUT / (name + '-locked.png')))
    # The progress bar and direct URLs/seeks cannot reveal later explanations before completion.
    await page.locator('#segs .seg').nth(3).click()
    assert await page.evaluate('P.i') == 1
    assert not await card.locator('.c22-answer').is_visible()
    await predict()
    await experiment(2)
    assert not await role('rebuild').is_visible()
    await experiment(4)
    assert await role('rebuild').is_visible()
    assert not await card.locator('.c22-answer').is_visible()
    rows = await card.locator('tbody tr').all_text_contents()
    assert '0.400000' in rows[0] and '1.600000' in rows[1], rows
    await page.get_by_role('slider', name='共同钟 t', exact=True).fill('0.2')
    # Check actual SVG coordinates, graph points and vector endpoints, not just the readout.
    geometry = await page.evaluate("""() => {
      const p = [...document.querySelectorAll('#scene g')].find(e => e.dataset.time);
      const balls = [...p.querySelectorAll(':scope > g')].filter(g => g.querySelector('circle[r="9"]'));
      const vec = [...p.querySelectorAll(':scope > g')].find(g => g.querySelector('path[stroke="#d1741a"]'));
      return {balls:balls.map(g=>g.getAttribute('transform')),vectors:[...vec.querySelectorAll('path')].map(e=>e.getAttribute('d')),
        curves:[...p.querySelectorAll(':scope > path[stroke-width="3"]')].map(e=>e.getAttribute('d'))};
    }""")
    assert geometry['balls'] == ['translate(140,310) rotate(0) scale(1)', 'translate(500,310) rotate(0) scale(1)'], geometry
    assert 'M500 310' in geometry['vectors'][0] and geometry['vectors'][1].startswith('M540 330'), geometry
    assert abs(float(geometry['curves'][-2].split('L')[-1].split()[0]) - (140 + .2 / .65 * 240)) < 1e-8, geometry
    assert abs(float(geometry['curves'][-2].split('L')[-1].split()[1]) - 690) < 1e-8, geometry
    assert geometry['curves'][-1].endswith('568.8461538461538 763.3333333333334'), geometry
    await page.screenshot(path=str(OUT / (name + '-flight.png')))
    async with page.expect_download() as info:
        await act('csv').click()
    download = await info.value
    csv_path = OUT / (name + '-raw.csv')
    await download.save_as(str(csv_path))
    data = list(csv.DictReader(io.StringIO(csv_path.read_text(encoding='utf-8-sig'))))
    assert len(data) == 36, len(data)
    for row in data:
        t, x, y = map(float, [row['t_s'], row['x_m'], row['y_down_m']])
        assert abs(y - 5 * t * t) < 1e-7, row
        vx = float(row['parameter']) if row['ball'] == 'B' else 0
        assert abs(x - vx * t) < 1e-7, row
        assert abs(float(row['vy_down_m_s']) - 10 * t) < 1e-7
        assert abs(float(row['K_J']) + float(row['U_J']) - (.8 + .05 * vx * vx)) < 1e-7
    await act('rebuild').click()
    assert not await card.locator('.c22-answer').is_visible()
    await page.get_by_role('textbox', name='实验证据', exact=True).fill('两组时间都是0.4秒但B射程加倍')
    await page.get_by_role('textbox', name='重构理由', exact=True).fill('同高且竖直初速度相同所以时间相同')
    await act('rebuild').click()
    assert await card.locator('.c22-answer').is_visible()
    await card.locator('.ex-task summary').click()
    await act('hide').check()
    assert not await card.locator('.c22-answer').is_visible()
    await act('lock').check()
    assert await card.locator('select').is_disabled()
    assert await page.get_by_role('slider', name='实验参数', exact=True, include_hidden=True).is_disabled()
    await act('lock').uncheck()
    parameter = page.get_by_role('slider', name='实验参数', exact=True)
    await parameter.focus()
    await parameter.press('ArrowLeft')
    assert await parameter.input_value() == '3.5'
    await parameter.fill('4')
    await act('hide').uncheck()
    await act('equations').check()
    assert await role('equations').is_visible()
    await page.get_by_role('spinbutton', name='迁移时间', exact=True).fill('1')
    await page.get_by_role('spinbutton', name='迁移射程', exact=True).fill('12')
    await act('transfer').click()
    assert await act('finish').is_disabled()
    await page.get_by_role('spinbutton', name='迁移时间', exact=True).fill('0.6')
    await page.get_by_role('spinbutton', name='迁移射程', exact=True).fill('7.2')
    await act('transfer').click()
    assert await act('finish').is_enabled()
    await page.get_by_role('spinbutton', name='迁移时间', exact=True).fill('99')
    assert await act('finish').is_disabled()
    assert '答案已修改' in await role('transfer-feedback').inner_text()
    await page.get_by_role('spinbutton', name='迁移时间', exact=True).fill('0.6')
    await act('transfer').click()
    # The printable task contains all five tasks and calls print, without publishing student text.
    await page.context.add_init_script('window.print = () => {window.__printCalled = true;}')
    async with page.expect_popup() as popup_info:
        await act('paper').click()
    popup = await popup_info.value
    await popup.wait_for_function('window.__printCalled === true')
    assert await popup.locator('li').count() == 5
    assert '独立列出竖直位移方程' in await popup.locator('body').inner_text()
    assert '0.80=uᵧτ+5τ²' not in await popup.locator('body').inner_text()
    await popup.close()
    await page.screenshot(path=str(OUT / (name + '-rebuild.png')))
    await act('finish').click()
    assert await page.evaluate('BEATS[P.i].id') == 'method'
    # After a real completed learning loop, verify every original explanation and question.
    ids = await page.evaluate('BEATS.map(b=>b.id)')
    asks = await page.evaluate('BEATS.map(b=>!!b.ask)')
    replay = []
    for i, bid in enumerate(ids):
        if asks[i]:
            continue
        await page.evaluate('i=>seek(i,false)', i)
        duration = await page.evaluate('P.end')
        for t in [round(duration * .55, 2), round(duration - .3, 2)]:
            same = await page.evaluate(lesson.ENV['SAME_FRAME'], [i, t])
            assert same, (name, bid, t)
            replay.append({'beat': bid, 't': t, 'same': same})
    await page.evaluate("() => {seek(BEATS.findIndex(b=>b.id==='vertical'),false);P.t=0;evalTo(0);}")
    initial = await page.evaluate("() => {const p=document.querySelector('#scene [data-time]');return [...p.querySelectorAll('g')].filter(g=>g.querySelector('circle[r=\"9\"]')).map(g=>g.getAttribute('transform'));}")
    assert initial == ['translate(140,250) rotate(0) scale(1)', 'translate(260,250) rotate(0) scale(1)'], initial
    await page.evaluate('() => {P.t=P.end;evalTo(P.end);}')
    final = await page.evaluate("() => {const p=document.querySelector('#scene [data-time]');return [...p.querySelectorAll('g')].filter(g=>g.querySelector('circle[r=\"9\"]')).map(g=>g.getAttribute('transform'));}")
    assert final == ['translate(140,490) rotate(0) scale(1)', 'translate(500,490) rotate(0) scale(1)'], final
    await page.screenshot(path=str(OUT / (name + '-original-landing.png')))
    curriculum = json.loads((ROOT / 'books/gaozhong-wuli/curriculum23/ch22.json').read_text())
    questions = {b['id']: b['question'] for b in curriculum['beats'] if b['kind'] == 'quiz'}
    for bid in ['q1', 'q2']:
        await page.evaluate('i=>seek(i,false)', ids.index(bid))
        await lesson.wait_question(page, questions[bid])
        if bid == 'q1':
            await lesson.answer(page, lesson.step(questions[bid]), wrong=True)
        await lesson.answer(page, lesson.step(questions[bid]))
    await page.evaluate('i=>seek(i,false)', ids.index('final1'))
    for q in curriculum['practice']:
        await lesson.wait_question(page, q)
        await lesson.answer(page, lesson.step(q))
    await page.evaluate('i=>seek(i,false)', ids.index('finish'))
    await page.locator('.card.fin').wait_for()
    lesson_result = {'browser': name, 'passed': True, 'replay': replay, 'original_questions': 7, 'initial_positions': initial, 'final_positions': final}
    # Two genuinely broken assumptions, plus v0=0 degeneration, using the real controls.
    boundaries = []
    await page.evaluate("() => seek(BEATS.findIndex(b => b.id === 'explore'), false)")
    await predict('same')
    await experiment(0)
    assert '0.000000' in await card.locator('tbody').inner_text()
    for mode, value, expected in [('delay', .2, .6), ('vertical', 2, (-2 + math.sqrt(20)) / 10)]:
        await card.locator('select').select_option(mode)
        assert await page.get_by_role('slider', name='实验参数', exact=True, include_hidden=True).is_disabled()
        await predict('A' if mode == 'delay' else 'B')
        await experiment(value)
        cells = await card.locator('tbody tr').last.locator('td').all_text_contents()
        assert abs(float(cells[2]) - expected) < 1e-6, cells
        boundaries.append({'mode': mode, 'parameter': value, 'A_landing_s': float(cells[1]), 'B_landing_s': float(cells[2])})
        await page.screenshot(path=str(OUT / (name + '-' + mode + '.png')))
    # At u_y=2, no 0.2472136 event is inserted into A's equal-time marker sequence.
    markers = await page.evaluate("() => [...document.querySelector('#scene [data-time]').querySelectorAll('circle[r=\"3.5\"]')].filter(e=>+e.getAttribute('cx')===140).map(e=>+e.getAttribute('cy'))")
    assert len(markers) == 9, markers
    expected_y = [250 + 300 * 5 * (i * .05) ** 2 for i in range(9)]
    assert all(abs(a-b) < 1e-8 for a,b in zip(markers,expected_y)), markers
    # Leaving mid-flight must cancel its animation; re-entry has a fresh prediction lock.
    await act('run').click()
    await page.evaluate("() => seek(BEATS.findIndex(b => b.id === 'method'), false)")
    await page.wait_for_timeout(100)
    await page.evaluate("() => seek(BEATS.findIndex(b => b.id === 'explore'), false)")
    assert not await card.locator('.ex-controls').is_visible()
    assert await act('finish').is_disabled()
    assert not await role('rebuild').is_visible()
    await card.locator('.ex-task summary').click()
    await act('hide').check()
    await act('lock').check()
    await page.locator('#segs .seg').nth(3).click()
    assert await page.evaluate('P.i') == 1
    assert await act('hide').is_checked() and await act('lock').is_checked()
    assert not await card.locator('.c22-answer').is_visible()
    assert await card.locator('select').is_disabled()
    # Fit checks: scaled card bounds; portrait remains a known readability limitation.
    layouts = []
    for width, height in [(900, 600), (844, 390), (390, 844)]:
        await page.set_viewport_size({'width': width, 'height': height})
        await page.wait_for_timeout(100)
        box = await card.bounding_box()
        assert box and box['x'] >= 0 and box['x'] + box['width'] <= width + 1, (width, box)
        assert await page.evaluate('document.documentElement.scrollWidth') <= width
        layouts.append({'viewport': [width, height], 'card': box})
        if width == 844:
            await page.screenshot(path=str(OUT / (name + '-landscape.png')))
    assert not errors, errors
    assert not missing, missing
    await browser.close()
    return {'browser': name, 'passed': True, 'csv_rows': len(data), 'boundaries': boundaries, 'geometry': geometry, 'layouts': layouts, 'page_errors': errors, 'missing': missing, 'console': console, 'lesson': lesson_result}

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    results = []
    async with async_playwright() as pw:
        for name in ['chromium', 'firefox']:
            result = await run(pw, name)
            results.append(result)
            print(json.dumps(result, ensure_ascii=False), flush=True)
            (OUT / 'interaction-results.json').write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n')
            (OUT / 'lesson-e2e.json').write_text(json.dumps([r['lesson'] for r in results], ensure_ascii=False, indent=2) + '\n')

if __name__ == '__main__':
    asyncio.run(main())
