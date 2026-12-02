#!/usr/bin/env python3
"""离线加工模板：只加工显式提供的真实12×32 CSV；尚仅编译，未执行拟合。"""
import argparse
import csv
import hashlib
import io
import json
import re
from decimal import Decimal, InvalidOperation, localcontext
from pathlib import Path

FIELDS = (
    "session_id,run_id,attempt_id,attempt_seq,target_slot,completed_slot,"
    "prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,setting_unit,"
    "schema_id,model_id,scope,validity,condition_id,topology,E_V,r_ohm,R_ohm,I_A,U_V,"
    "Uinternal_V,Psource_W,Pexternal_W,Pinternal_W,eta,reason_code,"
    "observed_effective_s,wall_elapsed_s,record_state"
).split(",")
NUMERIC = (
    "attempt_seq,target_slot,completed_slot,setting_value,E_V,r_ohm,R_ohm,I_A,U_V,"
    "Uinternal_V,Psource_W,Pexternal_W,Pinternal_W,eta,observed_effective_s,wall_elapsed_s"
).split(",")
SEQUENCES = {"core.A": "1 2 4 6 10 4", "core.B": "0.5 1 2 4 8 2"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(row, name):
    try:
        value = Decimal(row[FIELDS.index(name)])
    except InvalidOperation as error:
        raise ValueError("数值缺失或非法：" + name) from error
    require(value.is_finite(), "数值不是有限值：" + name)
    return value


def load(raw):
    records = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True))
    require(len(records) == 13 and records[0] == FIELDS, "必须为合同表头及12行记录")
    rows = records[1:]
    require(all(len(row) == 32 for row in rows), "每行必须32格")
    get = lambda row, key: row[FIELDS.index(key)]
    require(len({(get(r, "session_id"), get(r, "run_id")) for r in rows}) == 1, "不可混run")
    for key in ("session_id", "run_id", "attempt_id"):
        require(all(get(r, key) != "" for r in rows), "身份格不可空：" + key)
    require(len({get(r, "attempt_id") for r in rows}) == 12, "必须12个独立原attempt ID")
    require(len({number(r, "attempt_seq") for r in rows}) == 12, "attempt_seq不可复用")
    for index, row in enumerate(rows):
        scope = "core.A" if index < 6 else "core.B"
        require(get(row, "scope") == scope, "必须先A六槽再B六槽；不收迁移/边界")
        require(get(row, "record_state") == "complete", "只收完整endpoint")
        require(get(row, "schema_id") == "ch53.model.v1", "schema不匹配")
        require(get(row, "model_id") == "ch53.science.v1:" + scope, "模型身份不匹配")
        for key in NUMERIC:
            number(row, key)  # 只解析副本；绝不回填或重写原格。
        expected = Decimal(SEQUENCES[scope].split()[index % 6])
        require(number(row, "R_ohm") == expected, "六槽R顺序/重复条件不匹配")
        require(number(row, "E_V") == 6 and number(row, "r_ohm") == 2, "主源须E6/r2")
        require(all(number(row, key) == index % 6 + 1 for key in ("target_slot", "completed_slot")),
                "原槽位必须1至6，不排序修复")
        for key in set(FIELDS) - set(NUMERIC):
            require(not re.match(r"^[\t\r\n]|^\s*[=+\-@]", get(row, key)),
                    "原导出文本缺盾；拒绝修复：" + key)
    return rows


def free_intercept(points):
    n = Decimal(len(points))
    mx = sum(x for x, _ in points) / n
    my = sum(y for _, y in points) / n
    xx = sum((x - mx) ** 2 for x, _ in points)
    require(xx != 0, "横坐标无变化，不能拟合自由截距")
    slope = sum((x - mx) * (y - my) for x, y in points) / xx
    return slope, my - slope * mx


def process(source, output):
    require(not output.exists(), "输出目录已存在，拒绝覆盖历史输出或失败记录")
    raw = source.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    rows = load(raw)
    derived, fits = [], {}
    for scope, start, xname, yname, xu, yu, reference in (
        ("core.A", 0, "I_A", "U_V", "A", "V", ["-2", "6"]),
        ("core.B", 6, "I_A^2", "Pinternal_W", "A²", "W", ["2", "0"]),
    ):
        selected = rows[start:start + 6]
        points = [(number(r, "I_A") ** (1 if start == 0 else 2), number(r, yname)) for r in selected]
        slope, intercept = free_intercept(points)
        for row, (x, y) in zip(selected, points):
            fitted = slope * x + intercept
            derived.append(row + [x, y, fitted, y - fitted])
        fits[scope] = {
            "n": 6, "free_intercept": True, "slope": str(slope), "intercept": str(intercept),
            "slope_unit": "Ω", "intercept_unit": yu, "x_name": xname, "x_unit": xu,
            "y_name": yname, "y_unit": yu, "residual_unit": yu, "residual_sign": "y-y_fit",
            "point_attempt_ids": [r[FIELDS.index("attempt_id")] for r in selected],
            "source_csv_record_numbers": list(range(start + 2, start + 8)),
            "theory_reference_only_slope_intercept": reference,
        }
    require([r[:32] for r in derived] == rows, "原384格必须逐格原文不变")
    require(hashlib.sha256(source.read_bytes()).hexdigest() == digest, "加工期间源文件改变")
    output.mkdir()  # 父目录须已存在；本目录必须全新，失败输出不覆盖。
    (output / "source-original.csv").write_bytes(raw)
    with (output / "derived.csv").open("x", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\r\n")
        writer.writerow(FIELDS + ["x", "y", "y_fit", "residual"])
        writer.writerows(derived)  # 前32格原文原盾；新增四格是Decimal数值，不套字符串盾。
    summary = {
        "source_path": str(source.resolve()), "source_sha256": digest, "precision": 60,
        "source_shape": [12, 32], "derived_shape": [12, 36], "fits": fits,
        "source_cells_unchanged": True, "repeated_conditions_retained": True,
        "limits": "同源静态模型而非实测；不反盾/trim/改原精度，不调用产品，不认证理解或科学通过",
    }
    (output / "fit-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("new_output_directory", type=Path)
    args = parser.parse_args()
    with localcontext() as context:
        context.prec = 60
        process(args.source, args.new_output_directory)


if __name__ == "__main__":
    main()
