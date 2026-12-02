"""Render and OCR the textbook pages for volume 2 and 3.

Private production input only. Generated images/text live under books/, never site/.
"""
from __future__ import annotations

import concurrent.futures as cf
import json
import os
from pathlib import Path
import subprocess
import sys

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "books/gaozhong-wuli"
PDFS = {
    2: ROOT / "普通高中教科书 物理 必修 第二册.pdf",
    3: ROOT / "普通高中教科书 物理 必修 第三册.pdf",
}
LESSONS = {
    2: [
        (20, "5.1", "曲线运动", 2), (21, "5.2", "运动的合成与分解", 6),
        (22, "5.3", "实验：探究平抛运动的特点", 11), (23, "5.4", "抛体运动的规律", 16),
        (24, "6.1", "圆周运动", 24), (25, "6.2", "向心力", 28),
        (26, "6.3", "向心加速度", 33), (27, "6.4", "生活中的圆周运动", 37),
        (28, "7.1", "行星的运动", 45), (29, "7.2", "万有引力定律", 50),
        (30, "7.3", "万有引力理论的成就", 55), (31, "7.4", "宇宙航行", 60),
        (32, "7.5", "相对论时空观与牛顿力学的局限性", 67),
        (33, "8.1", "功与功率", 75), (34, "8.2", "重力势能", 80),
        (35, "8.3", "动能和动能定理", 85), (36, "8.4", "机械能守恒定律", 90),
        (37, "8.5", "实验：验证机械能守恒定律", 96),
    ],
    3: [
        (38, "9.1", "电荷", 2), (39, "9.2", "库仑定律", 6),
        (40, "9.3", "电场 电场强度", 12), (41, "9.4", "静电的防止与利用", 19),
        (42, "10.1", "电势能和电势", 26), (43, "10.2", "电势差", 31),
        (44, "10.3", "电势差与电场强度的关系", 35), (45, "10.4", "电容器的电容", 39),
        (46, "10.5", "带电粒子在电场中的运动", 44),
        (47, "11.1", "电源和电流", 53), (48, "11.2", "导体的电阻", 58),
        (49, "11.3", "实验：导体电阻率的测量", 62),
        (50, "11.4", "串联电路和并联电路", 67),
        (51, "11.5", "实验：练习使用多用电表", 72),
        (52, "12.1", "电路中的能量转化", 79),
        (53, "12.2", "闭合电路的欧姆定律", 84),
        (54, "12.3", "实验：电池电动势和内阻的测量", 89),
        (55, "12.4", "能源与可持续发展", 94),
        (56, "13.1", "磁场 磁感线", 104),
        (57, "13.2", "磁感应强度 磁通量", 109),
        (58, "13.3", "电磁感应现象及应用", 114),
        (59, "13.4", "电磁波的发现及应用", 120),
        (60, "13.5", "能量量子化", 125),
    ],
}


def page_ranges(rows, final_book_page):
    for i, (ch, sec, title, start) in enumerate(rows):
        end = rows[i + 1][3] - 1 if i + 1 < len(rows) else final_book_page
        yield ch, sec, title, start, end


def ocr_one(job):
    pdf_path, pdf_page, target, book_page = job
    target.parent.mkdir(parents=True, exist_ok=True)
    image = target.with_suffix(".png")
    txt = target.with_suffix(".txt")
    if not image.exists():
        doc = pymupdf.open(pdf_path)
        page = doc[pdf_page - 1]
        pix = page.get_pixmap(matrix=pymupdf.Matrix(2.0, 2.0), alpha=False)
        pix.save(image)
    if not txt.exists():
        env = os.environ.copy()
        env["OMP_THREAD_LIMIT"] = "1"
        subprocess.run(
            ["tesseract", str(image), str(target.with_suffix("")), "-l", "chi_sim", "--psm", "3"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env,
        )
    return str(txt)


def main():
    jobs = []
    index = {}
    for volume, rows in LESSONS.items():
        final = 100 if volume == 2 else 130
        for ch, sec, title, start, end in page_ranges(rows, final):
            chapter_dir = BOOK / ("pages-v%d" % volume) / ("ch%02d" % ch)
            chapter_dir.mkdir(parents=True, exist_ok=True)
            meta = {"chapter": ch, "section": sec, "title": title,
                    "book_pages": [start, end], "pdf_pages": [start + 4, end + 4]}
            (chapter_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
            index[ch] = {"volume": volume, **meta}
            for book_page in range(start, end + 1):
                pdf_page = book_page + 4
                jobs.append((PDFS[volume], pdf_page, chapter_dir / ("book-%03d" % book_page), book_page))
    (BOOK / "volume23-pages.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n")
    workers = min(8, os.cpu_count() or 2)
    with cf.ProcessPoolExecutor(max_workers=workers) as pool:
        for i, result in enumerate(pool.map(ocr_one, jobs), 1):
            if i % 20 == 0 or i == len(jobs):
                print("%d/%d %s" % (i, len(jobs), result), flush=True)
    print("done: %d pages" % len(jobs))


if __name__ == "__main__":
    main()
