"""Fixed original seven-question browser helpers; no external template execution."""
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
        if '下一题' in text or '完成' in text or '查看成绩' in text or '继续' in text:
            await buttons.nth(i).click()
            await page.wait_for_timeout(350)
            return


async def wait_question(page, q, width=28):
    text = q['prompt'][:width]
    await page.wait_for_function("t => [...document.querySelectorAll('.card')].some(e => e.textContent.includes(t))", arg=text)
    await page.wait_for_timeout(120)

