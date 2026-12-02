#!/usr/bin/env python3
"""草稿：仅加工显式提供的真实 ch52 主 CSV；不调用产品或补造采样。

用法（本次未运行）：python fit-template.py input.csv NEW_OUTPUT_DIRECTORY
只用标准库 Decimal。输出目录必须尚不存在，输入文件永不覆盖。
"""

import argparse
import csv
import hashlib
import io
import json
from collections import OrderedDict
from decimal import Decimal, InvalidOperation, localcontext
from pathlib import Path


FIELDS = (
    "session_id,run_id,attempt_id,attempt_seq,scope,target_slot,completed_slot,"
    "prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,"
    "setting_unit,condition_id,t_s,T_s,U_V,I_A,R_ohm,r_ohm,Pin_W,Pheat_W,"
    "Pmechanical_W,W_J,Q_J,Emechanical_J,eta,G_S,observed_effective_s,"
    "wall_elapsed_s,record_state,model_id,sample_index"
).split(",")
TEXT_FIELDS = {
    "session_id", "run_id", "attempt_id", "scope", "prediction_id",
    "prediction_choice", "prediction_reason", "setting_name", "setting_unit",
    "condition_id", "record_state", "model_id",
}
IDENTITY_FIELDS = [
    "session_id", "run_id", "attempt_id", "attempt_seq", "scope",
    "target_slot", "completed_slot", "prediction_id", "condition_id", "model_id",
]
CONSTANT_FIELDS = [name for name in FIELDS if name not in {
    "t_s", "W_J", "Q_J", "Emechanical_J", "observed_effective_s",
    "wall_elapsed_s", "sample_index",
}]
REQUIRED_NUMBERS = [
    "attempt_seq", "setting_value", "t_s", "T_s", "U_V", "I_A",
    "Pin_W", "Pheat_W", "Pmechanical_W", "W_J", "Q_J", "Emechanical_J",
    "observed_effective_s", "wall_elapsed_s", "sample_index",
]


def number(row, key):
    """只解析已有格，不回填原格；空值不转0，非法数值不转NaN。"""
    try:
        value = Decimal(row[key])
    except InvalidOperation as exc:
        raise ValueError("非数值/空数值格：" + key) from exc
    if not value.is_finite():
        raise ValueError("非有限数值格：" + key)
    return value


def shield(value):
    """仅给新表的文本加盾，不改原表；数值列不走此函数。"""
    if value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_source(raw):
    parsed = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True))
    require(bool(parsed) and parsed[0] == FIELDS, "表头必须为合同原序33列")
    require(len(parsed) == 493, "必须为492条数据记录；引号内换行不另计记录")
    require(all(len(row) == 33 for row in parsed[1:]), "存在非33格记录")
    rows = [dict(zip(FIELDS, values)) for values in parsed[1:]]
    require(len({(r["session_id"], r["run_id"]) for r in rows}) == 1, "不可混session/run")
    require(all(r["session_id"] and r["run_id"] and r["attempt_id"] for r in rows), "身份不可空")
    groups = OrderedDict()
    for record, row in enumerate(rows, start=2):
        require(row["scope"] in ("core.A", "core.B"), "只接受主核，不接受迁移/边界/旧run拼表")
        for key in REQUIRED_NUMBERS:
            number(row, key)
        for key in ("R_ohm", "r_ohm", "eta", "G_S"):
            if row[key] != "":
                number(row, key)
        # 原表应已遵守导出文本盾；不合规则拒绝，不擅改原492×33格。
        for key in TEXT_FIELDS:
            require(shield(row[key]) == row[key], "源文本缺导出盾：" + key)
        groups.setdefault(row["attempt_id"], []).append((record, row))
    require(len(groups) == 12, "应有12个不同attempt_id，而非按参数值去重")
    require(len({samples[0][1]["attempt_seq"] for samples in groups.values()}) == 12,
            "不同完整attempt不得共用attempt_seq")
    return rows, groups


