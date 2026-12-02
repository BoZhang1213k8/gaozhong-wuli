"""Process actual given-model CH58 downloads; retain all original cells. Not experimental validation."""
import argparse
import csv
import hashlib
import json
from decimal import Decimal, localcontext
from fractions import Fraction
from pathlib import Path


def read_csv(path, count, schema):
    with path.open(encoding='utf-8', newline='') as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames
        rows = list(reader)
    if not fields or len(fields) != 52 or len(set(fields)) != 52 or len(rows) != count:
        raise ValueError('文件列数或行数不符合第58课导出格式')
    if any(None in row or any(v is None for v in row.values()) or row['schema_version'] != schema for row in rows):
        raise ValueError('CSV结构或schema不符合第58课导出格式')
    return fields, rows


def numeric(text):
    return Fraction(text)


def decimal_text(value):
    with localcontext() as context:
        context.prec = 50
        return format(Decimal(value.numerator) / Decimal(value.denominator), 'f')


def fit(rows, key):
    group = [row for row in rows if row['core'] == key]
    if len(group) != 6 or [row['slot'] for row in group] != list(map(str, range(1, 7))):
        raise ValueError('各核必须保留六槽及原ID，不能去重')
    xfield = 'external_B_rate_T_per_s' if key == 'A' else 'conductance_S'
    xs = [numeric(row[xfield]) for row in group]
    ys = [numeric(row['conduction_current_A']) for row in group]
    xmean, ymean = sum(xs) / 6, sum(ys) / 6
    variance = sum((x - xmean) ** 2 for x in xs)
    if not variance:
        raise ValueError('横坐标无变化，不能拟合')
    slope = sum((x - xmean) * (y - ymean) for x, y in zip(xs, ys)) / variance
    intercept = ymean - slope * xmean
    points = []
    for row, x, y in zip(group, xs, ys):
        predicted = slope * x + intercept
        points.append(dict(record_id=row['record_id'], latest_entry_id=row['latest_entry_id'], x=str(x), y=str(y), fitted=str(predicted), residual=str(y-predicted)))
    return dict(x_field=xfield, y_field='conduction_current_A', slope=str(slope), slope_unit='A·s/T' if key == 'A' else 'V', free_intercept=str(intercept), intercept_unit='A', points=points)


def plot(path, fitted, key):
    # No student text is inserted into SVG. Fixed labels, finite parsed coordinates only.
    pts = [(Fraction(p['x']), Fraction(p['y'])) for p in fitted['points']]
    xmin, xmax = min(x for x, _ in pts), max(x for x, _ in pts)
    ymin, ymax = min(y for _, y in pts), max(y for _, y in pts)
    if ymin == ymax:
        ymin, ymax = ymin - 1, ymax + 1
    xx = lambda x: 100 + float((x-xmin)/(xmax-xmin))*470
    yy = lambda y: 340 - float((y-ymin)/(ymax-ymin))*250
    circles = ''.join(f'<circle cx="{xx(x)}" cy="{yy(y)}" r="{5+i}" fill="none" stroke="#2f6fd0"/>' for i, (x, y) in enumerate(pts))
    x_label = 'k / (T/s)' if key == 'A' else 'G / S'
    path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="680" height="440" viewBox="0 0 680 440"><rect width="680" height="440" fill="#fbfaf5"/><path d="M100 70V340H590" fill="none" stroke="#263731"/><g font-family="sans-serif" font-size="17"><text x="35" y="40">{key}: given model, not measurements</text><text x="30" y="70">I / A</text><text x="530" y="395">{x_label}</text><text x="100" y="375">{decimal_text(xmin)}</text><text x="550" y="375">{decimal_text(xmax)}</text><text x="12" y="95">{decimal_text(ymax)}</text><text x="12" y="340">{decimal_text(ymin)}</text><text x="70" y="430">Six IDs retained; concentric duplicates, no jitter.</text></g>{circles}</svg>', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('main_csv', type=Path)
    parser.add_argument('time_csv', type=Path)
    parser.add_argument('output_dir', type=Path)
    args = parser.parse_args()
    fields, rows = read_csv(args.main_csv, 12, 'ch58.main.v1')
    time_fields, samples = read_csv(args.time_csv, 70, 'ch58.time.v1')
    if fields != time_fields or len({r['record_id'] for r in rows}) != 12:
        raise ValueError('两表字段须一致，主表须有12个不同原ID')
    if len({r['sample_id'] for r in samples}) != 70:
        raise ValueError('时间样本ID必须逐条保留')
    endpoint = [r for r in samples if numeric(r['t_s']) in [0, 1]]
    if len(endpoint) != 28 or any(r['emf_V'] != '' or r['conduction_current_A'] != '' or r['endpoint_reason'] != 'endpoint_transient_not_modeled' for r in endpoint):
        raise ValueError('端点未建模量应留空，不得补0')
    fits = {key: fit(rows, key) for key in ['A', 'B']}
    args.output_dir.mkdir(parents=True, exist_ok=False)
    derived = {p['record_id']: p for f in fits.values() for p in f['points']}
    extra = ['fit_x', 'fit_y', 'fitted_y', 'residual_y']
    with (args.output_dir/'processed-main.csv').open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields+extra)
        writer.writeheader()
        for row in rows:
            p = derived[row['record_id']]
            writer.writerow({**row, **dict(zip(extra, [decimal_text(Fraction(p[k])) for k in ['x', 'y', 'fitted', 'residual']]))})
    with (args.output_dir/'processed-time.csv').open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=time_fields)
        writer.writeheader()
        writer.writerows(samples)
    analysis = dict(our_score=None, source_kind='given_deterministic_model', main_input_sha256=hashlib.sha256(args.main_csv.read_bytes()).hexdigest(), time_input_sha256=hashlib.sha256(args.time_csv.read_bytes()).hexdigest(), fits=fits, main_original_cells=624, time_original_cells=3640, endpoint_rows=28, residual_policy='Exact rational input decimals, free intercept, no epsilon-zeroing. CSV derived decimals use 50 digits; JSON retains exact fractions.', limits=['同源模型拟合是加工与自洽检查，不是独立实验规律验证。', '主表六配置不能连成一段时间历史，重复配置不能去重；两独立迁移不入主拟合。', '时间端点null不补0；open的R空、G0和内区间I0分开。', '负载功率不是外源总输入；没有测g或机械a-F的实验数据。'])
    (args.output_dir/'analysis.json').write_text(json.dumps(analysis, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    for key in fits:
        plot(args.output_dir/f'{key}-fit.svg', fits[key], key)
    print(json.dumps(dict(our_score=None, main_rows=12, time_rows=70, original_cells=4264, formal_acceptance=False), ensure_ascii=False))


if __name__ == '__main__':
    main()
