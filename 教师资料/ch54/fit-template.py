#!/usr/bin/env python3
"""只读加工未来真实下载的ch54主CSV；仅语法编译，尚未执行拟合。"""
import argparse
import csv
import hashlib
import io
import json
import re
from decimal import Decimal, InvalidOperation, localcontext
from pathlib import Path

FIELDS = (
    'schema_id,session_id,run_id,record_id,record_seq,core,slot,source_kind,source_id,'
    'condition_id,R_ohm,R_A_ohm,first_entry_id,latest_entry_id,first_R_raw,first_R_unit,'
    'first_I_raw,first_I_unit,first_U_raw,first_U_unit,first_note_raw,current_R_raw,'
    'current_R_unit,current_I_raw,current_I_unit,current_U_raw,current_U_unit,'
    'current_note_raw,student_R_ohm,student_I_A,student_U_V,student_Ubox_V,'
    'student_invI_Ainv,source_I_A,source_U_V,prediction_id,prediction_choice,'
    'prediction_reason,revision_count,warnings_json,row_state'
).split(',')
NUMERIC = set(('record_seq,slot,R_ohm,R_A_ohm,student_R_ohm,student_I_A,student_U_V,'
               'student_Ubox_V,student_invI_Ainv,source_I_A,source_U_V,revision_count').split(','))
NUMBER = re.compile(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?', re.ASCII)
# ECMAScript \s集合，避免Python \s多认U+0085等字符后误拒原导出。
DANGER = re.compile(r'^[\t\r\n]|^[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*[=+\-@]')
SEQUENCES = {'A': '14 6.5 4 2.75 6.5', 'B': '9000 8000 7000 5000 4000 3000 5000'}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def cell(row, name):
    return row[FIELDS.index(name)]


def number(row, name, optional=False):
    text = cell(row, name)
    if optional and text == '':
        return None
    require(NUMBER.fullmatch(text) is not None, '缺失/非法数字列：' + name)
    try:
        value = Decimal(text)
    except InvalidOperation as error:
        raise ValueError('非法Decimal列：' + name) from error
    require(value.is_finite(), '非有限数字列：' + name)
    return value


def load(raw):
    parsed = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline=''), strict=True))
    require(len(parsed) == 13 and parsed[0] == FIELDS, '必须是冻结41列表头与12完整原行')
    rows = parsed[1:]
    require(all(len(r) == 41 for r in rows), '原行须41格')
    require(len({(cell(r, 'session_id'), cell(r, 'run_id')) for r in rows}) == 1, '不可混run')
    require(len({cell(r, 'record_id') for r in rows}) == 12, '原record_id须12个不同身份')
    for index, row in enumerate(rows):
        core, slot = ('A', index + 1) if index < 5 else ('B', index - 4)
        require(cell(row, 'schema_id') == 'ch54.main.csv.v1', 'schema不匹配')
        require(cell(row, 'core') == core and cell(row, 'row_state') == 'complete', '须A五行后B七完整行')
        sequence = number(row, 'record_seq')
        require(sequence > 0 and sequence == sequence.to_integral_value(), 'record_seq须原首次有效attempt_seq正整数，可有间隔')
        require(number(row, 'slot') == slot, '原槽序不可排序修复')
        for name in ['session_id', 'run_id', 'record_id', 'first_entry_id', 'latest_entry_id',
                     'source_id', 'condition_id', 'prediction_id']:
            require(cell(row, name) != '', '身份不可空：' + name)
        expected = Decimal(SEQUENCES[core].split()[slot - 1])
        require(number(row, 'R_ohm') == expected and number(row, 'student_R_ohm') == expected, 'R条件不符')
        require(number(row, 'R_A_ohm') == (0 if core == 'A' else 100), '固定RA不符')
        kind = 'deterministic_model' if core == 'A' else 'textbook_observation'
        require(cell(row, 'source_kind') == kind, '来源类别不符')
        current_i = number(row, 'student_I_A')
        require(number(row, 'source_I_A') > 0, '已披露源I须正有限')
        revisions = number(row, 'revision_count')
        require(revisions >= 0 and revisions == revisions.to_integral_value(), '修订数须非负整数')
        # 准入范围只是冻结记录域；不与模型/教材源值匹配，不改原误读。
        if core == 'A':
            require(0 <= current_i <= Decimal('.6'), 'A原I越量程')
            require(0 <= number(row, 'student_U_V') <= 3, 'A原U越量程')
            number(row, 'source_U_V')
            require(cell(row, 'student_Ubox_V') == '', 'A的Ubox应为null空格')
        else:
            require(current_i > 0, 'B抄读须正有限，超300微安不据此拒绝')
            require(cell(row, 'student_U_V') == cell(row, 'source_U_V') == '', 'B不能冒V测量')
            number(row, 'student_Ubox_V', optional=True)
        number(row, 'student_invI_Ainv', optional=True)
        warnings = json.loads(cell(row, 'warnings_json'))
        require(isinstance(warnings, list) and all(isinstance(s, str) for s in warnings), 'warnings须字符串数组')
        for name in set(FIELDS) - NUMERIC:
            require(DANGER.match(cell(row, name)) is None, '导出字符串缺公式盾：' + name)
    require(len({number(r, 'record_seq') for r in rows}) == 12, '原record_seq不可复用；不是连续槽号')
    return rows


