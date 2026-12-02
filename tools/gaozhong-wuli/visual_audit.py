"""Chromium geometry checks; uses the lesson collision checker's measurement code."""
import asyncio
import importlib.util
import json
import os
from PIL import Image, ImageDraw
from pathlib import Path
import sys
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = str(Path.home() / '.workbuddy/skills/papermorph/scripts')
sys.path.insert(0, SCRIPTS)
spec = importlib.util.spec_from_file_location('lesson_overlap', SCRIPTS + '/overlap.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

async def main():
    rows = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1600, 'height': 1000})
        for ch in os.environ.get('CHAPTERS', 'ch01,ch02,ch03,ch04').split(','):
            await pg.goto('http://127.0.0.1:8765/gaozhong-wuli/' + ch + '/', wait_until='domcontentloaded')
            await pg.evaluate('() => { hideCover(); }')
            await pg.add_style_tag(content='.paused-mark { display: none !important; }')
            await pg.evaluate('() => document.fonts.ready')
            ids = await pg.evaluate('BEATS.map(b => [b.id, !!b.ask])')
            collisions = {}
            for i, (bid, ask) in enumerate(ids):
                if ask: continue
                hits = await pg.evaluate(mod.MEASURE, [i, 2])
                if hits: collisions[bid] = sorted(set(tuple(hit[1:]) for hit in hits))
            rows[ch] = collisions
            print(ch, json.dumps(collisions, ensure_ascii=False), flush=True)
            # Capture the key repaired diagrams, with question UI visible where relevant.
            make_sheets = os.environ.get('SHEETS') == '1'
            beats = [bid for bid, ask in ids if bid not in ('finish', 'final1')] if make_sheets else {'ch02':['coord'], 'ch03':['inst','rate'], 'ch04':['q2']}.get(ch, [])
            thumbnails = []
            for bid in beats:
                idx = next(i for i, (name, _) in enumerate(ids) if name == bid)
                await pg.evaluate('i => { seek(i, false); P.t = P.end - .1; evalTo(P.t); }', idx)
                await pg.evaluate("() => Promise.all([...document.querySelectorAll('.card.quiz')].flatMap(e => e.getAnimations().map(a => a.finished)))")
                target = ROOT / 'books/gaozhong-wuli/review' / (ch + '-' + bid + '-audit.png')
                await pg.locator('#stage').screenshot(path=str(target))
                if make_sheets:
                    im = Image.open(target).convert('RGB')
                    im.thumbnail((760, 428))
                    tile = Image.new('RGB', (780, 465), 'white')
                    tile.paste(im, (10, 25))
                    ImageDraw.Draw(tile).text((12, 5), ch + ' / ' + bid, fill='black')
                    thumbnails.append(tile)
            for start in range(0, len(thumbnails), 4):
                sheet = Image.new('RGB', (1560, 930), '#dddddd')
                for j, tile in enumerate(thumbnails[start:start+4]):
                    sheet.paste(tile, ((j % 2) * 780, (j // 2) * 465))
                sheet.save(ROOT / 'books/gaozhong-wuli/review' / (ch + '-sheet-' + str(start // 4 + 1) + '.jpg'))
        await b.close()
    suffix = '-' + os.environ['CHAPTERS'].replace(',', '-') if 'CHAPTERS' in os.environ else ''
    (ROOT / ('books/gaozhong-wuli/review/visual-audit' + suffix + '.json')).write_text(json.dumps(rows, ensure_ascii=False, indent=2))
asyncio.run(main())
