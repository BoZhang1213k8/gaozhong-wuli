"""Generate volume 2/3 lesson pages from reviewed chapter JSON."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "books/gaozhong-wuli"
DATA = BOOK / "curriculum23"
SITE = ROOT / "site/gaozhong-wuli"
CONTENT = ROOT / "content/gaozhong-wuli"


def render(data: dict) -> str:
    ch = data["number"]
    next_ref = ""
    if ch < 60 and (SITE / ("ch%02d" % (ch + 1)) / "index.html").exists():
        next_ref = ", next: '../ch%02d/'" % (ch + 1)
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    entries = []
    for i, b in enumerate(data["beats"]):
        title = json.dumps(b.get("title", data["title"]), ensure_ascii=False)
        extra = ""
        if b["kind"] == "quiz":
            extra = f", {{ ask: done => V23.askBeat(LESSON23, {i}, done) }}"
        entries.append(f"  [{json.dumps(b['id'])}, {title}, (m, D) => V23.runBeat(LESSON23, {i}, m, D){extra}]")
    if ch >= 20:
        entries.append("  ['methodcard', '例题精讲', (m, D) => V23.runMethod(LESSON23, m, D)]")
        entries.append("  ['review', '本课速查', (m, D) => V23.runReview(LESSON23, m, D)]")
    entries.append("  ['wrap', '本节小结', (m, D) => V23.runWrap(LESSON23, m, D)]")
    entries.append("  ['final1', '课后练习', () => panel(0), { ask: done => V23.askPractice(LESSON23, done) }]")
    entries.append("  ['finish', '本节完成', () => panel(0), { ask: finishCard }]")
    beat_text = "const BEATS = [\n" + ",\n".join(entries) + "\n].map(([id, title, run, extra]) => ({ id, title, run, ...extra }));"
    return f'''<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{data["title"]}</title><link rel="expect" href="#bar" blocking="render"><link rel="stylesheet" href="../lib/engine.css"></head><body><script src="../lib/engine.js"></script><script src="../lib/wuli.js"></script><script src="../lib/vol23.js"></script><script src="audio/zh/timings.js"></script><script>
'use strict';
const CHAPTER = {{ number: {ch}, label: '第 {data["section"]} 节', title: {json.dumps(data["title"], ensure_ascii=False)}, minutes: 5, language: 'zh'{next_ref} }};
const LESSON23 = {payload};
{beat_text}
boot();
</script></body></html>
'''


def chapter_md(data: dict) -> str:
    lines = [f'# ch{data["number"]:02d} · {data["section"]} {data["title"]}', '',
             '## 教材实读与制作取舍', '',
             f'- 教材页：书 {data.get("book_pages", "待记")[0]}—{data.get("book_pages", "待记")[1]}（制作底稿见 `books/gaozhong-wuli/pages-v{data["number"] >= 38 and 3 or 2}/ch{data["number"]:02d}/`）。',
             f'- 本课按“现象—模型—矢量/图像—应用—练习”组织，旁白、画面、数值和题目均重新设计，不复述教材原文。',
             '- 统一取 g = 10 m/s²；数据优先取整、可心算，并在画面上保留单位与方向。', '',
             '## 节拍、分镜与动作', '', '|beat|画面与旁白标记|', '|---|---|']
    for b in data["beats"]:
        marks = ''.join(sorted(set([x.split(']]')[0] for x in b["narration"].split('[[')[1:]])))
        lines.append(f'|{b["id"]}|{b.get("title", "")}；标记：{marks or "无"}|')
    lines += ['|methodcard|例题精讲，s1—s4 对应题目、两步推理和回看|',
              '|wrap|四点小结，w1—w4 依次出现|', '|final1|五道原创练习|', '|finish|完成卡|', '',
              '## 旁白', '']
    for b in data["beats"]:
        lines += [f'### {b["id"]}', '', b["narration"], '']
    lines += ['### methodcard', '', data["methodNarration"], '',
              *[f'{i}. {row}' for i, row in enumerate(data["workedExample"], 1)], '',
              '### wrap', '', data["wrap"]["narration"], '',
              '## 练习题', '']
    for q in data["practice"]:
        lines += [f'- `{q["id"]}` {q["prompt"]}']
    lines += ['', '## 制作状态', '', '- 课程页、旁白和音频生成后，逐项执行 lint、浏览器交互与截图复核。', '']
    return '\n'.join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("chapters", nargs="*", type=int)
    args = ap.parse_args()
    paths = sorted(DATA.glob("ch*.json"))
    if args.chapters:
        wanted = set(args.chapters)
        paths = [p for p in paths if int(p.stem[2:]) in wanted]
    for path in paths:
        data = json.loads(path.read_text())
        ch = data["number"]
        meta_path = BOOK / "volume23-pages.json"
        if meta_path.exists():
            meta = json.loads(meta_path.read_text()).get(str(ch))
            if meta:
                data["book_pages"] = meta["book_pages"]
        out = SITE / ("ch%02d" % ch)
        out.mkdir(parents=True, exist_ok=True)
        (out / "index.html").write_text(render(data))
        content = CONTENT / ("ch%02d" % ch)
        content.mkdir(parents=True, exist_ok=True)
        narration = {"voice": "zh-CN-YunyangNeural", "rate": "-2%", "engine": "edge", "beats": {}}
        for b in data["beats"]:
            narration["beats"][b["id"]] = b["narration"]
        if ch >= 20:
            narration["beats"]["methodcard"] = data.get("methodNarration") or (
                "把本节的方法固化成四步。[[s1]]先画图，标出已知量和未知量。" +
                "[[s2]]再判断研究对象和模型条件。[[s3]]然后选择本节的核心规律，写出方程。" +
                "[[s4]]最后统一单位，检查方向、正负和数量级。多过程题还要分段，写清每一段的初末状态。" +
                "写完后用极限或数量级再看一眼结果，避免公式正确但数值离谱；如果结果与生活经验明显冲突，要回头检查模型和单位。"
            )
            points = [p.lstrip('①②③④⑤⑥⑦⑧⑨ ') for p in data["wrap"].get("points", [])]
            marked = "".join(f"[[r{i + 1}]]{points[i]}。" for i in range(len(points)))
            narration["beats"]["review"] = data.get("reviewNarration") or (
                "把这一节压缩成四个检查点。" + marked +
                "做题时先把研究对象和条件说清楚，再选择对应规律，最后检查方向、正负和单位。"
            )
        narration["beats"]["wrap"] = data["wrap"]["narration"]
        narration["beats"]["final1"] = data.get("practiceNarration", "完成五道原创练习。")
        narration["beats"]["finish"] = data.get("finishNarration", "本节完成。")
        (content / "narration.zh.json").write_text(json.dumps(narration, ensure_ascii=False, indent=2) + "\n")
        chapters = BOOK / "chapters"
        chapters.mkdir(parents=True, exist_ok=True)
        (chapters / ("ch%02d.md" % ch)).write_text(chapter_md(data))
        print("generated ch%02d %s" % (ch, data["title"]))


if __name__ == "__main__":
    main()
