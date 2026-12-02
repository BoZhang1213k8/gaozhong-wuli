"""Volume 2/3 lesson interaction and replay checks, driven by curriculum23 JSON."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = "http://127.0.0.1:8765/gaozhong-wuli/"
DATA = ROOT / "books/gaozhong-wuli/curriculum23"
SPEC = importlib.util.spec_from_file_location("lesson_template", str(Path.home() / '.workbuddy/skills/papermorph/assets/templates/e2e.py'))
SOURCE = Path(SPEC.origin).read_text().split("async def main():")[0]
ENV = {"__name__": "template_constants"}
exec(SOURCE, ENV)


def step(q):
    if q["type"] == "choice":
        return str(q["right"] + 1)
    return "=" + ",".join(str(r["parts"][i]["box"]) for r in q["rows"] for i, p in enumerate(r["parts"]) if isinstance(p, dict))


async def answer(page, value, wrong=False):
    if value.startswith("="):
        vals = value[1:].split(",")
        for i, val in enumerate(vals):
            await page.locator(".card input.box").nth(i).fill("999" if wrong else val)
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(450)
        await advance(page)
    else:
        n = int(value) - 1
        if wrong:
            n = (n + 1) % await page.locator(".card.quiz .opt").count()
        await page.locator(".card.quiz .opt").nth(n).click()
        await page.wait_for_timeout(450)
        await advance(page)



async def advance(page):
    buttons = page.locator('.card button')
    for i in range(await buttons.count()):
        if not await buttons.nth(i).is_visible():
            continue
        text = await buttons.nth(i).inner_text()
        if '下一题' in text or '完成' in text or '查看成绩' in text:
            await buttons.nth(i).click()
            await page.wait_for_timeout(350)
            return


async def wait_question(page, q, width=28):
    text = q['prompt'][:width]
    await page.wait_for_function("t => [...document.querySelectorAll('.card')].some(e => e.textContent.includes(t))", arg=text)
    await page.wait_for_timeout(120)

async def run_chapter(pw, name, ch, data):
    browser = await pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    page = await browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(15000)
    errors, missing = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: missing.append(r.url) if r.status >= 400 and not r.url.endswith("favicon.ico") else None)
    await page.goto(BASE + ch + "/", wait_until="domcontentloaded")
    await page.locator("#bPlay").click()
    await page.wait_for_timeout(900)
    assert await page.evaluate("P.playing && P.t > .1"), (ch, "playback")
    await page.locator("#bPlay").click()
    ids = await page.evaluate("BEATS.map(b => b.id)")
    asks = await page.evaluate("BEATS.map(b => !!b.ask)")
    replay = []
    for i, bid in enumerate(ids):
        if asks[i]:
            continue
        await page.evaluate("i => seek(i, false)", i)
        duration = await page.evaluate("P.end")
        for t in [round(duration * .55, 2), round(duration - .3, 2)]:
            same = await page.evaluate(ENV["SAME_FRAME"], [i, t])
            replay.append({"beat": bid, "t": t, "same": same})
            assert same, (ch, bid, t, "replay mismatch")
    questions = {b["id"]: b["question"] for b in data["beats"] if b["kind"] == "quiz"}
    wrong_once = False
    for bid in ["q1", "q2"]:
        print(ch, bid, flush=True)
        await page.evaluate("i => seek(i, false)", ids.index(bid))
        await wait_question(page, questions[bid])
        value = step(questions[bid])
        if not wrong_once:
            await answer(page, value, wrong=True)
            await page.wait_for_timeout(250)
            wrong_once = True
        await answer(page, value)
    await page.evaluate("i => seek(i, false)", ids.index("final1"))
    for q in data["practice"]:
        print(ch, q['id'], q['type'], flush=True)
        await wait_question(page, q)
        await answer(page, step(q))
    await page.evaluate("i => seek(i, false)", ids.index("finish"))
    await page.locator(".card.fin").wait_for()
    for width, height in [(1440, 900), (390, 844)]:
        await page.set_viewport_size({"width": width, "height": height})
        await page.evaluate("i => seek(i, false)", ids.index("q1"))
        await page.locator(".card").first.wait_for()
        await page.wait_for_timeout(700)
        box = await page.locator(".card").first.bounding_box()
        scroll = await page.evaluate("document.documentElement.scrollWidth")
        assert box and box["x"] >= 0 and box["x"] + box["width"] <= width + 1, (ch, width, box)
        assert scroll <= width, (ch, width, scroll)
    info = await page.evaluate("({beats: BEATS.length, asks: BEATS.filter(b=>b.ask).length, score: SCORE, progress: progress.done})")
    await browser.close()
    return {"chapter": ch, "browser": name, "replay": replay, "errors": errors, "missing": missing, **info}


async def main():
    chapters = os.environ.get("CHAPTERS", "").split(",") if os.environ.get("CHAPTERS") else None
    files = sorted(DATA.glob("ch*.json"))
    results = []
    async with async_playwright() as pw:
        for path in files:
            data = json.loads(path.read_text())
            ch = "ch%02d" % data["number"]
            if chapters and ch not in chapters:
                continue
            result = await run_chapter(pw, "chromium", ch, data)
            results.append(result)
            print(json.dumps(result, ensure_ascii=False))
            assert not result["errors"], result
            assert not result["missing"], result
    out = ROOT / "books/gaozhong-wuli/review/volume23-e2e.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    asyncio.run(main())