def free_intercept(points):
    n = Decimal(len(points))
    mx = sum((x for x, _ in points), Decimal(0)) / n
    my = sum((y for _, y in points), Decimal(0)) / n
    xx = sum(((x - mx) ** 2 for x, _ in points), Decimal(0))
    if xx == 0:
        return None, None, 'x_constant'
    a = sum(((x - mx) * (y - my) for x, y in points), Decimal(0)) / xx
    return a, my - a * mx, None


def rendered(value):
    return None if value is None else str(value)


def view(name, rows):
    points = []
    for row in rows:
        current_i = number(row, 'student_I_A')
        resistance = number(row, 'student_R_ohm')
        if name == 'A-ui':
            points.append((current_i, number(row, 'student_U_V')))
        elif name == 'B-inverse':
            points.append((resistance, 1 / current_i))
        else:
            points.append((current_i, resistance * current_i))
    a, b, reason = free_intercept(points)
    units = {'A-ui': ['A', 'V', 'Ω', 'V'],
             'B-inverse': ['Ω', 'A⁻¹', 'V⁻¹', 'A⁻¹'],
             'B-ubox': ['A', 'V', 'Ω', 'V']}[name]
    parameters = {'E_V': None, 'r_ohm': None, 'reason': reason}
    if reason is None:
        if name == 'B-inverse' and a == 0:
            parameters['reason'] = 'slope_zero'
        else:
            emf = 1 / a if name == 'B-inverse' else b
            internal_r = b / a - 100 if name == 'B-inverse' else -a - (100 if name == 'B-ubox' else 0)
            parameters.update(E_V=str(emf), r_ohm=str(internal_r),
                              compatible_positive_source=(emf > 0 and internal_r >= 0))
    derived = []
    for row, (x, y) in zip(rows, points):
        fitted = None if reason else a * x + b
        derived.append(row + [str(x), str(y), '' if fitted is None else str(fitted),
                              '' if fitted is None else str(y - fitted)])
    require([r[:41] for r in derived] == rows, '派生表原41格发生变化')
    summary = {'rows': len(rows), 'units': dict(zip(['x', 'y', 'slope', 'intercept'], units)),
               'residual_sign': 'y-y_fit', 'free_intercept': True, 'row_weight': 'each row1; repeats retained, not independent',
               'slope': rendered(a), 'intercept': rendered(b), 'reason': reason,
               'inferred_parameters_not_truth': parameters,
               'record_ids': [cell(r, 'record_id') for r in rows],
               'entry_ids': [cell(r, 'latest_entry_id') for r in rows],
               'unique_conditions': len({cell(r, 'condition_id') for r in rows}),
               'unique_sources': len({cell(r, 'source_id') for r in rows})}
    return derived, summary


def process(source, output):
    require(not output.exists(), '新输出目录已存在；拒绝覆盖旧成功/失败证据')
    raw = source.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    rows = load(raw)
    output.mkdir()  # 父目录须已存在；失败残留同样保留，不自动重试覆盖。
    (output / 'source-original.csv').write_bytes(raw)
    summaries = {}
    for name, selected in [('A-ui', rows[:5]), ('B-inverse', rows[5:]), ('B-ubox', rows[5:])]:
        derived, summaries[name] = view(name, selected)
        with (output / ('derived-' + name + '.csv')).open('x', encoding='utf-8', newline='') as stream:
            writer = csv.writer(stream, lineterminator='\r\n')
            writer.writerow(FIELDS + ['x', 'y', 'y_fit', 'residual'])
            writer.writerows(derived)
    require(hashlib.sha256(source.read_bytes()).hexdigest() == digest, '加工期间源字节改变')
    summary = {'source_path': str(source.resolve()), 'source_sha256': digest,
               'source_shape': [12, 41], 'source_cells_unchanged': True, 'decimal_precision': 60,
               'views': summaries, 'B_true_E_r': None,
               'limits': '描述性加工，非实测/独立验证/理解认证；同卡重复保留不增独立样本，两B图同源，未知真值无真值相对误差；不回写原CSV/JSON/UI，不运行产品。'}
    (output / 'fit-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='真实下载原CSV，不提供生成样例')
    parser.add_argument('new_output_directory', type=Path, help='父目录已有、目标尚不存在')
    args = parser.parse_args()
    with localcontext() as context:
        context.prec = 60
        process(args.source, args.new_output_directory)


if __name__ == '__main__':
    main()