def terminal_points(groups):
    endpoints = []
    for attempt_id, samples in groups.items():
        first = samples[0][1]
        require(all(all(row[k] == first[k] for k in CONSTANT_FIELDS) for _, row in samples),
                "同attempt固定条件/身份不一致：" + attempt_id)
        require(bool(first["record_state"]), "record_state不可空；完整性由结构核对，不猜未封枚举")
        require(first["target_slot"] != "" and first["completed_slot"] != "", "槽身份不可空")
        duration = number(first, "T_s")
        count_minus_one = duration * 10
        require(count_minus_one == count_minus_one.to_integral_value(), "终时不在0.1 s采样网格")
        require(duration > 0 and len(samples) == int(count_minus_one) + 1, "采样数与终时不符")
        require(len({row["sample_index"] for _, row in samples}) == len(samples), "sample_index重复")
        # 合同未封sample_index起始值；不擅定从0或1开始，也不排序修复源顺序。
        for index, (_, row) in enumerate(samples):
            require(number(row, "t_s") == Decimal(index) / 10, "科学t网格不完整/顺序不符")
        require(number(samples[-1][1], "t_s") == duration, "缺精确终点")
        endpoints.append(samples[-1])
    for scope, parameter, expected in (
        ("core.A", "R_ohm", [6, 8, 12, 16, 24, 12]),
        ("core.B", "T_s", [1, 2, 3, 4, 5, 3]),
    ):
        selected = [row for _, row in endpoints if row["scope"] == scope]
        require(len(selected) == 6, "每核必须6条完整trial")
        require([number(r, parameter) for r in selected] == [Decimal(v) for v in expected],
                "六槽顺序/重复设置与合同不符：" + scope)
        for slot_key in ("target_slot", "completed_slot"):
            require(len({r[slot_key] for r in selected}) == 6, "同核六槽身份必须独立：" + slot_key)
        for row in selected:
            if scope == "core.A":
                number(row, "G_S")  # 使用原导出G，不以1/R覆盖原格。
                require(number(row, "T_s") == 5, "A终时必须5 s")
            else:
                require(row["R_ohm"] == "" and row["G_S"] == "", "B整体R/G须为null空格")
    return endpoints


def free_intercept(points):
    count = Decimal(len(points))
    mean_x = sum(x for x, _ in points) / count
    mean_y = sum(y for _, y in points) / count
    denominator = sum((x - mean_x) ** 2 for x, _ in points)
    require(denominator != 0, "横坐标无变化，不能自由截距拟合")
    slope = sum((x - mean_x) * (y - mean_y) for x, y in points) / denominator
    return slope, mean_y - slope * mean_x


def process(source, output):
    require(not output.exists(), "输出目录已存在；拒绝覆盖历史处理/失败文件")
    raw = source.read_bytes()
    source_sha = hashlib.sha256(raw).hexdigest()
    _, groups = load_source(raw)
    endpoints = terminal_points(groups)
    derived = []
    fits = {}
    for scope, x_key, x_unit, y_unit, slope_unit in (
        ("core.A", "G_S", "S", "J", "J·Ω"),
        ("core.B", "T_s", "s", "J", "W"),
    ):
        selected = [(record, row) for record, row in endpoints if row["scope"] == scope]
        points = [(number(row, x_key), number(row, "Q_J") if scope == "core.A"
                   else number(row, "W_J") - number(row, "Q_J")) for _, row in selected]
        slope, intercept = free_intercept(points)
        residuals = []
        for (record, row), (x, y) in zip(selected, points):
            fitted = slope * x + intercept
            residual = y - fitted
            residuals.append(residual)
            derived.append({
                **{key: shield(row[key]) for key in IDENTITY_FIELDS},
                "source_sha256": source_sha, "source_csv_record": record,
                "source_sample_index": number(row, "sample_index"),
                "x_name": x_key, "x_unit": x_unit, "x": x,
                "y_name": "Q_J" if scope == "core.A" else "W_J-Q_J",
                "y_unit": y_unit, "y": y, "y_fit_J": fitted, "residual_J": residual,
            })
        fits[scope] = {
            "n_independent_trials": 6, "intercept_fixed": False,
            "slope": str(slope), "slope_unit": slope_unit,
            "intercept": str(intercept), "intercept_unit": "J",
            "sse_J2": str(sum(r * r for r in residuals)),
            "point_attempt_ids": [row["attempt_id"] for _, row in selected],
            "x_name": x_key, "x_unit": x_unit,
            "y_name": "Q_J" if scope == "core.A" else "W_J-Q_J", "y_unit": y_unit,
        }
    require(hashlib.sha256(source.read_bytes()).hexdigest() == source_sha, "读取期间源文件改变，停止输出")
    output.mkdir(parents=True, exist_ok=False)
    (output / "source-original.csv").write_bytes(raw)
    with (output / "endpoints.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\r\n")
        writer.writerow(FIELDS)
        writer.writerows([[row[key] for key in FIELDS] for _, row in endpoints])
    with (output / "derived-and-residuals.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(derived[0]), lineterminator="\r\n")
        writer.writeheader()
        # Decimal/int是数值；其余每个字符串都加文本盾再按RFC4180引用。
        writer.writerows([{k: shield(v) if isinstance(v, str) else v for k, v in row.items()}
                             for row in derived])
    report = {
        "status": "processed supplied CSV, not independent science/understanding verification",
        "source_path": str(source.resolve()), "source_sha256": source_sha,
        "source_shape": [492, 33], "source_original_bytes_unchanged": True,
        "endpoint_count": 12, "arithmetic": "Decimal precision=60; no float conversion",
        "source_cells": "preserved; no unshield/trim/repair/deduplication",
        "endpoint_order": "first appearance of attempt_id; each terminal row retains 33 cells",
        "sample_index_start": "not imposed; contract does not specify 0/1",
        "fits": fits,
        "limitations": ["deterministic model, not calorimetry", "no confidence/measurement-error claim",
                        "no product import/model execution", "no interpretation of reason correctness"],
    }
    (output / "fit-summary.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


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
