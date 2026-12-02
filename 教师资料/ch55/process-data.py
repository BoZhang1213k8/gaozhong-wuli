"""Describe real downloads: python3 process-data.py main.csv periods.csv NEW_OUT.

Standard library only; fictional model data, not measurements. Never edits input.
"""
import csv
import hashlib
import io
import json
import shutil
import sys
from collections import defaultdict
from decimal import Decimal, localcontext
from pathlib import Path


def load(path):
    raw = path.read_bytes()
    rows = list(csv.reader(io.StringIO(raw.decode('utf-8'), newline='')))
    if not rows or len(set(rows[0])) != len(rows[0]) or any(len(row) != len(rows[0]) for row in rows):
        raise ValueError('CSV列数或表头无效')
    return rows[0], rows[1:], raw


def number(value):
    if value == '':
        raise ValueError('计算字段为空，不自动填0')
    result = Decimal(value)
    if not result.is_finite():
        raise ValueError('计算字段不是有限数')
    return result


def write(path, fields, rows):
    with path.open('w', encoding='utf-8', newline='') as stream:
        writer = csv.writer(stream, lineterminator='\r\n')
        writer.writerow(fields)
        writer.writerows(rows)


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    main_path, periods_path, out = map(Path, sys.argv[1:])
    fields, original, main_bytes = load(main_path)
    period_fields, period_original, period_bytes = load(periods_path)
    if len(original) != 12 or len(period_original) != 24:
        raise ValueError('要求主表12条件行和B表24时段行，不去重凑数')
    records = [dict(zip(fields,row)) for row in original]
    periods = [dict(zip(period_fields,row)) for row in period_original]
    if len({r['record_id'] for r in records}) != 12 or any(r['source_kind'] != 'fictional_deterministic_model' for r in records):
        raise ValueError('原ID重复或数据来源不匹配')
    if len({(r['session_id'],r['run_id']) for r in records + periods}) != 1:
        raise ValueError('不可混合不同session/run')
    out.mkdir(parents=True, exist_ok=False)
    shutil.copyfile(main_path,out / 'input-main.csv')
    shutil.copyfile(periods_path,out / 'input-periods.csv')
    grouped = defaultdict(list)
    for row in periods:
        grouped[row['record_id']].append(row)
    included, excluded, b_daily, b_periods = [], [], [], []
    with localcontext() as context:
        context.prec = 60
        a_points = []
        for row, raw in zip(records,original):
            if row['core'] != 'A':
                continue
            eta = number(row['eta_percent']) / 100
            if eta == 0:
                if row['input_kJ'] != '' or row['environment_kJ'] != '':
                    raise ValueError('η0应保未定义，不自动修成0')
                excluded.append(raw + ['zero_efficiency_no_finite_input'])
                continue
            a_points.append((raw,Decimal(1) / eta,number(row['input_kJ'])))
        n = Decimal(len(a_points))
        xs = [x for _,x,_ in a_points]
        ys = [y for _,_,y in a_points]
        mean_x, mean_y = sum(xs) / n, sum(ys) / n
        denominator = sum((x-mean_x)**2 for x in xs)
        if denominator == 0:
            raise ValueError('A条件退化；保留原文件另取不同条件')
        slope = sum((x-mean_x)*(y-mean_y) for x,y in zip(xs,ys)) / denominator
        intercept = mean_y - slope * mean_x
        for raw,x,y in a_points:
            fitted = slope * x + intercept
            included.append(raw + [str(x),str(fitted),str(y-fitted)])
        for row, raw in zip(records,original):
            if row['core'] != 'B':
                continue
            steps = grouped[row['record_id']]
            if [int(s['period']) for s in steps] != [1,2,3,4] or any(s['entry_id'] != row['latest_entry_id'] for s in steps):
                raise ValueError('B时段顺序或引用版本不匹配')
            if any(s['capacity_kWh'] != row['capacity_kWh'] for s in steps):
                raise ValueError('B容量条件不匹配')
            for step in steps:
                residual = number(step['generation_kWh']) + number(step['stock_start_kWh']) - sum(number(step[k]) for k in ['served_kWh','curtailed_kWh','charge_loss_kWh','discharge_loss_kWh','stock_end_kWh'])
                demand_residual = number(step['demand_kWh']) - number(step['served_kWh']) - number(step['unmet_kWh'])
                b_periods.append([step[k] for k in period_fields] + [str(residual),str(demand_residual)])
            day_residual = number(row['generation_kWh']) + number(row['initial_kWh']) - sum(number(row[k]) for k in ['served_kWh','curtailed_kWh','loss_kWh','stock_final_kWh'])
            demand_residual = number(row['demand_kWh']) - number(row['served_kWh']) - number(row['unmet_kWh'])
            served_sum_difference = sum(number(s['served_kWh']) for s in steps) - number(row['served_kWh'])
            b_daily.append(raw + [str(day_residual),str(demand_residual),str(served_sum_difference)])
    tables = [
        ('A-linearization.csv',fields,['inverse_eta','fitted_input_kJ','residual_y_minus_fit_kJ'],included),
        ('A-exclusions.csv',fields,['exclusion_reason'],excluded),
        ('B-daily-accounts.csv',fields,['decimal_balance_residual_kWh','decimal_demand_residual_kWh','detail_minus_summary_served_kWh'],b_daily),
        ('B-period-accounts.csv',period_fields,['decimal_balance_residual_kWh','decimal_demand_residual_kWh'],b_periods)
    ]
    for name, originals, extras, rows in tables:
        write(out / name,originals + extras,rows)
        _, actual_rows, _ = load(out / name)
        if [r[:len(originals)] for r in actual_rows] != [r[:len(originals)] for r in rows]:
            raise AssertionError('派生表原格未保真：'+name)
    report = {
        'source_kind':'fictional_deterministic_model',
        'inputs_sha256':{'main':hashlib.sha256(main_bytes).hexdigest(),'periods':hashlib.sha256(period_bytes).hexdigest()},
        'A_fit':{'precision':60,'free_intercept':True,'x':'1/eta (dimensionless)','y':'Ein / kJ','slope_kJ':str(slope),'intercept_kJ':str(intercept),'rows':len(included),'excluded_rows':len(excluded),'duplicate_conditions_retained':True},
        'B_rows':{'daily':len(b_daily),'periods':len(b_periods)},
        'original_fields_preserved':{'main':len(fields),'periods':len(period_fields)},
        'limitations':['原始数字为模型binary64导出，Decimal重新记账的非零小差保留，不称实验误差或抹零。','拟合同源代数数据不独立验证规律。','B是分段容量阈值，不强作单一直线；24明细不等24独立实验。','CSV原有公式盾/引号/换行保原格；JSON原文需另带，不在此模板猜测还原。'],
        'our_score':None
    }
    (out / 'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report,ensure_ascii=False))


if __name__ == '__main__':
    main()
